import { Jac } from '../core/jac';
import { bi, circles, onLine } from '../core/geom';
import { V2, add, cross, dist, lerp, mul, polar, sub, unit, ang } from '../core/vec';
import { num } from '../core/fmt';
import type { Problem } from '../core/problem';
import type { Geo, LinkDef, Units } from '../core/types';
import { A, CCW, HOR, L, LR, S, arel, cor, dirWord, len2, needInside, needMotion } from './util';

const O: V2 = [0, 0], X: V2 = [1, 0];
const mm_m: Units = { given: 'mm', len: 'm', k: 1e-3, v: 'm/s', a: 'm/s²', F: 'N', T: 'N·m', kT: 1 };
const same = (u: string): Units => ({ given: u, len: u, k: 1, v: u + '/s', a: u + '/s²', F: 'N', T: 'N·m', kT: 1 });
const link = (name: string, c?: LinkDef['c'], own = false): LinkDef => ({ name, c, wt: `\\omega_{${name}}`, alt: `\\alpha_{${name}}`, ...(own ? { w: 'w' + name, al: 'al' + name } : {}) });
const th2 = (d: number) => A('th2', '\\theta_2', d, bi('crank angle from the horizontal', 'زاوية الكرنك من الأفقي'));
const rpm2 = Math.PI / 30;
const abs = (v: number) => num(Math.abs(v));
const velOnly = bi('Velocity', 'السرعة'), velAcc = bi('Velocity and acceleration', 'السرعة والتسارع'), corT = bi('Sliding and Coriolis', 'الانزلاق و Coriolis');
const w2p = (d: number) => S('w2', '\\omega_2', d, 'rad/s', bi('crank angular velocity', 'السرعة الزاوية للكرنك'), CCW);
const a2p = (d: number) => S('al2', '\\alpha_2', d, 'rad/s²', bi('crank angular acceleration', 'التسارع الزاوي للكرنك'), CCW);
const n2p = (d: number) => S('n2', 'n_2', d, 'rpm', bi('crank speed', 'سرعة دوران الكرنك'), CCW, { max: 10000 });

/* ------------------------------------------------ 3.1 and 3.10: four-bar ------------------------------------------------ */
function fourBar(o: { id: string; slide: string; BC: number; al: number; full: boolean }): Problem {
  return {
    id: o.id, ch: 3, slide: o.slide, title: bi('Four-bar linkage', 'آلية رباعية الـ links'), topic: o.full ? velAcc : velOnly,
    text: p => bi(`The crank $OA$ rotates at ${abs(p.w2)} rad/s (${dirWord(p.w2).en})${o.full || p.al2 ? (p.al2 ? ` with an angular acceleration of ${abs(p.al2)} rad/s² (${dirWord(p.al2).en})` : ' at constant speed') : ''}. At the instant shown, find the velocity ${o.full ? 'and acceleration ' : ''}of point $B$ and the angular velocity ${o.full ? 'and angular acceleration ' : ''}of links $AB$ and $BC$.`,
      `يدور الكرنك $OA$ بسرعة ${abs(p.w2)} rad/s (${dirWord(p.w2).ar})${o.full || p.al2 ? (p.al2 ? ` وتسارع زاوي ${abs(p.al2)} rad/s² (${dirWord(p.al2).ar})` : ' بسرعة ثابتة') : ''}. في اللحظة المبينة أوجد سرعة ${o.full ? 'وتسارع ' : ''}النقطة $B$ والسرعة الزاوية ${o.full ? 'والتسارع الزاوي ' : ''}للـ links $AB$ و $BC$.`),
    find: o.full ? 'v_B,\\; a_B,\\; \\omega_{AB},\\; \\omega_{BC},\\; \\alpha_{AB},\\; \\alpha_{BC}' : 'v_B,\\; \\omega_{AB},\\; \\omega_{BC}',
    params: [L('OA', 'OA', 300, 'mm', len2('O', 'A')), L('AB', 'AB', 360, 'mm', len2('A', 'B')), L('BC', 'BC', o.BC, 'mm', len2('B', 'C')), L('OC', 'OC', 600, 'mm', bi('distance between the fixed pivots', 'المسافة بين المفصلين الثابتين')), th2(60), w2p(-10), a2p(o.al)],
    units: mm_m, scale: { v: { k: 100, paper: 'mm', L0: 300 }, a: { k: 10, paper: 'mm', L0: 300 } },
    links: { 2: link('OA'), 3: link('AB'), 4: link('BC') }, fixed: ['O', 'C'],
    geo: p => {
      needMotion(p.w2, 'w2', '\\omega_2');
      const k = 1e-3, Ap = polar(p.OA * k, p.th2), C: V2 = [p.OC * k, 0];
      const B = circles(Ap, p.AB * k, C, p.BC * k, 1, { x: 'B', a: 'A', b: 'C', params: ['AB', 'BC', 'OA', 'OC', 'th2'] });
      return { P: { O, A: Ap, B, C }, lens: [['O', 'A', p.OA * k], ['A', 'B', p.AB * k], ['B', 'C', p.BC * k]], x: {} };
    },
    fig: (g, p) => [
      { t: 'axis', a: O, b: g.P.C }, { t: 'ground', p: O }, { t: 'ground', p: g.P.C },
      { t: 'link', n: 2, pts: [O, g.P.A] }, { t: 'link', n: 3, pts: [g.P.A, g.P.B] }, { t: 'link', n: 4, pts: [g.P.C, g.P.B] },
      { t: 'len', a: O, b: g.P.A, lab: num(p.OA), n: 2 }, { t: 'len', a: g.P.A, b: g.P.B, lab: num(p.AB), n: 3 }, { t: 'len', a: g.P.C, b: g.P.B, lab: num(p.BC), n: 4 },
      { t: 'dim', a: O, b: g.P.C, lab: `${num(p.OC)} mm`, off: -1 }, { t: 'angle', p: O, a0: 0, a1: p.th2, lab: `${num(p.th2)}°`, c: 'c2' },
      { t: 'joint', p: O, lab: 'O' }, { t: 'joint', p: g.P.A, lab: 'A', c: 'c2' }, { t: 'joint', p: g.P.B, lab: 'B', c: 'c3' }, { t: 'joint', p: g.P.C, lab: 'C', c: 'c4' }],
    solve: (s, p) => {
      s.prep({ conv: [['O', 'A'], ['A', 'B'], ['B', 'C']] });
      s.crankV({ link: 2, o: 'O', x: 'A', w: p.w2 });
      s.join('v', 'B', { t: 'rel', base: 'A', link: 3 }, { t: 'rel', base: 'C', link: 4 });
      if (!o.full) s.extra = true;
      s.crankA({ link: 2, o: 'O', x: 'A', al: p.al2 });
      s.join('a', 'B', { t: 'rel', base: 'A', link: 3 }, { t: 'rel', base: 'C', link: 4 });
    },
    check: (g, p) => {
      const j = bar4(g, 'O', 'A', 'B', 'C', p.w2, p.al2);
      return { vA: j.vel('2', g.P.A), vB: j.vel('3', g.P.B), vBA: sub(j.vel('3', g.P.B), j.vel('3', g.P.A)), w3: j.w('3'), w4: j.w('4'), aA: j.acc('2', g.P.A), aB: j.acc('3', g.P.B), al3: j.al('3'), al4: j.al('4') };
    },
    results: o.full ? ['vA', 'vBA', 'vB', 'w3', 'w4', 'aA', 'aB', 'al3', 'al4'] : ['vA', 'vBA', 'vB', 'w3', 'w4'],
  };
}
export function bar4(g: Geo, o: string, a: string, b: string, c: string, w: number, al: number) {
  const P = g.P;
  return new Jac().body('2', P[o]).body('3', P[a]).body('4', P[c]).pin('2', 'g', P[o], 'O').pin('2', '3', P[a], 'A').pin('3', '4', P[b], 'B').pin('4', 'g', P[c], 'C').drive('2', w, al).solve();
}
export function crankSlider(g: Geo, o: string, a: string, b: string, w: number, al: number, u: V2 = X) {
  const P = g.P;
  return new Jac().body('2', P[o]).body('3', P[a]).pin('2', 'g', P[o], 'O').pin('2', '3', P[a], 'A').slot('3', P[b], 'g', u, 'N').drive('2', w, al).solve();
}

/* ------------------------------------------------ 3.2: slider-crank with a mid point ------------------------------------------------ */
const p32: Problem = {
  id: '3.2', ch: 3, slide: 'Ex 2, 12', title: bi('Slider-crank with a point on the rod', 'كرنك ومنزلق مع نقطة على الذراع'), topic: velAcc,
  text: p => bi(`The crank $OA$ rotates at a constant ${abs(p.n2)} rpm (${dirWord(p.n2).en}). $D$ is a point on $AB$. Find the velocity and acceleration of $B$ and $D$, and the angular velocity and acceleration of $AB$.`,
    `يدور الكرنك $OA$ بسرعة ثابتة ${abs(p.n2)} rpm (${dirWord(p.n2).ar}). النقطة $D$ تقع على $AB$. أوجد سرعة وتسارع $B$ و $D$ والسرعة والتسارع الزاويين للـ link $AB$.`),
  find: 'v_B,\\; v_D,\\; \\omega_{AB},\\; a_B,\\; a_D,\\; \\alpha_{AB}',
  params: [L('OA', 'OA', 150, 'mm', len2('O', 'A')), L('AB', 'AB', 600, 'mm', len2('A', 'B')), L('AD', 'AD', 300, 'mm', bi('distance from $A$ to $D$', 'المسافة من $A$ إلى $D$')), th2(135), n2p(-300)],
  units: mm_m, scale: { v: { k: 100, paper: 'mm', L0: 470 }, a: { k: 3, paper: 'mm', L0: 444 } },
  links: { 2: link('OA'), 3: link('AB') }, fixed: ['O'],
  geo: p => {
    needMotion(p.n2, 'n2', 'n_2');
    const k = 1e-3, Ap = polar(p.OA * k, p.th2), B = onLine(Ap, p.AB * k, O, X, -1, { x: 'B', a: 'A', params: ['AB', 'OA', 'th2'] }).pt;
    needInside(p.AD, p.AB, 'D', 'AB', ['AD', 'AB']);
    return { P: { O, A: Ap, B, D: lerp(Ap, B, p.AD / p.AB) }, lens: [['O', 'A', p.OA * k], ['A', 'B', p.AB * k], ['A', 'D', p.AD * k]], x: {} };
  },
  fig: (g, p) => [
    { t: 'axis', a: g.P.B, b: O }, { t: 'ground', p: O }, { t: 'slider', p: g.P.B, a: 0, guide: 'both' }, { t: 'link', n: 2, pts: [O, g.P.A] }, { t: 'link', n: 3, pts: [g.P.A, g.P.B] },
    { t: 'len', a: O, b: g.P.A, lab: `${num(p.OA)}`, n: 2 }, { t: 'len', a: g.P.A, b: g.P.D, lab: `AB = ${num(p.AB)}`, n: 3 }, { t: 'angle', p: O, a0: 180, a1: p.th2, lab: `${num(Math.abs(180 - p.th2))}°`, c: 'c2' },
    { t: 'joint', p: O, lab: 'O' }, { t: 'joint', p: g.P.A, lab: 'A', c: 'c2' }, { t: 'joint', p: g.P.B, lab: 'B', c: 'gnd' }, { t: 'joint', p: g.P.D, lab: 'D', c: 'c4', bare: true }],
  solve: (s, p) => {
    s.prep({ rpm: { link: 2, n: p.n2 }, conv: [['O', 'A'], ['A', 'B']] });
    s.crankV({ link: 2, o: 'O', x: 'A' });
    s.join('v', 'B', { t: 'rel', base: 'A', link: 3 }, { t: 'guide', u: X, word: HOR });
    s.image('v', { x: 'D', a: 'A', b: 'B', link: 3 });
    s.crankA({ link: 2, o: 'O', x: 'A', al: 0 });
    s.join('a', 'B', { t: 'rel', base: 'A', link: 3 }, { t: 'guide', u: X, word: HOR });
    s.image('a', { x: 'D', a: 'A', b: 'B', link: 3 });
  },
  check: (g, p) => {
    const j = crankSlider(g, 'O', 'A', 'B', p.n2 * rpm2, 0), { A: a, B: b, D: d } = g.P;
    return { vA: j.vel('2', a), vB: j.vel('3', b), vD: j.vel('3', d), w3: j.w('3'), aA: j.acc('2', a), aB: j.acc('3', b), aD: j.acc('3', d), al3: j.al('3') };
  },
  results: ['vA', 'vB', 'vD', 'w3', 'aA', 'aB', 'aD', 'al3'],
};

/* ------------------------------------------------ 3.3: four-bar with a coupler plate ------------------------------------------------ */
const p33: Problem = {
  id: '3.3', ch: 3, slide: 'Ex 3, 13', title: bi('Four-bar with a coupler plate', 'آلية رباعية مع صفيحة مثلثة'), topic: bi('Velocity and acceleration image', 'صورة السرعة والتسارع'),
  text: p => bi(`The crank $OA$ rotates at a constant ${abs(p.n2)} rpm (${dirWord(p.n2).en}). Link 3 is the plate $ABC$. Find the velocity and acceleration of $B$ and $C$, and the angular velocity and acceleration of the plate and of link $BD$.`,
    `يدور الكرنك $OA$ بسرعة ثابتة ${abs(p.n2)} rpm (${dirWord(p.n2).ar}). الـ link 3 هي الصفيحة $ABC$. أوجد سرعة وتسارع $B$ و $C$ والسرعة والتسارع الزاويين للصفيحة وللـ link $BD$.`),
  find: 'v_B,\\; v_C,\\; \\omega_{AB},\\; \\omega_{BD},\\; a_B,\\; a_C,\\; \\alpha_{AB},\\; \\alpha_{BD}',
  params: [L('OA', 'OA', 3, 'in', len2('O', 'A')), L('AB', 'AB', 6, 'in', len2('A', 'B')), L('BD', 'BD', 6, 'in', len2('B', 'D')), L('AC', 'AC', 4, 'in', len2('A', 'C')), L('BC', 'BC', 6, 'in', len2('B', 'C')), L('OD', 'OD', 8, 'in', bi('distance between the fixed pivots', 'المسافة بين المفصلين الثابتين')), th2(60), n2p(-30)],
  units: same('in'), scale: { v: { k: 1, paper: 'in', L0: 9.4 }, a: { k: 0.5, paper: 'in', L0: 15 } },
  links: { 2: link('OA'), 3: link('AB'), 4: link('BD') }, fixed: ['O', 'D'],
  geo: p => {
    needMotion(p.n2, 'n2', 'n_2');
    const Ap = polar(p.OA, p.th2), D: V2 = [p.OD, 0];
    const B = circles(Ap, p.AB, D, p.BD, 1, { x: 'B', a: 'A', b: 'D', params: ['AB', 'BD', 'OA', 'OD', 'th2'] });
    const C = circles(Ap, p.AC, B, p.BC, 1, { x: 'C', a: 'A', b: 'B', params: ['AC', 'BC', 'AB'] });
    return { P: { O, A: Ap, B, C, D }, lens: [['O', 'A', p.OA], ['A', 'B', p.AB], ['B', 'D', p.BD], ['A', 'C', p.AC], ['B', 'C', p.BC]], x: {} };
  },
  fig: (g, p) => [
    { t: 'axis', a: O, b: g.P.D }, { t: 'ground', p: O }, { t: 'ground', p: g.P.D },
    { t: 'link', n: 3, pts: [g.P.A, g.P.B, g.P.C], plate: true }, { t: 'link', n: 2, pts: [O, g.P.A] }, { t: 'link', n: 4, pts: [g.P.D, g.P.B] },
    { t: 'len', a: O, b: g.P.A, lab: num(p.OA), n: 2 }, { t: 'len', a: g.P.A, b: g.P.B, lab: num(p.AB), n: 3 }, { t: 'len', a: g.P.A, b: g.P.C, lab: num(p.AC), n: 3 }, { t: 'len', a: g.P.C, b: g.P.B, lab: num(p.BC), n: 3 }, { t: 'len', a: g.P.D, b: g.P.B, lab: num(p.BD), n: 4 },
    { t: 'dim', a: O, b: g.P.D, lab: `${num(p.OD)} in`, off: -1 }, { t: 'angle', p: O, a0: 0, a1: p.th2, lab: `${num(p.th2)}°`, c: 'c2' },
    { t: 'joint', p: O, lab: 'O' }, { t: 'joint', p: g.P.A, lab: 'A', c: 'c2' }, { t: 'joint', p: g.P.B, lab: 'B', c: 'c3' }, { t: 'joint', p: g.P.C, lab: 'C', c: 'c3' }, { t: 'joint', p: g.P.D, lab: 'D', c: 'c4' }],
  solve: (s, p) => {
    s.prep({ rpm: { link: 2, n: p.n2 } });
    s.crankV({ link: 2, o: 'O', x: 'A' });
    s.join('v', 'B', { t: 'rel', base: 'A', link: 3 }, { t: 'rel', base: 'D', link: 4 });
    s.image('v', { x: 'C', a: 'A', b: 'B', link: 3 });
    s.crankA({ link: 2, o: 'O', x: 'A', al: 0 });
    s.join('a', 'B', { t: 'rel', base: 'A', link: 3 }, { t: 'rel', base: 'D', link: 4 });
    s.image('a', { x: 'C', a: 'A', b: 'B', link: 3 });
  },
  check: (g, p) => {
    const j = bar4(g, 'O', 'A', 'B', 'D', p.n2 * rpm2, 0), { A: a, B: b, C: c } = g.P;
    return { vA: j.vel('2', a), vB: j.vel('3', b), vC: j.vel('3', c), w3: j.w('3'), w4: j.w('4'), aA: j.acc('2', a), aB: j.acc('3', b), aC: j.acc('3', c), al3: j.al('3'), al4: j.al('4') };
  },
  results: ['vB', 'vC', 'w3', 'w4', 'aB', 'aC', 'al3', 'al4'],
};

/* ------------------------------------------------ 3.4: toggle mechanism ------------------------------------------------ */
const p34: Problem = {
  id: '3.4', ch: 3, slide: 'Ex 4', title: bi('Toggle mechanism', 'آلية المفصل (toggle)'), topic: velOnly,
  text: p => bi(`The slider $D$ moves on a horizontal path. The crank $OA$ rotates at ${abs(p.n2)} rpm (${dirWord(p.n2).en}) and ${p.al2 * p.n2 >= 0 ? 'speeds up' : 'slows down'} at ${abs(p.al2)} rad/s². Find the velocity of slider $D$ and the angular velocity of $BD$.`,
    `المنزلق $D$ يتحرك على مسار أفقي. يدور الكرنك $OA$ بسرعة ${abs(p.n2)} rpm (${dirWord(p.n2).ar}) و${p.al2 * p.n2 >= 0 ? 'يتسارع' : 'يتباطأ'} بمعدل ${abs(p.al2)} rad/s². أوجد سرعة المنزلق $D$ والسرعة الزاوية للـ link $BD$.`),
  find: 'v_D,\\; \\omega_3,\\; \\omega_4,\\; \\omega_5',
  params: [L('OA', 'OA', 180, 'mm', len2('O', 'A')), L('AB', 'AB', 360, 'mm', len2('A', 'B')), L('CB', 'CB', 240, 'mm', len2('C', 'B')), L('BD', 'BD', 540, 'mm', len2('B', 'D')), L('Ox', 'x_O', 105, 'mm', bi('horizontal distance from $C$ to $O$', 'المسافة الأفقية من $C$ إلى $O$'), { min: -1000, max: 1000 }), L('Oy', 'y_O', 360, 'mm', bi('vertical distance from $C$ to $O$', 'المسافة الرأسية من $C$ إلى $O$'), { min: -2000, max: 2000 }), th2(45), n2p(180), a2p(50)],
  units: same('mm'), scale: { v: { k: 0.1, paper: 'mm', L0: 339 }, a: { k: 0.005, paper: 'mm', L0: 320 } },
  links: { 2: { name: 'OA' }, 3: { name: 'AB' }, 4: { name: 'CB' }, 5: { name: 'BD' } }, fixed: ['O', 'C'],
  geo: p => {
    needMotion(p.n2, 'n2', 'n_2');
    const Oo: V2 = [p.Ox, p.Oy], Ap = add(Oo, polar(p.OA, p.th2)), B = circles(O, p.CB, Ap, p.AB, -1, { x: 'B', a: 'C', b: 'A', params: ['CB', 'AB', 'OA', 'Ox', 'Oy', 'th2'] });
    const D = onLine(B, p.BD, O, X, 1, { x: 'D', a: 'B', params: ['BD', 'CB', 'AB'] }).pt;
    return { P: { O: Oo, C: O, A: Ap, B, D }, lens: [['O', 'A', p.OA], ['A', 'B', p.AB], ['C', 'B', p.CB], ['B', 'D', p.BD]], x: {} };
  },
  fig: (g, p) => [
    { t: 'axis', a: O, b: g.P.D }, { t: 'axis', a: g.P.O, b: add(g.P.O, [p.OA * 0.8, 0]) }, { t: 'ground', p: g.P.O }, { t: 'ground', p: O }, { t: 'slider', p: g.P.D, a: 0, guide: 'both' },
    { t: 'link', n: 2, pts: [g.P.O, g.P.A] }, { t: 'link', n: 3, pts: [g.P.A, g.P.B] }, { t: 'link', n: 4, pts: [O, g.P.B] }, { t: 'link', n: 5, pts: [g.P.B, g.P.D] },
    { t: 'len', a: g.P.O, b: g.P.A, lab: num(p.OA), n: 2 }, { t: 'len', a: g.P.A, b: g.P.B, lab: num(p.AB), n: 3 }, { t: 'len', a: O, b: g.P.B, lab: num(p.CB), n: 4 }, { t: 'len', a: g.P.B, b: g.P.D, lab: num(p.BD), n: 5 },
    { t: 'dim', a: [0, 0], b: [0, p.Oy], lab: `${num(Math.abs(p.Oy))} mm`, off: 1.6 }, { t: 'dim', a: [0, p.Oy], b: [p.Ox, p.Oy], lab: `${num(Math.abs(p.Ox))}`, off: 1.3 }, { t: 'angle', p: g.P.O, a0: 0, a1: p.th2, lab: `${num(p.th2)}°`, c: 'c2' },
    { t: 'joint', p: g.P.O, lab: 'O' }, { t: 'joint', p: g.P.A, lab: 'A', c: 'c2' }, { t: 'joint', p: g.P.B, lab: 'B', c: 'c3' }, { t: 'joint', p: O, lab: 'C', c: 'c4' }, { t: 'joint', p: g.P.D, lab: 'D', c: 'c5' }],
  solve: (s, p) => {
    s.prep({ rpm: { link: 2, n: p.n2 } });
    s.crankV({ link: 2, o: 'O', x: 'A' });
    s.join('v', 'B', { t: 'rel', base: 'A', link: 3 }, { t: 'rel', base: 'C', link: 4 });
    s.join('v', 'D', { t: 'rel', base: 'B', link: 5 }, { t: 'guide', u: X, word: HOR });
    s.extra = true;
    s.crankA({ link: 2, o: 'O', x: 'A', al: p.al2 });
    s.join('a', 'B', { t: 'rel', base: 'A', link: 3 }, { t: 'rel', base: 'C', link: 4 });
    s.join('a', 'D', { t: 'rel', base: 'B', link: 5 }, { t: 'guide', u: X, word: HOR });
  },
  check: (g, p) => {
    const { O: o, A: a, B: b, C: c, D: d } = g.P;
    const j = new Jac().body('2', o).body('3', a).body('4', c).body('5', b).pin('2', 'g', o, 'O').pin('2', '3', a, 'A').pin('3', '4', b, 'B').pin('4', 'g', c, 'C').pin('4', '5', b, 'E').slot('5', d, 'g', X, 'N').drive('2', p.n2 * rpm2, p.al2).solve();
    return { vA: j.vel('2', a), vB: j.vel('3', b), vBA: sub(j.vel('3', b), j.vel('3', a)), vD: j.vel('5', d), w3: j.w('3'), w4: j.w('4'), w5: j.w('5'), aB: j.acc('3', b), aD: j.acc('5', d), al3: j.al('3'), al4: j.al('4'), al5: j.al('5') };
  },
  results: ['vA', 'vBA', 'vB', 'vD', 'w3', 'w4', 'w5'],
};

/* ------------------------------------------------ 3.5: six-link ------------------------------------------------ */
const p35: Problem = {
  id: '3.5', ch: 3, slide: 'Ex 5', title: bi('Six-link mechanism', 'آلية سداسية الـ links'), topic: bi('Velocity image', 'صورة السرعة'),
  text: p => bi(`The crank $OA$ rotates uniformly at ${abs(p.n2)} rpm (${dirWord(p.n2).en}). At the instant shown, find the velocities of $A$, $B$, $C$ and $E$, and the angular velocities of $AB$, $CD$ and $BE$.`,
    `يدور الكرنك $OA$ بانتظام بسرعة ${abs(p.n2)} rpm (${dirWord(p.n2).ar}). في اللحظة المبينة أوجد سرعات $A$ و $B$ و $C$ و $E$ والسرعات الزاوية للـ links $AB$ و $CD$ و $BE$.`),
  find: 'v_A,\\; v_B,\\; v_C,\\; v_E,\\; \\omega_{AB},\\; \\omega_{CD},\\; \\omega_{BE}',
  params: [L('OA', 'OA', 150, 'mm', len2('O', 'A')), L('AC', 'AC', 450, 'mm', len2('A', 'C')), L('AB', 'AB', 550, 'mm', len2('A', 'B')), L('DC', 'DC', 500, 'mm', len2('D', 'C')), L('BE', 'BE', 350, 'mm', len2('B', 'E')), L('Dx', 'x_D', 500, 'mm', bi('horizontal distance from $D$ to $O$', 'المسافة الأفقية من $D$ إلى $O$')), L('Dy', 'y_D', 200, 'mm', bi('height of $D$ above $O$', 'ارتفاع $D$ فوق $O$'), { min: -500 }), L('Ey', 'y_E', 550, 'mm', bi('height of the slider path above $O$', 'ارتفاع مسار المنزلق فوق $O$')), th2(210), n2p(150)],
  units: mm_m, scale: { v: { k: 200, paper: 'mm', L0: 471 }, a: { k: 10, paper: 'mm', L0: 370 } },
  links: { 2: link('OA'), 3: link('AB', 'c3', true), 4: link('CD', 'c5', true), 5: link('BE', 'c4', true) }, fixed: ['O', 'D'],
  geo: p => {
    needMotion(p.n2, 'n2', 'n_2');
    const k = 1e-3, Ap = polar(p.OA * k, p.th2), D: V2 = [-p.Dx * k, p.Dy * k];
    const C = circles(D, p.DC * k, Ap, p.AC * k, 1, { x: 'C', a: 'D', b: 'A', params: ['DC', 'AC', 'OA', 'Dx', 'Dy', 'th2'] });
    needInside(p.AC, p.AB + 1e-9, 'C', 'AB', ['AC', 'AB']);
    const B = add(Ap, mul(sub(C, Ap), p.AB / p.AC)), E = onLine(B, p.BE * k, [0, p.Ey * k], X, -1, { x: 'E', a: 'B', params: ['BE', 'Ey', 'AB'] }).pt;
    return { P: { O, D, A: Ap, B, C, E }, lens: [['O', 'A', p.OA * k], ['A', 'C', p.AC * k], ['A', 'B', p.AB * k], ['D', 'C', p.DC * k], ['B', 'E', p.BE * k]], x: {} };
  },
  fig: (g, p) => [
    { t: 'axis', a: [g.P.D[0], 0], b: O }, { t: 'axis', a: [g.P.D[0], g.P.E[1]], b: [0.05, g.P.E[1]] }, { t: 'ground', p: O, a: 90 }, { t: 'ground', p: g.P.D, a: -90 }, { t: 'slider', p: g.P.E, a: 0, guide: 'both' },
    { t: 'link', n: 2, pts: [O, g.P.A] }, { t: 'link', n: 3, pts: [g.P.A, g.P.B] }, { t: 'link', n: 4, pts: [g.P.D, g.P.C] }, { t: 'link', n: 5, pts: [g.P.B, g.P.E] },
    { t: 'len', a: O, b: g.P.A, lab: num(p.OA), n: 2 }, { t: 'len', a: g.P.A, b: g.P.C, lab: num(p.AC), n: 3 }, { t: 'len', a: g.P.C, b: g.P.B, lab: num(p.AB - p.AC), n: 3 }, { t: 'len', a: g.P.D, b: g.P.C, lab: num(p.DC), n: 4 }, { t: 'len', a: g.P.B, b: g.P.E, lab: num(p.BE), n: 5 },
    { t: 'dim', a: [g.P.D[0], 0], b: O, lab: num(p.Dx), off: 1.2 }, { t: 'dim', a: [g.P.D[0], 0], b: g.P.D, lab: num(p.Dy), off: 1.4 }, { t: 'dim', a: [g.P.D[0], 0], b: [g.P.D[0], g.P.E[1]], lab: num(p.Ey), off: 3.2 }, { t: 'angle', p: O, a0: 180, a1: p.th2, lab: `${num(Math.abs(p.th2 - 180))}°`, c: 'c2' },
    { t: 'joint', p: O, lab: 'O' }, { t: 'joint', p: g.P.A, lab: 'A', c: 'c2' }, { t: 'joint', p: g.P.C, lab: 'C', c: 'c5' }, { t: 'joint', p: g.P.B, lab: 'B', c: 'c3' }, { t: 'joint', p: g.P.D, lab: 'D', c: 'c5' }, { t: 'joint', p: g.P.E, lab: 'E', c: 'c4' }],
  solve: (s, p) => {
    s.prep({ rpm: { link: 2, n: p.n2 }, conv: [['O', 'A'], ['A', 'C'], ['A', 'B'], ['D', 'C'], ['B', 'E']] });
    s.crankV({ link: 2, o: 'O', x: 'A' });
    for (const ph of ['v', 'a'] as const) {
      if (ph === 'a') { s.extra = true; s.crankA({ link: 2, o: 'O', x: 'A', al: 0 }); }
      s.join(ph, 'C', { t: 'rel', base: 'A', link: 3 }, { t: 'rel', base: 'D', link: 4 });
      s.image(ph, { x: 'B', a: 'A', b: 'C', link: 3 });
      s.join(ph, 'E', { t: 'rel', base: 'B', link: 5 }, { t: 'guide', u: X, word: HOR });
    }
  },
  check: (g, p) => {
    const { A: a, B: b, C: c, D: d, E: e } = g.P;
    const j = new Jac().body('2', O).body('3', a).body('4', d).body('5', b).pin('2', 'g', O, 'O').pin('2', '3', a, 'A').pin('3', '4', c, 'C').pin('4', 'g', d, 'D').pin('3', '5', b, 'B').slot('5', e, 'g', X, 'N').drive('2', p.n2 * rpm2).solve();
    return { vA: j.vel('2', a), vC: j.vel('3', c), vB: j.vel('3', b), vE: j.vel('5', e), wAB: j.w('3'), wCD: j.w('4'), wBE: j.w('5'), aB: j.acc('3', b), aE: j.acc('5', e), alAB: j.al('3'), alCD: j.al('4'), alBE: j.al('5') };
  },
  results: ['vA', 'vC', 'vB', 'vE', 'wAB', 'wCD', 'wBE'],
};

/* ------------------------------------------------ 3.6: offset slider-crank ------------------------------------------------ */
const p36: Problem = {
  id: '3.6', ch: 3, slide: 'Ex 6', title: bi('Offset slider-crank', 'كرنك ومنزلق بإزاحة'), topic: velOnly,
  text: p => bi(`Link 2 rotates at ${abs(p.w2)} rad/s (${dirWord(p.w2).en}). Find the angular velocity of link 3 and the velocity of the slider $C$.`, `تدور الـ link 2 بسرعة ${abs(p.w2)} rad/s (${dirWord(p.w2).ar}). أوجد السرعة الزاوية للـ link 3 وسرعة المنزلق $C$.`),
  find: 'v_C,\\; \\omega_3',
  params: [L('OA', 'r_2', 4, 'in', len2('O', 'A')), L('AC', 'r_3', 10, 'in', len2('A', 'C')), L('e', 'e', 3, 'in', bi('distance of the slider path below $O$', 'بُعد مسار المنزلق تحت $O$'), { min: -20, max: 20 }), th2(60), w2p(2)],
  units: same('in'), scale: { v: { k: 1, paper: 'in', L0: 8 }, a: { k: 0.5, paper: 'in', L0: 8 } },
  links: { 2: { name: 'OA' }, 3: { name: 'AC' } }, fixed: ['O'],
  geo: p => {
    needMotion(p.w2, 'w2', '\\omega_2');
    const Ap = polar(p.OA, p.th2), C = onLine(Ap, p.AC, [0, -p.e], X, 1, { x: 'C', a: 'A', params: ['AC', 'OA', 'e', 'th2'] }).pt;
    return { P: { O, A: Ap, C }, lens: [['O', 'A', p.OA], ['A', 'C', p.AC]], x: {} };
  },
  fig: (g, p) => [
    { t: 'axis', a: O, b: [p.OA * 1.1, 0] }, { t: 'axis', a: [0, -p.e], b: add(g.P.C, [p.OA * 0.5, 0]) }, { t: 'ground', p: O }, { t: 'slider', p: g.P.C, a: 0, guide: 'low' },
    { t: 'link', n: 2, pts: [O, g.P.A] }, { t: 'link', n: 3, pts: [g.P.A, g.P.C] }, { t: 'len', a: O, b: g.P.A, lab: `r₂ = ${num(p.OA)}`, n: 2 }, { t: 'len', a: g.P.A, b: g.P.C, lab: `r₃ = ${num(p.AC)}`, n: 3 },
    { t: 'dim', a: [p.OA * 0.6, 0], b: [p.OA * 0.6, -p.e], lab: num(Math.abs(p.e)), off: 0 }, { t: 'angle', p: O, a0: 0, a1: p.th2, lab: `${num(p.th2)}°`, c: 'c2' },
    { t: 'joint', p: O, lab: 'O' }, { t: 'joint', p: g.P.A, lab: 'A', c: 'c2' }, { t: 'joint', p: g.P.C, lab: 'C', c: 'gnd' }],
  solve: (s, p) => {
    s.prep({});
    s.crankV({ link: 2, o: 'O', x: 'A', w: p.w2 });
    s.join('v', 'C', { t: 'rel', base: 'A', link: 3 }, { t: 'guide', u: X, word: HOR });
    s.extra = true;
    s.crankA({ link: 2, o: 'O', x: 'A', al: 0 });
    s.join('a', 'C', { t: 'rel', base: 'A', link: 3 }, { t: 'guide', u: X, word: HOR });
  },
  check: (g, p) => { const j = crankSlider(g, 'O', 'A', 'C', p.w2, 0); return { vA: j.vel('2', g.P.A), vC: j.vel('3', g.P.C), w3: j.w('3'), aC: j.acc('3', g.P.C), al3: j.al('3') }; },
  results: ['vA', 'vC', 'w3'],
};

/* ------------------------------------------------ 3.7: slot in a translating link ------------------------------------------------ */
const p37: Problem = {
  id: '3.7', ch: 3, slide: 'Ex 7', title: bi('Slider in a translating link', 'منزلق في link انتقالية'), topic: corT,
  text: p => bi(`The crank $OA$ rotates uniformly at ${abs(p.w2)} rad/s (${dirWord(p.w2).en}). Its slider moves in the vertical arm of link 4, and link 4 moves horizontally. Find the velocity of link 4 and the relative velocity between $A_2$ and $A_4$.`,
    `يدور الكرنك $OA$ بانتظام بسرعة ${abs(p.w2)} rad/s (${dirWord(p.w2).ar}). يتحرك منزلقه في الذراع الرأسية للـ link 4، والـ link 4 تتحرك أفقيًا. أوجد سرعة الـ link 4 والسرعة النسبية بين $A_2$ و $A_4$.`),
  find: 'v_{A_4},\\; v_{A_2/A_4},\\; a^c',
  params: [L('OA', 'OA', 150, 'mm', len2('O', 'A')), L('H', 'H', 160, 'mm', bi('height of $O$ above the guide (drawing only)', 'ارتفاع $O$ فوق المجرى (للرسم فقط)')), th2(145), w2p(4)],
  units: same('mm'), scale: { v: { k: 1, paper: 'mm', L0: 600 }, a: { k: 0.2, paper: 'mm', L0: 480 } },
  links: { 2: { name: 'OA' }, 4: { name: '4', c: 'c3' } }, fixed: ['O'], names: { A2: 'A_2', A4: 'A_4' },
  geo: p => { needMotion(p.w2, 'w2', '\\omega_2'); const a = polar(p.OA, p.th2); return { P: { O, A2: a, A4: a }, lens: [['O', 'A2', p.OA]], x: {} }; },
  fig: (g, p) => {
    const a = g.P.A2, y = -p.H, top: V2 = [a[0], Math.max(a[1], 0) + p.OA * 0.4], c: V2 = [a[0], y], l: V2 = [a[0] - p.OA * 1.5, y];
    return [{ t: 'ground', p: O }, { t: 'link', n: 4, pts: [top, c] }, { t: 'link', n: 4, pts: [c, l] }, { t: 'slider', p: lerp(c, l, 0.55), a: 0, guide: 'both', n: 1 }, { t: 'block', p: a, a: 90, n: 4 }, { t: 'link', n: 2, pts: [O, a] },
      { t: 'len', a: O, b: a, lab: num(p.OA), n: 2 }, { t: 'dim', a: [p.OA * 0.25, 0], b: [p.OA * 0.25, y], lab: `${num(p.H)} mm`, off: 0 }, { t: 'axis', a: c, b: [p.OA * 0.3, y] }, { t: 'axis', a: O, b: [p.OA * 0.6, 0] }, { t: 'angle', p: O, a0: 0, a1: p.th2, lab: `${num(p.th2)}°`, c: 'c2' },
      { t: 'tag', p: lerp(top, c, 0.75), n: 4 }, { t: 'joint', p: O, lab: 'O' }, { t: 'joint', p: a, lab: 'A_2, A_4', c: 'c2' }];
  },
  solve: (s, p) => {
    const b1 = { t: 'guide', u: X, word: HOR } as const, b2 = { t: 'slotTo', known: 'A2', link: 4, u: [0, 1], slot: '4' } as const;
    s.prep({});
    s.crankV({ link: 2, o: 'O', x: 'A2', w: p.w2 });
    s.join('v', 'A4', b1, b2);
    s.om[4] = 0; s.coriolis({ link: 4, num: 'A2', den: 'A4' });
    s.extra = true;
    s.crankA({ link: 2, o: 'O', x: 'A2', al: 0 });
    s.join('a', 'A4', b1, b2);
  },
  check: (g, p) => {
    const a = g.P.A2, j = new Jac().body('2', O).body('4', a).pin('2', 'g', O, 'O').slot('2', a, '4', [0, 1], 'N').slot('4', a, 'g', X, 'G').noTurn('4').drive('2', p.w2).solve();
    return { vA2: j.vel('2', a), vA4: j.vel('4', a), vrel: sub(j.vel('2', a), j.vel('4', a)), cor: [0, 0], aA4: j.acc('4', a), arel: sub(j.acc('2', a), j.acc('4', a)) };
  },
  results: ['vA2', 'vA4', 'vrel', 'cor'],
};

/* ------------------------------------------------ crank + slotted link ------------------------------------------------ */
function inverted(o: V2, a: V2, q: V2, w: number, al: number) {
  return new Jac().body('2', o).body('3', q).pin('2', 'g', o, 'O').pin('3', 'g', q, 'Q').slot('2', a, '3', sub(a, q), 'N').drive('2', w, al);
}
const p38: Problem = {
  id: '3.8', ch: 3, slide: 'Ex 8, 14', title: bi('Crank and slotted lever', 'كرنك ورافعة ذات مجرى'), topic: corT,
  text: p => bi(`The crank $OB$ (link 2) rotates at ${abs(p.w2)} rad/s (${dirWord(p.w2).en}) with $\\alpha_2$ = ${abs(p.al2)} rad/s² (${dirWord(p.al2).en}). The slider (link 4) slides on link $AD$ (link 3). $B$ is on link 2, and $C$ is the coinciding point on link 3. Find the velocity and acceleration of $D$, and the angular velocity and acceleration of link 3.`,
    `يدور الكرنك $OB$ (الـ link 2) بسرعة ${abs(p.w2)} rad/s (${dirWord(p.w2).ar}) وتسارع زاوي ${abs(p.al2)} rad/s² (${dirWord(p.al2).ar}). المنزلق (الـ link 4) ينزلق على $AD$ (الـ link 3). $B$ على الـ link 2 و $C$ النقطة المنطبقة عليها على الـ link 3. أوجد سرعة وتسارع $D$ والسرعة والتسارع الزاويين للـ link 3.`),
  find: 'v_D,\\; \\omega_3,\\; a_D,\\; \\alpha_3',
  params: [L('OB', 'OB', 30, 'cm', len2('O', 'B')), L('AD', 'AD', 60, 'cm', len2('A', 'D')), L('Ax', 'x_A', 30, 'cm', bi('horizontal distance from $O$ to $A$', 'المسافة الأفقية من $O$ إلى $A$'), { min: -200, max: 200 }), L('Ay', 'y_A', 50, 'cm', bi('distance of $A$ below $O$', 'بُعد $A$ تحت $O$')), A('th', '\\theta', 51, bi('crank angle from the downward vertical', 'زاوية الكرنك من الرأسي للأسفل')), w2p(-5), a2p(10)],
  presets: [{ id: 'rev', label: bi('Reversed motion (slide case)', 'الحركة المعكوسة (حالة السلايد)'), p: { w2: 5, al2: -10 } }],
  units: same('cm'), scale: { v: { k: 1, paper: 'mm', L0: 150 }, a: { k: 0.2, paper: 'mm', L0: 150 } },
  links: { 2: { name: 'OB' }, 3: { name: 'AD' } }, fixed: ['O', 'A'],
  geo: p => {
    needMotion(p.w2, 'w2', '\\omega_2');
    const B = polar(p.OB, p.th - 90), a: V2 = [p.Ax, -p.Ay], r = dist(a, B);
    needInside(r, p.AD, 'B', 'AD', ['AD', 'OB', 'Ax', 'Ay', 'th']);
    return { P: { O, A: a, B, C: B, D: add(a, mul(unit(sub(B, a)), p.AD)) }, lens: [['O', 'B', p.OB], ['A', 'D', p.AD]], x: {} };
  },
  fig: (g, p) => {
    const { A: a, B: b, D: d } = g.P, al = ang(sub(d, a));
    return [{ t: 'axis', a: O, b: [0, a[1]] }, { t: 'ground', p: O }, { t: 'ground', p: a }, { t: 'link', n: 3, pts: [a, d] }, { t: 'block', p: b, a: al, n: 4 }, { t: 'link', n: 2, pts: [O, b] },
      { t: 'len', a: O, b, lab: num(p.OB), n: 2 }, { t: 'len', a: b, b: d, lab: `AD = ${num(p.AD)}`, n: 3 }, { t: 'dim', a: [0, 0], b: [0, a[1]], lab: `${num(p.Ay)} cm`, off: -1 }, { t: 'dim', a: [0, a[1]], b: a, lab: `${num(Math.abs(p.Ax))} cm`, off: -1 }, { t: 'angle', p: O, a0: -90, a1: p.th - 90, lab: `${num(p.th)}°`, c: 'c2' },
      { t: 'joint', p: O, lab: 'O' }, { t: 'joint', p: a, lab: 'A' }, { t: 'joint', p: b, lab: 'B, C', c: 'c2' }, { t: 'joint', p: d, lab: 'D', c: 'img' }];
  },
  solve: (s, p) => {
    const u = sub(s.pt('C'), s.pt('A')), b1 = { t: 'rel', base: 'A', link: 3 } as const, b2 = { t: 'slotTo', known: 'B', link: 3, u, slot: 'AD' } as const;
    s.prep({ read: [{ k: 'rAC', tex: 'r_{AC}', a: 'A', b: 'C', c: 'c3' }] });
    s.crankV({ link: 2, o: 'O', x: 'B', w: p.w2 });
    s.join('v', 'C', b1, b2);
    s.image('v', { x: 'D', a: 'A', b: 'C', link: 3 });
    s.coriolis({ link: 3, num: 'B', den: 'C' });
    s.crankA({ link: 2, o: 'O', x: 'B', al: p.al2 });
    s.join('a', 'C', b1, b2);
    s.image('a', { x: 'D', a: 'A', b: 'C', link: 3 });
  },
  check: (g, p) => {
    const { A: a, B: b, D: d } = g.P, j = inverted(O, b, a, p.w2, p.al2).solve(), vr = sub(j.vel('2', b), j.vel('3', b)), c = cor(j.w('3'), vr);
    return { rAC: dist(a, b), vC: j.vel('3', b), vrel: vr, vD: j.vel('3', d), w3: j.w('3'), cor: c, arel: arel(j.acc('2', b), j.acc('3', b), c), aC: j.acc('3', b), aD: j.acc('3', d), al3: j.al('3') };
  },
  results: ['vB', 'vC', 'vrel', 'vD', 'w3', 'cor', 'aC', 'aD', 'al3'],
};

const p39: Problem = {
  id: '3.9', ch: 3, slide: 'Ex 9', title: bi('Quick-return mechanism', 'آلية الرجوع السريع'), topic: corT,
  text: p => bi(`The crank $OA$ rotates uniformly at ${abs(p.w2)} rad/s (${dirWord(p.w2).en}). $A_2$ is on link 2 and $A_3$ on link 3. Find the velocity of the slider $D$, the angular velocities of links 3 and 5, the relative velocity between $A_2$ and $A_3$, and the Coriolis acceleration.`,
    `يدور الكرنك $OA$ بانتظام بسرعة ${abs(p.w2)} rad/s (${dirWord(p.w2).ar}). $A_2$ على الـ link 2 و $A_3$ على الـ link 3. أوجد سرعة المنزلق $D$ والسرعتين الزاويتين للـ links 3 و 5 والسرعة النسبية بين $A_2$ و $A_3$ وتسارع Coriolis.`),
  find: 'v_D,\\; \\omega_3,\\; \\omega_5,\\; v_{A_2/A_3},\\; a^c',
  params: [L('OA', 'OA', 4, 'cm', len2('O', 'A')), L('OB', 'OB', 6, 'cm', bi('distance of $B$ below $O$', 'بُعد $B$ تحت $O$')), L('BC', 'BC', 12, 'cm', len2('B', 'C')), L('CD', 'CD', 7, 'cm', len2('C', 'D')), L('yD', 'y_D', 6, 'cm', bi('height of the slider path above $O$', 'ارتفاع مسار المنزلق فوق $O$')), th2(30), w2p(3)],
  units: same('cm'), scale: { v: { k: 1, paper: 'cm', L0: 12 }, a: { k: 0.5, paper: 'cm', L0: 18 } },
  links: { 2: { name: 'OA' }, 3: { name: 'BC' }, 5: { name: 'CD', c: 'c4' } }, fixed: ['O', 'B'], names: { A2: 'A_2', A3: 'A_3' },
  geo: p => {
    needMotion(p.w2, 'w2', '\\omega_2');
    const a = polar(p.OA, p.th2), B: V2 = [0, -p.OB], r = dist(a, B);
    needInside(r, p.BC, 'A', 'BC', ['BC', 'OA', 'OB', 'th2']);
    const C = add(B, mul(unit(sub(a, B)), p.BC)), D = onLine(C, p.CD, [0, p.yD], X, -1, { x: 'D', a: 'C', params: ['CD', 'yD', 'BC'] }).pt;
    return { P: { O, B, A2: a, A3: a, C, D }, lens: [['O', 'A2', p.OA], ['B', 'C', p.BC], ['C', 'D', p.CD]], x: {} };
  },
  fig: (g, p) => {
    const { A2: a, B: b, C: c, D: d } = g.P;
    return [{ t: 'axis', a: O, b }, { t: 'axis', a: O, b: [p.OA * 1.2, 0] }, { t: 'ground', p: O }, { t: 'ground', p: b }, { t: 'slider', p: d, a: 0, guide: 'low' }, { t: 'link', n: 3, pts: [b, c] }, { t: 'link', n: 5, pts: [c, d] }, { t: 'block', p: a, a: ang(sub(c, b)), n: 4 }, { t: 'link', n: 2, pts: [O, a] },
      { t: 'len', a: O, b: a, lab: num(p.OA), n: 2 }, { t: 'len', a: b, b: a, lab: `BC = ${num(p.BC)}`, n: 3 }, { t: 'len', a: c, b: d, lab: num(p.CD), n: 5 }, { t: 'dim', a: O, b: [0, p.yD], lab: `${num(p.yD)} cm`, off: 1.4 }, { t: 'dim', a: b, b: O, lab: `${num(p.OB)} cm`, off: 1.4 }, { t: 'angle', p: O, a0: 0, a1: p.th2, lab: `${num(p.th2)}°`, c: 'c2' },
      { t: 'joint', p: O, lab: 'O' }, { t: 'joint', p: b, lab: 'B' }, { t: 'joint', p: a, lab: 'A_2, A_3', c: 'c2' }, { t: 'joint', p: c, lab: 'C', c: 'c3' }, { t: 'joint', p: d, lab: 'D', c: 'gnd' }];
  },
  solve: (s, p) => {
    const u = sub(s.pt('A3'), s.pt('B')), b1 = { t: 'rel', base: 'B', link: 3 } as const, b2 = { t: 'slotTo', known: 'A2', link: 3, u, slot: 'BC' } as const;
    s.prep({ read: [{ k: 'rBA', tex: 'r_{BA}', a: 'B', b: 'A3', c: 'c3' }] });
    s.crankV({ link: 2, o: 'O', x: 'A2', w: p.w2 });
    s.join('v', 'A3', b1, b2);
    s.image('v', { x: 'C', a: 'B', b: 'A3', link: 3 });
    s.join('v', 'D', { t: 'rel', base: 'C', link: 5 }, { t: 'guide', u: X, word: HOR });
    s.coriolis({ link: 3, num: 'A2', den: 'A3' });
    s.extra = true;
    s.crankA({ link: 2, o: 'O', x: 'A2', al: 0 });
    s.join('a', 'A3', b1, b2);
    s.image('a', { x: 'C', a: 'B', b: 'A3', link: 3 });
    s.join('a', 'D', { t: 'rel', base: 'C', link: 5 }, { t: 'guide', u: X, word: HOR });
  },
  check: (g, p) => {
    const { B: b, A2: a, C: c, D: d } = g.P, j = inverted(O, a, b, p.w2, 0).body('5', c).pin('3', '5', c, 'C').slot('5', d, 'g', X, 'M').solve(), vr = sub(j.vel('2', a), j.vel('3', a)), k = cor(j.w('3'), vr);
    return { rBA: dist(a, b), vA3: j.vel('3', a), vrel: vr, vC: j.vel('3', c), vD: j.vel('5', d), w3: j.w('3'), w5: j.w('5'), cor: k, aD: j.acc('5', d), al3: j.al('3'), al5: j.al('5') };
  },
  results: ['vA2', 'vA3', 'vrel', 'vC', 'vD', 'w3', 'w5', 'cor'],
};

/* ------------------------------------------------ 3.15 ------------------------------------------------ */
const p315: Problem = {
  id: '3.15', ch: 3, slide: 'Ex 15', title: bi('Slider-driven linkage with a sliding pin', 'آلية يقودها منزلق مع مسمار منزلق'), topic: corT,
  text: p => bi(`Slider $C$ moves to the ${p.vC > 0 ? 'right' : 'left'} at ${abs(p.vC)} cm/s and its acceleration is ${abs(p.aC)} cm/s² to the ${p.aC > 0 ? 'right' : 'left'}${p.aC * p.vC < 0 ? ' (it slows down)' : ''}. $B$ is on link $BD$, and $B'$ is the coinciding point on link $AC$. Find the velocity and acceleration of $A$ and $B$, and the angular velocity and acceleration of $OA$, $AC$ and $BD$.`,
    `المنزلق $C$ يتحرك إلى ال${p.vC > 0 ? 'يمين' : 'يسار'} بسرعة ${abs(p.vC)} cm/s وتسارعه ${abs(p.aC)} cm/s² إلى ال${p.aC > 0 ? 'يمين' : 'يسار'}${p.aC * p.vC < 0 ? ' (أي يتباطأ)' : ''}. $B$ على الـ link $BD$ و $B'$ النقطة المنطبقة عليها على $AC$. أوجد سرعة وتسارع $A$ و $B$ والسرعات والتسارعات الزاوية للـ links $OA$ و $AC$ و $BD$.`),
  find: 'v_A,\\; v_B,\\; \\omega_{OA},\\; \\omega_{AC},\\; \\omega_{BD},\\; a_A,\\; a_B,\\; \\alpha_{OA},\\; \\alpha_{AC},\\; \\alpha_{BD}',
  params: [L('OA', 'OA', 60, 'cm', len2('O', 'A')), L('AC', 'AC', 140, 'cm', len2('A', 'C')), L('AB', 'AB', 60, 'cm', len2('A', 'B')), L('BD', 'BD', 140, 'cm', len2('B', 'D')), L('e', 'e', 35, 'cm', bi('distance of the slider path below $O$', 'بُعد مسار المنزلق تحت $O$')), L('H', 'H', 120, 'cm', bi('height of $D$ above the slider path', 'ارتفاع $D$ فوق مسار المنزلق')), th2(50),
    S('vC', 'v_C', 30, 'cm/s', bi('velocity of slider $C$', 'سرعة المنزلق $C$'), LR), S('aC', 'a_C', -2, 'cm/s²', bi('acceleration of slider $C$', 'تسارع المنزلق $C$'), LR)],
  units: same('cm'), scale: { v: { k: 5, paper: 'mm', L0: 150 }, a: { k: 5, paper: 'mm', L0: 50 } },
  links: { 2: link('OA', 'c2', true), 3: link('AC', 'c3', true), 4: link('BD', 'c4', true) }, fixed: ['O', 'D'], names: { Bp: "B'" },
  geo: p => {
    needMotion(p.vC, 'vC', 'v_C');
    const a = polar(p.OA, p.th2), C = onLine(a, p.AC, [0, -p.e], X, 1, { x: 'C', a: 'A', params: ['AC', 'OA', 'e', 'th2'] }).pt;
    needInside(p.AB, p.AC, 'B', 'AC', ['AB', 'AC']);
    const B = lerp(a, C, p.AB / p.AC), D = onLine(B, p.BD, [0, p.H - p.e], X, 1, { x: 'D', a: 'B', params: ['BD', 'H', 'e', 'AB'] }).pt;
    return { P: { O, A: a, B, Bp: B, C, D }, lens: [['O', 'A', p.OA], ['A', 'C', p.AC], ['A', 'B', p.AB], ['B', 'D', p.BD]], x: {} };
  },
  fig: (g, p) => {
    const { A: a, B: b, C: c, D: d } = g.P;
    return [{ t: 'axis', a: [0, c[1]], b: [Math.max(c[0], d[0]) + 15, c[1]] }, { t: 'axis', a: O, b: [p.OA, 0] }, { t: 'ground', p: O }, { t: 'ground', p: d, a: 90 }, { t: 'slider', p: c, a: 0, guide: 'both' }, { t: 'link', n: 3, pts: [a, c] }, { t: 'block', p: b, a: ang(sub(c, a)), n: 3 }, { t: 'link', n: 2, pts: [O, a] }, { t: 'link', n: 4, pts: [b, d] },
      { t: 'len', a: O, b: a, lab: num(p.OA), n: 2 }, { t: 'len', a: a, b, lab: num(p.AB), n: 3 }, { t: 'len', a: b, b: c, lab: num(p.AC - p.AB), n: 3 }, { t: 'len', a: b, b: d, lab: num(p.BD), n: 4 }, { t: 'dim', a: [p.OA * 0.7, 0], b: [p.OA * 0.7, c[1]], lab: num(p.e), off: 0 }, { t: 'dim', a: [Math.max(c[0], d[0]), c[1]], b: [Math.max(c[0], d[0]), d[1]], lab: num(p.H), off: -1.5 }, { t: 'angle', p: O, a0: 0, a1: p.th2, lab: `${num(p.th2)}°`, c: 'c2' },
      { t: 'joint', p: O, lab: 'O' }, { t: 'joint', p: a, lab: 'A', c: 'c2' }, { t: 'joint', p: b, lab: "B, B'", c: 'c4' }, { t: 'joint', p: c, lab: 'C', c: 'gnd' }, { t: 'joint', p: d, lab: 'D', c: 'c4' }];
  },
  solve: (s, p) => {
    const u = sub(s.pt('C'), s.pt('A'));
    s.prep({});
    s.sliderIn({ x: 'C', v: [p.vC, 0], a: [p.aC, 0] });
    for (const ph of ['v', 'a'] as const) {
      if (ph === 'a') { s.coriolis({ link: 3, num: 'B', den: 'Bp' }); s.sliderInA(); }
      s.join(ph, 'A', { t: 'rel', base: 'C', link: 3 }, { t: 'rel', base: 'O', link: 2 });
      s.image(ph, { x: 'Bp', a: 'A', b: 'C', link: 3 });
      s.join(ph, 'B', { t: 'slotFrom', base: 'Bp', link: 3, u, slot: 'AC' }, { t: 'rel', base: 'D', link: 4 });
    }
  },
  check: (g, p) => {
    const { A: a, B: b, C: c, D: d } = g.P;
    const j = new Jac().body('2', O).body('3', a).body('4', d).pin('2', 'g', O, 'O').pin('2', '3', a, 'A').slot('3', c, 'g', X, 'N').pin('4', 'g', d, 'D').slot('4', b, '3', sub(c, a), 'S').driveP('3', c, X, p.vC, p.aC).solve();
    const vr = sub(j.vel('4', b), j.vel('3', b)), k = cor(j.w('3'), vr);
    return { vA: j.vel('2', a), vB: j.vel('4', b), vrel: vr, wOA: j.w('2'), wAC: j.w('3'), wBD: j.w('4'), cor: k, arel: arel(j.acc('4', b), j.acc('3', b), k), aA: j.acc('2', a), aB: j.acc('4', b), alOA: j.al('2'), alAC: j.al('3'), alBD: j.al('4') };
  },
  results: ['vA', 'vB', 'vrel', 'wOA', 'wAC', 'wBD', 'cor', 'aA', 'aB', 'alOA', 'alAC', 'alBD'],
};

/* ------------------------------------------------ 3.16 ------------------------------------------------ */
const p316: Problem = {
  id: '3.16', ch: 3, slide: 'Ex 16', title: bi('Plate sliding on a rotating link', 'صفيحة تنزلق على link دوّارة'), topic: corT,
  text: p => bi(`The crank $OA$ rotates at ${abs(p.w2)} rad/s (${dirWord(p.w2).en}) and its angular acceleration is ${abs(p.al2)} rad/s² (${dirWord(p.al2).en}). Corner $B$ of the plate slides on a fixed inclined guide and corner $C$ slides on link $DE$. $C'$ is the coinciding point on $DE$. Find the velocity and acceleration of $E$, and the angular velocity and acceleration of the plate and of $DE$.`,
    `يدور الكرنك $OA$ بسرعة ${abs(p.w2)} rad/s (${dirWord(p.w2).ar}) وتسارعه الزاوي ${abs(p.al2)} rad/s² (${dirWord(p.al2).ar}). الركن $B$ من الصفيحة ينزلق في مجرى ثابت مائل والركن $C$ ينزلق على الـ link $DE$. $C'$ هي النقطة المنطبقة عليه على $DE$. أوجد سرعة وتسارع $E$ والسرعة والتسارع الزاويين للصفيحة وللـ link $DE$.`),
  find: 'v_E,\\; a_E,\\; \\omega_{BA},\\; \\omega_{DE},\\; \\alpha_{BA},\\; \\alpha_{DE}',
  params: [L('OA', 'OA', 2, 'cm', len2('O', 'A')), L('AB', 'AB', 7, 'cm', len2('A', 'B')), L('BC', 'BC', 4, 'cm', len2('B', 'C')), L('AC', 'AC', 5, 'cm', len2('A', 'C')), L('DE', 'DE', 8, 'cm', len2('D', 'E')), L('OD', 'OD', 8, 'cm', bi('distance between the fixed pivots', 'المسافة بين المفصلين الثابتين')), th2(45), A('phi', '\\varphi', 10, bi('slope of the fixed guide of $B$', 'ميل المجرى الثابت للنقطة $B$'), { min: -80, max: 80 }), w2p(-20), a2p(100)],
  units: same('cm'), scale: { v: { k: 1, paper: 'mm', L0: 40 }, a: { k: 0.1, paper: 'mm', L0: 80 } },
  links: { 2: link('OA'), 3: link('BA', 'c3', true), 4: link('DE', 'c4', true) }, fixed: ['O', 'D'], names: { C4: "C'" },
  geo: p => {
    needMotion(p.w2, 'w2', '\\omega_2');
    const a = polar(p.OA, p.th2), D: V2 = [-p.OD, 0], u = polar(1, 180 + p.phi);
    const B = onLine(a, p.AB, O, u, 1, { x: 'B', a: 'A', params: ['AB', 'OA', 'phi', 'th2'] }).pt;
    const C = circles(a, p.AC, B, p.BC, -1, { x: 'C', a: 'A', b: 'B', params: ['AC', 'BC', 'AB'] }), r = dist(C, D);
    needInside(r, p.DE, 'C', 'DE', ['DE', 'OD', 'AC', 'BC']);
    return { P: { O, D, A: a, B, C, C4: C, E: add(D, mul(unit(sub(C, D)), p.DE)) }, lens: [['O', 'A', p.OA], ['A', 'B', p.AB], ['B', 'C', p.BC], ['A', 'C', p.AC], ['D', 'E', p.DE]], x: {} };
  },
  fig: (g, p) => {
    const { A: a, B: b, C: c, D: d, E: e } = g.P;
    return [{ t: 'axis', a: d, b: [p.OA * 1.6, 0] }, { t: 'axis', a: O, b: mul(b, 1.15) }, { t: 'ground', p: O }, { t: 'ground', p: d }, { t: 'slider', p: b, a: p.phi, guide: 'both' }, { t: 'link', n: 4, pts: [d, e] }, { t: 'block', p: c, a: ang(sub(c, d)), n: 4 }, { t: 'link', n: 3, pts: [a, b, c], plate: true }, { t: 'link', n: 2, pts: [O, a] },
      { t: 'len', a: O, b: a, lab: num(p.OA), n: 2 }, { t: 'len', a: a, b, lab: num(p.AB), n: 3 }, { t: 'len', a: b, b: c, lab: num(p.BC), n: 3 }, { t: 'len', a: a, b: c, lab: num(p.AC), n: 3 }, { t: 'len', a: d, b: c, lab: `DE = ${num(p.DE)}`, n: 4 }, { t: 'dim', a: d, b: O, lab: `${num(p.OD)} cm`, off: -3 },
      { t: 'angle', p: O, a0: 0, a1: p.th2, lab: `${num(p.th2)}°`, c: 'c2' }, { t: 'angle', p: O, a0: 180, a1: 180 + p.phi, lab: `${num(p.phi)}°`, c: 'gnd', r: 2.2 },
      { t: 'joint', p: O, lab: 'O' }, { t: 'joint', p: d, lab: 'D' }, { t: 'joint', p: a, lab: 'A', c: 'c2' }, { t: 'joint', p: b, lab: 'B', c: 'c3' }, { t: 'joint', p: c, lab: "C, C'", c: 'c3' }, { t: 'joint', p: e, lab: 'E', c: 'c4' }];
  },
  solve: (s, p) => {
    const g1 = { t: 'guide', u: s.pt('B'), word: bi('along the guide OB', 'على امتداد المجرى OB') } as const, u = sub(s.pt('C'), s.pt('D'));
    s.prep({ read: [{ k: 'rCD', tex: "r_{C'D}", a: 'D', b: 'C4', c: 'c4' }] });
    s.crankV({ link: 2, o: 'O', x: 'A', w: p.w2 });
    for (const ph of ['v', 'a'] as const) {
      if (ph === 'a') { s.coriolis({ link: 4, num: 'C', den: 'C4' }); s.crankA({ link: 2, o: 'O', x: 'A', al: p.al2 }); }
      s.join(ph, 'B', { t: 'rel', base: 'A', link: 3 }, g1);
      s.image(ph, { x: 'C', a: 'A', b: 'B', link: 3 });
      s.join(ph, 'C4', { t: 'rel', base: 'D', link: 4 }, { t: 'slotTo', known: 'C', link: 4, u, slot: 'DE' });
      s.image(ph, { x: 'E', a: 'D', b: 'C4', link: 4 });
    }
  },
  check: (g, p) => {
    const { A: a, B: b, C: c, D: d, E: e } = g.P;
    const j = new Jac().body('2', O).body('3', a).body('4', d).pin('2', 'g', O, 'O').pin('2', '3', a, 'A').slot('3', b, 'g', b, 'N').pin('4', 'g', d, 'D').slot('3', c, '4', sub(c, d), 'S').drive('2', p.w2, p.al2).solve();
    const vr = sub(j.vel('3', c), j.vel('4', c)), k = cor(j.w('4'), vr);
    return { rCD: dist(c, d), vB: j.vel('3', b), vC4: j.vel('4', c), vrel: vr, vE: j.vel('4', e), wBA: j.w('3'), wDE: j.w('4'), cor: k, arel: arel(j.acc('3', c), j.acc('4', c), k), aB: j.acc('3', b), aE: j.acc('4', e), alBA: j.al('3'), alDE: j.al('4') };
  },
  results: ['vA', 'vB', 'vC4', 'vrel', 'vE', 'wBA', 'wDE', 'cor', 'aB', 'aE', 'alBA', 'alDE'],
};
void cross;

export const CH3: Problem[] = [
  fourBar({ id: '3.1', slide: 'Ex 1', BC: 450, al: 0, full: false }), p32, p33, p34, p35, p36, p37, p38, p39,
  fourBar({ id: '3.10', slide: 'Ex 10, 11', BC: 360, al: -30, full: true }), p315, p316,
];
