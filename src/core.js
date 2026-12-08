/**
 * 研究工作台存储层：项目边界、原子写入、内容哈希、审计台账。
 * 只用 node 内置模块，数据落在用户可访问的项目目录，不进入插件包。
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

export const SCHEMA_VERSION = 1;
export const PROJECT_ID_RE = /^[a-z0-9][a-z0-9._-]{1,63}$/;

export function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function nowIso() {
  return new Date().toISOString();
}

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function readJson(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw new Error(`无法读取 ${file}: ${error.message}`);
  }
}

export function writeJson(file, value) {
  ensureDir(path.dirname(file));
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  fs.renameSync(tmp, file);
  return file;
}

export function writeText(file, text) {
  ensureDir(path.dirname(file));
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
  return file;
}

export function defaultRoot() {
  return path.join(os.homedir(), 'DSH-Workbenches', 'social-science-workbench');
}

export function resolveRoot(config) {
  const configured = typeof config?.dataRoot === 'string' ? config.dataRoot.trim() : '';
  return configured ? path.resolve(configured) : defaultRoot();
}

export function assertProjectId(projectId) {
  if (typeof projectId !== 'string' || !PROJECT_ID_RE.test(projectId)) {
    throw new Error('project_id 必须匹配 ^[a-z0-9][a-z0-9._-]{1,63}$，避免路径穿越');
  }
  return projectId;
}

export function slug(value, fallback = 'item') {
  const text = String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return text.slice(0, 48) || fallback;
}

export class Workbench {
  constructor(root) {
    this.root = ensureDir(path.resolve(root));
    ensureDir(path.join(this.root, 'projects'));
  }

  projectDir(projectId) {
    return path.join(this.root, 'projects', assertProjectId(projectId));
  }

  file(projectId, ...parts) {
    return path.join(this.projectDir(projectId), ...parts);
  }

  listProjects() {
    const dir = path.join(this.root, 'projects');
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory() || !PROJECT_ID_RE.test(entry.name)) continue;
      const meta = readJson(path.join(dir, entry.name, 'project.json'));
      if (meta) out.push(meta);
    }
    return out.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  }

  createProject({ projectId, title, settings = {} }) {
    const id = assertProjectId(projectId || slug(title, 'project'));
    const dir = this.projectDir(id);
    if (fs.existsSync(path.join(dir, 'project.json'))) {
      throw new Error(`项目已存在: ${id}`);
    }
    const meta = {
      schema_version: SCHEMA_VERSION,
      project_id: id,
      title: String(title || id),
      revision: 1,
      created_at: nowIso(),
      updated_at: nowIso(),
      settings,
    };
    ensureDir(dir);
    for (const sub of ['sources/files', 'runs', 'artifacts', 'wiki', 'logs']) ensureDir(path.join(dir, sub));
    writeJson(path.join(dir, 'project.json'), meta);
    writeJson(path.join(dir, 'sources.json'), []);
    writeJson(path.join(dir, 'evidence.json'), []);
    writeJson(path.join(dir, 'theories.json'), []);
    writeJson(path.join(dir, 'codebook.json'), { codebook_id: `cb-${id}`, revision: 1, codes: [] });
    writeJson(path.join(dir, 'codings.json'), { revision: 1, codings: [] });
    return meta;
  }

  project(projectId) {
    const meta = readJson(this.file(projectId, 'project.json'));
    if (!meta) throw new Error(`找不到项目: ${projectId}`);
    return meta;
  }

  touch(projectId, patch = {}) {
    const meta = this.project(projectId);
    const next = { ...meta, ...patch, revision: Number(meta.revision || 0) + 1, updated_at: nowIso() };
    writeJson(this.file(projectId, 'project.json'), next);
    return next;
  }

  sources(projectId) {
    return readJson(this.file(projectId, 'sources.json'), []);
  }

  evidence(projectId) {
    return readJson(this.file(projectId, 'evidence.json'), []);
  }

  theories(projectId) {
    return readJson(this.file(projectId, 'theories.json'), []);
  }

  codebook(projectId) {
    return readJson(this.file(projectId, 'codebook.json'), { codebook_id: '', revision: 1, codes: [] });
  }

  codings(projectId) {
    return readJson(this.file(projectId, 'codings.json'), { revision: 1, codings: [] });
  }

  addSource(projectId, { text, filename, origin, label, kind = 'document', license = 'unknown', synthetic = false }) {
    const content = String(text ?? '');
    if (!content.trim()) throw new Error('来源内容为空，拒绝写入');
    const hash = sha256(content);
    const existing = this.sources(projectId);
    const duplicate = existing.find((item) => item.file_hash === hash && item.origin === (origin ?? ''));
    if (duplicate) return { source: duplicate, duplicate: true };
    const ext = path.extname(String(filename || '')).toLowerCase() || '.txt';
    const sourceId = `src-${hash.slice(0, 10)}`;
    const relative = path.join('sources', 'files', `${sourceId}${ext}`);
    writeText(this.file(projectId, relative), content);
    const record = {
      source_id: sourceId,
      title: String(label || filename || sourceId),
      original_uri: String(origin || ''),
      file_hash: hash,
      version: 1,
      bytes: Buffer.byteLength(content, 'utf8'),
      parser: 'text/plain',
      origin: String(origin || ''),
      kind,
      license,
      synthetic: Boolean(synthetic),
      path: relative.replace(/\\/g, '/'),
      created_at: nowIso(),
    };
    writeJson(this.file(projectId, 'sources.json'), [...existing, record]);
    this.touch(projectId);
    return { source: record, duplicate: false };
  }

  addEvidence(projectId, { sourceId, locator, quote }) {
    const source = this.sources(projectId).find((item) => item.source_id === sourceId);
    if (!source) throw new Error(`来源不存在: ${sourceId}`);
    if (!String(locator || '').trim()) throw new Error('locator 不能为空：证据必须可回溯到来源位置');
    const evidenceId = `ev-${sha256(`${sourceId}|${locator}|${quote ?? ''}`).slice(0, 10)}`;
    const all = this.evidence(projectId);
    if (all.some((item) => item.evidence_id === evidenceId)) {
      return all.find((item) => item.evidence_id === evidenceId);
    }
    const record = {
      evidence_id: evidenceId,
      source_id: sourceId,
      locator: String(locator),
      quote_or_span: String(quote ?? ''),
      revision: 1,
      created_at: nowIso(),
    };
    writeJson(this.file(projectId, 'evidence.json'), [...all, record]);
    this.touch(projectId);
    return record;
  }

  logRun(projectId, run) {
    const id = run.run_id || `run-${Date.now().toString(36)}-${sha256(JSON.stringify(run)).slice(0, 6)}`;
    const record = { ...run, run_id: id, created_at: nowIso() };
    writeJson(this.file(projectId, 'runs', `${id}.json`), record);
    return record;
  }

  listRuns(projectId) {
    const dir = this.file(projectId, 'runs');
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir)
      .filter((name) => name.endsWith('.json'))
      .map((name) => readJson(path.join(dir, name)))
      .filter(Boolean)
      .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  }

  reset(projectId) {
    const dir = this.projectDir(projectId);
    if (!fs.existsSync(dir)) throw new Error(`找不到项目: ${projectId}`);
    fs.rmSync(dir, { recursive: true, force: true });
    return { removed: dir };
  }
}

export function envInfo() {
  return {
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    recorded_at: nowIso(),
  };
}
