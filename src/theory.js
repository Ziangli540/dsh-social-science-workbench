/**
 * 理论空间：理论登记、主张、比较矩阵与缺口分析。
 * 比较矩阵只排列已有主张与证据，缺证据的位置明确标出，不做补白。
 */
import { sha256 } from './core.js';

export function theoryId(title) {
  return `th-${sha256(String(title)).slice(0, 8)}`;
}

export function addTheory(theories, input) {
  const id = input.theory_id || theoryId(input.title);
  const existing = theories.find((item) => item.theory_id === id);
  const record = {
    theory_id: id,
    title: String(input.title || id),
    concepts: Array.isArray(input.concepts) ? input.concepts.map(String) : [],
    assumptions: Array.isArray(input.assumptions) ? input.assumptions.map(String) : [],
    claims: Array.isArray(input.claims)
      ? input.claims.map((claim) => ({
          claim_id: claim.claim_id || `cl-${sha256(`${id}|${claim.statement}`).slice(0, 8)}`,
          statement: String(claim.statement || ''),
          dimension: String(claim.dimension || '未分类'),
          evidence_ids: Array.isArray(claim.evidence_ids) ? claim.evidence_ids.map(String) : [],
        }))
      : [],
    propositions: Array.isArray(input.propositions) ? input.propositions : [],
    created_at: new Date().toISOString(),
  };
  if (existing) {
    return theories.map((item) => (item.theory_id === id ? { ...record, created_at: item.created_at } : item));
  }
  return [...theories, record];
}

export function addProposition(theories, theoryIdValue, proposition) {
  return theories.map((theory) => {
    if (theory.theory_id !== theoryIdValue) return theory;
    const propositions = theory.propositions || [];
    return {
      ...theory,
      propositions: [
        ...propositions,
        {
          proposition_id: proposition.proposition_id || `pr-${sha256(`${theoryIdValue}|${proposition.statement}`).slice(0, 8)}`,
          statement: String(proposition.statement || ''),
          mechanism: String(proposition.mechanism || ''),
          test_plan: String(proposition.test_plan || ''),
          status: proposition.status || 'candidate',
          evidence_ids: Array.isArray(proposition.evidence_ids) ? proposition.evidence_ids : [],
        },
      ],
    };
  });
}

export function compareTheories(theories, evidence, theoryIds) {
  const selected = theoryIds?.length
    ? theories.filter((item) => theoryIds.includes(item.theory_id))
    : theories;
  if (selected.length < 2) throw new Error('至少选择两个理论才能比较');
  const dimensions = new Set();
  for (const theory of selected) for (const claim of theory.claims || []) dimensions.add(claim.dimension);
  const evidenceIndex = new Map(evidence.map((item) => [item.evidence_id, item]));
  const rows = [...dimensions].map((dimension) => ({
    dimension,
    cells: selected.map((theory) => {
      const claims = (theory.claims || []).filter((claim) => claim.dimension === dimension);
      if (!claims.length) return { theory_id: theory.theory_id, status: 'missing_claim', statement: null, evidence: [] };
      const evidenceIds = claims.flatMap((claim) => claim.evidence_ids || []);
      return {
        theory_id: theory.theory_id,
        status: evidenceIds.length ? 'supported' : 'unsupported',
        statement: claims.map((claim) => claim.statement).join('；'),
        evidence: evidenceIds.map((id) => ({
          evidence_id: id,
          locator: evidenceIndex.get(id)?.locator ?? null,
          source_id: evidenceIndex.get(id)?.source_id ?? null,
          resolved: evidenceIndex.has(id),
        })),
      };
    }),
  }));

  const gaps = [];
  for (const row of rows) {
    for (const cell of row.cells) {
      if (cell.status === 'missing_claim') {
        gaps.push({ dimension: row.dimension, theory_id: cell.theory_id, kind: 'no_claim' });
      } else if (cell.status === 'unsupported') {
        gaps.push({ dimension: row.dimension, theory_id: cell.theory_id, kind: 'no_evidence' });
      }
      for (const item of cell.evidence || []) {
        if (!item.resolved) {
          gaps.push({ dimension: row.dimension, theory_id: cell.theory_id, kind: 'unresolved_evidence', reference: item.evidence_id });
        }
      }
    }
  }

  return {
    theories: selected.map((t) => ({ theory_id: t.theory_id, title: t.title })),
    dimensions: [...dimensions],
    rows,
    gaps,
    comparable: rows.length > 0,
  };
}

export function compareMarkdown(matrix) {
  const header = ['维度', ...matrix.theories.map((t) => t.title)];
  const lines = [`| ${header.join(' | ')} |`, `| ${header.map(() => '---').join(' | ')} |`];
  for (const row of matrix.rows) {
    const cells = row.cells.map((cell) => {
      if (cell.status === 'missing_claim') return '（无主张）';
      const suffix = cell.evidence.length ? `（证据 ${cell.evidence.length}）` : '（无证据）';
      return `${cell.statement}${suffix}`;
    });
    lines.push(`| ${[row.dimension, ...cells].join(' | ')} |`);
  }
  return lines.join('\n');
}
