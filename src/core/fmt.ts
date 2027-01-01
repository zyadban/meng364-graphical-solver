import type { Bi } from './geom';
import { bi } from './geom';

/** Display rounding only. Nothing computed ever reads these strings back. */
export function num(x: number): string {
  const a = Math.abs(x);
  if (a < 1e-9) return '0';
  const d = a >= 10000 ? 0 : a >= 1000 ? 1 : a >= 100 ? 2 : a >= 1 ? 3 : a >= 0.1 ? 4 : Math.min(8, 3 - Math.floor(Math.log10(a)));
  let s = x.toFixed(d);
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return s;
}
export const deg = (x: number): string => `${num(Math.round(x * 100) / 100)}^{\\circ}`;
/** units as TeX */
export const uTex = (u: string): string => {
  if (!u) return '';
  if (u === '°') return '^{\\circ}';
  const m = u.replace('²', '^2').replace('·', '{\\cdot}');
  return `\\;\\mathrm{${m}}`;
};
export const spinWord = (s: number): Bi => s > 0 ? bi('counter-clockwise (CCW)', 'عكس عقارب الساعة (CCW)')
  : s < 0 ? bi('clockwise (CW)', 'مع عقارب الساعة (CW)') : bi('no rotation', 'لا يوجد دوران');
export const spinTex = (s: number): string => s > 0 ? '\\text{CCW}' : s < 0 ? '\\text{CW}' : '';

/** Nice 1-2-5 scale closest to the wanted value. */
export function nice(x: number): number {
  const e = Math.floor(Math.log10(x)), m = x / 10 ** e;
  const s = m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10;
  return Number((s * 10 ** e).toPrecision(3));
}
