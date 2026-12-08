/**
 * 质性编码：原文分段、词表驱动的自动编码（结果进入待人工审核）、比对与覆盖率统计。
 * 自动编码只做定位与候选标注，任何编码都可被人工改写；模型输出不等于已确认证据。
 */
import { sha256 } from './core.js';

const SENTENCE_END = /[。！？；!?;]/;
const HEADING = /^(#{1,6}\s|第[一二三四五六七八九十]+[章节]|[\d]+[.、]\s)/;

export function segmentText(text, { maxChars = 400 } = {}) {
  const source = String(text ?? '');
  const segments = [];
  let offset = 0;
  const lines = source.split(/(?<=\n)/);
  let buffer = '';
  let bufferStart = 0;

  const flush = () => {
    if (!buffer.trim()) {
      offset += buffer.length;
      buffer = '';
      return;
    }
    const start = bufferStart + (buffer.length - buffer.trimStart().length);
    const value = buffer.trim();
    segments.push({
      segment_id: `seg-${segments.length + 1}`,
      start,
      end: start + value.length,
      text: value,
      heading: HEADING.test(value),
    });
    offset += buffer.length;
    buffer = '';
  };

  for (const line of lines) {
    if (HEADING.test(line.trim()) && buffer.trim()) flush();
    if (!buffer) bufferStart = offset;
    buffer += line;
    if (/^\s*$/.test(line) || buffer.length >= maxChars) flush();
    else {
      const tail = buffer.slice(-1);
      if (SENTENCE_END.test(tail) && buffer.length > maxChars * 0.5) flush();
    }
  }
  flush();
  return segments;
}

export function sentenceSplit(text) {
  const out = [];
  let cursor = 0;
  const re = /[^。！？；!?;]+[。！？；!?;]?/g;
  let match;
  while ((match = re.exec(text)) !== null) {
    if (!match[0].trim()) continue;
    out.push({ start: cursor + match[0].indexOf(match[0].trim()), text: match[0].trim() });
    cursor = match.index + match[0].length;
  }
  return out;
}

export function autoCode(segments, codes, { minTermLength = 2, maxPerSegment = 4 } = {}) {
  const active = codes.filter((code) => Array.isArray(code.terms) && code.terms.length);
  const codings = [];
  for (const segment of segments) {
    const lower = segment.text.toLowerCase();
    const hits = [];
    for (const code of active) {
      const matched = [];
      for (const term of code.terms) {
        const needle = String(term).trim().toLowerCase();
        if (needle.length < minTermLength) continue;
        if (lower.includes(needle)) matched.push(term);
      }
      if (matched.length) hits.push({ code, matched, score: matched.length });
    }
    hits.sort((a, b) => b.score - a.score);
    for (const hit of hits.slice(0, maxPerSegment)) {
      codings.push({
        coding_id: `cod-${sha256(`${segment.segment_id}|${hit.code.code_id}`).slice(0, 10)}`,
        segment_id: segment.segment_id,
        code_id: hit.code.code_id,
        matched_terms: hit.matched,
        locator: `chars:${segment.start}-${segment.end}`,
        reviewer_status: 'auto',
        evidence_linked: false,
        created_at: new Date().toISOString(),
      });
    }
  }
  return codings;
}

export function codingStats(segments, codings, codes) {
  const byCode = new Map();
  for (const coding of codings) {
    byCode.set(coding.code_id, (byCode.get(coding.code_id) || 0) + 1);
  }
  const covered = new Set(codings.map((c) => c.segment_id));
  const statusCount = { auto: 0, accepted: 0, rejected: 0 };
  for (const coding of codings) {
    statusCount[coding.reviewer_status] = (statusCount[coding.reviewer_status] || 0) + 1;
  }
  return {
    segments: segments.length,
    segments_coded: covered.size,
    coverage: segments.length ? Number((covered.size / segments.length).toFixed(4)) : 0,
    codings: codings.length,
    reviewer_status: statusCount,
    code_distribution: codes
      .map((code) => ({ code_id: code.code_id, label: code.label, count: byCode.get(code.code_id) || 0 }))
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count),
    uncoded_segments: segments.filter((s) => !covered.has(s.segment_id)).map((s) => s.segment_id).slice(0, 20),
  };
}

export function agreement(a, b) {
  const mapA = new Map(a.map((c) => [`${c.segment_id}|${c.code_id}`, true]));
  const mapB = new Map(b.map((c) => [`${c.segment_id}|${c.code_id}`, true]));
  let both = 0;
  for (const key of mapA.keys()) if (mapB.has(key)) both += 1;
  const union = new Set([...mapA.keys(), ...mapB.keys()]).size;
  return { intersection: both, union, jaccard: union ? Number((both / union).toFixed(4)) : 0 };
}
