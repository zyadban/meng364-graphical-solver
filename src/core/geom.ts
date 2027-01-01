import { V2, add, sub, mul, dot, len, perp, unit } from './vec';

/** Text in both languages. `$...$` holds inline math, which always stays left-to-right. */
export interface Bi { en: string; ar: string }
export const bi = (en: string, ar: string): Bi => ({ en, ar });

export type ErrCode = 'assemble' | 'toggle' | 'outside' | 'zero' | 'range' | 'verify' | 'parallel';
/** A configuration that cannot be solved, explained in plain words with the inputs to change. */
export class ConfigError extends Error {
  constructor(public code: ErrCode, public msg: Bi, public params: string[] = []) { super(`${code}: ${msg.en}`); }
}

/** Circle-circle intersection. side=+1 picks the point to the left of p->q, which keeps the branch of the original figure. */
export function circles(p: V2, rp: number, q: V2, rq: number, side: 1 | -1, what: { x: string; a: string; b: string; params: string[] }): V2 {
  const d = len(sub(q, p)), a = (rp * rp - rq * rq + d * d) / (2 * d), h2 = rp * rp - a * a;
  const pair = `$${what.a}${what.x}$`, pair2 = `$${what.b}${what.x}$`;
  if (!(d > 0) || h2 < 0) {
    const short = d > rp + rq;
    throw new ConfigError('assemble', short
      ? bi(`The links ${pair} and ${pair2} are too short: they cannot meet at point $${what.x}$. Make one of them longer, or bring $${what.a}$ and $${what.b}$ closer.`,
        `الـ links ${pair} و ${pair2} قصيرتان جدًا ولا تلتقيان عند النقطة $${what.x}$. زد طول إحداهما أو قرّب $${what.a}$ من $${what.b}$.`)
      : bi(`One of the links ${pair} and ${pair2} is too long for the other, so they cannot meet at point $${what.x}$. Make their lengths closer to each other.`,
        `إحدى الـ links ${pair} و ${pair2} أطول بكثير من الأخرى فلا تلتقيان عند النقطة $${what.x}$. اجعل الطولين متقاربين.`), what.params);
  }
  const h = Math.sqrt(h2), u = unit(sub(q, p));
  return add(add(p, mul(u, a)), mul(perp(u), side * h));
}

/** Point X on the line q + x*u with |X - p| = r. k=+1 takes the root further along u. Returns X and x. */
export function onLine(p: V2, r: number, q: V2, u0: V2, k: 1 | -1, what: { x: string; a: string; params: string[] }): { pt: V2; x: number } {
  const u = unit(u0), e = sub(q, p), b = -dot(e, u), disc = b * b - dot(e, e) + r * r;
  if (disc < 0) throw new ConfigError('assemble',
    bi(`Link $${what.a}${what.x}$ is too short to reach the sliding path of $${what.x}$. Make $${what.a}${what.x}$ longer, or move the path closer.`,
      `الـ link $${what.a}${what.x}$ أقصر من أن تصل إلى مسار انزلاق $${what.x}$. زد طولها أو قرّب المسار.`), what.params);
  const x = b + k * Math.sqrt(disc);
  return { pt: add(q, mul(u, x)), x };
}
