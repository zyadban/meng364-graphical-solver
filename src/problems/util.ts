import { bi, Bi, ConfigError } from '../core/geom';
import { V2, add, mul, perp, sub } from '../core/vec';
import type { Param } from '../core/types';

export const CCW = { pos: bi('CCW', 'CCW'), neg: bi('CW', 'CW') };
export const LR = { pos: bi('right', 'يمين'), neg: bi('left', 'يسار') };
export const UD = { pos: bi('up', 'أعلى'), neg: bi('down', 'أسفل') };
export const HOR: Bi = bi('horizontal', 'أفقي');

/** a length: the allowed range is wide, the solver explains what does not assemble */
export const L = (k: string, tex: string, def: number, unit: string, what: Bi, o: Partial<Param> = {}): Param =>
  ({ k, tex, unit, def, min: +(def / 20).toPrecision(2), max: +(def * 10).toPrecision(2), desc: what, group: 'len', ...o });
export const A = (k: string, tex: string, def: number, what: Bi, o: Partial<Param> = {}): Param =>
  ({ k, tex, unit: '°', def, min: -360, max: 360, desc: what, group: 'angle', ...o });
/** speeds, accelerations, loads with a direction */
export const S = (k: string, tex: string, def: number, unit: string, what: Bi, sign: Param['sign'], o: Partial<Param> = {}): Param =>
  ({ k, tex, unit, def, min: 0, max: Math.max(1000, Math.abs(def) * 100), desc: what, group: 'motion', sign, ...o });
export const len2 = (a: string, b: string): Bi => bi(`length $${a}${b}$`, `الطول $${a}${b}$`);

export const cor = (w: number, vr: V2): V2 => mul(perp(vr), 2 * w);
/** sliding acceleration = (slider - coincident point) - Coriolis */
export const arel = (as: V2, ac: V2, c: V2): V2 => sub(sub(as, ac), c);
export const mid = (a: V2, b: V2): V2 => mul(add(a, b), 0.5);

export function needInside(x: number, max: number, pin: string, link: string, params: string[]) {
  if (!(x > 0 && x < max)) throw new ConfigError('outside',
    bi(`The slider $${pin}$ would leave link $${link}$: it needs to sit ${x <= 0 ? 'on the other side of the pivot' : `at ${+x.toPrecision(4)}, but the link ends at ${+max.toPrecision(4)}`}. Make $${link}$ longer or move the pivot.`,
      `المنزلق $${pin}$ سيخرج من الـ link $${link}$. زد طول $${link}$ أو حرّك المفصل الثابت.`), params);
}
export const needMotion = (v: number, k: string, tex: string) => {
  if (!v) throw new ConfigError('zero', bi(`$${tex}$ is zero, so nothing moves and every vector has zero length. Enter a value that is not zero.`, `$${tex}$ تساوي صفرًا، فلا شيء يتحرك وكل المتجهات طولها صفر. أدخل قيمة غير الصفر.`), [k]);
};
export const dirWord = (v: number) => bi(v > 0 ? 'CCW' : 'CW', v > 0 ? 'CCW' : 'CW');
