// Multiple-choice quiz with new valid numbers. The same problem and seed always give the same quiz.
import { Bi, bi, ConfigError } from './geom';
import { V2, ang, len, sub } from './vec';
import { num, uTex } from './fmt';
import { defaults, Problem, solve, Solved } from './problem';
import { quizCode } from './code';
import type { Ask, Board, El, P, Param, Qty } from './types';

export interface Opt { ok: boolean; label?: Bi; board?: Board; ang?: number; spin?: number; msg?: Bi }
export interface Question { kind: 'poly' | 'val' | 'ang' | 'spin'; prompt: Bi; opts: Opt[]; explain: Bi; eq?: string; answer?: string; step: number; k?: string; boards: string[] }
export interface Quiz { code: string; seed: string; pb: Problem; p: P; sol: Solved; qs: Question[] }

type Rnd = () => number;
function rngOf(text: string): Rnd {
  let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const shuffle = <T,>(a: T[], r: Rnd): T[] => { const o = [...a]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };

/* ---------- new numbers ---------- */
function roundStep(def: number): number { const x = Math.abs(def) / 20, e = Math.floor(Math.log10(x)), m = x / 10 ** e; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * 10 ** e; }
function vary(d: Param, r: Rnd, tame: number): number {
  if (d.choice || d.def === 0) return d.def;
  if (d.group === 'angle' || d.unit === '°') return Math.round(d.def + (r() - 0.5) * 36 * tame) + 0;
  const w = d.group === 'len' ? 0.36 * tame : 0.9, st = roundStep(d.def), flip = d.sign && r() < 0.35 * tame ? -1 : 1;
  return flip * Math.sign(d.def) * Number((Math.max(st, Math.round(Math.abs(d.def) * (1 + (r() - 0.5) * w) / st) * st)).toPrecision(6));
}
const scaled = (s: Solved) => Object.values(s.s.boards).filter(b => b.scale && !b.id.startsWith('Fsum') && s.s.steps.some(x => !x.extra && x.boards.includes(b.id)));
const vecs = (b: Board) => b.els.flatMap(e => e.t === 'vec' && e.until === undefined ? [{ e, v: sub(e.b, e.a) }] : []);
const ratio = (b: Board) => { const l = vecs(b).map(x => len(x.v)).filter(x => x > 0); return Math.min(...l) / Math.max(...l); };
/** the drawing must stay readable and the answers must stay in a normal range */
function healthy(s: Solved, base: Solved): boolean {
  if (s.s.steps.length !== base.s.steps.length) return false; // a special case such as parallel forces
  const b0 = Object.fromEntries(scaled(base).map(b => [b.id, ratio(b)]));
  for (const b of scaled(s)) if (ratio(b) < Math.min(0.08, 0.6 * (b0[b.id] ?? 0.1))) return false;
  for (const k of s.pb.results) { const a = Math.abs(s.s.q[k].val), c = Math.abs(base.s.q[k]?.val ?? 0); if (c > 0 && (a < 0.1 * c || a > 8 * c)) return false; }
  return true;
}

/* ---------- polygons ---------- */
type Map2 = (v: V2) => V2;
const TURN: Record<string, Map2> = { back: v => [-v[0], -v[1]], left: v => [-v[1], v[0]], right: v => [v[1], -v[0]], flipX: v => [-v[0], v[1]], flipY: v => [v[0], -v[1]] };
function polyBoard(b: Board, m: Map2): Board {
  const force = b.kind === 'force', els = b.els.flatMap((e): El[] => e.until !== undefined ? [] : e.t === 'vec' ? [{ ...e, a: m(e.a), b: m(e.b), L: undefined, lab: force ? e.lab : undefined, dash: false, solidFrom: undefined, from: 0, k: undefined }] : e.t === 'pt' ? [{ ...e, p: m(e.p), from: 0, k: undefined }] : []);
  return { ...b, els, scale: undefined };
}
function polyQuestion(b: Board, step: number, r: Rnd): Question | null {
  const list = vecs(b), max = Math.max(...list.map(x => len(x.v)));
  const apart = (f: Map2, g: Map2) => Math.max(...list.map(x => len(sub(f(x.v), g(x.v))))) > 0.3 * max;
  const kind = b.kind, T = (k: string): Bi => {
    if (k === 'back') return kind === 'vel' ? bi('Every arrow is reversed. This polygon belongs to the opposite rotation.', 'كل الأسهم معكوسة. هذا المضلع للدوران المعاكس.') : kind === 'acc' ? bi('Every arrow is reversed, so each $a^n$ points away from its centre. It must point toward the centre.', 'كل الأسهم معكوسة، فتتجه كل $a^n$ بعيدًا عن مركزها، والصحيح أن تتجه نحو المركز.') : bi('Every arrow is reversed. The known force has a fixed direction, so start from it.', 'كل الأسهم معكوسة. القوة المعلومة اتجاهها ثابت، فابدأ منها.');
    if (k === 'left' || k === 'right') return kind === 'vel' ? bi('This one is turned by 90°: the velocities were drawn along the links. They must be perpendicular to them.', 'هذا المضلع مُدار 90°: رُسمت السرعات على امتداد الـ links والصحيح أن تكون عمودية عليها.') : kind === 'acc' ? bi('This one is turned by 90°: the normal and tangential directions were swapped.', 'هذا المضلع مُدار 90°: تبدّل الاتجاه العمودي بالمماسي.') : bi('This one is turned by 90°: the sides are perpendicular to the lines of action. They must be parallel to them.', 'هذا المضلع مُدار 90°: الأضلاع عمودية على خطوط العمل والصحيح أن تكون موازية لها.');
    return bi('This is a mirror image. The lengths are right, but the directions do not match the mechanism.', 'هذه صورة معكوسة كالمرآة. الأطوال صحيحة لكن الاتجاهات لا تطابق الآلية.');
  };
  const used: Map2[] = [v => v], wrong: Opt[] = [];
  for (const k of ['back', ...shuffle(['flipX', 'flipY'], r), ...shuffle(['left', 'right'], r)]) if (wrong.length < 3 && used.every(u => apart(u, TURN[k]))) { used.push(TURN[k]); wrong.push({ ok: false, board: polyBoard(b, TURN[k]), msg: T(k) }); }
  if (wrong.length < 3) return null;
  const nm = b.kind === 'vel' ? bi('velocity polygon', 'مضلع السرعة') : b.kind === 'acc' ? bi('acceleration polygon', 'مضلع التسارع') : b.title;
  return { kind: 'poly', step, boards: [], opts: shuffle([{ ok: true, board: polyBoard(b, v => v) }, ...wrong], r),
    prompt: b.kind === 'force' ? bi(`${b.title.en}: which one is correct?`, `${b.title.ar}: أيها الصحيح؟`) : bi(`Which ${nm.en} is correct for this mechanism?`, `أي ${nm.ar} صحيح لهذه الآلية؟`),
    explain: b.kind === 'vel' ? bi('Check one side first: a velocity is perpendicular to its link and follows the rotation of the crank.', 'افحص ضلعًا واحدًا أولًا: السرعة عمودية على الـ link وتتبع دوران الكرنك.') : b.kind === 'acc' ? bi('Check the crank first: $a^n$ is parallel to the crank and points to its fixed pivot.', 'افحص الكرنك أولًا: $a^n$ موازية للكرنك وتتجه نحو مفصله الثابت.') : bi('Check the known force first, then each side must be parallel to its line of action, arrows head to tail.', 'افحص القوة المعلومة أولًا، ثم كل ضلع يوازي خط عمل قوته والأسهم رأس لذيل.') };
}

/* ---------- values, angles, senses ---------- */
const same = (x: number, y: number, t: number) => Math.abs(x - y) <= t * Math.max(Math.abs(x), Math.abs(y));
function valQuestion(a: Ask, q: Qty, s: Solved, step: number, boards: string[], r: Rnd): Question | null {
  const v = Math.abs(q.val), take: { val: number; msg: Bi }[] = []; if (!(v > 0)) return null;
  const add = (x: number, msg: Bi) => { if (take.length < 3 && x > 0 && Number.isFinite(x) && x < 50 * v && x > v / 50 && [v, ...take.map(t => t.val)].every(y => !same(x, y, 0.14))) take.push({ val: x, msg }); };
  for (const m of shuffle(a.mist ?? [], r).slice(0, 2)) add(Math.abs(m.val), m.msg);
  for (const o of shuffle(Object.values(s.s.q).filter(o => o.k !== q.k && o.unit === q.unit && o.kind === q.kind && !(s.s.steps.find(x => x.keys.includes(o.k))?.extra)), r)) add(Math.abs(o.val), bi(`That is $${o.tex}$, not $${q.tex}$.`, `هذه $${o.tex}$ وليست $${q.tex}$.`));
  const off = bi('This value does not fit the equation. Measure the vector again and check the scale.', 'هذه القيمة لا تحقق المعادلة. قِس المتجه مرة أخرى وراجع المقياس.');
  for (const k of shuffle([0.5, 2, 1.4, 0.7, 1.75], r)) add(v * k, off);
  if (take.length < 3) return null;
  const L = (x: number): Bi => { const t = `$${num(Number(x.toPrecision(4)))}${uTex(q.unit)}$`; return bi(t, t); };
  const nm = `$${q.tex}$`, read = a.prompt.en.includes('ruler reads');
  return { kind: 'val', step, k: q.k, boards, eq: a.hint2, explain: read ? bi('Measure the arrow on the squared paper, then change the length back with the scale.', 'قِس السهم على الورق المربّع، ثم حوّل الطول إلى القيمة الحقيقية بالمقياس.') : a.hint1, answer: `${q.tex} = ${num(v)}${uTex(q.unit)}`,
    prompt: q.kind === 'vec' ? bi(`The magnitude of ${nm} is`, `مقدار ${nm} يساوي`) : bi(`The value of ${nm} is`, `قيمة ${nm} تساوي`), opts: shuffle([{ ok: true, label: L(v) }, ...take.map(t => ({ ok: false, label: L(t.val), msg: t.msg }))], r) };
}
function angQuestion(a: Ask, q: Qty, step: number, boards: string[], r: Rnd): Question | null {
  if (!q.vec || !(len(q.vec) > 0)) return null;
  const t = ((ang(q.vec) % 360) + 360) % 360, W = (x: number) => ((x % 360) + 360) % 360, take: { x: number; msg: Bi }[] = [];
  const gap = (x: number, y: number) => Math.abs(W(x - y + 180) - 180), add = (x: number, msg: Bi) => { if (take.length < 3 && [t, ...take.map(z => z.x)].every(y => gap(W(x), y) > 14)) take.push({ x: W(x), msg }); };
  add(t + 180, a.dirMist?.find(m => m.off === 180)?.msg ?? bi('Opposite sense.', 'عكس الاتجاه.'));
  add(-t, bi('This angle was measured clockwise. Angles are measured counter-clockwise from the positive $x$ axis.', 'قيست هذه الزاوية مع عقارب الساعة. الزوايا تُقاس عكس عقارب الساعة من محور $x$ الموجب.'));
  const side = a.dirMist?.find(m => m.off === 90)?.msg ?? bi('That is at 90° to the right direction.', 'هذا الاتجاه يصنع 90° مع الصحيح.');
  for (const o of shuffle([90, -90], r)) add(t + o, side);
  const D = (x: number): Bi => { const z = `${num(Math.round(x * 10) / 10)}°`; return bi(z, z); };
  return { kind: 'ang', step, k: q.k, boards, eq: a.hint2, explain: a.hint1, answer: `\\theta = ${num(Math.round(t * 10) / 10)}^{\\circ}`, prompt: bi(`The angle of $${q.tex}$, counter-clockwise from the positive $x$ axis, is`, `زاوية $${q.tex}$، عكس عقارب الساعة من محور $x$ الموجب، تساوي`),
    opts: shuffle([{ ok: true, label: D(t), ang: t }, ...take.map(z => ({ ok: false, label: D(z.x), ang: z.x, msg: z.msg }))], r) };
}
function spinQuestion(a: Ask, q: Qty, step: number, boards: string[]): Question | null {
  if (!a.spin) return null; const s = a.spin;
  return { kind: 'spin', step, k: q.k, boards, eq: a.hint2, explain: a.hint1, answer: `${q.tex} = ${num(Math.abs(q.val))}${uTex(q.unit)}\\;\\text{${s > 0 ? 'CCW' : 'CW'}}`, prompt: bi(`The sense of $${q.tex}$ is`, `اتجاه $${q.tex}$ هو`),
    opts: [1, -1].map(x => ({ ok: x === s, spin: x, label: x > 0 ? bi('counter-clockwise (CCW)', 'عكس عقارب الساعة (CCW)') : bi('clockwise (CW)', 'مع عقارب الساعة (CW)'), msg: x === s ? undefined : a.dirMist?.[0]?.msg ?? bi('CW and CCW are swapped.', 'الاتجاهان CW و CCW معكوسان.') })) };
}

export function makeQuiz(pb: Problem, seed: string): Quiz {
  const code = quizCode(pb.id, seed), r = rngOf(code), base = solve(pb, defaults(pb)); let sol: Solved | null = null;
  for (let i = 0; i < 400 && !sol; i++) {
    const p = defaults(pb), tame = i < 200 ? 1 : 0.4; for (const d of pb.params) p[d.k] = vary(d, r, tame);
    try { const s = solve(pb, p); if (healthy(s, base)) sol = s; } catch (e) { if (!(e instanceof ConfigError)) throw e; }
  }
  sol ??= base;
  const boards = scaled(sol), polys: Question[] = [], vals: Question[] = [], angs: Question[] = [], spins: Question[] = [], given = new Set<string>();
  for (const b of boards) { const first = sol.s.steps.find(x => x.boards.includes(b.id))!; const q = polyQuestion(b, first.i, r); if (q) polys.push(q); }
  for (const st of sol.s.steps) {
    if (st.extra) continue;
    /* only the newest diagram is shown beside the question */
    const bd = [...st.boards].reverse().find(b => sol!.s.boards[b].scale), show = ['mech', ...(bd ? [bd] : [])];
    for (const a of st.asks) {
      const q = a.k && !a.choices ? sol.s.q[a.k] : undefined; if (!q || given.has(q.k) || a.id.endsWith('-scale')) continue; given.add(q.k);
      if (a.val !== undefined) { const x = valQuestion(a, q, sol, st.i, show, r); if (x) vals.push(x); }
      if (a.ang !== undefined) { const x = angQuestion(a, q, st.i, show, r); if (x) angs.push(x); }
      if (a.spin) { const x = spinQuestion(a, q, st.i, show); if (x) spins.push(x); }
    }
  }
  /* what the problem asks for comes first, then the rest */
  const pick = (l: Question[], n: number, not: Question[] = []) => { const main = new Set(pb.results), skip = new Set(not.map(x => x.k)), o = shuffle(l, r).sort((a, b) => Number(main.has(b.k!)) - Number(main.has(a.k!)) + 2 * (Number(skip.has(a.k)) - Number(skip.has(b.k)))); return o.slice(0, n); };
  const A = shuffle(polys, r).sort((a, b) => (pb.ch === 3 ? a.step - b.step : 0)).slice(0, 2), V = pick(vals, 4), G = pick(angs, 2, V), S = pick(spins, 2);
  /* short problems: take more of what is left until there are 8 questions */
  const got = [...A, ...V, ...G, ...S]; for (const x of [...pick(vals, 99), ...pick(angs, 99, V), ...pick(spins, 99), ...polys]) if (got.length < 8 && !got.includes(x)) got.push(x);
  const order = { poly: 0, val: 1, ang: 2, spin: 3 };
  return { code, seed, pb, p: sol.p, sol, qs: got.sort((a, b) => a.step - b.step || order[a.kind] - order[b.kind]) };
}
