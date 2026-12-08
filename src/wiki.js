/**
 * LLM Wiki 编译与审计：由结构化来源、证据与理论记录生成 Markdown 页面。
 * 编译是确定性投影，页面上的每个引用都能回到 source_id 与字符位置。
 */
import fs from 'node:fs';
import path from 'node:path';
import { sha256, writeText, ensureDir, writeJson, readJson } from './core.js';

const CITE_RE = /\[\[cite:(src-[a-z0-9]+)(?:#([^\]]+))?\]\]/g;
const EV_RE = /\[\[ev:([a-z0-9-]+)\]\]/g;

export function evidenceRef(evidenceId) {
  return `[[ev:${evidenceId}]]`;
}

export function sourceRef(sourceId, locator) {
  return locator ? `[[cite:${sourceId}#${locator}]]` : `[[cite:${sourceId}]]`;
}

function frontMatter(entries) {
  const lines = Object.entries(entries)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${key}: ${value}`);
  return `---\n${lines.join('\n')}\n---\n`;
}

export function compileWiki({ projectDir, project, sources, evidence, theories, segments = [] }) {
  const wikiDir = path.join(projectDir, 'wiki');
  ensureDir(wikiDir);
  ensureDir(path.join(wikiDir, 'sources'));
  ensureDir(path.join(wikiDir, 'evidence'));
  ensureDir(path.join(wikiDir, 'theory'));

  const written = [];
  const indexLines = [
    `# ${project.title}`,
    '',
    `项目：${project.project_id}　版本：${project.revision}　编译时间：${new Date().toISOString()}`,
    '',
    '## 来源',
    '',
  ];

  for (const source of sources) {
    const file = path.join(wikiDir, 'sources', `${source.source_id}.md`);
    const segmentLines = segments
      .filter((seg) => seg.source_id === source.source_id)
      .map((seg) => `- ${seg.text}（${sourceRef(source.source_id, `chars:${seg.start}-${seg.end}`)}）`);
    const body = [
      frontMatter({
        source_id: source.source_id,
        file_hash: source.file_hash,
        license: source.license,
        synthetic: source.synthetic ? 'true' : 'false',
        origin: source.original_uri,
      }),
      `# ${source.title}`,
      '',
      `- 来源标识：${source.origin || '未记录'}`,
      `- 内容哈希：${source.file_hash}`,
      `- 解析器：${source.parser}，字节数：${source.bytes}`,
      `- 许可状态：${source.license}`,
      source.synthetic ? '- 数据类型：合成测试材料，不作为真实调查证据' : '- 数据类型：真实材料（以来源标识为准）',
      '',
      '## 分段',
      '',
      segmentLines.length ? segmentLines.join('\n') : '（尚未分段）',
      '',
    ].join('\n');
    writeText(file, body);
    written.push(path.relative(projectDir, file));
    indexLines.push(`- ${source.title}（${sourceRef(source.source_id)}）`);
  }

  indexLines.push('', '## 证据', '');
  for (const item of evidence) {
    const file = path.join(wikiDir, 'evidence', `${item.evidence_id}.md`);
    writeText(
      file,
      [
        frontMatter({ evidence_id: item.evidence_id, source_id: item.source_id }),
        `# 证据 ${item.evidence_id}`,
        '',
        `- 来源：${sourceRef(item.source_id)}`,
        `- 定位：${item.locator}`,
        `- 摘录：${item.quote_or_span || '（未记录摘录）'}`,
        '',
      ].join('\n'),
    );
    written.push(path.relative(projectDir, file));
    indexLines.push(`- ${item.evidence_id}：${item.locator}（${sourceRef(item.source_id)}）`);
  }

  indexLines.push('', '## 理论', '');
  for (const theory of theories) {
    const file = path.join(wikiDir, 'theory', `${theory.theory_id}.md`);
    const claimLines = (theory.claims || []).map((claim) => {
      const refs = (claim.evidence_ids || []).map((id) => evidenceRef(id)).join(' ');
      return `- ${claim.statement}${refs ? ` ${refs}` : '（尚无证据）'}`;
    });
    writeText(
      file,
      [
        frontMatter({ theory_id: theory.theory_id }),
        `# ${theory.title}`,
        '',
        `## 概念`,
        '',
        (theory.concepts || []).map((c) => `- ${c}`).join('\n') || '（未记录）',
        '',
        '## 前提',
        '',
        (theory.assumptions || []).map((c) => `- ${c}`).join('\n') || '（未记录）',
        '',
        '## 主张',
        '',
        claimLines.join('\n') || '（未记录）',
        '',
        '## 命题',
        '',
        (theory.propositions || [])
          .map((p) => `- ${p.proposition_id}（${p.status}）：${p.statement}`)
          .join('\n') || '（未记录）',
        '',
      ].join('\n'),
    );
    written.push(path.relative(projectDir, file));
    indexLines.push(`- ${theory.title}（${theory.theory_id}）`);
  }

  writeText(path.join(wikiDir, 'index.md'), `${indexLines.join('\n')}\n`);
  written.push('wiki/index.md');

  const audit = auditWiki(projectDir, { sources, evidence, theories });
  writeJson(path.join(projectDir, 'wiki', 'audit.json'), audit);
  return { wiki_dir: wikiDir, files: written, audit, checksum: sha256(written.join('|')) };
}

export function auditWiki(projectDir, { sources, evidence, theories }) {
  const wikiDir = path.join(projectDir, 'wiki');
  const issues = [];
  const knownSources = new Set(sources.map((s) => s.source_id));
  const knownEvidence = new Set(evidence.map((e) => e.evidence_id));

  const walk = (dir) => {
    if (!fs.existsSync(dir)) return [];
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walk(full));
      else if (entry.name.endsWith('.md')) out.push(full);
    }
    return out;
  };

  for (const file of walk(wikiDir)) {
    const text = fs.readFileSync(file, 'utf8');
    const rel = path.relative(wikiDir, file).replace(/\\/g, '/');
    let match;
    CITE_RE.lastIndex = 0;
    while ((match = CITE_RE.exec(text)) !== null) {
      if (!knownSources.has(match[1])) {
        issues.push({ kind: 'broken_source_ref', page: rel, target: match[1], action: '补齐来源或删除引用' });
      }
    }
    EV_RE.lastIndex = 0;
    while ((match = EV_RE.exec(text)) !== null) {
      if (!knownEvidence.has(match[1])) {
        issues.push({ kind: 'broken_evidence_ref', page: rel, target: match[1], action: '补齐证据或删除引用' });
      }
    }
    if (!/^---\n/.test(text) && rel !== 'index.md') {
      issues.push({ kind: 'missing_front_matter', page: rel, action: '补充元数据' });
    }
  }

  for (const item of evidence) {
    const file = path.join(wikiDir, 'evidence', `${item.evidence_id}.md`);
    if (!fs.existsSync(file)) issues.push({ kind: 'evidence_page_missing', target: item.evidence_id, action: '重新编译' });
  }
  for (const theory of theories) {
    for (const claim of theory.claims || []) {
      const ids = claim.evidence_ids || [];
      if (!ids.length) {
        issues.push({
          kind: 'claim_without_evidence',
          target: `${theory.theory_id}/${claim.claim_id}`,
          action: '标注为待核查，或补充证据',
        });
      }
      for (const id of ids) {
        if (!knownEvidence.has(id)) {
          issues.push({ kind: 'claim_unknown_evidence', target: `${theory.theory_id}/${claim.claim_id}`, reference: id });
        }
      }
    }
  }

  return {
    audited_at: new Date().toISOString(),
    pages: walk(wikiDir).length,
    issue_count: issues.length,
    issues,
  };
}

export function searchWiki(projectDir, query, limit = 20) {
  const wikiDir = path.join(projectDir, 'wiki');
  if (!fs.existsSync(wikiDir)) return { query, results: [], note: '尚未编译 Wiki' };
  const needle = String(query || '').trim().toLowerCase();
  if (!needle) return { query, results: [], note: '查询为空' };
  const results = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.md')) {
        const text = fs.readFileSync(full, 'utf8');
        const lines = text.split('\n');
        lines.forEach((line, index) => {
          if (line.toLowerCase().includes(needle)) {
            results.push({
              page: path.relative(wikiDir, full).replace(/\\/g, '/'),
              line: index + 1,
              text: line.trim().slice(0, 240),
            });
          }
        });
      }
    }
  };
  walk(wikiDir);
  return { query, total: results.length, results: results.slice(0, limit) };
}

export function readPage(projectDir, page) {
  const wikiDir = path.join(projectDir, 'wiki');
  const target = path.resolve(wikiDir, page);
  if (!target.startsWith(wikiDir)) throw new Error('页面路径越界');
  if (!fs.existsSync(target)) throw new Error(`页面不存在: ${page}`);
  return fs.readFileSync(target, 'utf8');
}
