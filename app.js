(function () {
'use strict';
const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('rlcc-' + k)) ?? d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('rlcc-' + k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } }
};
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const k in attrs || {}) k.startsWith('on') ? e.addEventListener(k.slice(2), attrs[k]) : e.setAttribute(k, attrs[k]);
  kids.forEach(c => e.append(c)); return e;
}
function s(tag, attrs, text) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
  if (text !== undefined) e.textContent = text; return e;
}
const f = (x, d = 2) => (Math.abs(x) < 0.5 * Math.pow(10, -d) ? 0 : x).toFixed(d).replace('-', '−');

/* ---------- controls ---------- */
function ctl(lab) { const c = h('div', { class: 'ctl' }); lab.append(c); return c; }
function slider(c, id, label, min, max, step, val, on, fmt) {
  fmt = fmt || String;
  const o = h('output', {}, fmt(val)), i = h('input', { type: 'range', id, min, max, step, value: val });
  i.addEventListener('input', () => { o.textContent = fmt(+i.value); on && on(); });
  c.append(h('label', {}, h('span', {}, label + ': ', o), i)); return () => +i.value;
}
function select(c, id, label, opts, on) {
  const e = h('select', { id }); opts.forEach(([v, t]) => e.append(h('option', { value: v }, t)));
  e.addEventListener('change', on); c.append(h('label', {}, label, e)); return e;
}
function button(c, text, on, pri) { const b = h('button', { type: 'button', class: pri ? 'pri' : '', onclick: on }, text); c.append(b); return b; }

/* ---------- line chart with crosshair ---------- */
function lines(host, series, o) {
  host.textContent = '';
  const W = 640, H = 280, L = 50, R = 12, T = 10, B = 40, n = series[0].data.length;
  const all = series.flatMap(q => Array.from(q.data));
  let lo = o.lo !== undefined ? o.lo : Math.min(...all), hi = Math.max(...all);
  if (o.hi !== undefined) hi = o.hi;
  const raw = (hi - lo) / 4 || 1, mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(m => m >= raw - 1e-12);
  lo = Math.floor(lo / step + 1e-9) * step; hi = Math.ceil(hi / step - 1e-9) * step;
  const X = i => L + i / (n - 1) * (W - L - R), Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const g = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': o.label });
  for (let v = lo; v <= hi + 1e-9; v += step) {
    g.append(s('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: 'var(--line)' }));
    g.append(s('text', { x: L - 8, y: Y(v) + 4, 'text-anchor': 'end' }, f(v, [0, 1, 2, 3].find(d => Math.abs(step * 10 ** d - Math.round(step * 10 ** d)) < 1e-9) ?? 3)));
  }
  for (let k = 0; k <= 4; k++) { const i = Math.round(k / 4 * (n - 1)); g.append(s('text', { x: X(i), y: H - 20, 'text-anchor': k === 4 ? 'end' : 'middle' }, o.x(i))); }
  g.append(s('text', { x: (L + W - R) / 2, y: H - 3, 'text-anchor': 'middle' }, o.xlab));
  const cid = 'c' + Math.random().toString(36).slice(2), cp = s('clipPath', { id: cid });
  cp.append(s('rect', { x: L, y: T, width: W - L - R, height: H - T - B })); g.append(cp);
  series.forEach(q => {
    const every = Math.max(1, Math.floor(n / 300)); let d = '';
    for (let i = 0; i < n; i += every) d += (d ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(q.data[i]).toFixed(1);
    d += 'L' + X(n - 1) + ' ' + Y(q.data[n - 1]);
    g.append(s('path', { d, fill: 'none', stroke: q.color, 'stroke-width': 2, 'clip-path': `url(#${cid})` }));
  });
  const cross = s('line', { y1: T, y2: H - B, stroke: 'var(--muted)', visibility: 'hidden' }); g.append(cross);
  const tip = h('div', { class: 'tip', hidden: '' }), plot = h('div', { class: 'plot' }, g, tip);
  plot.addEventListener('pointermove', ev => {
    const b = g.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.round(((ev.clientX - b.left) / b.width * W - L) / (W - L - R) * (n - 1))));
    cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('visibility', 'visible');
    tip.hidden = false; tip.textContent = '';
    tip.append(h('div', {}, `${o.xlab} ${o.x(i)}`)); series.forEach(q => tip.append(h('div', {}, `${q.name}: ${f(q.data[i], 2)}`)));
    const px = X(i) / W * b.width; tip.style.top = '8px';
    tip.style.left = Math.max(0, px > b.width / 2 ? px - tip.offsetWidth - 10 : px + 10) + 'px';
  });
  plot.addEventListener('pointerleave', () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); });
  if (series.length > 1) { const lg = h('div', { class: 'legend' }); series.forEach(q => { const i = h('i'); i.style.background = q.color; lg.append(h('span', {}, i, q.name)); }); host.append(lg); }
  host.append(h('div', { class: 'legend' }, o.ylab), plot);
}
function table(head, rows) {
  const t = h('table', { class: 'num' }), tr = h('tr'); head.forEach(x => tr.append(h('th', {}, x))); t.append(tr);
  rows.forEach(r => { const q = h('tr'); r.forEach(x => q.append(h('td', {}, String(x)))); t.append(q); });
  return h('div', { class: 'scroll' }, t);
}
const pct = x => f(100 * x, 0) + '%';

const labs = {
bandit(el) {
  const c = ctl(el);
  const p = [0.10, 0.12, 0.15].map((v, i) => slider(c, 'b-p' + i, 'Arm ' + 'ABC'[i] + ' success rate', 0.02, 0.4, 0.01, v, null, x => f(x)));
  const eps = slider(c, 'b-eps', 'Epsilon (ε)', 0, 0.5, 0.01, 0.1, null, x => f(x));
  const bt = slider(c, 'b-batch', 'Update every (rounds)', 1, 500, 1, 1);
  const out = h('div', { class: 'out', 'aria-live': 'polite' });
  const run = () => {
    const pp = p.map(x => x()), T = 6000;
    const A = [['eps', 'ε-greedy', 'var(--s1)'], ['ucb', 'UCB', 'var(--s2)'], ['ts', 'Thompson', 'var(--s3)'], ['greedy', 'Greedy', 'var(--s4)']];
    const R = A.map(([k]) => RL.bandit(k, pp, T, bt(), { eps: eps() }, 60, 11));
    out.textContent = ''; const ch = h('div'); out.append(ch);
    lines(ch, A.map((a, i) => ({ name: a[1], color: a[2], data: R[i].avg })), { lo: 0, label: 'Average cumulative regret by policy', ylab: 'Cumulative regret (lower is better)', xlab: 'Round', x: i => Math.round((i + 1) / 100) * 100 });
    out.append(table(['Policy', 'Final regret', 'Share A / B / C', 'Wrong-arm lock-in'], A.map((a, i) => [a[1], f(R[i].avg[T - 1], 1), R[i].alloc.map(pct).join(' / '), pct(R[i].locked)])));
  };
  button(c, 'Run 60 simulations', run, true); el.append(out); run();
},
discount(el) {
  const c = ctl(el), out = h('div', { class: 'out', 'aria-live': 'polite' });
  const up = () => {
    const g = gam(), pv = later() * Math.pow(g, wait());
    out.textContent = ''; const ch = h('div'); out.append(ch);
    lines(ch, [{ name: 'Weight', color: 'var(--s1)', data: Array.from({ length: 61 }, (_, i) => Math.pow(g, i)) }], { lo: 0, hi: 1, label: 'Weight given to a reward by delay', ylab: 'Weight on a reward, by delay', xlab: 'Steps ahead', x: i => i });
    out.append(h('p', {}, `Effective horizon: about ${f(1 / (1 - g), 0)} step(s).`), h('p', {}, `${now()} now is worth ${f(now())}. ${later()} in ${wait()} steps is worth ${later()} × ${f(g)}^${wait()} = ${f(pv)}. The agent prefers ${pv > now() ? 'to wait' : pv < now() ? 'the reward now' : 'neither'}.`));
  };
  const gam = slider(c, 'd-g', 'Discount factor γ', 0, 0.99, 0.01, 0.9, () => up(), x => f(x)), now = slider(c, 'd-n', 'Reward now', 1, 20, 1, 5, () => up()), later = slider(c, 'd-l', 'Later reward', 1, 40, 1, 12, () => up()), wait = slider(c, 'd-w', 'Steps to wait', 1, 60, 1, 10, () => up());
  el.append(out); up();
},
decide(el) {
  const c = ctl(el), out = h('div', { class: 'out', 'aria-live': 'polite' });
  const P = { own: ['My own problem', '1', '1', '0', 'sim'], churn: ['Predict who will churn', '0', '1', '0', 'logs'], head: ['Best headline overall', '1', '0', '0', 'live'], news: ['Headline per reader', '1', '1', '0', 'live'], stock: ['Daily stock ordering', '1', '1', '1', 'known'], push: ['Daily push notifications', '1', '1', '1', 'logs'], game: ['Playing a maze game', '1', '1', '1', 'sim'] };
  const pr = select(c, 'q-p', 'Problem', Object.entries(P).map(([k, v]) => [k, v[0]]), () => { const v = P[pr.value]; a.value = v[1]; x.value = v[2]; d.value = v[3]; r.value = v[4]; up(); });
  const yn = [['1', 'Yes'], ['0', 'No']], up = () => {
    let m, why;
    if (a.value === '0') { m = 'Prediction (supervised learning)'; why = 'Nothing is being chosen. Ask what decision the prediction feeds.'; }
    else if (d.value === '0') { if (x.value === '0') { m = 'A/B test or multi-armed bandit'; why = 'One option is best for everyone. An A/B test gives simpler comparisons; a bandit gives fewer people the worse options.'; } else { m = 'Contextual bandit'; why = 'The best choice depends on features, but actions do not affect later situations.'; } }
    else { m = { known: 'Planning', sim: 'RL in the simulator', logs: 'Contextual bandit as a comparison method, then offline RL with care', live: 'Contextual bandit first, then cautious online RL' }[r.value];
      why = 'Actions carry over, so this is an MDP. ' + { known: 'With known dynamics, no exploring is needed.', sim: 'Practice is cheap, but the simulator may differ from reality.', logs: 'Test the result on a small scale before relying on it.', live: 'Exploring has real consequences, so limit what it may try.' }[r.value]; }
    out.textContent = ''; out.append(h('p', { class: 'big' }, m), h('p', {}, why));
  };
  const a = select(c, 'q-a', 'Are we choosing an action?', yn, up), x = select(c, 'q-x', 'Does the best action depend on features?', yn, up), d = select(c, 'q-d', 'Does the action change later situations?', yn, up);
  const r = select(c, 'q-r', 'What do we have?', [['known', 'Known dynamics'], ['sim', 'Good simulator'], ['logs', 'Logged data only'], ['live', 'Live system']], up);
  el.append(out); pr.value = 'news'; pr.dispatchEvent(new Event('change'));
},
grid(el) {
  let V, n, sel = 2; const c = ctl(el), box = h('div'), out = h('div', { class: 'out', 'aria-live': 'polite' });
  const opt = () => ({ gamma: g(), slip: sl(), living: lv() });
  const reset = () => { V = Array(12).fill(0); n = 0; draw(); };
  const g = slider(c, 'g-g', 'Discount factor γ', 0.1, 1, 0.01, 0.9, () => reset(), x => f(x)), sl = slider(c, 'g-s', 'Slip probability', 0, 0.6, 0.05, 0.2, () => reset(), x => f(x)), lv = slider(c, 'g-l', 'Living reward', -2, 0, 0.02, -0.04, () => reset(), x => f(x));
  const c2 = ctl(el);
  button(c2, 'One sweep', () => { V = RL.gridSweep(V, opt()); n++; draw(); }, true);
  button(c2, 'Run to convergence', () => { for (let i = 0; i < 2000; i++) { const N = RL.gridSweep(V, opt()), d = Math.max(...N.map((x, j) => Math.abs(x - V[j]))); V = N; n++; if (d < 1e-6) break; } draw(); });
  button(c2, 'Reset', reset);
  const names = ['up', 'right', 'down', 'left'], arrows = '↑→↓←';
  function draw() {
    const focused = document.activeElement && document.activeElement.classList.contains('gridcell');
    const pol = RL.gridPolicy(V, opt()), G = s('svg', { viewBox: '0 0 484 364' }); G.style.maxWidth = '484px';
    V.forEach((v, i) => {
      const x = (i % 4) * 120 + 2, y = Math.floor(i / 4) * 120 + 2, ex = i in RL.G.exits, wall = i === RL.G.wall;
      const q = s('g', wall ? {} : { class: 'gridcell', tabindex: 0, role: 'button', 'aria-label': `Column ${i % 4 + 1}, row ${Math.floor(i / 4) + 1}, value ${f(v)}` });
      q.append(s('rect', { x, y, width: 116, height: 116, fill: wall ? 'var(--wall)' : `rgba(var(--${v >= 0 ? 'pos' : 'neg'}),${Math.min(0.5, Math.abs(v) * 0.5)})`, stroke: i === sel ? 'var(--fg)' : 'var(--line)', 'stroke-width': i === sel ? 2 : 1 }));
      if (!wall) {
        q.append(s('text', { x: x + 58, y: y + 54, 'text-anchor': 'middle', class: 'ink', style: 'font-size:20px' }, f(v)));
        q.append(s('text', { x: x + 58, y: y + 86, 'text-anchor': 'middle', class: 'ink', style: 'font-size:18px' }, ex ? `exit ${RL.G.exits[i] > 0 ? '+1' : '−1'}` : n ? arrows[pol[i]] : ''));
        const pick = () => { sel = i; draw(); };
        q.addEventListener('click', pick); q.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
      }
      G.append(q);
    });
    box.textContent = ''; box.append(G); out.textContent = '';
    if (focused) { const t = G.querySelectorAll('.gridcell')[sel > RL.G.wall ? sel - 1 : sel]; t && t.focus(); }
    out.append(h('p', {}, `${n} sweep(s) done. Next update for the outlined cell:`));
    if (sel in RL.G.exits) out.append(h('p', {}, `Exit: value is fixed at ${f(RL.G.exits[sel], 0)}.`));
    else { const rows = [0, 1, 2, 3].map(a => { const z = RL.gridQ(V, sel, a, opt()); return { a, q: z.q, w: z.out.filter(o => o[0] > 0).map(([p, m]) => `${f(p)}×(${f(lv())} + ${f(g())}×${f(V[m])})`).join(' + ') }; });
      const m = Math.max(...rows.map(r => r.q)); out.append(table(['Action', 'Q', 'Calculation: probability × (reward + γ × V of next state)'], rows.map(r => [names[r.a] + (r.q >= m - 1e-9 ? ' (best)' : ''), f(r.q, 3), r.w]))); }
  }
  el.append(box, out); reset();
},
update(el) {
  const c = ctl(el), out = h('div', { class: 'out', 'aria-live': 'polite' });
  const up = () => { const t = r() + g() * m(), d = t - q(); out.textContent = ''; out.append(
    h('p', {}, `Target = ${f(r(), 1)} + ${f(g())} × ${f(m(), 1)} = ${f(t)}`), h('p', {}, `TD error δ = ${f(t)} − ${f(q(), 1)} = ${f(d)} (${d > 0.005 ? 'better than expected' : d < -0.005 ? 'worse than expected' : 'as expected'})`), h('p', {}, `New Q = ${f(q(), 1)} + ${f(a())} × ${f(d)} = `, h('b', {}, f(q() + a() * d)))); };
  const u = () => up(), d1 = x => f(x, 1), d2 = x => f(x);
  const q = slider(c, 'u-q', 'Old Q(s,a)', -10, 10, 0.5, 5, u, d1), r = slider(c, 'u-r', 'Reward r', -10, 10, 0.5, 2, u, d1), m = slider(c, 'u-m', 'Best next Q', -10, 10, 0.5, 8, u, d1), g = slider(c, 'u-g', 'Discount factor γ', 0, 1, 0.05, 0.9, u, d2), a = slider(c, 'u-a', 'Learning rate α', 0, 1, 0.05, 0.1, u, d2);
  el.append(out); up();
},
cliff(el) {
  const c = ctl(el), out = h('div', { class: 'out', 'aria-live': 'polite' });
  const eps = slider(c, 'c-e', 'Exploration ε', 0, 0.3, 0.01, 0.1, null, x => f(x)), al = slider(c, 'c-a', 'Learning rate α', 0.1, 1, 0.05, 0.5, null, x => f(x));
  const run = () => {
    const A = [['sarsa', 'SARSA', 'var(--s1)'], ['q', 'Q-learning', 'var(--s2)']], R = A.map(([k]) => RL.cliff(k, { eps: eps(), alpha: al() }, 500, 30, 3));
    out.textContent = '';
    const G = s('svg', { viewBox: '0 0 484 164', role: 'img', 'aria-label': 'Greedy routes learned by each algorithm' });
    for (let i = 0; i < 48; i++) { const x = (i % 12) * 40 + 2, y = Math.floor(i / 12) * 40 + 2, cl = i > 36 && i < 47; G.append(s('rect', { x, y, width: 38, height: 38, fill: cl ? 'var(--wall)' : 'var(--bg)', stroke: 'var(--line)' })); }
    G.append(s('text', { x: 21, y: 152, 'text-anchor': 'middle', class: 'ink', style: 'font-size:12px' }, 'Start'), s('text', { x: 461, y: 152, 'text-anchor': 'middle', class: 'ink', style: 'font-size:12px' }, 'Goal'), s('text', { x: 242, y: 146, 'text-anchor': 'middle', style: 'fill:var(--bg)' }, 'cliff'));
    R.forEach((z, k) => G.append(s('polyline', { points: z.path.map(i => `${(i % 12) * 40 + 18 + k * 6},${Math.floor(i / 12) * 40 + 18 + k * 6}`).join(' '), fill: 'none', stroke: A[k][2], 'stroke-width': 3, 'stroke-dasharray': k ? '7 4' : 'none' })));
    const ch = h('div'); out.append(h('p', {}, 'Greedy route from Q-values averaged over 30 runs (SARSA solid, Q-learning dashed):'), G, h('br'), ch);
    const sm = v => v.map((_, i) => { const w = v.slice(Math.max(0, i - 19), i + 1); return w.reduce((x, y) => x + y, 0) / w.length; });
    const S = R.map(z => sm(z.avg)), tail = R.map(z => z.avg.slice(-100).reduce((x, y) => x + y, 0) / 100);
    lines(ch, A.map((a, i) => ({ name: a[1], color: a[2], data: S[i] })), { lo: -150, hi: 0, label: 'Reward per episode while learning', ylab: 'Reward per episode while exploring (20-episode average, axis cut at −150)', xlab: 'Episode', x: i => i + 1 });
    out.append(table(['Algorithm', 'Average reward, last 100 episodes'], A.map((a, i) => [a[1], f(tail[i], 1)])), R.some(z => z.path[z.path.length - 1] !== 47) ? h('p', {}, 'A route that stops short means the averaged values have not settled at these settings.') : '');
  };
  button(c, 'Train both', run, true); el.append(out); run();
},
pg(el) {
  let th; const c = ctl(el), out = h('div', { class: 'out', 'aria-live': 'polite' }); let log;
  const base = select(c, 'p-b', 'Baseline', [['0', 'None'], ['9', 'Average reward (9)']], () => reset());
  const lr = slider(c, 'p-l', 'Step size', 0.01, 0.3, 0.01, 0.05, null, x => f(x)), c2 = ctl(el);
  const draw = () => { const p = RL.softmax(th, 1); out.textContent = ''; out.append(h('p', { class: 'big' }, `P(A) = ${f(p[0])}   P(B) = ${f(p[1])}`), h('p', {}, log)); };
  const reset = () => { th = [0, 0]; log = 'Both actions start equal. A pays 8, B pays 10.'; draw(); };
  const go = a => { const p = RL.softmax(th, 1), adv = [8, 10][a] - +base.value; th = th.map((t, i) => t + lr() * adv * ((i === a ? 1 : 0) - p[i])); const q = RL.softmax(th, 1); log = `Sampled ${'AB'[a]}: reward − baseline = ${adv}. Its probability went from ${f(p[a], 3)} to ${f(q[a], 3)}.` + (adv > 0 && a === 0 ? ' A became more likely, although B pays more. B is favoured only on average over many samples.' : ''); draw(); };
  button(c2, 'Sample A', () => go(0)); button(c2, 'Sample B', () => go(1)); button(c2, 'Sample from policy × 100', () => { const r = Math.random; let nA = 0; for (let i = 0; i < 100; i++) { const a = r() < RL.softmax(th, 1)[0] ? 0 : 1; nA += a === 0; go(a); } log = `100 samples: A ${nA} times, B ${100 - nA} times.`; draw(); }, true); button(c2, 'Reset', reset);
  el.append(out); reset();
},
ope(el) {
  const c = ctl(el), out = h('div', { class: 'out', 'aria-live': 'polite' });
  const d2 = x => f(x), b0 = slider(c, 'o-0', 'Old policy: P(coupon | new)', 0.02, 0.98, 0.01, 0.8, () => up(), d2), b1 = slider(c, 'o-1', 'Old policy: P(coupon | returning)', 0.02, 0.98, 0.01, 0.2, () => up(), d2), n = slider(c, 'o-n', 'Recorded customers (M)', 200, 4000, 100, 2000, () => up());
  const up = () => {
    const z = RL.ope([b0(), b1()], n(), 200, 5), T = RL.OPE.truth; out.textContent = '';
    out.append(h('p', {}, `Share who bought, in the records: with a coupon ${f(100 * z.mean[1], 1)}%, without ${f(100 * z.mean[0], 1)}%. ` + (z.mean[1] < z.mean[0] ? 'Coupons look harmful, although they help both groups.' : 'Coupons look helpful here.')));
    const E = [['Old policy average', z.naive], ['Raw action averages', z.arm], ['IPS', z.ips], ['SNIPS', z.snips]];
    const lo = 0.05, hi = 0.4, X = v => 160 + (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * 460, G = s('svg', { viewBox: '0 0 640 200', role: 'img', 'aria-label': 'Estimates of the new policy with 5th to 95th percentile ranges' });
    [0.1, 0.2, 0.3, 0.4].forEach(v => G.append(s('line', { x1: X(v), x2: X(v), y1: 20, y2: 165, stroke: 'var(--line)' }), s('text', { x: X(v), y: 184, 'text-anchor': 'middle' }, pct(v))));
    G.append(s('line', { x1: X(T), x2: X(T), y1: 20, y2: 165, stroke: 'var(--fg)', 'stroke-dasharray': '4 3' }), s('text', { x: X(T), y: 12, 'text-anchor': 'middle', class: 'ink' }, 'truth 21%'));
    E.forEach(([name, q], i) => { const y = 40 + i * 35, k = s('g'); k.append(s('title', {}, `${name}: mean ${f(100 * q.mean, 1)}%, range ${f(100 * q.lo, 1)}% to ${f(100 * q.hi, 1)}%`), s('rect', { x: 0, y: y - 16, width: 640, height: 32, fill: 'transparent' }), s('text', { x: 150, y: y + 4, 'text-anchor': 'end', class: 'ink' }, name), s('line', { x1: X(q.lo), x2: X(q.hi), y1: y, y2: y, stroke: 'var(--s1)', 'stroke-width': 2 }), s('circle', { cx: X(q.mean), cy: y, r: 5, fill: 'var(--s1)', stroke: 'var(--surface)', 'stroke-width': 2 })); G.append(k); });
    out.append(h('div', { class: 'legend' }, 'Dot: average over 200 simulated sets of records. Line: 5th to 95th percentile.'), G, table(['Estimator', 'Mean', '5th–95th percentile'], E.map(([a, q]) => [a, f(100 * q.mean, 1) + '%', `${f(100 * q.lo, 1)}% – ${f(100 * q.hi, 1)}%`])), h('p', {}, `Effective sample size: about ${f(z.ess, 0)} of ${n()}.`));
  };
  el.append(out); up();
},
cards(el) {
  const C = [
    ['When is an A/B test better than a bandit?', 'With few options, a lasting decision, and a need for a simple comparison. A bandit changes its shares according to past results, which makes comparing the options afterwards harder.'],
    ['When is an MDP worth the added complexity?', 'When actions change later states enough to matter. To check, randomise people to different sequences of actions and compare their long-run results.'],
    ['Off-policy evaluation says a new policy is 8% better. What should be checked before launch?', 'The propensities, the overlap, the effective sample size and the confidence interval. Then run a small A/B test with guardrails.'],
    ['After two weeks a bandit gives 95% of pulls to one arm. Is that a success?', 'Not necessarily. Early luck, delayed rewards or drift could explain it. Giving every arm a minimum probability, and keeping a holdout, makes this easier to check.'],
    ['How should the discount factor γ be chosen?', 'From how far ahead results matter: the effective horizon is 1/(1−γ) steps. Then see whether the policy changes with other values. A γ near 1 usually makes learning slower and estimates more variable.'],
    ['What can be done when rewards arrive months later?', 'Use an earlier measurement that has been shown to predict the final reward. Keep a holdout long enough to check that it still does.'],
    ['How can an agent be kept from doing harm?', 'Remove unsafe actions, set constraints, limit exploration to small changes from the current policy, and keep a way to stop it quickly.'],
    ['What fairness problem can exploration cause?', 'Similar people may be treated differently by chance. Limit the size of the differences, avoid using sensitive features, and check legal requirements first.'],
    ['How should the unit of randomisation be chosen?', 'Choose the smallest unit that avoids interference and carryover: a person if effects stay with that person, a connected group if people affect each other.'],
    ['How can drift be detected after launch?', 'Compare the policy with a holdout over time, and watch for changes in the contexts. Continued exploration shows whether another action has become better.'],
    ['What suits a problem with only 500 customers?', 'A simple rule, or a test with few arms. A model with many parameters would fit random variation in so little data.'],
    ['How can two conflicting goals be handled?', 'Combine them into one reward by stating how much of one is worth a unit of the other. Or maximise one while keeping the other above a limit.'],
    ['How does UCB differ from Thompson sampling?', 'UCB pulls the arm with the highest average-plus-bonus score. Thompson sampling draws a plausible value for each arm and pulls the highest. Because it is random, it can spread a batch across arms.'],
    ['What belongs in the state?', 'Information known when deciding that helps predict later rewards and states. If too little is included, the Markov property fails. If too much, learning needs more data.']
  ];
  const all = store.get('cards', {}); let i = -1; const box = h('div', { class: 'card', 'aria-live': 'polite' }), c = h('div', { class: 'ctl' }), st = h('p', { class: 'legend' });
  const next = () => {
    const open = C.map((_, k) => k).filter(k => all[k] !== 'ok'); st.textContent = `${C.length - open.length} of ${C.length} marked "Got it".`;
    box.textContent = ''; c.textContent = '';
    if (!open.length) { box.append(h('p', { class: 'big' }, 'All cards done.')); button(c, 'Start again', () => { C.forEach((_, k) => delete all[k]); store.set('cards', all); i = -1; next(); }, true); return; }
    i = open.find(k => k > i) ?? open[0];
    box.append(h('p', {}, h('b', {}, C[i][0])));
    button(c, 'Reveal', () => { box.append(h('p', {}, C[i][1])); c.textContent = ''; const rate = v => () => { all[i] = v; store.set('cards', all); next(); }; button(c, 'Got it', rate('ok'), true); button(c, 'Again', rate('again')); }, true);
  };
  el.append(st, box, c); next();
}
};

/* ---------- navigation ---------- */
const mods = [...document.querySelectorAll('.mod')], built = {}; let done = store.get('done', {});
function drawNav(cur) {
  const nav = $('nav'), core = mods.filter(m => +m.dataset.min), mins = core.filter(m => done[m.id]).reduce((t, m) => t + +m.dataset.min, 0);
  nav.textContent = '';
  nav.append(h('p', { class: 'name' }, 'Reinforcement learning'), h('p', { class: 'prog' }, `${mins} of 260 minutes done`));
  let k = 0; mods.forEach(m => { const min = +m.dataset.min, a = h('a', { href: '#' + m.id }, h('span', {}, (min ? ++k + '. ' : '') + m.dataset.title), h('small', {}, done[m.id] ? '✓ done' : min ? min + ' min' : '')); if (m === cur) a.setAttribute('aria-current', 'page'); nav.append(a); });
}
function route() {
  const id = location.hash.slice(1); if (id === 'main') return;
  const cur = mods.find(m => m.id === id) || mods[0];
  mods.forEach(m => m.hidden = m !== cur); drawNav(cur);
  document.title = cur.dataset.title + ' · Reinforcement learning';
  cur.querySelectorAll('.lab').forEach(l => { const k = l.id.slice(4); if (!built[k]) { built[k] = 1; labs[k](l); } });
  window.scrollTo(0, 0);
}
mods.forEach((m, i) => {
  const bar = h('div', { class: 'done' });
  if (+m.dataset.min) { const b = button(bar, '', () => { done[m.id] = !done[m.id]; store.set('done', done); lab(); drawNav(m); }); const lab = () => b.textContent = done[m.id] ? 'Mark as not done' : 'Mark as done'; lab(); }
  if (mods[i + 1]) bar.append(h('a', { href: '#' + mods[i + 1].id }, 'Next: ' + mods[i + 1].dataset.title));
  m.append(bar);
});
addEventListener('hashchange', route); route();
})();
