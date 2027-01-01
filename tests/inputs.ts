import { describe, expect, it } from 'vitest';
import { PROBLEMS } from '../src/problems';
import { defaults, solve } from '../src/core/problem';
import { ConfigError } from '../src/core/geom';

/** edges of the allowed range, zero, tiny, huge, and special angles; alone and in pairs */
export const oddInputs = (ids: string[]) => describe('odd inputs are solved or explained, never a crash or NaN', () => {
  for (const pb of PROBLEMS.filter(x => ids.includes(x.id))) it(pb.id, { timeout: 30000 }, () => {
    const d0 = defaults(pb), faults = new Set<string>();
    const vals = (k: string): number[] => { const d = pb.params.find(x => x.k === k)!; if (d.choice) return d.choice.map(c => c.v); const v = [0, d.min, d.max, d.min * 1.001, d.max * 0.999, 1e-6, -1e-6, -d.def, d.def * 2, d.def / 2, NaN, ...(d.group === 'angle' ? [0, 1e-3, 30, 45, 60, 89.999, 90, 135, 179.99, 180, -90, 270, 359.99] : [])]; return d.sign ? [...v, -d.max] : v; };
    const run = (p: Record<string, number>, what: string) => {
      try {
        const s = solve(pb, p), txt = JSON.stringify([s.s.steps, s.s.boards, s.s.q], (_, v) => typeof v === 'number' && !Number.isFinite(v) ? 'BADNUM' : v);
        const m = /BADNUM|NaN|undefined|Infinity/.exec(txt); if (m) faults.add(`${what}: ${m[0]} ${txt.slice(Math.max(0, m.index - 60), m.index + 20)}`);
      } catch (e) {
        if (!(e instanceof ConfigError)) faults.add(`${what}: crash ${(e as Error).message}`);
        else { if (!e.params.length) faults.add(`${what}: no field marked for "${e.msg.en}"`); if (e.msg.en.length < 15 || e.msg.ar.length < 10 || /NaN|undefined/.test(e.msg.en + e.msg.ar)) faults.add(`${what}: poor message "${e.msg.en}"`); }
      }
    };
    const ks = pb.params.map(x => x.k);
    for (const k of ks) for (const v of vals(k)) run({ ...d0, [k]: v }, `${k}=${v}`);
    for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) for (const v of vals(ks[i]).slice(0, 8)) for (const w of vals(ks[j]).slice(0, 8)) run({ ...d0, [ks[i]]: v, [ks[j]]: w }, `${ks[i]}=${v} ${ks[j]}=${w}`);
    expect([...faults].slice(0, 12).join('\n')).toBe('');
  });
});
