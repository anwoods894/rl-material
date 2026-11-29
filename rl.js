/* Pure simulation code. No DOM access, so it can be tested outside a browser. */
var RL = (function () {
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function normal(r) {
    return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  }
  function gamma(k, r) { // Marsaglia-Tsang, k >= 1 here
    const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
    for (;;) {
      const x = normal(r), v = Math.pow(1 + c * x, 3);
      if (v > 0 && Math.log(1 - r()) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
    }
  }
  function beta(a, b, r) { const x = gamma(a, r); return x / (x + gamma(b, r)); }
  function argmax(v, r) {
    let best = [], m = -Infinity;
    v.forEach((x, i) => { if (x > m + 1e-12) { m = x; best = [i]; } else if (Math.abs(x - m) <= 1e-12) best.push(i); });
    return best[r ? Math.floor(r() * best.length) : 0];
  }
  function softmax(v, tau) {
    const m = Math.max(...v), e = v.map(x => Math.exp((x - m) / tau)), s = e.reduce((a, b) => a + b, 0);
    return e.map(x => x / s);
  }

  /* One bandit run. Statistics the policy sees refresh only every `batch` rounds. */
  function banditRun(alg, p, T, batch, o, r) {
    const K = p.length, n = Array(K).fill(0), s = Array(K).fill(0);
    let vn = n.slice(), vs = s.slice(), reg = 0;
    const best = Math.max(...p), path = new Float64Array(T), last = Array(K).fill(0);
    for (let t = 0; t < T; t++) {
      if (t % batch === 0) { vn = n.slice(); vs = s.slice(); }
      const mean = i => vn[i] ? vs[i] / vn[i] : 0;
      let a;
      if (t < K) a = t; // every algorithm tries each arm once
      else if (alg === 'eps') a = r() < o.eps ? Math.floor(r() * K) : argmax(p.map((_, i) => mean(i)), r);
      else if (alg === 'ucb') {
        a = argmax(p.map((_, i) => vn[i] ? mean(i) + Math.sqrt(2 * Math.log(t + 1) / vn[i]) : 1e9), r);
      } else if (alg === 'ts') a = argmax(p.map((_, i) => beta(1 + vs[i], 1 + vn[i] - vs[i], r)), r);
      else if (alg === 'greedy') a = argmax(p.map((_, i) => mean(i)), r);
      const x = r() < p[a] ? 1 : 0;
      n[a]++; s[a] += x; reg += best - p[a]; path[t] = reg;
      if (t >= T * 0.9) last[a]++;
    }
    const bi = argmax(p), top = argmax(last);
    return { path, n, locked: top !== bi && last[top] > 0.9 * T * 0.1 };
  }
  function bandit(alg, p, T, batch, o, runs, seed) {
    const avg = new Float64Array(T), alloc = Array(p.length).fill(0);
    let locked = 0;
    for (let k = 0; k < runs; k++) {
      const z = banditRun(alg, p, T, batch, o, rng(seed + k * 7919));
      for (let t = 0; t < T; t++) avg[t] += z.path[t] / runs;
      z.n.forEach((v, i) => alloc[i] += v / T / runs);
      locked += z.locked ? 1 : 0;
    }
    return { avg, alloc, locked: locked / runs };
  }

  /* 4x3 gridworld. (0,0) is top left. Wall (1,1); exits (3,0)=+1, (3,1)=-1. */
  const D = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // up right down left
  const G = { W: 4, H: 3, wall: 5, exits: { 3: 1, 7: -1 } };
  function gridMove(s, a) {
    const x = s % 4 + D[a][0], y = Math.floor(s / 4) + D[a][1];
    if (x < 0 || x > 3 || y < 0 || y > 2 || y * 4 + x === G.wall) return s;
    return y * 4 + x;
  }
  function gridQ(V, s, a, o) { // each outcome: [probability, next state]
    const out = [[1 - o.slip, gridMove(s, a)], [o.slip / 2, gridMove(s, (a + 1) % 4)], [o.slip / 2, gridMove(s, (a + 3) % 4)]];
    return { out, q: out.reduce((t, [p, n]) => t + p * (o.living + o.gamma * V[n]), 0) };
  }
  function gridSweep(V, o) {
    return V.map((_, s) => s === G.wall ? 0 : s in G.exits ? G.exits[s] :
      Math.max(...[0, 1, 2, 3].map(a => gridQ(V, s, a, o).q)));
  }
  function gridPolicy(V, o) {
    return V.map((_, s) => s === G.wall || s in G.exits ? -1 : argmax([0, 1, 2, 3].map(a => gridQ(V, s, a, o).q)));
  }

  /* Cliff walking, 12 x 4. Start 36, goal 47, cliff 37..46. */
  function cliffStep(s, a) {
    let x = Math.min(11, Math.max(0, s % 12 + D[a][0])), y = Math.min(3, Math.max(0, Math.floor(s / 12) + D[a][1]));
    const n = y * 12 + x;
    if (n > 36 && n < 47) return [36, -100, false];
    return [n, -1, n === 47];
  }
  function cliffRun(alg, o, eps, r) {
    const Q = Array.from({ length: 48 }, () => [0, 0, 0, 0]), rew = [];
    const pick = s => r() < o.eps ? Math.floor(r() * 4) : argmax(Q[s], r);
    for (let e = 0; e < eps; e++) {
      let s = 36, a = pick(s), tot = 0, done = false, k = 0;
      while (!done && k++ < 2000) {
        const [n, rw, d] = cliffStep(s, a);
        tot += rw; done = d;
        let b = pick(n);
        const boot = d ? 0 : alg === 'sarsa' ? Q[n][b] : Math.max(...Q[n]);
        Q[s][a] += o.alpha * (rw + boot - Q[s][a]);
        // Q-learning picks its next action after the update
        s = n; a = alg === 'sarsa' ? b : pick(n);
      }
      rew.push(tot);
    }
    return { Q, rew };
  }
  function cliffPath(Q) {
    const p = [36]; let s = 36;
    for (let i = 0; i < 60; i++) { const [n, rw, d] = cliffStep(s, argmax(Q[s])); p.push(n); s = n; if (d || rw === -100) break; }
    return p;
  }
  function cliff(alg, o, eps, runs, seed) {
    const avg = Array(eps).fill(0), sumQ = Array.from({ length: 48 }, () => [0, 0, 0, 0]);
    for (let k = 0; k < runs; k++) {
      const z = cliffRun(alg, o, eps, rng(seed + k * 104729));
      z.rew.forEach((v, i) => avg[i] += v / runs);
      z.Q.forEach((q, s) => q.forEach((v, a) => sumQ[s][a] += v / runs));
    }
    return { avg, path: cliffPath(sumQ) };
  }

  /* Off-policy evaluation. Context 0 = new customer, 1 = returning. Action 1 = discount. */
  const OPE = { conv: [[0.05, 0.12], [0.30, 0.32]], target: [1, 0] };
  OPE.truth = 0.5 * OPE.conv[0][1] + 0.5 * OPE.conv[1][0];
  function opeOnce(b, n, r) {
    let sumR = 0, w = 0, w2 = 0, wr = 0;
    const N = [0, 0], S = [0, 0];
    for (let i = 0; i < n; i++) {
      const c = r() < 0.5 ? 0 : 1, a = r() < b[c] ? 1 : 0, x = r() < OPE.conv[c][a] ? 1 : 0;
      const pa = a ? b[c] : 1 - b[c], wt = (a === OPE.target[c] ? 1 : 0) / pa;
      sumR += x; N[a]++; S[a] += x; w += wt; w2 += wt * wt; wr += wt * x;
    }
    const m = i => N[i] ? S[i] / N[i] : 0;
    return { naive: sumR / n, arm: 0.5 * m(0) + 0.5 * m(1), ips: wr / n, snips: w ? wr / w : 0, ess: w2 ? w * w / w2 : 0, mean: [m(0), m(1)] };
  }
  function ope(b, n, reps, seed) {
    const L = []; const r = rng(seed);
    for (let i = 0; i < reps; i++) L.push(opeOnce(b, n, r));
    const stat = k => { const v = L.map(x => x[k]).sort((a, b) => a - b); return { mean: v.reduce((a, b) => a + b, 0) / reps, lo: v[Math.floor(0.05 * reps)], hi: v[Math.min(reps - 1, Math.floor(0.95 * reps))] }; };
    return { naive: stat('naive'), arm: stat('arm'), ips: stat('ips'), snips: stat('snips'), ess: stat('ess').mean,
      mean: [0, 1].map(i => L.reduce((t, x) => t + x.mean[i], 0) / reps) };
  }
  return { rng, softmax, bandit, G, gridMove, gridQ, gridSweep, gridPolicy, cliff, cliffPath, OPE, ope, argmax };
})();
