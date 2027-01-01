import type { Ask } from './types';
import type { Bi } from './geom';

export interface Reply { val?: number; spin?: number; ang?: number; choice?: number }
export interface Mark { val?: boolean; dir?: boolean; choice?: boolean; ok: boolean; msgs: Bi[] }
export const TOLERANCE = 0.02;
const near = (x: number, y: number) => Math.abs(x - y) <= TOLERANCE * Math.abs(y);
const turn = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** magnitude and direction are judged separately; known mistakes are named */
export function grade(a: Ask, r: Reply): Mark {
  const m: Mark = { ok: false, msgs: [] };
  if (a.choices) { const c = a.choices[r.choice ?? -1]; m.choice = !!c?.ok; if (c && !c.ok && c.msg) m.msgs.push(c.msg); m.ok = m.choice; return m; }
  if (a.val !== undefined) { const v = Math.abs(r.val ?? NaN); m.val = near(v, a.val); if (!m.val) { const k = a.mist?.find(x => near(v, x.val)); if (k) m.msgs.push(k.msg); } }
  if (a.ang !== undefined) { const d = r.ang === undefined ? 999 : turn(r.ang, a.ang); m.dir = d < 3; if (!m.dir) { const k = a.dirMist?.find(x => r.ang !== undefined && turn(r.ang, a.ang! + x.off) < 3); if (k) m.msgs.push(k.msg); } }
  else if (a.spin) { m.dir = r.spin === a.spin; if (!m.dir && a.dirMist?.[0]) m.msgs.push(a.dirMist[0].msg); }
  m.ok = m.val !== false && m.dir !== false;
  return m;
}
/** the four arrows a student can choose from, always in the same order around the circle */
export const arrows = (a: Ask): number[] => [0, 90, 180, 270].map(o => (((a.ang! + o) % 360) + 360) % 360).sort((x, y) => x - y);
/** accepts 2.167, 2,167 and Arabic digits */
export function parseNum(s: string): number | undefined {
  const t = s.trim().replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.').replace(/,(?=\d{3}(\D|$))(?=.*\.)/g, '').replace(',', '.').replace(/[−–]/g, '-');
  return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t) ? Number(t) : undefined;
}
