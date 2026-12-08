import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { apply } from '../index.js';
import { Workbench } from '../src/core.js';

function tmpRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'ssw-panel-'));
}

function mount(dataRoot) {
  const tools = new Map();
  const routes = new Map();
  const ctx = {
    tools: { register(tool) { tools.set(tool.name, tool); } },
    effect(run) { return run(); },
    on() {},
    inject(deps, fn) {
      if (!deps.includes('webServer')) return;
      fn({
        effect(run) { return run(); },
        webServer: {
          register(row) {
            routes.set(row.path, row.handler);
            return () => routes.delete(row.path);
          },
        },
      });
    },
  };
  apply(ctx, { dataRoot });
  return { tools, routes };
}

function call(handler, url) {
  let status = 0;
  let body = '';
  handler(
    { url },
    {
      writeHead(code) { status = code; },
      end(chunk) { body += chunk ?? ''; },
    },
  );
  return { status, json: JSON.parse(body || 'null') };
}

test('面板接口：项目列表读自真实项目目录', () => {
  const root = tmpRoot();
  const store = new Workbench(root);
  store.createProject({ projectId: 'demo', title: '示范研究' });
  store.addSource('demo', { text: '程序公正影响机构信任。', filename: 'a.txt', license: 'CC0' });

  const { routes } = mount(root);
  const list = call(routes.get('/ssw/api/projects'), '/ssw/api/projects');
  assert.equal(list.status, 200);
  assert.equal(list.json.root, path.resolve(root));
  assert.equal(list.json.projects.length, 1);
  assert.equal(list.json.projects[0].project_id, 'demo');
  assert.equal(list.json.projects[0].counts.sources, 1);

  const one = call(routes.get('/ssw/api/project'), '/ssw/api/project?project_id=demo');
  assert.equal(one.status, 200);
  assert.equal(one.json.project.title, '示范研究');
  assert.equal(one.json.sources.length, 1);
  assert.equal(one.json.codebook.codes.length, 0);
  assert.ok(Array.isArray(one.json.runs));
});

test('面板接口：来源原文可读，且拒绝越界项目标识', () => {
  const root = tmpRoot();
  const store = new Workbench(root);
  store.createProject({ projectId: 'demo', title: '示范研究' });
  const { source } = store.addSource('demo', { text: '第二段原文。', filename: 'b.txt' });

  const { routes } = mount(root);
  const ok = call(routes.get('/ssw/api/source'), `/ssw/api/source?project_id=demo&source_id=${source.source_id}`);
  assert.equal(ok.status, 200);
  assert.equal(ok.json.text, '第二段原文。');
  assert.equal(ok.json.chars, 6);

  const bad = call(routes.get('/ssw/api/project'), '/ssw/api/project?project_id=../evil');
  assert.equal(bad.status, 400);
  assert.match(bad.json.error, /project_id/);

  const missing = call(routes.get('/ssw/api/source'), '/ssw/api/source?project_id=demo&source_id=src-nope');
  assert.equal(missing.status, 400);
  assert.match(missing.json.error, /来源不存在/);
});

test('面板接口：缺 webServer 能力时插件仍注册工具', () => {
  const tools = new Map();
  apply({ tools: { register(tool) { tools.set(tool.name, tool); } }, effect(run) { return run(); }, on() {}, inject() {} }, {});
  assert.equal(tools.size, 11);
  assert.ok(tools.has('ssw_project'));
});
