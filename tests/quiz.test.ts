import { describe, expect, it } from 'vitest';
import { byId, PROBLEMS } from '../src/problems';
import { defaults, solve } from '../src/core/problem';
import { makeQuiz } from '../src/core/quiz';
import { problemCode, quizCode, readCode } from '../src/core/code';
import { grade, parseNum } from '../src/core/grade';
import { sub, len } from '../src/core/vec';

const ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const seedOf = (n: number) => Array.from({ length: 5 }, (_, i) => ABC[(n * 7919 + i * 104729 + n * n * (i + 3)) % 32]).join('');
const N = 30;

describe('quiz', () => {
  for (const pb of PROBLEMS) it(`${pb.id}: ${N} seeds give fair, repeatable questions`, () => {
    let changed = 0, total = 0;
    for (let n = 0; n < N; n++) {
      const z = makeQuiz(pb, seedOf(n)), tag = z.code; total += z.qs.length;
      if (JSON.stringify(z.p) !== JSON.stringify(defaults(pb))) changed++;
      expect(z.qs.length, tag).toBeGreaterThanOrEqual(6);
      if (pb.id !== '3.2') expect(z.qs.some(q => q.kind === 'poly'), tag).toBe(true);
      for (const q of z.qs) {
        expect(q.opts.filter(o => o.ok).length, tag + q.prompt.en).toBe(1);
        expect(q.opts.length, tag + q.prompt.en).toBe(q.kind === 'spin' ? 2 : 4);
        expect(/NaN|undefined|Infinity/.test(JSON.stringify(q)), tag + q.prompt.en).toBe(false);
        for (const o of q.opts) if (!o.ok) { expect(o.msg?.en.length, tag + q.prompt.en).toBeGreaterThan(5); expect(o.msg?.ar.length).toBeGreaterThan(3); }
        if (q.kind !== 'poly') expect(new Set(q.opts.map(o => o.label!.en)).size, tag + q.prompt.en).toBe(q.opts.length);
        else { /* the four drawings really differ */
          const V = q.opts.map(o => o.board!.els.flatMap(e => e.t === 'vec' ? [sub(e.b, e.a)] : [])), max = Math.max(...V[0].map(len));
          for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) expect(Math.max(...V[i].map((v, k) => len(sub(v, V[j][k])))), tag).toBeGreaterThan(0.25 * max);
        }
      }
      if (n < 4) expect(JSON.stringify(makeQuiz(pb, seedOf(n)).qs)).toBe(JSON.stringify(z.qs));
    }
    expect(changed).toBe(N);
    console.log(`${pb.id.padEnd(5)} ${(total / N).toFixed(1)} questions per quiz`);
  });
});

describe('codes', () => {
  it('a problem code brings back exactly the same numbers', () => {
    for (const pb of PROBLEMS) {
      expect(problemCode(pb, defaults(pb))).toBe(pb.id);
      for (let n = 0; n < 10; n++) {
        const p = makeQuiz(pb, seedOf(n + 50)).p, code = problemCode(pb, p);
        for (const t of [code, 'https://someone.github.io/meng364/#' + code, 'file:///C:/x/index.html#' + encodeURIComponent(code), ` ${code} `]) { const c = readCode(t, byId); expect(c.kind, t).toBe('problem'); if (c.kind === 'problem') expect(c.p).toEqual(p); }
      }
      const q = readCode(quizCode(pb.id, '7F3KD').toLowerCase(), byId); expect(q.kind === 'quiz' && q.seed).toBe('7F3KD');
    }
  });
  it('a wrong code is explained, never used', () => {
    for (const t of ['', 'hello', '3.99', '3.10:ZZ=4', '3.10:OA=abc', '3.10:OA', 'Q3.10-1', 'Q9.1-7F3KD', '4.1:e=']) { const c = readCode(t, byId); expect(c.kind, t).toBe('bad'); if (c.kind === 'bad') { expect(c.msg.en.length).toBeGreaterThan(10); expect(c.msg.ar.length).toBeGreaterThan(10); } }
  });
});

describe('try it yourself', () => {
  for (const pb of PROBLEMS) it(`${pb.id}: right answers pass, each known mistake is named`, () => {
    for (const p of [defaults(pb), makeQuiz(pb, seedOf(77)).p]) for (const st of solve(pb, p).s.steps) for (const a of st.asks) {
      if (a.choices) { a.choices.forEach((c, i) => { const m = grade(a, { choice: i }); expect(m.ok).toBe(c.ok); if (!c.ok) expect(m.msgs.length, a.prompt.en).toBe(1); }); continue; }
      const right = { val: a.val === undefined ? undefined : parseNum(String(+a.val.toPrecision(3))), ang: a.ang, spin: a.spin };
      expect(grade(a, right).ok, `${pb.id} ${a.prompt.en}`).toBe(true);
      if (a.val !== undefined) expect(grade(a, { ...right, val: a.val * 1.05 }).ok).toBe(false);
      for (const m of a.mist ?? []) if (Math.abs(m.val - a.val!) > 0.05 * a.val! && m.val > 0) { const g = grade(a, { ...right, val: m.val }); expect(g.val, `${pb.id} ${a.prompt.en}`).toBe(false); expect(g.msgs.length).toBeGreaterThan(0); }
      if (a.ang !== undefined) { const g = grade(a, { ...right, ang: a.ang + 180 }); expect(g.dir).toBe(false); expect(g.msgs.length, a.prompt.en).toBeGreaterThan(0); }
      if (a.spin) { const g = grade(a, { ...right, spin: -a.spin }); expect(g.dir).toBe(false); }
      expect(a.hint1.ar.length).toBeGreaterThan(5); expect(a.hint2.length).toBeGreaterThan(0);
    }
  });
});
