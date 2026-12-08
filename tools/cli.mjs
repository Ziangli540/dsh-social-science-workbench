#!/usr/bin/env node
/**
 * ssw — 研究工作台命令行入口。
 * 不依赖 DSH 宿主：注册表由 index.js 的 apply() 同步构建，命令按工具名直接转发。
 * 参数规则：--key value / --key=value / 独立 --flag；数组与对象用 JSON 传入。
 */
import process from 'node:process';
import path from 'node:path';
import { apply } from '../index.js';

const ALIAS = {
  project: 'ssw_project',
  source: 'ssw_source',
  evidence: 'ssw_evidence',
  wiki: 'ssw_wiki',
  theory: 'ssw_theory',
  code: 'ssw_code',
  quant: 'ssw_quant',
  sim: 'ssw_sim',
  run: 'ssw_run',
  export: 'ssw_export',
  status: 'ssw_status',
};

const RESERVED = new Set(['data-root', 'help', 'json', 'quiet']);

function coerce(raw) {
  if (raw === true) return true;
  const text = String(raw);
  if (text === 'true') return true;
  if (text === 'false') return false;
  if (text === 'null') return null;
  if (/^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(text)) return Number(text);
  if (text.startsWith('[') || text.startsWith('{')) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  return text;
}

function parseArgs(argv) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--') {
      positional.push(...argv.slice(i + 1));
      break;
    }
    if (!token.startsWith('--')) {
      positional.push(token);
      continue;
    }
    const eq = token.indexOf('=');
    if (eq > 0) {
      flags[token.slice(2, eq)] = coerce(token.slice(eq + 1));
      continue;
    }
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next === undefined || (next.startsWith('--') && next !== '--')) {
      flags[key] = true;
    } else {
      flags[key] = coerce(next);
      i += 1;
    }
  }
  return { flags, positional };
}

function usage(registry) {
  const lines = [
    'ssw — 哲学社会科学研究工作台（命令行）',
    '',
    '用法：',
    '  ssw <工具> [--参数 值 ...]',
    '  ssw tools                 列出全部工具与参数',
    '  ssw help                  显示本说明',
    '',
    '示例：',
    '  ssw status',
    '  ssw project --action create --project_id demo --title "示范研究"',
    '  ssw source --action import --project_id demo --file_path ./paper.txt --label "论文"',
    '  ssw wiki --action compile --project_id demo',
    '  ssw quant --action ols --project_id demo --outcome y --predictors "[\'a\',\'b\']"',
    '  ssw sim --action schelling --project_id demo --grid 30 --density 0.7',
    '',
    '可选全局参数：',
    '  --data-root <目录>   数据根目录，默认 ~/DSH-Workbenches/social-science-workbench',
    '',
    `已注册工具：${[...registry.keys()].join(', ')}`,
  ];
  process.stdout.write(`${lines.join('\n')}\n`);
}

function listTools(registry) {
  const rows = [];
  for (const [name, tool] of registry) {
    const props = tool.parameters?.properties ?? {};
    const required = new Set(tool.parameters?.required ?? []);
    const args = Object.entries(props).map(([key, spec]) => {
      const kind = spec.enum ? spec.enum.join('|') : (spec.type ?? 'any');
      return `${required.has(key) ? key : `[${key}]`}:${kind}`;
    });
    rows.push(`${name}\n  ${tool.description ?? ''}\n  ${args.join('  ')}\n`);
  }
  process.stdout.write(`${rows.join('\n')}\n`);
}

async function main() {
  const { flags, positional } = parseArgs(process.argv.slice(2));
  const registry = new Map();
  const dataRoot = typeof flags['data-root'] === 'string' ? path.resolve(flags['data-root']) : undefined;
  // 宿主能力的替身：CLI 只需要工具注册表；webServer 等可选能力缺席时插件自行跳过。
  apply(
    {
      tools: { register: (tool) => registry.set(tool.name, tool) },
      inject() {},
      effect(run) {
        return run();
      },
      on() {},
    },
    { dataRoot },
  );

  const command = positional[0];
  if (!command || command === 'help' || flags.help === true) {
    usage(registry);
    return 0;
  }
  if (command === 'tools') {
    listTools(registry);
    return 0;
  }

  const toolName = registry.has(command) ? command : ALIAS[command];
  if (!toolName || !registry.has(toolName)) {
    process.stderr.write(`未知工具：${command}\n\n`);
    usage(registry);
    return 2;
  }

  const args = {};
  for (const [key, value] of Object.entries(flags)) {
    if (!RESERVED.has(key)) args[key] = value;
  }

  const tool = registry.get(toolName);
  const result = await tool.execute(args);
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  return 0;
}

main().then(
  (code) => process.exit(code),
  (error) => {
    process.stderr.write(`${error?.message ?? error}\n`);
    process.exit(1);
  },
);
