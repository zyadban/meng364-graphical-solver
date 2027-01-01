// Short text codes. A problem code keeps the edited numbers: "3.10:OA=320,w2=-12". A quiz code keeps the seed: "Q3.10-7F3KD".
import { Bi, bi } from './geom';
import { defaults, Problem } from './problem';
import { parseNum } from './grade';
import type { P } from './types';

const ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // no 0/O and 1/I, so a code can be read aloud
export const SEED_LEN = 5;
export const newSeed = (): string => Array.from({ length: SEED_LEN }, () => ABC[Math.floor(Math.random() * ABC.length)]).join('');
export const quizCode = (id: string, seed: string) => `Q${id}-${seed}`;

/** only the changed values are written, so an unchanged problem is just its number */
export function problemCode(pb: Problem, p: P): string {
  const ch = pb.params.filter(d => p[d.k] !== d.def).map(d => `${d.k}=${+p[d.k].toPrecision(10)}`);
  return pb.id + (ch.length ? ':' + ch.join(',') : '');
}

export type Code = { kind: 'problem'; pb: Problem; p: P } | { kind: 'quiz'; pb: Problem; seed: string } | { kind: 'bad'; msg: Bi };
const bad = (en: string, ar: string): Code => ({ kind: 'bad', msg: bi(en, ar) });

/** accepts a code or a whole link that ends with one */
export function readCode(text: string, byId: (id: string) => Problem | undefined): Code {
  let s = text.trim(); const h = s.indexOf('#'); if (h >= 0) s = s.slice(h + 1);
  try { s = decodeURIComponent(s); } catch { /* keep the raw text */ }
  s = s.replace(/\s+/g, '');
  const q = /^q([34]\.\d+)-([0-9a-z]+)$/i.exec(s);
  if (q) {
    const pb = byId(q[1]), seed = q[2].toUpperCase();
    if (!pb) return bad(`There is no problem ${q[1]}.`, `لا توجد مسألة رقمها ${q[1]}.`);
    return seed.length === SEED_LEN && [...seed].every(c => ABC.includes(c)) ? { kind: 'quiz', pb, seed } : bad(`A quiz code ends with ${SEED_LEN} letters or numbers, for example Q${pb.id}-7F3KD.`, `رمز الاختبار ينتهي بـ ${SEED_LEN} أحرف أو أرقام، مثل Q${pb.id}-7F3KD.`);
  }
  const m = /^([34]\.\d+)(?::(.*))?$/.exec(s);
  if (!m) return bad('This is not a problem code. It looks like 3.10:OA=320,w2=-12.', 'هذا ليس رمز مسألة. شكل الرمز مثل 3.10:OA=320,w2=-12.');
  const pb = byId(m[1]); if (!pb) return bad(`There is no problem ${m[1]}.`, `لا توجد مسألة رقمها ${m[1]}.`);
  const p = defaults(pb);
  for (const part of (m[2] ?? '').split(',').filter(Boolean)) {
    const [k, v] = part.split('='), d = pb.params.find(x => x.k === k) ?? pb.params.find(x => x.k.toLowerCase() === (k ?? '').toLowerCase()), n = parseNum(v ?? '');
    if (!d) return bad(`Problem ${pb.id} has no value called "${k.slice(0, 12)}".`, `المسألة ${pb.id} لا تحتوي على قيمة اسمها "${k.slice(0, 12)}".`);
    if (n === undefined || (d.choice && !d.choice.some(c => c.v === n))) return bad(`The value of "${d.k}" in this code is not valid.`, `قيمة "${d.k}" في هذا الرمز غير صالحة.`);
    p[d.k] = n;
  }
  return { kind: 'problem', pb, p };
}
