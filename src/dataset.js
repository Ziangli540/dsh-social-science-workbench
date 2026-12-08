/**
 * 定量数据准备：CSV 解析、类型推断、缺失与异常诊断、变量映射校验。
 * 数据变换产生新版本，不覆盖原始来源文件。
 */
import { describe } from './stats.js';

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const source = String(text ?? '').replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (inQuotes) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\r') {
      /* 忽略 */
    } else {
      field += ch;
    }
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  const cleaned = rows.filter((entry) => entry.some((cell) => String(cell).trim() !== ''));
  if (cleaned.length < 2) throw new Error('CSV 至少需要表头与一行数据');
  const header = cleaned[0].map((name, index) => String(name).trim() || `V${index + 1}`);
  const body = cleaned.slice(1).map((entry, index) => {
    const record = { __row__: index + 1 };
    header.forEach((name, column) => {
      record[name] = entry[column] === undefined ? '' : entry[column];
    });
    return record;
  });
  return { columns: header, rows: body };
}

function toNumber(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text) return null;
  const num = Number(text);
  return Number.isFinite(num) ? num : null;
}

export function profileDataset({ columns, rows }) {
  return columns.map((column) => {
    const raw = rows.map((row) => row[column]);
    const numeric = raw.map(toNumber);
    const numericCount = numeric.filter((v) => v !== null).length;
    const isNumeric = numericCount >= Math.max(1, raw.length * 0.8);
    if (isNumeric) {
      const values = numeric.filter((v) => v !== null);
      const stats = describe(values);
      const q1 = stats.p25 ?? 0;
      const q3 = stats.p75 ?? 0;
      const iqr = q3 - q1;
      const lower = q1 - 1.5 * iqr;
      const upper = q3 + 1.5 * iqr;
      const outliers = rows
        .filter((row) => {
          const value = toNumber(row[column]);
          return value !== null && (value < lower || value > upper);
        })
        .map((row) => ({ row: row.__row__, value: toNumber(row[column]) }))
        .slice(0, 10);
      return {
        column,
        type: 'numeric',
        n: values.length,
        missing: raw.length - values.length,
        stats,
        outliers,
        range_check: { lower: Number(lower.toFixed(4)), upper: Number(upper.toFixed(4)) },
      };
    }
    const counts = new Map();
    for (const value of raw) {
      const key = String(value || '（空）');
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return {
      column,
      type: 'categorical',
      n: raw.length,
      missing: raw.filter((v) => String(v).trim() === '').length,
      levels: [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 20)
        .map(([value, count]) => ({ value, count })),
    };
  });
}

export function buildDesignMatrix({ rows, outcome, predictors, intercept = true }) {
  const names = intercept ? ['(intercept)', ...predictors] : [...predictors];
  const y = [];
  const X = [];
  const dropped = [];
  rows.forEach((row, index) => {
    const target = toNumber(row[outcome]);
    const values = predictors.map((name) => toNumber(row[name]));
    if (target === null || values.some((v) => v === null)) {
      dropped.push({ row: row.__row__ ?? index + 1, reason: 'outcome 或预测变量含缺失/非数值' });
      return;
    }
    y.push(target);
    X.push(intercept ? [1, ...values] : values);
  });
  if (!y.length) throw new Error('删除缺失后没有可用样本');
  return { y, X, names, dropped, n_used: y.length, n_dropped: dropped.length };
}

export function designCheck({ X, names }) {
  const p = X[0].length;
  const checks = [];
  const interceptIndex = names[0] === '(intercept)' ? 0 : -1;
  for (let j = 0; j < p; j += 1) {
    if (j === interceptIndex) continue;
    const column = X.map((row) => row[j]);
    const distinct = new Set(column.map((v) => Number(v.toFixed(12))));
    if (distinct.size === 1) {
      checks.push({ term: names[j], issue: 'constant_column', action: '删除该列或不设截距' });
    }
  }
  for (let a = 1; a < p; a += 1) {
    for (let b = a + 1; b < p; b += 1) {
      const xa = X.map((row) => row[a]);
      const xb = X.map((row) => row[b]);
      const ma = xa.reduce((s, v) => s + v, 0) / xa.length;
      const mb = xb.reduce((s, v) => s + v, 0) / xb.length;
      let num = 0;
      let da = 0;
      let db = 0;
      for (let i = 0; i < xa.length; i += 1) {
        num += (xa[i] - ma) * (xb[i] - mb);
        da += (xa[i] - ma) ** 2;
        db += (xb[i] - mb) ** 2;
      }
      const r = da && db ? num / Math.sqrt(da * db) : 0;
      if (Math.abs(r) > 0.999) {
        checks.push({ terms: [names[a], names[b]], issue: 'near_perfect_collinearity', r: Number(r.toFixed(6)) });
      }
    }
  }
  return checks;
}
