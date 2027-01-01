import { describe, expect, it } from 'vitest';
import { PROBLEMS } from '../src/problems';
import { defaults, solve, Solved } from '../src/core/problem';
import { makeQuiz } from '../src/core/quiz';
import { add, len, sub, V2 } from '../src/core/vec';

/** the drawing itself is checked here: what a ruler and a protractor would find, not only the numbers beside it */
function check(s: Solved): number {
  let seen = 0;
  for (const b of Object.values(s.s.boards)) {
    if (!b.scale || b.kind === 'cor') continue;
    const last = s.s.steps.length, vs = b.els.flatMap(e => e.t === 'vec' && (e.until === undefined || e.until > last) ? [e] : []), big = Math.max(...vs.map(v => len(sub(v.b, v.a)))), near = (a: V2, c: V2) => len(sub(a, c)) < 1e-7 * big;
    expect(vs.length, b.id).toBeGreaterThan(0);
    for (const v of vs) {
      const q = v.k ? s.s.q[v.k] : undefined; seen++;
      if (q?.vec) expect(len(sub(sub(v.b, v.a), q.vec)), `${b.id} ${v.k}: drawn arrow = answer`).toBeLessThan(1e-7 * big);
      /* no loose ends: every arrow starts at the pole or where another arrow starts or ends */
      const others = vs.filter(o => o !== v).flatMap(o => [o.a, o.b]);
      expect(near(v.a, [0, 0]) || others.some(o => near(o, v.a)), `${b.id} ${v.k}: start is attached`).toBe(true);
    }
    if (b.kind === 'force' && !b.id.startsWith('Fsum')) {
      expect(len(vs.reduce<V2>((t, v) => add(t, sub(v.b, v.a)), [0, 0])), `${b.id}: the forces add to zero`).toBeLessThan(1e-7 * big);
      vs.forEach((v, i) => expect(near(v.b, vs[(i + 1) % vs.length].a), `${b.id}: arrow ${i + 1} leads into the next one`).toBe(true));
    }
  }
  return seen;
}
describe('every polygon closes and is drawn to scale', () => {
  for (const pb of PROBLEMS) it(`${pb.id}: slide values, presets and 25 changed data sets`, () => {
    expect(check(solve(pb, defaults(pb)))).toBeGreaterThan(0);
    for (const x of pb.presets ?? []) check(solve(pb, { ...defaults(pb), ...x.p }));
    for (let i = 0; i < 25; i++) check(makeQuiz(pb, 'PLY' + '23456789ABCDEFGHJKLMNPQRS'[i] + 'K').sol);
  });
});
