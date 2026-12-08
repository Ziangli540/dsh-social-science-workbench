import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Workbench } from '../src/core.js';
import { parseCsv, buildDesignMatrix, profileDataset } from '../src/dataset.js';
import { ols, logit, twoSidedTP, fUpperP } from '../src/stats.js';
import { segmentText, autoCode, codingStats } from '../src/coding.js';
import { compileWiki, auditWiki, searchWiki } from '../src/wiki.js';
import { addTheory, compareTheories } from '../src/theory.js';
import { schelling, parameterSweep } from '../src/abm.js';

function tmpRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'ssw-test-'));
}

test('项目、来源与证据可以重开并去重', () => {
  const store = new Workbench(tmpRoot());
  const meta = store.createProject({ projectId: 'demo', title: '示范研究' });
  assert.equal(meta.project_id, 'demo');
  const first = store.addSource('demo', { text: '访谈原文第一段。\n\n第二段。', filename: 'a.txt', origin: 'interview-1' });
  assert.equal(first.duplicate, false);
  const second = store.addSource('demo', { text: '访谈原文第一段。\n\n第二段。', filename: 'a.txt', origin: 'interview-1' });
  assert.equal(second.duplicate, true);
  assert.equal(store.listProjects().length, 1);
  const reopened = new Workbench(store.root);
  assert.equal(reopened.sources('demo').length, 1);
  const evidence = reopened.addEvidence('demo', {
    sourceId: first.source.source_id,
    locator: 'chars:0-9',
    quote: '访谈原文第一段。',
  });
  assert.match(evidence.evidence_id, /^ev-/);
  assert.throws(() => reopened.addEvidence('demo', { sourceId: first.source.source_id, locator: '' }));
  assert.throws(() => reopened.createProject({ projectId: '../evil', title: 'x' }));
});

test('Wiki 编译产生可检索页面并报告断链', () => {
  const store = new Workbench(tmpRoot());
  store.createProject({ projectId: 'wiki', title: '知识库' });
  const { source } = store.addSource('wiki', { text: '第一段关于制度。\n\n第二段关于信任。', filename: 's.txt' });
  const evidence = store.addEvidence('wiki', {
    sourceId: source.source_id,
    locator: 'chars:0-7',
    quote: '第一段关于制度。',
  });
  const segments = segmentText('第一段关于制度。\n\n第二段关于信任。').map((seg) => ({ ...seg, source_id: source.source_id }));
  const theories = addTheory([], {
    title: '制度信任论',
    claims: [{ statement: '制度绩效提升信任', dimension: '机制', evidence_ids: [evidence.evidence_id] }],
  });
  const result = compileWiki({
    projectDir: store.projectDir('wiki'),
    project: store.project('wiki'),
    sources: [source],
    evidence: [evidence],
    theories,
    segments,
  });
  assert.ok(result.files.length >= 3);
  assert.ok(fs.existsSync(path.join(store.projectDir('wiki'), 'wiki', 'index.md')));
  const audit = auditWiki(store.projectDir('wiki'), { sources: [source], evidence: [evidence], theories });
  assert.equal(audit.issues.filter((i) => i.kind === 'broken_source_ref').length, 0);
  const found = searchWiki(store.projectDir('wiki'), '制度');
  assert.ok(found.results.length >= 1);
  const index = fs.readFileSync(path.join(store.projectDir('wiki'), 'wiki', 'index.md'), 'utf8');
  assert.match(index, /\[\[cite:src-/);
});

test('理论比较矩阵标出无证据格', () => {
  const withA = addTheory([], {
    title: '甲理论',
    claims: [
      { statement: '甲主张一', dimension: '机制', evidence_ids: ['ev-x'] },
      { statement: '甲主张二', dimension: '边界', evidence_ids: [] },
    ],
  });
  const theories = addTheory(withA, {
    title: '乙理论',
    claims: [{ statement: '乙主张一', dimension: '机制', evidence_ids: [] }],
  });
  const matrix = compareTheories(theories, [], undefined);
  assert.equal(matrix.dimensions.length, 2);
  assert.ok(matrix.gaps.length >= 3);
  assert.ok(matrix.gaps.some((g) => g.kind === 'no_evidence'));
  assert.ok(matrix.gaps.some((g) => g.kind === 'unresolved_evidence'));
  const mechanism = matrix.rows.find((row) => row.dimension === '机制');
  assert.equal(mechanism.cells.length, 2);
  assert.equal(mechanism.cells[0].status, 'supported');
  assert.equal(mechanism.cells[1].status, 'unsupported');
});

test('分段与自动编码保留字符定位', () => {
  const text = '制度绩效提升信任。\n\n信任降低交易成本。\n\n与此无关的一段。';
  const segments = segmentText(text);
  assert.ok(segments.length >= 3);
  const codes = [
    { code_id: 'c1', label: '制度', terms: ['制度', '绩效'] },
    { code_id: 'c2', label: '信任', terms: ['信任'] },
  ];
  const codings = autoCode(segments, codes);
  assert.ok(codings.length >= 2);
  assert.ok(codings.every((c) => c.reviewer_status === 'auto'));
  const first = codings[0];
  const [start, end] = first.locator.replace('chars:', '').split('-').map(Number);
  assert.ok(text.slice(start, end).includes('制度') || text.slice(start, end).includes('信任'));
  const stats = codingStats(segments, codings, codes);
  assert.equal(stats.segments, segments.length);
  assert.ok(stats.coverage > 0 && stats.coverage <= 1);
});

test('OLS 在无噪声数据上精确复现系数与拟合', () => {
  const X = [[1, 1], [1, 2], [1, 3], [1, 4], [1, 5]];
  const y = [3, 5, 7, 9, 11];
  const result = ols({ y, X, names: ['(intercept)', 'x'] });
  assert.equal(result.coefficients[0].estimate, 1);
  assert.equal(result.coefficients[1].estimate, 2);
  assert.ok(result.fit.r2 > 0.999999);
  assert.ok(result.coefficients[1].p < 1e-6);
  assert.equal(result.n, 5);
});

test('OLS 拒绝奇异设计矩阵', () => {
  const X = [
    [1, 2, 4],
    [1, 2, 4],
    [1, 3, 6],
    [1, 4, 8],
  ];
  assert.throws(() => ols({ y: [1, 2, 3, 4], X, names: ['(intercept)', 'x', 'x2'] }));
});

test('Logit 收敛并给出比值比', () => {
  let seed = 12345;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const rows = [];
  for (let i = 0; i < 300; i += 1) {
    const x = ((i % 20) - 10) / 5;
    const p = 1 / (1 + Math.exp(-(1.2 * x + 0.3)));
    rows.push({ x, y: rnd() < p ? 1 : 0 });
  }
  const y = rows.map((r) => r.y);
  const X = rows.map((r) => [1, r.x]);
  const result = logit({ y, X, names: ['(intercept)', 'x'] });
  assert.equal(result.converged, true);
  assert.ok(result.coefficients[1].estimate > 0);
  assert.ok(result.fit.mcfadden_r2 > 0);
});

test('分布函数在已知分位点取值正确', () => {
  assert.ok(Math.abs(twoSidedTP(1.96, 1000) - 0.05) < 0.005);
  assert.ok(Math.abs(fUpperP(4.0, 1, 1000) - twoSidedTP(2.0, 1000)) < 0.01);
});

test('CSV 解析、缺失诊断与设计矩阵构建', () => {
  const csv = 'y,x1,x2\n1,2,3\n2,,4\n4,6,7\n5,8,9\n';
  const data = parseCsv(csv);
  assert.deepEqual(data.columns, ['y', 'x1', 'x2']);
  assert.equal(data.rows.length, 4);
  const profile = profileDataset(data);
  assert.equal(profile.find((p) => p.column === 'x1').missing, 1);
  const design = buildDesignMatrix({ rows: data.rows, outcome: 'y', predictors: ['x1', 'x2'] });
  assert.equal(design.n_used, 3);
  assert.equal(design.n_dropped, 1);
  assert.deepEqual(design.names, ['(intercept)', 'x1', 'x2']);
});

test('仿真固定种子可复现，参数扫描给出对照表', () => {
  const a = schelling({ grid: 20, density: 0.7, tolerance: 0.35, seed: 11, steps: 10, snapshotEvery: 5 });
  const b = schelling({ grid: 20, density: 0.7, tolerance: 0.35, seed: 11, steps: 10, snapshotEvery: 5 });
  assert.deepEqual(a.summary, b.summary);
  assert.ok(a.snapshots.length >= 2);
  assert.ok(a.summary.final_mean_same_group_share >= a.summary.initial_mean_same_group_share - 1e-9);
  const sweep = parameterSweep({ tolerances: [0.2, 0.5], densities: [0.6, 0.8], seed: 3, grid: 16, steps: 8 });
  assert.equal(sweep.rows.length, 4);
  assert.ok(sweep.highest_segregation.final_share >= sweep.lowest_segregation.final_share);
});
