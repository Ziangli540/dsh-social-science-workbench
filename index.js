/**
 * 哲学社会科学研究工作台 · DSH 宿主插件
 * 五个空间共用一个项目边界：知识库、理论、质性、定量、仿真。
 * 所有工具返回真实计算结果与可追溯记录；没有安装的外部引擎不伪装可用。
 */
import fs from 'node:fs';
import path from 'node:path';
import { Workbench, resolveRoot, assertProjectId, sha256, nowIso, envInfo, writeJson, readJson, writeText, slug } from './src/core.js';
import { segmentText, autoCode, codingStats, agreement } from './src/coding.js';
import { compileWiki, searchWiki, auditWiki, readPage } from './src/wiki.js';
import { addTheory, addProposition, compareTheories, compareMarkdown } from './src/theory.js';
import { schelling, parameterSweep } from './src/abm.js';
import { parseCsv, profileDataset, buildDesignMatrix, designCheck } from './src/dataset.js';
import { ols, logit, describe } from './src/stats.js';

export const inject = ['tools'];

const json = (value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }];

function output(schemaHint) {
  return {
    schema: { type: 'object', additionalProperties: true, properties: {} },
    render: (_args, value) => json({ ...value, _schema: schemaHint }),
  };
}

function wb(config) {
  return new Workbench(resolveRoot(config));
}

function requireProject(store, projectId) {
  assertProjectId(projectId);
  return store.project(projectId);
}

function readCsvInput(args, projectDir) {
  if (typeof args.csv === 'string' && args.csv.trim()) return args.csv;
  if (typeof args.csv_path === 'string' && args.csv_path.trim()) {
    const file = path.resolve(args.csv_path);
    if (!fs.existsSync(file)) throw new Error(`数据文件不存在: ${file}`);
    const stat = fs.statSync(file);
    if (stat.size > 64 * 1024 * 1024) throw new Error('数据文件超过 64MB，请先抽样或分块');
    return fs.readFileSync(file, 'utf8');
  }
  if (Array.isArray(args.rows) && Array.isArray(args.columns)) {
    const header = args.columns.join(',');
    const body = args.rows.map((row) => row.join(',')).join('\n');
    return `${header}\n${body}`;
  }
  throw new Error('需要 csv 文本、csv_path 或 rows+columns');
}

export function apply(ctx, config = {}) {
  ctx.tools.register({
    name: 'ssw_project',
    description:
      '研究工作台的项目入口：创建、列出、读取或清除一个研究项目。项目目录是五个空间共享的边界，原始来源、证据、编码、运行与产物都落在项目内。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['create', 'list', 'get', 'reset'], description: '要执行的项目操作' },
        project_id: { type: 'string', description: '项目标识，小写字母数字与 ._- ，2–64 位' },
        title: { type: 'string', description: '项目标题，创建时使用' },
        confirm: { type: 'boolean', description: 'reset 必须为 true，删除项目目录不可恢复' },
      },
      required: ['action'],
    },
    output: output('project'),
    async execute(args) {
      const store = wb(config);
      if (args.action === 'list') return { projects: store.listProjects(), root: store.root };
      if (args.action === 'create') {
        const meta = store.createProject({ projectId: args.project_id, title: args.title });
        return { project: meta, root: store.root };
      }
      if (args.action === 'get') {
        const meta = requireProject(store, args.project_id);
        return {
          project: meta,
          sources: store.sources(args.project_id).length,
          evidence: store.evidence(args.project_id).length,
          theories: store.theories(args.project_id).length,
          runs: store.listRuns(args.project_id).length,
        };
      }
      if (args.action === 'reset') {
        if (args.confirm !== true) throw new Error('reset 需要 confirm=true：会删除整个项目目录');
        return store.reset(args.project_id);
      }
      throw new Error(`未知 action: ${args.action}`);
    },
  });

  ctx.tools.register({
    name: 'ssw_source',
    description:
      '导入或读取研究来源。导入时计算内容哈希、复制原文到项目目录并登记版本；同一内容重复导入返回已有记录，不产生重复来源。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['import', 'list', 'read'] },
        project_id: { type: 'string' },
        text: { type: 'string', description: '直接给出的来源正文' },
        file_path: { type: 'string', description: '本地文件绝对路径，读取其 UTF-8 文本' },
        filename: { type: 'string', description: '来源文件名，用于推断扩展名' },
        origin: { type: 'string', description: '来源地址或取得方式' },
        label: { type: 'string', description: '页面上显示的中文标题' },
        license: { type: 'string', description: '许可状态，默认 unknown' },
        synthetic: { type: 'boolean', description: '是否为合成测试材料' },
        source_id: { type: 'string', description: 'read 时指定来源' },
        max_chars: { type: 'number', description: 'read 返回的最大字符数，默认 4000' },
      },
      required: ['action', 'project_id'],
    },
    output: output('source'),
    async execute(args) {
      const store = wb(config);
      requireProject(store, args.project_id);
      if (args.action === 'list') return { sources: store.sources(args.project_id) };
      if (args.action === 'read') {
        const sources = store.sources(args.project_id);
        const source = sources.find((item) => item.source_id === args.source_id);
        if (!source) throw new Error(`来源不存在: ${args.source_id}`);
        const text = fs.readFileSync(store.file(args.project_id, source.path), 'utf8');
        const limit = Math.max(200, Math.min(Number(args.max_chars) || 4000, 100000));
        return {
          source_id: source.source_id,
          title: source.title,
          chars: text.length,
          truncated: text.length > limit,
          text: text.slice(0, limit),
        };
      }
      let text = args.text;
      if (!text && args.file_path) {
        const file = path.resolve(args.file_path);
        if (!fs.existsSync(file)) throw new Error(`文件不存在: ${file}`);
        const stat = fs.statSync(file);
        if (stat.size > 32 * 1024 * 1024) throw new Error('来源文件超过 32MB');
        text = fs.readFileSync(file, 'utf8');
      }
      if (!text) throw new Error('需要 text 或 file_path');
      const result = store.addSource(args.project_id, {
        text,
        filename: args.filename || (args.file_path ? path.basename(args.file_path) : undefined),
        origin: args.origin,
        label: args.label,
        license: args.license || 'unknown',
        synthetic: Boolean(args.synthetic),
      });
      return {
        source: result.source,
        duplicate: result.duplicate,
        note: result.source.synthetic ? '合成测试材料，不得作为真实调查证据' : '来源已登记，可据此添加证据',
      };
    },
  });

  ctx.tools.register({
    name: 'ssw_evidence',
    description:
      '登记或列出证据。证据必须带来源标识与定位字符串（页码、段落、字符区间），定位不可空，保证每条判断能回到原文位置。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['add', 'list'] },
        project_id: { type: 'string' },
        source_id: { type: 'string' },
        locator: { type: 'string', description: '例如 page:12 / para:3 / chars:120-260' },
        quote: { type: 'string', description: '原文摘录' },
      },
      required: ['action', 'project_id'],
    },
    output: output('evidence'),
    async execute(args) {
      const store = wb(config);
      requireProject(store, args.project_id);
      if (args.action === 'list') {
        const items = store.evidence(args.project_id);
        const sources = new Map(store.sources(args.project_id).map((s) => [s.source_id, s]));
        return {
          evidence: items.map((item) => ({
            ...item,
            source_title: sources.get(item.source_id)?.title ?? '（来源缺失）',
          })),
        };
      }
      const record = store.addEvidence(args.project_id, {
        sourceId: args.source_id,
        locator: args.locator,
        quote: args.quote,
      });
      return { evidence: record };
    },
  });

  ctx.tools.register({
    name: 'ssw_wiki',
    description:
      '知识库：把项目内的来源、证据与理论编译成 Markdown Wiki，并做引用审计与全文检索。页面上的引用可以回到 source_id 与字符位置，断链在审计中列出而不自动修补。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['compile', 'search', 'audit', 'page'] },
        project_id: { type: 'string' },
        query: { type: 'string', description: 'search 的检索词' },
        page: { type: 'string', description: 'page 的相对路径，例如 sources/src-xxx.md' },
        limit: { type: 'number' },
      },
      required: ['action', 'project_id'],
    },
    output: output('wiki'),
    async execute(args) {
      const store = wb(config);
      const project = requireProject(store, args.project_id);
      const projectDir = store.projectDir(args.project_id);
      const sources = store.sources(args.project_id);
      const evidence = store.evidence(args.project_id);
      const theories = store.theories(args.project_id);
      if (args.action === 'compile') {
        const segments = [];
        for (const source of sources) {
          const text = fs.readFileSync(store.file(args.project_id, source.path), 'utf8');
          for (const segment of segmentText(text)) {
            segments.push({ ...segment, source_id: source.source_id });
          }
        }
        const result = compileWiki({ projectDir, project, sources, evidence, theories, segments });
        store.logRun(args.project_id, {
          method_id: 'knowledge.wiki.compile',
          inputs_hash: sha256(JSON.stringify(sources.map((s) => s.file_hash))),
          params: {},
          seeds: null,
          env: envInfo(),
          status: 'succeeded',
          outputs: { files: result.files.length, issues: result.audit.issue_count },
        });
        return {
          wiki_dir: result.wiki_dir,
          files: result.files,
          pages: result.files.length,
          audit: { issue_count: result.audit.issue_count, issues: result.audit.issues.slice(0, 20) },
        };
      }
      if (args.action === 'search') return searchWiki(projectDir, args.query, Number(args.limit) || 20);
      if (args.action === 'audit') return auditWiki(projectDir, { sources, evidence, theories });
      if (args.action === 'page') return { page: args.page, content: readPage(projectDir, args.page) };
      throw new Error(`未知 action: ${args.action}`);
    },
  });

  ctx.tools.register({
    name: 'ssw_theory',
    description:
      '理论空间：登记理论、追加命题或生成理论比较矩阵。矩阵按维度对齐各理论主张，缺少主张或缺少证据的格子显式标出，不做补白与自动结论。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['add_theory', 'add_proposition', 'compare', 'list'] },
        project_id: { type: 'string' },
        theory_id: { type: 'string' },
        title: { type: 'string' },
        concepts: { type: 'array', items: { type: 'string' } },
        assumptions: { type: 'array', items: { type: 'string' } },
        claims: {
          type: 'array',
          description: '主张数组：statement、dimension、evidence_ids',
          items: {
            type: 'object',
            properties: {
              statement: { type: 'string' },
              dimension: { type: 'string' },
              evidence_ids: { type: 'array', items: { type: 'string' } },
            },
            required: ['statement'],
          },
        },
        proposition: {
          type: 'object',
          properties: {
            statement: { type: 'string' },
            mechanism: { type: 'string' },
            test_plan: { type: 'string' },
            status: { type: 'string' },
            evidence_ids: { type: 'array', items: { type: 'string' } },
          },
        },
        theory_ids: { type: 'array', items: { type: 'string' }, description: 'compare 时选择的两个以上理论' },
      },
      required: ['action', 'project_id'],
    },
    output: output('theory'),
    async execute(args) {
      const store = wb(config);
      requireProject(store, args.project_id);
      const theories = store.theories(args.project_id);
      if (args.action === 'list') return { theories };
      if (args.action === 'add_theory') {
        const next = addTheory(theories, {
          theory_id: args.theory_id,
          title: args.title,
          concepts: args.concepts,
          assumptions: args.assumptions,
          claims: args.claims,
        });
        writeJson(store.file(args.project_id, 'theories.json'), next);
        store.touch(args.project_id);
        return { theory: next.find((t) => t.title === args.title || t.theory_id === args.theory_id), total: next.length };
      }
      if (args.action === 'add_proposition') {
        if (!args.theory_id || !args.proposition) throw new Error('add_proposition 需要 theory_id 与 proposition');
        const next = addProposition(theories, args.theory_id, args.proposition);
        writeJson(store.file(args.project_id, 'theories.json'), next);
        store.touch(args.project_id);
        return { theory: next.find((t) => t.theory_id === args.theory_id) };
      }
      if (args.action === 'compare') {
        const matrix = compareTheories(theories, store.evidence(args.project_id), args.theory_ids);
        const markdown = compareMarkdown(matrix);
        const file = store.file(args.project_id, 'artifacts', `theory-compare-${Date.now()}.md`);
        writeText(file, `${markdown}\n`);
        store.logRun(args.project_id, {
          method_id: 'theory.compare.matrix',
          inputs_hash: sha256(JSON.stringify(matrix.theories.map((t) => t.theory_id))),
          params: { theory_ids: args.theory_ids ?? 'all' },
          env: envInfo(),
          status: 'succeeded',
          outputs: { dimensions: matrix.dimensions.length, gaps: matrix.gaps.length },
          artifact: file,
        });
        return { matrix, markdown, artifact: file };
      }
      throw new Error(`未知 action: ${args.action}`);
    },
  });

  ctx.tools.register({
    name: 'ssw_code',
    description:
      '质性空间：设定编码手册、对来源分段、按词表自动编码并统计覆盖率。自动编码结果是待人工审核的候选，reviewed=coding 可逐条接受或驳回。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['set_codebook', 'segment', 'auto_code', 'review', 'stats'] },
        project_id: { type: 'string' },
        source_id: { type: 'string' },
        codes: {
          type: 'array',
          description: '编码手册：code_id、label、definition、terms',
          items: {
            type: 'object',
            properties: {
              code_id: { type: 'string' },
              label: { type: 'string' },
              definition: { type: 'string' },
              terms: { type: 'array', items: { type: 'string' } },
            },
            required: ['code_id'],
          },
        },
        coding_id: { type: 'string' },
        status: { type: 'string', enum: ['accepted', 'rejected', 'auto'] },
        max_per_segment: { type: 'number' },
      },
      required: ['action', 'project_id'],
    },
    output: output('coding'),
    async execute(args) {
      const store = wb(config);
      requireProject(store, args.project_id);
      const projectDir = store.projectDir(args.project_id);

      if (args.action === 'set_codebook') {
        if (!Array.isArray(args.codes) || !args.codes.length) throw new Error('codes 不能为空');
        const current = store.codebook(args.project_id);
        const codes = args.codes.map((code) => ({
          code_id: String(code.code_id),
          label: String(code.label || code.code_id),
          definition: String(code.definition || ''),
          terms: Array.isArray(code.terms) ? code.terms.map(String) : [],
        }));
        const next = { codebook_id: current.codebook_id, revision: Number(current.revision || 0) + 1, codes };
        writeJson(store.file(args.project_id, 'codebook.json'), next);
        store.touch(args.project_id);
        return { codebook: next, note: '词表为空时自动编码不会给出任何编码' };
      }

      const segmentsFile = store.file(args.project_id, 'segments.json');
      let segments = readJson(segmentsFile, []);

      if (args.action === 'segment') {
        const sources = store.sources(args.project_id);
        const target = args.source_id ? sources.filter((s) => s.source_id === args.source_id) : sources;
        if (!target.length) throw new Error('没有可分段来源');
        segments = [];
        for (const source of target) {
          const text = fs.readFileSync(store.file(args.project_id, source.path), 'utf8');
          const prefix = source.source_id.replace(/^src-/, '').slice(0, 6);
          let index = 0;
          for (const segment of segmentText(text)) {
            index += 1;
            segments.push({
              ...segment,
              segment_id: `seg-${prefix}-${index}`,
              source_id: source.source_id,
            });
          }
        }
        writeJson(segmentsFile, segments);
        return { sources: target.map((s) => s.source_id), segments: segments.length, sample: segments.slice(0, 5) };
      }

      if (args.action === 'auto_code') {
        if (!segments.length) throw new Error('先执行 segment');
        const codebook = store.codebook(args.project_id);
        if (!codebook.codes.length) throw new Error('编码手册为空，先执行 set_codebook');
        const existing = store.codings(args.project_id);
        const kept = existing.codings.filter((c) => c.reviewer_status !== 'auto');
        const produced = autoCode(segments, codebook.codes, { maxPerSegment: Number(args.max_per_segment) || 3 });
        const next = {
          revision: Number(existing.revision || 0) + 1,
          codings: [...kept, ...produced],
          updated_at: nowIso(),
        };
        writeJson(store.file(args.project_id, 'codings.json'), next);
        store.logRun(args.project_id, {
          method_id: 'qualitative.auto_code',
          inputs_hash: sha256(JSON.stringify(codebook.codes)),
          params: { max_per_segment: Number(args.max_per_segment) || 3 },
          env: envInfo(),
          status: 'succeeded',
          outputs: { codings: produced.length, segments: segments.length },
        });
        return {
          codings: produced.length,
          reviewer_status: 'auto',
          preview: produced.slice(0, 8),
          note: '自动编码未经人工确认，不得作为研究结论',
        };
      }

      if (args.action === 'review') {
        if (!args.coding_id) throw new Error('review 需要 coding_id');
        const existing = store.codings(args.project_id);
        if (!existing.codings.some((c) => c.coding_id === args.coding_id)) {
          throw new Error(`编码不存在: ${args.coding_id}`);
        }
        const next = {
          ...existing,
          revision: Number(existing.revision || 0) + 1,
          codings: existing.codings.map((c) =>
            c.coding_id === args.coding_id
              ? { ...c, reviewer_status: args.status || 'accepted', reviewed_at: nowIso() }
              : c,
          ),
        };
        writeJson(store.file(args.project_id, 'codings.json'), next);
        return { coding: next.codings.find((c) => c.coding_id === args.coding_id) };
      }

      if (args.action === 'stats') {
        const codebook = store.codebook(args.project_id);
        const existing = store.codings(args.project_id);
        const accepted = existing.codings.filter((c) => c.reviewer_status === 'accepted');
        const auto = existing.codings.filter((c) => c.reviewer_status === 'auto');
        return {
          segments: segments.length,
          codebook_revision: codebook.revision,
          overall: codingStats(segments, existing.codings, codebook.codes),
          accepted_only: codingStats(segments, accepted, codebook.codes),
          auto_vs_accepted: agreement(auto, accepted),
          artifact_dir: path.relative(projectDir, projectDir) || '.',
        };
      }
      throw new Error(`未知 action: ${args.action}`);
    },
  });

  ctx.tools.register({
    name: 'ssw_quant',
    description:
      '定量空间：对 CSV 做诊断，或真实估计 OLS 与 Logit。系数、标准误、p 值、拟合指标与诊断都由本进程计算，并导出可复现脚本；样本不足或设计矩阵奇异时直接报错。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['profile', 'ols', 'logit', 'describe'] },
        project_id: { type: 'string' },
        csv: { type: 'string', description: 'CSV 文本，第一行为表头' },
        csv_path: { type: 'string', description: '本地 CSV 路径' },
        rows: { type: 'array', items: { type: 'array' } },
        columns: { type: 'array', items: { type: 'string' } },
        outcome: { type: 'string', description: '因变量列名' },
        predictors: { type: 'array', items: { type: 'string' }, description: '自变量列名' },
        intercept: { type: 'boolean', description: '是否包含截距，默认 true' },
        dataset_label: { type: 'string' },
      },
      required: ['action', 'project_id'],
    },
    output: output('quant'),
    async execute(args) {
      const store = wb(config);
      requireProject(store, args.project_id);
      const projectDir = store.projectDir(args.project_id);
      const csvText = readCsvInput(args, projectDir);
      const data = parseCsv(csvText);
      const dataHash = sha256(csvText);

      if (args.action === 'profile' || args.action === 'describe') {
        return {
          dataset: { columns: data.columns, rows: data.rows.length, hash: dataHash },
          profile: profileDataset(data),
        };
      }

      if (!args.outcome || !Array.isArray(args.predictors) || !args.predictors.length) {
        throw new Error('需要 outcome 与 predictors');
      }
      const design = buildDesignMatrix({
        rows: data.rows,
        outcome: args.outcome,
        predictors: args.predictors,
        intercept: args.intercept !== false,
      });
      const checks = designCheck({ X: design.X, names: design.names });
      const blocking = checks.filter((c) => c.issue === 'constant_column' || c.issue === 'near_perfect_collinearity');
      if (blocking.length) {
        return { status: 'blocked', checks, design: { n_used: design.n_used, n_dropped: design.n_dropped } };
      }
      const model =
        args.action === 'ols'
          ? ols({ y: design.y, X: design.X, names: design.names })
          : logit({ y: design.y, X: design.X, names: design.names });

      const scriptPath = store.file(projectDir === undefined ? args.project_id : args.project_id, 'artifacts', `${args.action}-${dataHash.slice(0, 8)}.py`);
      const script = [
        '"""由哲学社会科学研究工作台导出，可复现的估计脚本。"""',
        'import pandas as pd',
        'import statsmodels.api as sm',
        '',
        `df = pd.read_csv(r"${args.csv_path || 'DATASET.csv'}")`,
        `df = df.dropna(subset=[${[args.outcome, ...args.predictors].map((c) => JSON.stringify(c)).join(', ')}])`,
        `X = sm.add_constant(df[${JSON.stringify(args.predictors)}])` ,
        `y = df[${JSON.stringify(args.outcome)}]`,
        args.action === 'ols'
          ? 'model = sm.OLS(y, X).fit()'
          : 'model = sm.Logit(y, X).fit(disp=0)',
        'print(model.summary())',
        '',
      ].join('\n');
      writeText(scriptPath, script);

      const run = store.logRun(args.project_id, {
        method_id: `quantitative.${args.action}`,
        inputs_hash: dataHash,
        params: { outcome: args.outcome, predictors: args.predictors, intercept: args.intercept !== false },
        env: envInfo(),
        status: 'succeeded',
        outputs: { n: design.n_used, dropped: design.n_dropped },
        artifact: scriptPath,
      });

      return {
        status: 'succeeded',
        model: args.action,
        result: model,
        design: { n_used: design.n_used, n_dropped: design.n_dropped, dropped_sample: design.dropped.slice(0, 5) },
        checks,
        dataset: { hash: dataHash, label: args.dataset_label || null },
        run,
        script: scriptPath,
        note: '系数与诊断来自本地实算；因果解释须另做识别条件审查',
      };
    },
  });

  ctx.tools.register({
    name: 'ssw_sim',
    description:
      '仿真空间：运行 Schelling 分离模型或参数扫描，固定随机种子，返回时间序列、状态快照与可复现参数。输出显式标注为合成仿真数据。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['schelling', 'sweep'] },
        project_id: { type: 'string' },
        grid: { type: 'number' },
        density: { type: 'number' },
        tolerance: { type: 'number' },
        seed: { type: 'number' },
        steps: { type: 'number' },
        snapshot_every: { type: 'number' },
        tolerances: { type: 'array', items: { type: 'number' } },
        densities: { type: 'array', items: { type: 'number' } },
      },
      required: ['action', 'project_id'],
    },
    output: output('simulation'),
    async execute(args) {
      const store = wb(config);
      requireProject(store, args.project_id);
      if (args.action === 'schelling') {
        const result = schelling({
          grid: Number(args.grid) || 40,
          density: Number(args.density) || 0.7,
          tolerance: args.tolerance === undefined ? 0.35 : Number(args.tolerance),
          seed: args.seed === undefined ? 42 : Number(args.seed),
          steps: Number(args.steps) || 20,
          snapshotEvery: Number(args.snapshot_every) || 5,
        });
        const file = store.file(args.project_id, 'artifacts', `schelling-${result.params.seed}-${Date.now()}.json`);
        writeJson(file, result);
        store.logRun(args.project_id, {
          method_id: 'simulation.schelling',
          inputs_hash: sha256(JSON.stringify(result.params)),
          params: result.params,
          seed: result.params.seed,
          env: envInfo(),
          status: 'succeeded',
          outputs: result.summary,
          artifact: file,
        });
        return { ...result, artifact: file };
      }
      if (args.action === 'sweep') {
        if (!Array.isArray(args.tolerances) || !Array.isArray(args.densities)) {
          throw new Error('sweep 需要 tolerances 与 densities 数组');
        }
        const result = parameterSweep({
          tolerances: args.tolerances.map(Number),
          densities: args.densities.map(Number),
          seed: args.seed === undefined ? 7 : Number(args.seed),
          grid: Number(args.grid) || 30,
          steps: Number(args.steps) || 25,
        });
        const file = store.file(args.project_id, 'artifacts', `sweep-${Date.now()}.json`);
        writeJson(file, result);
        store.logRun(args.project_id, {
          method_id: 'simulation.sensitivity.sweep',
          inputs_hash: sha256(JSON.stringify(result.design)),
          params: result.design,
          seed: result.design.seed,
          env: envInfo(),
          status: 'succeeded',
          outputs: { cells: result.rows.length },
          artifact: file,
        });
        return { ...result, artifact: file };
      }
      throw new Error(`未知 action: ${args.action}`);
    },
  });

  ctx.tools.register({
    name: 'ssw_run',
    description: '读取项目的运行台账：方法、输入哈希、参数、随机种子、环境、状态、产物路径与失败原因。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['list', 'get'] },
        project_id: { type: 'string' },
        run_id: { type: 'string' },
      },
      required: ['action', 'project_id'],
    },
    output: output('run'),
    async execute(args) {
      const store = wb(config);
      requireProject(store, args.project_id);
      const runs = store.listRuns(args.project_id);
      if (args.action === 'list') {
        return {
          runs: runs.map((run) => ({
            run_id: run.run_id,
            method_id: run.method_id,
            status: run.status,
            created_at: run.created_at,
            inputs_hash: run.inputs_hash,
          })),
          total: runs.length,
        };
      }
      const run = runs.find((item) => item.run_id === args.run_id);
      if (!run) throw new Error(`运行记录不存在: ${args.run_id}`);
      return { run };
    },
  });

  ctx.tools.register({
    name: 'ssw_export',
    description:
      '导出项目快照：把项目元数据、来源清单、证据、编码统计、理论矩阵与运行台账汇总成一份 Markdown 报告与一份 JSON 清单，写入 artifacts 目录。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        project_id: { type: 'string' },
        include_wiki: { type: 'boolean', description: '是否把 Wiki 审计结论写入报告' },
      },
      required: ['project_id'],
    },
    output: output('export'),
    async execute(args) {
      const store = wb(config);
      const project = requireProject(store, args.project_id);
      const projectDir = store.projectDir(args.project_id);
      const sources = store.sources(args.project_id);
      const evidence = store.evidence(args.project_id);
      const theories = store.theories(args.project_id);
      const runs = store.listRuns(args.project_id);
      const codebook = store.codebook(args.project_id);
      const codings = store.codings(args.project_id);
      const audit = args.include_wiki === false ? null : auditWiki(projectDir, { sources, evidence, theories });

      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const reportPath = path.join(projectDir, 'artifacts', `report-${stamp}.md`);
      const manifestPath = path.join(projectDir, 'artifacts', `manifest-${stamp}.json`);
      const report = [
        `# ${project.title}`,
        '',
        `- 项目：${project.project_id}`,
        `- 版本：${project.revision}`,
        `- 导出时间：${nowIso()}`,
        `- 来源：${sources.length}　证据：${evidence.length}　理论：${theories.length}　运行：${runs.length}`,
        '',
        '## 来源清单',
        '',
        ...sources.map(
          (s) =>
            `- ${s.title}｜哈希 ${s.file_hash.slice(0, 16)}｜许可 ${s.license}｜${s.synthetic ? '合成材料' : '真实材料'}`,
        ),
        '',
        '## 编码手册',
        '',
        ...(codebook.codes.length
          ? codebook.codes.map((c) => `- ${c.code_id}｜${c.label}｜词表 ${c.terms.join('、') || '（空）'}`)
          : ['（未建立）']),
        '',
        '## 运行台账',
        '',
        ...(runs.length
          ? runs.map(
              (r) =>
                `- ${r.run_id}｜${r.method_id}｜${r.status}｜输入哈希 ${String(r.inputs_hash).slice(0, 12)}｜产物 ${r.artifact || '—'}`,
            )
          : ['（暂无运行）']),
        '',
        '## 编码统计',
        '',
        `- 记录条数：${codings.codings.length}`,
        '',
        audit
          ? ['## Wiki 审计', '', `- 页面：${audit.pages}　问题：${audit.issue_count}`, ...audit.issues.slice(0, 20).map((i) => `- ${i.kind}：${i.page || i.target || ''}`)].join('\n')
          : '## Wiki 审计\n\n（本次未包含）',
        '',
      ].join('\n');
      writeText(reportPath, report);
      const manifest = {
        schema_version: 1,
        project,
        sources,
        evidence,
        theories,
        codebook,
        codings_count: codings.codings.length,
        runs,
        wiki_audit: audit,
        exported_at: nowIso(),
      };
      writeJson(manifestPath, manifest);
      return {
        report: reportPath,
        manifest: manifestPath,
        counts: { sources: sources.length, evidence: evidence.length, theories: theories.length, runs: runs.length },
      };
    },
  });

  ctx.tools.register({
    name: 'ssw_status',
    description:
      '报告工作台的环境与能力状态：数据根目录、已登记项目数、可用计算能力与依赖情况。不存在的计算引擎会如实列为未安装。',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    output: output('status'),
    async execute() {
      const store = wb(config);
      const projects = store.listProjects();
      return {
        root: store.root,
        projects: projects.length,
        engine: envInfo(),
        capabilities: {
          wiki_compile: 'available（内置确定性编译）',
          theory_compare: 'available（内置矩阵与缺口分析）',
          qualitative_coding: 'available（词表驱动，待人工审核）',
          ols_logit: 'available（内置最小二乘与 IRLS）',
          abm_schelling: 'available（内置，固定种子）',
          r_environment: 'not_installed（外部 R 引擎未接入）',
          mesa_python: 'not_installed（外部 Python 仿真引擎未接入）',
          docling_parser: 'not_installed（复杂 PDF 解析未接入，仅 UTF-8 文本）',
        },
        limits: [
          '不支持 PDF/DOCX 二进制解析，需先转为文本再导入',
          '自动编码为词表匹配，未做语义模型编码',
          '面板与 IV 等计量方法未内置，需要外部 Python/R 引擎',
        ],
      };
    },
  });

  // ── 设置页面板的数据接口 ────────────────────────────────────────────
  // webServer 是可选能力：没有它的宿主里插件照常提供工具，只是面板取不到数据。
  ctx.inject(['webServer'], (child) => {
    child.effect(() => {
      const openStore = () => new Workbench(resolveRoot(config));
      const send = (res, code, payload) => {
        const body = JSON.stringify(payload);
        res.writeHead(code, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Length': Buffer.byteLength(body),
          'Cache-Control': 'no-store',
        });
        res.end(body);
      };
      const paramsOf = (req) => new URL(req.url || '/', 'http://localhost').searchParams;
      const route = (fn) => (req, res) => {
        try {
          fn(req, res);
        } catch (error) {
          send(res, 400, { error: String(error?.message ?? error) });
        }
      };
      const disposers = [];

      disposers.push(
        child.webServer.register({
          kind: 'exact',
          path: '/ssw/api/projects',
          handler: route((req, res) => {
            const store = openStore();
            const projects = store.listProjects().map((meta) => ({
              project_id: meta.project_id,
              title: meta.title,
              revision: meta.revision,
              updated_at: meta.updated_at,
              counts: {
                sources: store.sources(meta.project_id).length,
                evidence: store.evidence(meta.project_id).length,
                theories: store.theories(meta.project_id).length,
                runs: store.listRuns(meta.project_id).length,
              },
            }));
            send(res, 200, { root: store.root, projects });
          }),
        }),
      );

      disposers.push(
        child.webServer.register({
          kind: 'exact',
          path: '/ssw/api/project',
          handler: route((req, res) => {
            const projectId = paramsOf(req).get('project_id') || '';
            assertProjectId(projectId);
            const store = openStore();
            const projectDir = store.projectDir(projectId);
            const codings = store.codings(projectId);
            send(res, 200, {
              project: store.project(projectId),
              sources: store.sources(projectId),
              evidence: store.evidence(projectId),
              theories: store.theories(projectId),
              codebook: store.codebook(projectId),
              segments: readJson(path.join(projectDir, 'segments.json'), []),
              codings: codings.codings ?? [],
              codings_revision: codings.revision ?? 1,
              runs: store.listRuns(projectId).slice(-30).reverse(),
            });
          }),
        }),
      );

      disposers.push(
        child.webServer.register({
          kind: 'exact',
          path: '/ssw/api/source',
          handler: route((req, res) => {
            const query = paramsOf(req);
            const projectId = query.get('project_id') || '';
            const sourceId = query.get('source_id') || '';
            assertProjectId(projectId);
            const store = openStore();
            const source = store.sources(projectId).find((item) => item.source_id === sourceId);
            if (!source) throw new Error(`来源不存在: ${sourceId}`);
            const text = fs.readFileSync(store.file(projectId, source.path), 'utf8');
            send(res, 200, {
              source,
              text: text.slice(0, 40000),
              truncated: text.length > 40000,
              chars: text.length,
            });
          }),
        }),
      );

      return () => {
        for (const dispose of disposers) {
          try {
            dispose();
          } catch {
            /* 已注销 */
          }
        }
      };
    });
  });
}
