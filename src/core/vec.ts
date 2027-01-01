export type V2 = readonly [number, number];
export const D2R = Math.PI / 180;
export const add = (a: V2, b: V2): V2 => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: V2, b: V2): V2 => [a[0] - b[0], a[1] - b[1]];
export const mul = (a: V2, k: number): V2 => [a[0] * k, a[1] * k];
export const neg = (a: V2): V2 => [-a[0], -a[1]];
export const dot = (a: V2, b: V2): number => a[0] * b[0] + a[1] * b[1];
/** z component of a x b */
export const cross = (a: V2, b: V2): number => a[0] * b[1] - a[1] * b[0];
export const len = (a: V2): number => Math.hypot(a[0], a[1]);
/** rotate +90 degrees (CCW) */
export const perp = (a: V2): V2 => [-a[1], a[0]];
export const unit = (a: V2): V2 => { const l = len(a); return l > 0 ? [a[0] / l, a[1] / l] : [1, 0]; };
/** angle in degrees, 0..360, CCW from +x */
export const ang = (a: V2): number => { const d = Math.atan2(a[1], a[0]) / D2R; return ((d % 360) + 360) % 360; };
export const polar = (r: number, deg: number): V2 => [r * Math.cos(deg * D2R), r * Math.sin(deg * D2R)];
export const rot = (v: V2, deg: number): V2 => { const c = Math.cos(deg * D2R), s = Math.sin(deg * D2R); return [c * v[0] - s * v[1], s * v[0] + c * v[1]]; };
export const lerp = (a: V2, b: V2, t: number): V2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export const dist = (a: V2, b: V2): number => len(sub(a, b));
/** Intersection of p + s*u with q + t*w. `sin` is the sine of the angle between the lines (0 = parallel). */
export function meet(p: V2, u: V2, q: V2, w: V2): { pt: V2; sin: number } {
  const a = unit(u), b = unit(w), d = cross(a, b);
  const s = cross(sub(q, p), b) / d;
  return { pt: add(p, mul(a, s)), sin: Math.abs(d) };
}
