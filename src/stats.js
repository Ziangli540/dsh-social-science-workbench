/**
 * 统计分布与最小二乘计算。全部在本进程真实计算，不返回预置结果。
 * 覆盖：正态/t/F 分布、描述统计、OLS（含 VIF、杠杆值、Cook 距离）、Logit（IRLS）。
 */

const LANCZOS = [
  676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
  12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];

export function lgamma(x) {
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
  const z = x - 1;
  let sum = 0.99999999999980993;
  for (let i = 0; i < LANCZOS.length; i += 1) sum += LANCZOS[i] / (z + i + 1);
  const t = z + LANCZOS.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(sum);
}

function betacf(a, b, x) {
  const maxIter = 300;
  const eps = 3e-14;
  const fpMin = 1e-300;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < fpMin) d = fpMin;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= maxIter; m += 1) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < eps) break;
  }
  return h;
}

export function incompleteBeta(a, b, x) {
  if (!(x > 0)) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) return (bt * betacf(a, b, x)) / a;
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

export function normalCdf(x) {
  return 0.5 * (1 + erf(x / Math.SQRT2));
}

export function erf(x) {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-ax * ax);
  return sign * y;
}

export function twoSidedTP(t, df) {
  if (!Number.isFinite(t)) return 0;
  const x = df / (df + t * t);
  return incompleteBeta(df / 2, 0.5, x);
}

export function fUpperP(f, d1, d2) {
  if (!(f > 0)) return 1;
  return incompleteBeta(d2 / 2, d1 / 2, d2 / (d2 + d1 * f));
}

export function mean(values) {
  if (!values.length) return NaN;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function variance(values, sample = true) {
  const n = values.length;
  if (n < 2) return 0;
  const m = mean(values);
  const ss = values.reduce((acc, v) => acc + (v - m) ** 2, 0);
  return ss / (sample ? n - 1 : n);
}

export function quantile(values, q) {
  if (!values.length) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] === undefined) return sorted[base];
  return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
}

export function describe(values) {
  const clean = values.filter((v) => Number.isFinite(v));
  const n = clean.length;
  const m = mean(clean);
  const sd = Math.sqrt(variance(clean, true));
  return {
    n,
    missing: values.length - n,
    mean: round(m),
    sd: round(sd),
    min: clean.length ? Math.min(...clean) : null,
    p25: round(quantile(clean, 0.25)),
    median: round(quantile(clean, 0.5)),
    p75: round(quantile(clean, 0.75)),
    max: clean.length ? Math.max(...clean) : null,
  };
}

export function round(value, digits = 6) {
  if (!Number.isFinite(value)) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/* ---------------- 线性代数 ---------------- */

export function transpose(a) {
  return a[0].map((_, j) => a.map((row) => row[j]));
}

export function matmul(a, b) {
  const out = [];
  for (let i = 0; i < a.length; i += 1) {
    out.push([]);
    for (let j = 0; j < b[0].length; j += 1) {
      let sum = 0;
      for (let k = 0; k < b.length; k += 1) sum += a[i][k] * b[k][j];
      out[i][j] = sum;
    }
  }
  return out;
}

export function matvec(a, v) {
  return a.map((row) => row.reduce((acc, cell, i) => acc + cell * v[i], 0));
}

/** Householder QR 最小二乘：返回系数与（X'X）^-1 对角/非对角，用于标准误。 */
export function leastSquares(X, y) {
  const n = X.length;
  const p = X[0].length;
  const R = X.map((row) => [...row]);
  const b = [...y];
  for (let k = 0; k < p; k += 1) {
    let norm = 0;
    for (let i = k; i < n; i += 1) norm += R[i][k] ** 2;
    norm = Math.sqrt(norm);
    if (norm < 1e-12) throw new Error('设计矩阵奇异：存在共线或全零列');
    const alpha = R[k][k] > 0 ? -norm : norm;
    const v = new Array(n).fill(0);
    v[k] = R[k][k] - alpha;
    for (let i = k + 1; i < n; i += 1) v[i] = R[i][k];
    let vnorm = 0;
    for (let i = k; i < n; i += 1) vnorm += v[i] ** 2;
    if (vnorm < 1e-24) continue;
    for (let j = k; j < p; j += 1) {
      let dot = 0;
      for (let i = k; i < n; i += 1) dot += v[i] * R[i][j];
      const factor = (2 * dot) / vnorm;
      for (let i = k; i < n; i += 1) R[i][j] -= factor * v[i];
    }
    let dot = 0;
    for (let i = k; i < n; i += 1) dot += v[i] * b[i];
    const factor = (2 * dot) / vnorm;
    for (let i = k; i < n; i += 1) b[i] -= factor * v[i];
  }
  const beta = new Array(p).fill(0);
  for (let i = p - 1; i >= 0; i -= 1) {
    let sum = b[i];
    for (let j = i + 1; j < p; j += 1) sum -= R[i][j] * beta[j];
    beta[i] = sum / R[i][i];
  }
  const fitted = matvec(X, beta);
  const residuals = y.map((v, i) => v - fitted[i]);
  return { beta, residuals, fitted, R };
}

/** 通过 Gauss-Jordan 求逆，失败返回 null。 */
export function inverse(matrix) {
  const n = matrix.length;
  const a = matrix.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < n; row += 1) {
      if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    }
    if (Math.abs(a[pivot][col]) < 1e-12) return null;
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const divisor = a[col][col];
    for (let j = 0; j < 2 * n; j += 1) a[col][j] /= divisor;
    for (let row = 0; row < n; row += 1) {
      if (row === col) continue;
      const factor = a[row][col];
      if (!factor) continue;
      for (let j = 0; j < 2 * n; j += 1) a[row][j] -= factor * a[col][j];
    }
  }
  return a.map((row) => row.slice(n));
}

/* ---------------- 回归 ---------------- */

export function ols({ y, X, names }) {
  const n = y.length;
  if (n < 2) throw new Error('样本量不足');
  if (X.length !== n) throw new Error('自变量行数与因变量长度不一致');
  const p = X[0].length;
  if (n <= p) throw new Error(`样本量 ${n} 不大于参数个数 ${p}，无法估计`);
  const { beta, residuals, fitted } = leastSquares(X, y);
  const xtx = matmul(transpose(X), X);
  const xtxInv = inverse(xtx);
  if (!xtxInv) throw new Error('设计矩阵不可逆，可能存在完全共线');
  const rss = residuals.reduce((acc, r) => acc + r * r, 0);
  const yMean = mean(y);
  const tss = y.reduce((acc, v) => acc + (v - yMean) ** 2, 0);
  const df = n - p;
  const sigma2 = rss / df;
  const se = [];
  for (let i = 0; i < p; i += 1) se.push(Math.sqrt(sigma2 * xtxInv[i][i]));
  const tStats = beta.map((b, i) => (se[i] ? b / se[i] : 0));
  const pValues = tStats.map((t) => twoSidedTP(Math.abs(t), df));
  const r2 = tss ? 1 - rss / tss : 0;
  const adjR2 = 1 - (1 - r2) * ((n - 1) / df);
  const fStat = ((tss - rss) / (p - 1)) / (rss / df);
  const fP = fUpperP(fStat, p - 1, df);
  const leverage = X.map((row) => {
    let h = 0;
    for (let i = 0; i < p; i += 1) {
      for (let j = 0; j < p; j += 1) h += row[i] * xtxInv[i][j] * row[j];
    }
    return h;
  });
  const cooks = residuals.map((r, i) => {
    const h = leverage[i];
    return h >= 1 ? Infinity : ((r * r) / (p * sigma2)) * (h / (1 - h) ** 2);
  });
  const vif = [];
  for (let j = 0; j < p; j += 1) {
    if (j === 0) {
      vif.push(null);
      continue;
    }
    const others = X.map((row) => row.filter((_, idx) => idx !== j));
    try {
      const sub = leastSquares(others, X.map((row) => row[j]));
      const ss = sub.residuals.reduce((acc, r) => acc + r * r, 0);
      const target = X.map((row) => row[j]);
      const m = mean(target);
      const tot = target.reduce((acc, v) => acc + (v - m) ** 2, 0);
      const rj2 = tot ? 1 - ss / tot : 0;
      vif.push(rj2 >= 1 ? Infinity : round(1 / (1 - rj2), 4));
    } catch {
      vif.push(Infinity);
    }
  }
  return {
    n,
    k: p - 1,
    df,
    names,
    coefficients: beta.map((b, i) => ({
      term: names[i],
      estimate: round(b, 6),
      std_error: round(se[i], 6),
      t: round(tStats[i], 4),
      p: round(pValues[i], 6),
    })),
    fit: {
      r2: round(r2, 6),
      adj_r2: round(adjR2, 6),
      f: round(fStat, 4),
      f_p: round(fP, 8),
      sigma: round(Math.sqrt(sigma2), 6),
      rss: round(rss, 6),
      tss: round(tss, 6),
    },
    diagnostics: {
      max_abs_std_resid: round(
        Math.max(...residuals.map((r) => Math.abs(r / Math.sqrt(sigma2 * (1 - 0.5))))),
        4,
      ),
      max_leverage: round(Math.max(...leverage), 4),
      max_cooks: round(Math.max(...cooks.filter(Number.isFinite)), 4),
      vif,
    },
    residuals: residuals.map((r) => round(r, 6)),
    fitted: fitted.map((f) => round(f, 6)),
  };
}

export function logit({ y, X, names, maxIter = 60, tol = 1e-8 }) {
  const n = y.length;
  const p = X[0].length;
  for (const v of y) {
    if (v !== 0 && v !== 1) throw new Error('Logit 因变量必须为 0/1');
  }
  let beta = new Array(p).fill(0);
  let converged = false;
  let iter = 0;
  let ll = 0;
  for (iter = 1; iter <= maxIter; iter += 1) {
    const eta = matvec(X, beta);
    const pr = eta.map((e) => 1 / (1 + Math.exp(-e)));
    const w = pr.map((v) => Math.max(v * (1 - v), 1e-10));
    const z = eta.map((e, i) => e + (y[i] - pr[i]) / w[i]);
    const sqrtW = Math.sqrt(w.reduce((a, b) => a + b, 0) / n);
    const Xw = X.map((row, i) => row.map((cell) => cell * Math.sqrt(w[i])));
    const zw = z.map((v, i) => v * Math.sqrt(w[i]));
    const next = leastSquares(Xw, zw).beta;
    const delta = Math.max(...next.map((v, i) => Math.abs(v - beta[i])));
    beta = next;
    const etaNext = matvec(X, beta);
    ll = etaNext.reduce((acc, e, i) => {
      const v = 1 / (1 + Math.exp(-e));
      return acc + (y[i] ? Math.log(Math.max(v, 1e-12)) : Math.log(Math.max(1 - v, 1e-12)));
    }, 0);
    if (delta < tol) {
      converged = true;
      break;
    }
    void sqrtW;
  }
  const pr = matvec(X, beta).map((e) => 1 / (1 + Math.exp(-e)));
  const w = pr.map((v) => Math.max(v * (1 - v), 1e-10));
  const Xw = X.map((row, i) => row.map((cell) => cell * Math.sqrt(w[i])));
  const info = matmul(transpose(Xw), Xw);
  const cov = inverse(info);
  if (!cov) throw new Error('Logit 信息矩阵不可逆，可能存在完全分离');
  const se = beta.map((_, i) => Math.sqrt(cov[i][i]));
  const zStats = beta.map((b, i) => b / se[i]);
  const pValues = zStats.map((z) => 2 * (1 - normalCdf(Math.abs(z))));
  const positive = y.filter((v) => v === 1).length;
  const baseRate = positive / n;
  const nullLl = n * (baseRate * Math.log(Math.max(baseRate, 1e-12)) + (1 - baseRate) * Math.log(Math.max(1 - baseRate, 1e-12)));
  return {
    n,
    k: p - 1,
    names,
    converged,
    iterations: iter,
    coefficients: beta.map((b, i) => ({
      term: names[i],
      estimate: round(b, 6),
      std_error: round(se[i], 6),
      z: round(zStats[i], 4),
      p: round(pValues[i], 6),
      odds_ratio: round(Math.exp(b), 6),
    })),
    fit: {
      log_likelihood: round(ll, 6),
      null_log_likelihood: round(nullLl, 6),
      mcfadden_r2: round(1 - ll / nullLl, 6),
      aic: round(-2 * ll + 2 * p, 6),
      mean_predicted: round(mean(pr), 6),
    },
  };
}
