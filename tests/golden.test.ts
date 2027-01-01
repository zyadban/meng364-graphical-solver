import { afterAll, describe, expect, it } from 'vitest';
import golden from '../golden_values.json';
import { byId, PROBLEMS } from '../src/problems';
import { defaults, solve, Solved } from '../src/core/problem';
import { ang, polar, dist, V2 } from '../src/core/vec';

type G = Record<string, string | number | number[]>;
const gold = golden as unknown as Record<string, G>;
/** golden entry -> problem, edited inputs, and how its keys are called in the script. [name, factor] converts units. */
type M = { g: string; id: string; p?: Record<string, number>; map?: Record<string, string | [string, number] | null>; sfx?: string };
const ch4 = (o: Record<string, string>) => o;
const CASES: M[] = [
  { g: 'Ch3 Ex1', id: '3.1' }, { g: 'Ch3 Ex10-11', id: '3.10' }, { g: 'Ch3 Ex2/12', id: '3.2' }, { g: 'Ch3 Ex3/13', id: '3.3' },
  { g: 'Ch3 Ex4 r2=180', id: '3.4', map: { B: '@B' } }, { g: 'Ch3 Ex4 r2=150', id: '3.4', p: { OA: 150 }, map: { B: '@B' } },
  { g: 'Ch3 Ex5', id: '3.5' }, { g: 'Ch3 Ex6', id: '3.6' }, { g: 'Ch3 Ex7', id: '3.7', map: { v4: 'vA4', a4: 'aA4' } },
  { g: 'Ch3 Ex8/14 w=-5', id: '3.8' }, { g: 'Ch3 Ex8/14 w=5', id: '3.8', p: { w2: 5, al2: -10 } }, { g: 'Ch3 Ex9', id: '3.9' }, { g: 'Ch3 Ex15', id: '3.15' }, { g: 'Ch3 Ex16', id: '3.16', map: { C: '@C' } },
  { g: 'Ch4 Ex1 P=5 left', id: '4.1', map: ch4({ A: 'F32', N: 'F14', T: 'T2' }) }, { g: 'Ch4 Ex1 P=7 left', id: '4.1', p: { OA: 5, AB: 8, P: 7 }, map: ch4({ A: 'F32', N: 'F14', T: 'T2' }) },
  { g: 'Ch4 Ex1 P=5 left', id: '4.1', p: { e: 4 }, map: ch4({ A: 'F32', N: 'F14', T: 'T2' }) },
  { g: 'Ch4 Ex2', id: '4.2', map: { F: 'Fnut' } }, { g: 'Ch4 Ex3', id: '4.3', map: { O: 'F12', A: 'F32', B: 'F43', C: 'F14', T: 'T2' } },
  { g: 'Ch4 Ex4 T=500CW', id: '4.4', map: { CB: '#CB' } },
  { g: 'Ch4 Ex5', id: '4.5', map: { Bpos: '@B', O: ['F12', 1000], A: ['F32', 1000], B: ['F4C', 1000], C: ['F4C', 1000], T: ['T2', 1000] } },
  { g: 'Ch4 Ex6', id: '4.6', map: { F: 'P' } }, { g: 'Ch4 Ex7 BC=3.169', id: '4.7', map: { T: 'T4' } },
  { g: 'Ch4 Ex8/10 Ex=450.0 Dx=387.1 BC=125.9', id: '4.8', map: { T: ['T2', 1000] } }, { g: 'Ch4 Ex8/10 Ex=447.1 Dx=387.1 BC=123.0', id: '4.8', p: { ref: 1, xE: 60 }, map: { T: ['T2', 1000] } }, { g: 'Ch4 Ex8/10 Ex=460.0 Dx=387.1 BC=136.0', id: '4.8', p: { xE: 460 }, map: { T: ['T2', 1000] } },
  { g: 'Ch4 Ex9', id: '4.9', map: { aG: 'aG3', vG: null, h: 'h3', O: 'F12', A: 'F32', B: 'F43', C: 'F43', T: 'T2' } },
  { g: 'Ch4 Ex11 kin', id: '4.11', map: { aG4: 'aC' } },
  ...['P', 'm4', 'm3'].map(c => ({ g: 'Ch4 Ex11 ' + c, id: '4.11', sfx: '_' + c, map: { O: 'F12', A: 'F32', N: c === 'm3' ? 'F43' : 'F14', T: 'T2' } })),
  { g: 'Ch4 Ex11 m2', id: '4.11', sfx: '_m2', map: { O: 'F12', A: null, N: null, T: 'T2' } }, { g: 'Ch4 Ex11 total', id: '4.11', map: { T: 'T2' } },
  ...['P', 'm3', 'm4'].map(c => ({ g: 'Ch4 Ex12 ' + c, id: '4.12', sfx: '_' + c, map: { O: 'F12', A: 'F32', B: 'F43', C: 'F14', T: 'T2' } })),
  { g: 'Ch4 Ex12 total', id: '4.12', map: { D: '@D', T: 'T2' } },
];
/* checks that the brief states but the golden file does not hold */
const BRIEF: [string, string, number][] = [['4.7', 'h2', 0.625], ['4.8', 'h6', 57], ['4.8', 'd', 37.506], ['4.1', 'd', 3.8278], ['4.5', 'd', 74.0003], ['4.6', 'd', 32.1228], ['4.3', 'd', 5.54958], ['4.11', 'al3', 806.1441], ['4.12', 'T2', 18.2618]];

const rows: Record<string, { n: number; bad: string[]; worst: number; agree: number }> = Object.fromEntries(PROBLEMS.map(p => [p.id, { n: 0, bad: [], worst: 0, agree: 0 }]));
function check(c: M, s: Solved) {
  const row = rows[c.id], bad: string[] = [];
  for (const [k, v] of Object.entries(gold[c.g])) {
    const m = c.map && k in c.map ? c.map[k] : k;
    if (m === null) continue;
    const [name, f] = Array.isArray(m) ? m : [m, 1];
    let err = NaN;
    if (name[0] === '@') err = dist(s.geo.P[name.slice(1)].map(x => x / (s.pb.units.len === 'm' && s.pb.units.given === 'mm' ? 1e-3 : 1)) as unknown as V2, v as unknown as V2) < 0.1 ? 0 : 1;
    else if (name === '#CB') err = Math.abs(dist(s.geo.P.C, s.geo.P.B) - (v as number)) / (v as number);
    else {
      const q = s.s.q[name + (c.sfx ?? '')];
      if (!q) { bad.push(`${k}: no ${name}`); continue; }
      if (typeof v === 'number') err = q.kind === 'torque' ? Math.abs(q.val * f - v) / Math.abs(v) : Math.abs(Math.abs(q.val * f) - Math.abs(v)) / Math.abs(v);
      else {
        const s0 = v as string, mag = parseFloat(s0);
        if (s0.includes('@')) { const a = parseFloat(s0.split('@')[1]); err = dist(polar(Math.abs(q.val) * f, ang(q.vec!)), polar(mag, a)) / mag; }
        else err = Math.abs(q.val * f - mag * (s0.includes('CCW') ? 1 : -1)) / mag;
      }
    }
    row.n++; row.worst = Math.max(row.worst, err);
    if (!(err < 1.5e-3)) bad.push(`${c.g} ${k}: want ${v}, error ${(err * 100).toFixed(3)} %`);
  }
  row.agree = Math.max(row.agree, s.worst); row.bad.push(...bad);
  expect(bad).toEqual([]);
}
describe('golden values', () => {
  for (const c of CASES) it(`${c.id} ${c.g}${c.p ? ' ' + JSON.stringify(c.p) : ''}`, () => { const pb = byId(c.id)!; check(c, solve(pb, { ...defaults(pb), ...c.p })); });
  for (const [id, k, v] of BRIEF) it(`${id} ${k} from the brief`, () => { const pb = byId(id)!, q = solve(pb, defaults(pb)).s.q[k]; rows[id].n++; expect(Math.abs(q.val - v) / v).toBeLessThan(1e-3); });
  it('covers every golden entry and all 23 problems', () => {
    const used = new Set(CASES.map(c => c.g));
    expect(Object.keys(gold).filter(k => !used.has(k))).toEqual(['Quiz3', 'Quiz4', 'M2 Model (C at 110,180)']);
    expect(PROBLEMS.length).toBe(23); expect(new Set(PROBLEMS.map(p => p.id)).size).toBe(23);
    for (const r of Object.values(rows)) expect(r.n).toBeGreaterThan(0);
  });
});
afterAll(() => {
  console.log('\nPROBLEM  GOLDEN VALUES  WORST vs GOLDEN  SOLVERS DIFFER BY  RESULT\n' + PROBLEMS.map(p => { const r = rows[p.id]; return `${p.id.padEnd(7)}  ${String(r.n).padStart(6)}         ${(r.worst * 100).toFixed(4).padStart(8)} %       ${r.agree.toExponential(1).padStart(8)}          ${r.n && !r.bad.length ? 'PASS' : 'FAIL ' + r.bad.join('; ')}`; }).join('\n'));
});
