import { describe, expect, it } from 'vitest';
import { PROBLEMS } from '../src/problems';
import { defaults, solve } from '../src/core/problem';
import { ConfigError } from '../src/core/geom';
import type { P, Param } from '../src/core/types';

/** small repeatable generator */
export const rng = (seed: number) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function edit(d: Param, r: () => number, wild: boolean): number {
  if (d.choice) return d.choice[Math.floor(r() * d.choice.length)].v;
  if (d.group === 'angle' || d.unit === '°') return Math.max(d.min, Math.min(d.max, wild ? r() * 360 - 180 : d.def + (r() - 0.5) * 70));
  const k = wild ? 0.2 + r() * 3 : 0.75 + r() * 0.5, v = d.def === 0 ? (r() - 0.5) * (d.max - d.min) : d.def * k * (d.sign && r() < 0.4 ? -1 : 1);
  return d.sign ? Math.sign(v) * Math.min(d.max, Math.max(d.min, Math.abs(v))) : Math.min(d.max, Math.max(d.min, v));
}
export const randomEdits = (part: number, of: number) => describe('random edits', () => {
  for (const pb of PROBLEMS.filter((_, i) => i % of === part)) it(`${pb.id}: 200 valid edits agree, the rest explain themselves`, () => {
    const r = rng(364 + PROBLEMS.indexOf(pb)), err: Record<string, number> = {}; let ok = 0, tries = 0, worst = 0;
    while ((ok < 200 || tries < 600) && tries < 20000) {
      tries++; const p: P = defaults(pb), wild = tries % 3 === 0;
      for (const d of pb.params) if (wild || r() < 0.7) p[d.k] = edit(d, r, wild);
      try {
        const s = solve(pb, p); ok++; worst = Math.max(worst, s.worst);
        for (const q of Object.values(s.s.q)) if (!Number.isFinite(q.val)) throw new Error('not finite ' + q.k);
        const txt = JSON.stringify([s.s.steps, s.s.boards]);
        if (/NaN|undefined|Infinity|:null,"(val|ang)|\[null/.test(txt)) throw new Error('bad text in steps: ' + /.{60}(NaN|undefined|Infinity|\[null).{30}/.exec(txt)?.[0]);
        for (const k of pb.results) if (!s.s.q[k]) throw new Error('missing result ' + k);
      } catch (e) {
        if (!(e instanceof ConfigError)) throw new Error(`${pb.id} ${JSON.stringify(p)}: ${(e as Error).stack}`);
        if (e.code === 'verify') throw new Error(`${pb.id} ${JSON.stringify(p)}: ${e.msg.en}`);
        err[e.code] = (err[e.code] ?? 0) + 1; expect(e.msg.ar.length).toBeGreaterThan(10);
      }
    }
    console.log(`${pb.id.padEnd(5)} valid ${ok}/${tries}  worst difference ${worst.toExponential(1)}  refused ${JSON.stringify(err)}`);
    expect(ok).toBeGreaterThanOrEqual(200);
  });
});
