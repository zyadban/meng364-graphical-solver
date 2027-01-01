import { V2, dist, len, sub } from './vec';
import { Bi, bi, ConfigError } from './geom';
import { ForceScript } from './force';
import { num } from './fmt';
import type { CheckOut, Figure, Geo, LinkDef, P, Param, ScaleRef, Units } from './types';

export interface Problem {
  id: string; ch: 3 | 4; slide: string; title: Bi; topic: Bi;
  /** statement with the live numbers */
  text: (p: P) => Bi; find: string;
  params: Param[]; presets?: { id: string; label: Bi; p: P }[];
  units: Units; scale: { v?: ScaleRef; a?: ScaleRef; F?: ScaleRef };
  links: Record<number, LinkDef>; fixed: string[]; names?: Record<string, string>;
  geo: (p: P) => Geo; fig: (g: Geo, p: P) => Figure;
  solve: (s: ForceScript, p: P, g: Geo) => void;
  /** the independent solver; keys match the quantities of the script */
  check: (g: Geo, p: P) => CheckOut;
  /** keys shown in the results table */
  results: string[];
}

export interface Solved { pb: Problem; p: P; geo: Geo; s: ForceScript; check: CheckOut; worst: number }

export const defaults = (pb: Problem): P => Object.fromEntries(pb.params.map(x => [x.k, x.def]));

const TOL = 1e-3;
/** Runs both solvers and refuses to answer unless they agree within 0.1 %. */
export function solve(pb: Problem, p: P): Solved {
  for (const d of pb.params) {
    const v = p[d.k], m = d.sign ? Math.abs(v) : v;
    if (!Number.isFinite(v)) throw new ConfigError('range', bi(`$${d.tex}$ needs a number.`, `$${d.tex}$ تحتاج إلى رقم.`), [d.k]);
    if (m < d.min || m > d.max) throw new ConfigError('range', bi(`$${d.tex}$ must be between ${d.min} and ${d.max} ${d.unit}.`, `$${d.tex}$ يجب أن تكون بين ${d.min} و ${d.max} ${d.unit}.`), [d.k]);
    const least = Math.abs(d.def) * 1e-4; if (d.group !== 'angle' && v !== 0 && m < least) throw new ConfigError('range', bi(`$${d.tex}$ is too small to draw. Use 0, or at least ${num(least)} ${d.unit}.`, `$${d.tex}$ أصغر من أن تُرسم. استخدم 0 أو ${num(least)} ${d.unit} على الأقل.`), [d.k]);
  }
  const geo = pb.geo(p);
  for (const [a, b, L] of geo.lens) if (Math.abs(dist(geo.P[a], geo.P[b]) - L) > 1e-9 * Math.max(L, 1e-6)) throw new ConfigError('verify', bi('The drawing does not match the given lengths.', 'الرسم لا يطابق الأطوال المعطاة.'));
  const s = new ForceScript({ units: pb.units, scale: pb.scale, links: pb.links, fixed: pb.fixed, names: pb.names, figure: pb.fig(geo, p), params: pb.params.filter(x => x.group === 'angle' || x.group === 'len').map(x => x.k) }, geo, p);
  /* an error must always point at fields the user can change */
  const moved = pb.params.filter(x => p[x.k] !== x.def).map(x => x.k), drive = pb.params.filter(x => x.group === 'motion' || x.group === 'load' || x.group === 'mass').map(x => x.k), nil = drive.filter(k => p[k] === 0);
  const mark = (e: unknown): never => { if (e instanceof ConfigError) { if (e.code === 'zero') e.params = nil.length ? nil : drive; if (!e.params.length) e.params = moved.length ? moved : pb.params.map(x => x.k); } throw e; };
  try { pb.solve(s, p, geo); } catch (e) { mark(e); }
  let check: CheckOut;
  try { check = pb.check(geo, p); } catch (e) {
    if (e instanceof ConfigError) throw e;
    throw new ConfigError('toggle', bi('This is a dead (toggle) position: the mechanism is locked or free to move in two ways. Change an angle or a length a little.', 'هذا وضع ميت (toggle): الآلية مقفلة أو يمكنها التحرك بطريقتين. غيّر زاوية أو طولًا قليلًا.'), pb.params.filter(x => x.group !== 'mass').map(x => x.k));
  }
  const { worst, bad } = compare(s, check);
  if (bad.length) throw new ConfigError('verify', bi(`The two solvers do not agree for this configuration (${bad.join(', ')}), so no answer is shown. Change one input a little.`, `طريقتا الحل لا تتفقان لهذه القيم (${bad.join(', ')})، لذلك لا نعرض جوابًا. غيّر إحدى القيم قليلًا.`), moved.length ? moved : pb.params.map(x => x.k));
  return { pb, p, geo, s, check, worst };
}

export function compare(s: ForceScript, check: CheckOut): { worst: number; bad: string[] } {
  /* absolute floor: a tiny share of the largest quantity with the same unit */
  const big: Record<string, number> = {};
  for (const q of Object.values(s.q)) big[q.unit] = Math.max(big[q.unit] ?? 0, Math.abs(q.val));
  let worst = 0; const bad: string[] = [];
  for (const [k, v] of Object.entries(check)) {
    const q = s.q[k];
    if (!q) { bad.push(k + '?'); continue; }
    const err = typeof v === 'number' ? Math.abs(q.val - v) : len(sub(q.vec ?? [NaN, NaN], v as V2)), ref = typeof v === 'number' ? Math.abs(v) : len(v as V2);
    const rel = err / Math.max(ref, 1e-5 * big[q.unit], 1e-12);
    if (!(rel <= TOL)) bad.push(k); else worst = Math.max(worst, rel);
  }
  return { worst, bad };
}
