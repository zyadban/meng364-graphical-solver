// Turns a board (world coordinates, y up) into flat drawing primitives in pixels, and finds a free place for every label.
import type { Board, Col, El, FigEl } from '../core/types';
import type { V2 } from '../core/vec';
import { nice, num } from '../core/fmt';
import { Laid, layout, plain } from './mathtext';

export type Shape =
  | { s: 'path'; d: string; cls: string; w?: number; dash?: string; fill?: string }
  | { s: 'circle'; x: number; y: number; r: number; cls: string }
  | { s: 'hit'; d: string };
export interface Label { x: number; y: number; lines: Laid[]; w: number; h: number; c: Col; ring?: boolean }
export interface Prim { from: number; until?: number; k?: string; c: Col; solidFrom?: number; shapes: Shape[]; solid?: Shape[]; labels: Label[]; draw?: number }
export interface Scene { W: number; H: number; s: number; prims: Prim[]; grid?: { step: number; x0: number; y0: number; paper: number }; mark?: [number, number, number, number] }
export interface SceneOpts { mark?: [number, number, number, number]; W: number; H: number; font?: number; px?: number; paperK?: number; paper?: string; lens?: boolean; last?: number }

interface Box { x: number; y: number; w: number; h: number; from: number; until: number; wt: number }
interface Seg { a: V2; b: V2; from: number; until: number; wt: number }
interface Cand { x: number; y: number; cost: number }
interface Req { lines: Laid[]; cands: (w: number, h: number) => Cand[]; c: Col; prim: Prim; ring?: boolean; pr: number }

const f = (n: number) => (Math.abs(n) < 0.005 ? 0 : +n.toFixed(2));
const P = (p: V2) => `${f(p[0])} ${f(p[1])}`;
const ad = (a: V2, b: V2, k = 1): V2 => [a[0] + b[0] * k, a[1] + b[1] * k];
const ln = (a: V2) => Math.hypot(a[0], a[1]);
const un = (a: V2): V2 => { const l = ln(a) || 1; return [a[0] / l, a[1] / l]; };
const INF = 1e9;

function head(tip: V2, u: V2, L: number): { d: string; base: V2 } {
  const n: V2 = [-u[1], u[0]], b = ad(tip, u, -L), w = L * 0.36;
  return { d: `M${P(tip)}L${P(ad(b, n, w))}L${P(ad(b, u, L * 0.18))}L${P(ad(b, n, -w))}Z`, base: ad(b, u, L * 0.15) };
}
function clip(p: V2, u: V2, W: number, H: number): [V2, V2] | null {
  let a = -INF, b = INF; const m = 6;
  for (const [o, d, lo, hi] of [[p[0], u[0], m, W - m], [p[1], u[1], m, H - m]]) {
    if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return null; continue; }
    const t1 = (lo - o) / d, t2 = (hi - o) / d; a = Math.max(a, Math.min(t1, t2)); b = Math.min(b, Math.max(t1, t2));
  }
  return b > a ? [ad(p, u, a), ad(p, u, b)] : null;
}
const overlap = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
/** length of segment ab inside a box */
function inBox(a: V2, b: V2, x: number, y: number, w: number, h: number): number {
  let t0 = 0, t1 = 1; const d: V2 = [b[0] - a[0], b[1] - a[1]];
  for (const [o, v, lo, hi] of [[a[0], d[0], x, x + w], [a[1], d[1], y, y + h]]) {
    if (Math.abs(v) < 1e-9) { if (o < lo || o > hi) return 0; continue; }
    const p = (lo - o) / v, q = (hi - o) / v; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q));
  }
  return t1 > t0 ? (t1 - t0) * ln(d) : 0;
}

export function buildScene(b: Board, o: SceneOpts): Scene {
  const fs = o.font ?? 17, fig: FigEl[] = b.figure ?? [], els = b.els as El[], diagram = b.kind === 'vel' || b.kind === 'acc' || b.kind === 'force' || b.kind === 'cor';
  /* ---- frame ---- */
  const pts: V2[] = [];
  for (const e of fig) { if (e.t === 'link') pts.push(...e.pts); else if ('p' in e) pts.push(e.p); else if (e.t === 'axis') pts.push(e.a, e.b); else pts.push(e.a, e.b); }
  for (const e of els) {
    if (e.t === 'vec' || e.t === 'seg' || e.t === 'dim') pts.push(e.a, e.b); else if (e.t === 'pt') { if (e.fit !== false) pts.push(e.p); } else if (e.t === 'tri') pts.push(...e.pts);
    else if (e.t === 'ring') pts.push(ad(e.p, [e.r, e.r]), ad(e.p, [-e.r, -e.r])); else if (e.t === 'mvec') pts.push(e.p);
  }
  if (!pts.length) pts.push([0, 0]);
  const x0 = Math.min(...pts.map(p => p[0])), x1 = Math.max(...pts.map(p => p[0])), y0 = Math.min(...pts.map(p => p[1])), y1 = Math.max(...pts.map(p => p[1]));
  const bw = x1 - x0, bh = y1 - y0, arrows = els.some(e => e.t === 'mvec') || fig.some(e => e.t === 'arrow');
  const mx = Math.min(diagram ? 70 : arrows ? 72 : 60, o.W * 0.22), my = Math.min(diagram ? 44 : arrows ? 72 : 54, o.H * 0.2);
  let W = o.W, H = o.H, s: number;
  if (o.px) { s = o.px; W = Math.ceil(bw * s + 2 * mx); H = Math.ceil(bh * s + 2 * my); }
  else s = Math.min(bw > 0 ? (W - 2 * mx) / bw : INF, bh > 0 ? (H - 2 * my) / bh : INF);
  if (!(s < INF)) s = 1;
  const cx = W / 2 - ((x0 + x1) / 2) * s, cy = H / 2 + ((y0 + y1) / 2) * s;
  const T = (p: V2): V2 => [cx + p[0] * s, cy - p[1] * s], D = (u: V2): V2 => un([u[0], -u[1]]);
  const M = (fs / 17) * Math.min(1, Math.max(0.72, Math.min(W, H) / 380));

  const prims: Prim[] = [], reqs: Req[] = [], segs: Seg[] = [], boxes: Box[] = [];
  const life = (p: Prim) => ({ from: p.from, until: p.until ?? INF });
  const seg = (p: Prim, a: V2, c: V2, wt = 1) => segs.push({ a, b: c, wt, ...life(p) });
  const box = (p: Prim, x: number, y: number, r: number, wt = 3) => boxes.push({ x: x - r, y: y - r, w: 2 * r, h: 2 * r, wt, ...life(p) });
  const label = (p: Prim, lines: Laid[], c: Col, pr: number, cands: Req['cands'], ring = false) => reqs.push({ lines, cands, c, prim: p, pr, ring });
  /* candidates: beside a segment, around a point */
  const beside = (a: V2, c: V2, gap = 5, ts = [0.5, 0.38, 0.62, 0.26, 0.74]) => (w: number, h: number): Cand[] => {
    const u = un(ad(c, a, -1)), n: V2 = [-u[1], u[0]], L = ln(ad(c, a, -1)), out: Cand[] = [];
    ts.forEach((t, i) => { const q = ad(a, u, L * t); for (const k of [1, -1]) for (const g of [0, 12, 26]) { const r = Math.abs(n[0]) * w / 2 + Math.abs(n[1]) * h / 2 + gap + g; out.push({ x: q[0] + n[0] * k * r, y: q[1] + n[1] * k * r, cost: i * 2 + g * 0.9 }); } });
    return out;
  };
  const around = (q: V2, r0: number, pref = -45) => (w: number, h: number): Cand[] => {
    const out: Cand[] = [];
    for (const g of [0, 9, 20, 34]) for (let a = 0; a < 360; a += 30) { const c = Math.cos(a * Math.PI / 180), n = Math.sin(a * Math.PI / 180), d = Math.abs(((a - pref + 540) % 360) - 180); out.push({ x: q[0] + c * (r0 + g + w / 2), y: q[1] + n * (r0 + g + h / 2), cost: g * 1.1 + d * 0.015 }); }
    return out;
  };
  const arrow = (p: Prim, a: V2, c: V2, w: number, dash: string | undefined, thin: boolean): Shape[] => {
    const L = ln(ad(c, a, -1)), u = un(ad(c, a, -1)), h = Math.max(Math.min(thin ? 11 : 14 * M, L * 0.6), Math.min(5, L)), t = head(c, u, h);
    seg(p, a, c, 1.2);
    return [{ s: 'hit', d: `M${P(a)}L${P(c)}` }, { s: 'path', d: `M${P(a)}L${P(t.base)}`, cls: 'ln', w, dash }, { s: 'path', d: t.d, cls: 'fl' }];
  };
  const prim = (e: { from?: number; until?: number; k?: string; c?: Col }): Prim => { const p: Prim = { from: e.from ?? -1, until: e.until, k: e.k, c: e.c ?? 'gnd', shapes: [], labels: [] }; prims.push(p); return p; };
  const arc = (q: V2, r: number, a0: number, a1: number) => { const A = (a: number): V2 => [q[0] + r * Math.cos(a * Math.PI / 180), q[1] - r * Math.sin(a * Math.PI / 180)]; return { d: `M${P(A(a0))}A${f(r)} ${f(r)} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} ${a1 > a0 ? 0 : 1} ${P(A(a1))}`, A }; };
  const spin = (p: Prim, q: V2, sg: number, lab: string, c: Col, r: number, dash?: string) => {
    const a0 = sg > 0 ? -50 : 230, a1 = a0 + sg * 235, back = (10 / r) * 57, { A } = arc(q, r, a0, a1), body = arc(q, r, a0, a1 - sg * back * 0.8), t = a1 * Math.PI / 180, e = A(a1), pre = A(a1 - sg * back);
    void t; p.shapes.push({ s: 'hit', d: body.d }, { s: 'path', d: body.d, cls: 'ln', w: 2.4, dash }, { s: 'path', d: head(e, un(ad(e, pre, -1)), 12).d, cls: 'fl' });
    for (let i = 0; i < 8; i++) seg(p, A(a0 + (a1 - a0) * i / 8), A(a0 + (a1 - a0) * (i + 1) / 8), 1);
    label(p, [layout(lab, fs)], c, 3, around(q, r + 4, sg > 0 ? 200 : -20));
  };
  const square = (p: Prim, q: V2, u: V2, v: V2) => { const a = D(u), c = D(v), r = 9; p.shapes.push({ s: 'path', d: `M${P(ad(q, a, r))}L${P(ad(ad(q, a, r), c, r))}L${P(ad(q, c, r))}`, cls: 'rt', w: 1.3 }); };
  const hatch = (p: Prim, q: V2, u: V2, half: number, side: 1 | -1) => { // ground line with short strokes behind it
    const n: V2 = [-u[1] * side, u[0] * side]; let d = `M${P(ad(q, u, -half))}L${P(ad(q, u, half))}`;
    for (let t = -half + 2; t < half; t += 6) { const a = ad(q, u, t); d += `M${P(a)}L${P(ad(ad(a, n, 6), u, -5))}`; }
    p.shapes.push({ s: 'path', d, cls: 'hat', w: 1.3 });
  };

  /* ---- the mechanism figure ---- */
  const tagged = new Set<number>(fig.flatMap(e => e.t === 'tag' ? [e.n] : [])), LK: Record<number, Col> = { 1: 'gnd', 2: 'c2', 3: 'c3', 4: 'c4', 5: 'c5', 6: 'c6' }, lc = (n: number) => (b.cols?.[n] ?? LK[n] ?? 'gnd') as Col;
  const tag = (p: Prim, n: number, cands: Req['cands']) => { tagged.add(n); const l = layout(String(n), fs * 0.82); label(p, [l], lc(n), 6, (w, h) => cands(w + 8, h + 6), true); };
  const order = ['axis', 'ground', 'slider', 'block', 'link', 'dim', 'angle', 'len', 'tag', 'joint', 'arrow', 'spin'];
  const late: (() => void)[] = [];
  for (const e of [...fig].sort((a, c) => order.indexOf(a.t) - order.indexOf(c.t))) {
    const p = prim({});
    if (e.t === 'axis') { p.shapes.push({ s: 'path', d: `M${P(T(e.a))}L${P(T(e.b))}`, cls: 'axis', w: 1.1, dash: '12 4 2 4' }); seg(p, T(e.a), T(e.b), 0.35); }
    else if (e.t === 'ground') {
      const q = T(e.p), a = (e.a ?? 0) * Math.PI / 180, dn: V2 = [Math.sin(a), Math.cos(a)], u: V2 = [Math.cos(a), -Math.sin(a)], r = 10 * M, c = ad(q, dn, 15 * M);
      p.shapes.push({ s: 'path', d: `M${P(ad(c, u, -r))}L${P(ad(q, u, -r))}A${f(r)} ${f(r)} 0 0 1 ${P(ad(q, u, r))}L${P(ad(c, u, r))}Z`, cls: 'brk', w: 1.3 }); hatch(p, c, u, 18 * M, 1); box(p, c[0], c[1] - 4, 13 * M, 2);
    } else if (e.t === 'slider' || e.t === 'block') {
      const q = T(e.p), a = -e.a * Math.PI / 180, u: V2 = [Math.cos(a), Math.sin(a)], n: V2 = [-u[1], u[0]], big = e.t === 'slider', w = (big ? 21 : 17) * M, h = (big ? 13 : 9) * M, cr = (i: number, j: number) => ad(ad(q, u, i * w), n, j * h);
      p.c = e.t === 'block' ? 'aux' : e.n ? lc(e.n) : 'aux';
      p.shapes.push({ s: 'path', d: `M${P(cr(-1, -1))}L${P(cr(1, -1))}L${P(cr(1, 1))}L${P(cr(-1, 1))}Z`, cls: 'sld', w: 1.8 }); box(p, q[0], q[1], h, 1.5);
      if (e.t === 'slider' && e.guide && e.guide !== 'none') { const low = n[1] > 0 ? 1 : -1; hatch(p, ad(q, n, low * (h + 2)), u, w * 1.45, low === 1 ? 1 : -1); if (e.guide === 'both') hatch(p, ad(q, n, -low * (h + 2)), u, w * 1.45, low === 1 ? -1 : 1); }
      if (e.n && e.t === 'slider' && b.kind === 'mech') { const n0 = e.n; late.push(() => { if (!tagged.has(n0)) tag(p, n0, around(q, w + 2, -60)); }); }
    } else if (e.t === 'link') {
      const q = e.pts.map(T), d = 'M' + q.map(P).join('L') + (e.plate ? 'Z' : ''); p.c = lc(e.n);
      if (e.plate) p.shapes.push({ s: 'path', d, cls: 'plate', w: 4.5 * M }); else p.shapes.push({ s: 'path', d, cls: 'lkb', w: 6.5 * M });
      for (let i = 0; i + 1 < q.length || (e.plate && i < q.length); i++) seg(p, q[i], q[(i + 1) % q.length], 2);
      if (b.kind === 'mech' && !tagged.has(e.n)) tag(p, e.n, e.plate ? () => [{ x: q.reduce((a, c) => a + c[0], 0) / q.length, y: q.reduce((a, c) => a + c[1], 0) / q.length, cost: 0 }, ...beside(q[0], q[1], 4)(20, 20)] : (w, h) => [...beside(q[0], q[1], 4, [0.5, 0.66, 0.34, 0.78, 0.22])(w, h), ...around([(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2], 26)(w, h).map(z => ({ ...z, cost: z.cost + 16 }))]);
    } else if (e.t === 'len') { p.c = lc(e.n); label(p, [plain(e.lab, fs * 0.82)], p.c, 5, beside(T(e.a), T(e.b), 4, [0.5, 0.38, 0.62, 0.26, 0.74, 0.14, 0.86])); }
    else if (e.t === 'dim') {
      const a = T(e.a), c = T(e.b), u = un(ad(c, a, -1)), off = (e.off ?? 0) * 24 * M, n: V2 = [u[1], -u[0]], A = ad(a, n, off), C = ad(c, n, off), L = ln(ad(c, a, -1)); p.c = 'aux';
      if (L < 1) continue;
      let d = `M${P(A)}L${P(C)}`; if (off) { const g = Math.sign(off); d += `M${P(ad(a, n, g * 5))}L${P(ad(A, n, g * 4))}M${P(ad(c, n, g * 5))}L${P(ad(C, n, g * 4))}`; }
      p.shapes.push({ s: 'path', d, cls: 'dim', w: 1 }, { s: 'path', d: head(C, u, Math.min(9, L / 2)).d + head(A, [-u[0], -u[1]], Math.min(9, L / 2)).d, cls: 'dimh' }); seg(p, A, C, 0.8);
      label(p, [plain(e.lab, fs * 0.78)], 'gnd', 5, beside(A, C, 3, [0.5, 0.35, 0.65]));
    } else if (e.t === 'angle') {
      const q = T(e.p), r = 30 * M * (e.r ?? 1); let a1 = e.a1; while (a1 - e.a0 > 360) a1 -= 360; while (a1 - e.a0 < -360) a1 += 360; p.c = e.c ?? 'gnd';
      if (Math.abs(a1 - e.a0) < 1) continue;
      const A = arc(q, r, e.a0, a1), sg = Math.sign(a1 - e.a0), en = A.A(a1), pre = A.A(a1 - sg * 14); p.shapes.push({ s: 'path', d: A.d, cls: 'ln', w: 1.5 }, { s: 'path', d: head(en, un(ad(en, pre, -1)), 8).d, cls: 'fl' });
      const m = (e.a0 + a1) / 2 * Math.PI / 180; label(p, [plain(e.lab, fs * 0.82)], p.c, 4, (w, h) => [0, 8, 18, 30].flatMap(g => [0, 0.35, -0.35].map(t => { const c: V2 = [Math.cos(m + t), -Math.sin(m + t)], R = r + 5 + g + Math.abs(c[0]) * w / 2 + Math.abs(c[1]) * h / 2; return { x: q[0] + c[0] * R, y: q[1] + c[1] * R, cost: g + Math.abs(t) * 6 }; })));
      for (let i = 0; i < 6; i++) seg(p, A.A(e.a0 + (a1 - e.a0) * i / 6), A.A(e.a0 + (a1 - e.a0) * (i + 1) / 6), 0.8);
    } else if (e.t === 'tag') tag(p, e.n, around(T(e.p), 4));
    else if (e.t === 'joint') {
      const q = T(e.p), r = (e.bare ? 4 : 6) * M; p.c = e.c ?? 'gnd';
      if (e.cg) { const R = 7 * M; p.shapes.push({ s: 'circle', x: q[0], y: q[1], r: R, cls: 'cg' }, { s: 'path', d: `M${P(q)}L${P(ad(q, [0, -R]))}A${f(R)} ${f(R)} 0 0 1 ${P(ad(q, [R, 0]))}ZM${P(q)}L${P(ad(q, [0, R]))}A${f(R)} ${f(R)} 0 0 1 ${P(ad(q, [-R, 0]))}Z`, cls: 'cgq' }); }
      else p.shapes.push({ s: 'circle', x: q[0], y: q[1], r, cls: e.bare ? 'dot' : 'jnt' });
      box(p, q[0], q[1], r + 1, 4); label(p, [layout(e.lab, fs * 1.08)], p.c, 1, around(q, r + 3, -120));
    } else if (e.t === 'arrow') {
      const q = T(e.p), u = D(e.u), L = 52 * M, a = e.head ? ad(q, u, -L) : q, c = e.head ? q : ad(q, u, L); p.c = e.c; p.shapes.push(...arrow(p, a, c, 3.4, undefined, false)); label(p, [layout(e.lab, fs)], e.c, 3, beside(a, c));
    } else if (e.t === 'spin') { p.c = e.c; spin(p, T(e.p), e.s, e.lab, e.c, 24 * M * (e.r ?? 1)); }
  }

  /* ---- what the steps draw ---- */
  /* an arrow that would lie on top of a link is moved a little to its outer side */
  const bars = fig.flatMap(e => e.t === 'link' ? e.pts.slice(1).map((x, i) => [T(e.pts[i]), T(x)] as [V2, V2]) : []);
  const clear = (q: V2, u: V2, L: number, both: boolean): V2 => {
    for (const [a, c] of bars) {
      const w = un(ad(c, a, -1)); if (Math.abs(w[0] * u[1] - w[1] * u[0]) > 0.12) continue;
      const m = ad(q, u, L / 2), on = (z: V2) => { const d = ad(z, a, -1), t = d[0] * w[0] + d[1] * w[1]; return t > -2 && t < ln(ad(c, a, -1)) + 2 && Math.abs(d[0] * w[1] - d[1] * w[0]) < 6; };
      if (!on(m) && !(both && on(ad(q, u, -L / 2)))) continue;
      const n: V2 = [-w[1], w[0]], mid: V2 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], k = (mid[0] - W / 2) * n[0] + (mid[1] - H / 2) * n[1] >= 0 ? 1 : -1;
      return ad(q, n, 11 * M * k);
    }
    return q;
  };
  let paperPx = 0; const scale = b.scale;
  const K = o.paperK ?? scale?.k ?? 1, unit = o.paper ?? scale?.paper ?? '';
  if (scale) paperPx = s / K; // pixels for one paper unit
  let prev = -2, nth = 0;
  for (const e of els) {
    const p = prim(e); nth = e.from === prev ? nth + 1 : 0; prev = e.from; p.draw = nth;
    if (e.t === 'vec') {
      const a = T(e.a), c = T(e.b), L = ln(ad(c, a, -1)); p.solidFrom = e.solidFrom;
      const w = e.thin ? 1.5 : 3.1 * M; p.shapes = arrow(p, a, c, w, e.dash ? (e.thin ? '7 5' : '8 5') : undefined, !!e.thin);
      if (e.dash && e.solidFrom !== undefined) p.solid = p.shapes.map(x => x.s === 'path' ? { ...x, dash: undefined } : x);
      if (e.lab) { const lines = [layout(e.lab, fs)]; if (e.L && scale && o.lens !== false) lines.push(plain(`${num(Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) * K)} ${unit}`, fs * 0.72)); label(p, lines, e.c, e.thin ? 4 : 2, L > 14 ? (w, h) => [...beside(a, c)(w, h), ...around([(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], 22)(w, h).map(z => ({ ...z, cost: z.cost + 14 }))] : around([(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], 8)); }
    } else if (e.t === 'line') {
      const u = D(e.u), r = clip(T(e.p), u, W, H); if (!r) continue;
      p.shapes.push({ s: 'path', d: `M${P(r[0])}L${P(r[1])}`, cls: 'con', w: 1.3, dash: '9 4 2 4' }); seg(p, r[0], r[1], 0.45);
      if (e.lab) label(p, [layout(e.lab, fs * 0.82)], e.c, 7, beside(r[0], r[1], 3, [0.12, 0.88, 0.2, 0.8, 0.3, 0.7]));
    } else if (e.t === 'seg') { const a = T(e.a), c = T(e.b); p.shapes.push({ s: 'hit', d: `M${P(a)}L${P(c)}` }, { s: 'path', d: `M${P(a)}L${P(c)}`, cls: 'ln', w: e.w ?? 1.6, dash: e.dash ? '6 4' : undefined }); seg(p, a, c, 1); if (e.lab) label(p, [layout(e.lab, fs * 0.9)], e.c, 4, beside(a, c)); }
    else if (e.t === 'pt') { const q = T(e.p); if (q[0] < -5 || q[0] > W + 5 || q[1] < -5 || q[1] > H + 5) continue; p.shapes.push({ s: 'circle', x: q[0], y: q[1], r: e.pole ? 5.5 : 4.2, cls: e.pole ? 'jnt' : 'dot' }); box(p, q[0], q[1], 5, 4); if (e.lab) label(p, [layout(e.lab, fs * 1.1)], e.c, 1, around(q, 7, -120)); }
    else if (e.t === 'right') square(p, T(e.p), e.u, e.v);
    else if (e.t === 'tri') {
      const q = e.pts.map(T); p.shapes.push({ s: 'path', d: 'M' + q.map(P).join('L') + 'Z', cls: e.wrong ? 'triw' : 'tri', w: 1.6, dash: e.wrong ? '5 4' : undefined }); for (let i = 0; i < 3; i++) seg(p, q[i], q[(i + 1) % 3], 0.5);
      if (e.wrong) { const c: V2 = [(q[0][0] + q[1][0] + q[2][0]) / 3, (q[0][1] + q[1][1] + q[2][1]) / 3], r = 11; p.shapes.push({ s: 'path', d: `M${P(ad(c, [-r, -r]))}L${P(ad(c, [r, r]))}M${P(ad(c, [r, -r]))}L${P(ad(c, [-r, r]))}`, cls: 'cross', w: 4 }); label(p, [plain('mirrored: wrong', fs * 0.72)], 'aux', 6, around(c, 14, 90)); }
    } else if (e.t === 'spin') spin(p, T(e.p), e.s, e.lab, e.c, 25 * M * (e.r !== undefined && b.kind !== 'cor' ? e.r : 1), e.dash ? '6 4' : undefined);
    else if (e.t === 'ring') { const q = T(e.p), r = e.r * s; p.shapes.push({ s: 'circle', x: q[0], y: q[1], r, cls: 'ring' }); for (let i = 0; i < 16; i++) { const A = (t: number): V2 => [q[0] + r * Math.cos(t * Math.PI / 8), q[1] + r * Math.sin(t * Math.PI / 8)]; seg(p, A(i), A(i + 1), 0.5); } }
    else if (e.t === 'dim') { const a = T(e.a), c = T(e.b), u = un(ad(c, a, -1)), L = ln(ad(c, a, -1)); if (L < 1) continue; p.shapes.push({ s: 'hit', d: `M${P(a)}L${P(c)}` }, { s: 'path', d: `M${P(a)}L${P(c)}`, cls: 'ln', w: 1.5 }, { s: 'path', d: head(c, u, Math.min(9, L / 2)).d + head(a, [-u[0], -u[1]], Math.min(9, L / 2)).d, cls: 'fl' }); seg(p, a, c, 1); label(p, [layout(e.lab, fs)], e.c, 3, beside(a, c)); }
    else if (e.t === 'mvec') {
      const u = D(e.u), L = 62 * M * e.m, q = clear(T(e.p), e.head ? [-u[0], -u[1]] : u, L, !!e.both);
      if (e.both) { const a = ad(q, u, -L * 0.72), c = ad(q, u, L * 0.72), h1 = head(c, u, 12), h2 = head(a, [-u[0], -u[1]], 12); p.shapes.push({ s: 'hit', d: `M${P(a)}L${P(c)}` }, { s: 'path', d: `M${P(h2.base)}L${P(h1.base)}`, cls: 'ln', w: 2.2, dash: '7 5' }, { s: 'path', d: h1.d + h2.d, cls: 'fl' }); seg(p, a, c, 1); label(p, [layout(e.lab, fs)], e.c, 2, (w, h) => [...around(c, 4, Math.atan2(u[1], u[0]) * 57.3)(w, h), ...around(a, 4, Math.atan2(-u[1], -u[0]) * 57.3)(w, h)]); }
      else { const a = e.head ? ad(q, u, -L) : q, c = e.head ? q : ad(q, u, L), far = e.head ? a : c, v: V2 = e.head ? [-u[0], -u[1]] : u; p.shapes.push(...arrow(p, a, c, 3 * M, e.dash ? '8 5' : undefined, false)); label(p, [layout(e.lab, fs)], e.c, 2, (w, h) => [...beside(a, c, 5, [0.6, 0.5, 0.75])(w, h), ...around(far, 4, Math.atan2(v[1], v[0]) * 57.3)(w, h)]); }
    } else if (e.t === 'note') label(p, [plain(e.text, fs * 0.8)], e.c, 5, around(T(e.p), 4));
  }
  late.forEach(g => g());

  /* ---- the part that the close-up panel shows ---- */
  let mark: Scene['mark'];
  if (o.mark) { const a = T([o.mark[0], o.mark[3]]), c = T([o.mark[2], o.mark[1]]); mark = [a[0] - 9, a[1] - 9, c[0] - a[0] + 18, c[1] - a[1] + 18]; }

  /* ---- labels: cheapest free place, most important first ---- */
  const meetsLife = (a: { from: number; until: number }, c: { from: number; until: number }) => a.from < c.until && c.from < a.until;
  reqs.sort((a, c) => a.pr - c.pr);
  for (const r of reqs) {
    const pad = r.ring ? 4 : 1.5, w = Math.max(...r.lines.map(l => l.w)) + 2 * pad, h = r.lines.reduce((t, l) => t + l.up + l.down, 0) + (r.lines.length - 1) * 2 + 2 * pad, life0 = life(r.prim);
    let best: Cand | null = null, bc = INF;
    for (const c of r.cands(w, h)) {
      const x = c.x - w / 2, y = c.y - h / 2; let cost = c.cost;
      const out = Math.max(0, 3 - x) + Math.max(0, 3 - y) + Math.max(0, x + w - W + 3) + Math.max(0, y + h - H + 3); cost += out * 12;
      for (const z of boxes) if (cost < bc && meetsLife(life0, z)) cost += overlap({ x, y, w, h }, z) * z.wt * 0.35;
      for (const z of segs) if (cost < bc && meetsLife(life0, z)) cost += inBox(z.a, z.b, x, y, w, h) * z.wt * 1.4;
      if (cost < bc) { bc = cost; best = c; }
    }
    if (!best) continue;
    const x = Math.min(Math.max(best.x - w / 2, 1), W - w - 1), y = Math.min(Math.max(best.y - h / 2, 1), H - h - 1);
    const g = r.ring ? 6 : 1; boxes.push({ x: x - g, y: y - g, w: w + 2 * g, h: h + 2 * g, wt: 6, ...life0 }); r.prim.labels.push({ x, y, w, h, lines: r.lines, c: r.c, ring: r.ring });
  }
  /* ---- squared paper: one square is a round number of paper units ---- */
  let grid: Scene['grid'];
  if (scale && paperPx > 0) { const paper = o.px ? (unit === 'mm' ? 10 : 1) : nice(34 / paperPx), o0 = T([0, 0]), step = paper * paperPx; if (step > 12) grid = { step, x0: ((o0[0] % step) + step) % step, y0: ((o0[1] % step) + step) % step, paper }; }
  return { W, H, s, prims, grid, mark };
}

/** Several very short vectors next to very long ones (3.15): the same corner again as its own board, enlarged. */
export function closeUp(b: Board): { board: Board; of: [number, number, number, number] } | null {
  if (!b.scale) return null;
  const vs = b.els.flatMap(e => e.t === 'vec' ? [{ a: e.a, b: e.b, L: ln(ad(e.b, e.a, -1)) }] : []); type Vs = typeof vs; if (vs.length < 5) return null;
  const bound = (l: Vs) => { const q = l.flatMap(v => [v.a, v.b]); return [Math.min(...q.map(p => p[0])), Math.min(...q.map(p => p[1])), Math.max(...q.map(p => p[0])), Math.max(...q.map(p => p[1]))] as [number, number, number, number]; };
  const A = bound(vs), E = Math.max(A[2] - A[0], A[3] - A[1]), max = Math.max(...vs.map(v => v.L)), ok = (r: number[]) => Math.max(r[2] - r[0], r[3] - r[1]) < 0.3 * E;
  let set = vs.filter(v => v.L > 1e-9 * max && v.L < 0.09 * E && v.L < 0.15 * max); if (set.length < 3 || !ok(bound(set))) return null;
  for (let more = true; more;) { more = false; const r = bound(set), m = 0.02 * E; for (const v of vs) if (!set.includes(v) && [v.a, v.b].some(p => p[0] > r[0] - m && p[0] < r[2] + m && p[1] > r[1] - m && p[1] < r[3] + m) && ok(bound([...set, v]))) { set = [...set, v]; more = true; break; } }
  const r = bound(set), m = 1e-6 * E, inR = (p: V2) => p[0] >= r[0] - m && p[0] <= r[2] + m && p[1] >= r[1] - m && p[1] <= r[3] + m;
  const els = b.els.flatMap((e): El[] => e.t === 'vec' ? (inR(e.a) && inR(e.b) ? [e] : []) : e.t === 'pt' || e.t === 'right' || e.t === 'line' ? (inR(e.p) ? [e] : []) : e.t === 'tri' ? (e.pts.every(inR) ? [e] : []) : []);
  return { board: { ...b, id: b.id + '+', title: { en: 'Close-up of the small vectors', ar: 'تكبير المتجهات القصيرة' }, els }, of: r };
}
