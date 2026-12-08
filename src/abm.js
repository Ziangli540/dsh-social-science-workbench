/**
 * 仿真空间：Schelling 居住分离模型与参数扫描。全部由固定随机种子驱动，可复现。
 * 仿真数据与真实调查数据分离，输出中显式标注 synthetic。
 */

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(rng, array) {
  const out = [...array];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function schelling({
  grid = 40,
  density = 0.7,
  tolerance = 0.35,
  seed = 42,
  steps = 20,
  snapshotEvery = 5,
} = {}) {
  if (grid < 5 || grid > 200) throw new Error('grid 需在 5–200 之间');
  if (!(density > 0 && density < 1)) throw new Error('density 需在 (0,1) 之间');
  if (!(tolerance >= 0 && tolerance <= 1)) throw new Error('tolerance 需在 [0,1] 之间');
  const cells = grid * grid;
  const occupied = Math.floor(cells * density);
  const agents = Array.from({ length: occupied }, (_, i) => (i % 2 === 0 ? 1 : 2));
  const rng = mulberry32(seed);
  const state = new Array(cells).fill(0);
  const positions = shuffle(rng, Array.from({ length: cells }, (_, i) => i));
  agents.forEach((group, index) => {
    state[positions[index]] = group;
  });

  const neighbors = (index) => {
    const x = index % grid;
    const y = Math.floor(index / grid);
    const out = [];
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (!dx && !dy) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= grid || ny >= grid) continue;
        out.push(ny * grid + nx);
      }
    }
    return out;
  };

  const sameShare = (index) => {
    const group = state[index];
    const list = neighbors(index);
    const occupiedNeighbors = list.filter((n) => state[n] !== 0);
    if (!occupiedNeighbors.length) return 1;
    const same = occupiedNeighbors.filter((n) => state[n] === group).length;
    return same / occupiedNeighbors.length;
  };

  const timeseries = [];
  const snapshots = [];
  const record = (step) => {
    let unhappy = 0;
    let total = 0;
    let sameSum = 0;
    for (let i = 0; i < cells; i += 1) {
      if (!state[i]) continue;
      total += 1;
      const share = sameShare(i);
      sameSum += share;
      if (share < tolerance) unhappy += 1;
    }
    timeseries.push({
      step,
      agents: total,
      unhappy,
      mean_same_group_share: Number((total ? sameSum / total : 0).toFixed(4)),
    });
    if (step % snapshotEvery === 0) snapshots.push({ step, ascii: render(state, grid) });
  };

  record(0);
  for (let step = 1; step <= steps; step += 1) {
    const unhappyAgents = [];
    for (let i = 0; i < cells; i += 1) {
      if (state[i] && sameShare(i) < tolerance) unhappyAgents.push(i);
    }
    if (!unhappyAgents.length) {
      record(step);
      break;
    }
    const empties = [];
    for (let i = 0; i < cells; i += 1) if (!state[i]) empties.push(i);
    for (const from of unhappyAgents) {
      if (!empties.length) break;
      const pick = Math.floor(rng() * empties.length);
      const to = empties.splice(pick, 1)[0];
      state[to] = state[from];
      state[from] = 0;
      empties.push(from);
    }
    record(step);
    if (timeseries[timeseries.length - 1].unhappy === 0) break;
  }

  const first = timeseries[0];
  const last = timeseries[timeseries.length - 1];
  return {
    synthetic: true,
    model: 'schelling',
    params: { grid, density, tolerance, seed, steps, snapshotEvery },
    timeseries,
    snapshots,
    summary: {
      initial_mean_same_group_share: first.mean_same_group_share,
      final_mean_same_group_share: last.mean_same_group_share,
      steps_run: timeseries.length - 1,
      converged: last.unhappy === 0,
      final_unhappy: last.unhappy,
    },
    reproducible: `seed=${seed}; grid=${grid}; density=${density}; tolerance=${tolerance}`,
  };
}

function render(state, grid) {
  const rows = [];
  for (let y = 0; y < grid; y += 1) {
    let line = '';
    for (let x = 0; x < grid; x += 1) {
      const value = state[y * grid + x];
      line += value === 0 ? '.' : value === 1 ? 'A' : 'B';
    }
    rows.push(line);
  }
  return rows.join('\n');
}

export function parameterSweep({ tolerances, densities, seed = 7, grid = 30, steps = 25 }) {
  const rows = [];
  for (const tolerance of tolerances) {
    for (const density of densities) {
      const run = schelling({ grid, density, tolerance, seed, steps, snapshotEvery: Math.max(steps, 1) });
      rows.push({
        tolerance,
        density,
        final_share: run.summary.final_mean_same_group_share,
        steps_run: run.summary.steps_run,
        converged: run.summary.converged,
      });
    }
  }
  const sorted = [...rows].sort((a, b) => b.final_share - a.final_share);
  return {
    synthetic: true,
    design: { grid, seed, steps, tolerances, densities },
    rows,
    highest_segregation: sorted[0] || null,
    lowest_segregation: sorted[sorted.length - 1] || null,
  };
}
