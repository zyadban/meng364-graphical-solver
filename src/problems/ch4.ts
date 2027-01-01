import { Jac } from '../core/jac';
import { Bi, bi, circles, onLine } from '../core/geom';
import { V2, add, ang, cross, dist, lerp, mul, neg, perp, polar, rot, sub, unit } from '../core/vec';
import { num } from '../core/fmt';
import { ForceScript, Load } from '../core/force';
import type { Problem } from '../core/problem';
import type { CheckOut, Figure, Param, Units } from '../core/types';
import { A, CCW, HOR, L, S, dirWord, len2, needInside, needMotion } from './util';
import { bar4, crankSlider } from './ch3';

const O: V2 = [0, 0], X: V2 = [1, 0], Y: V2 = [0, 1];
const { H, V } = ForceScript;
const stat = bi('Static forces', 'القوى الساكنة'), dyn = bi('Dynamic forces', 'القوى الديناميكية'), sup = bi('Dynamic forces, superposition', 'القوى الديناميكية والتراكب');
const un = (given: string, len: string, k: number, F: string, T: string, kT: number, m?: number): Units => ({ given, len, k, v: len + '/s', a: len + '/s²', F, T, kT, m });
const abs = (v: number) => num(Math.abs(v));
const load = (k: string, tex: string, def: number, unit: string, what: Bi, o: Partial<Param> = {}): Param => ({ k, tex, unit, def, min: +(Math.abs(def) / 100).toPrecision(1), max: Math.abs(def) * 100, desc: what, group: 'load', ...o });
const mass = (k: string, tex: string, def: number, unit: string, what: Bi, o: Partial<Param> = {}): Param => load(k, tex, def, unit, what, { group: 'mass', ...o });
const LRp = { pos: bi('left', 'يسار'), neg: bi('right', 'يمين') };
const crankAng = (d: number) => A('th2', '\\theta_2', d, bi('crank angle from the horizontal', 'زاوية الكرنك من الأفقي'));
const pinAct = (n: string, k: string): Bi => bi(`Separate the slider. Its forces all pass through $${n}$. Draw the known $${k}$ and the two known directions.`, `افصل المنزلق. كل قواه تمر بالنقطة $${n}$. ارسم القوة المعلومة $${k}$ والاتجاهين المعلومين.`);
const sliderWhy = bi('The guide is smooth, so it can only push perpendicular to itself.', 'المجرى أملس، لذلك لا يدفع إلا عموديًا عليه.');
const passNote = (l: number): Bi => bi(`Link ${l} is a two-force member, so it only passes the force on. Change the sign when you change the link you look at.`, `الـ link ${l} عنصر ذو قوتين، لذلك تنقل القوة فقط. غيّر الإشارة عند الانتقال من link إلى أخرى.`);
const react = bi('Reverse the force to see what the next link feels.', 'اعكس القوة لتعرف ما تشعر به الـ link التالية.');
const H0: V2 = [0, 0];

/* ------------------------------------------------ 4.1 ------------------------------------------------ */
const p41: Problem = {
  id: '4.1', ch: 4, slide: 'Ex 1', title: bi('Slider-crank under a piston force', 'كرنك ومنزلق تحت قوة مكبس'), topic: stat,
  text: p => bi(`The force $P$ = ${num(Math.abs(p.P))} kN pushes the slider to the ${p.P > 0 ? 'left' : 'right'}${p.e ? `, ${num(Math.abs(p.e))} mm ${p.e > 0 ? 'above' : 'below'} the pin $B$` : ''}. Find the torque $T_2$ that keeps the mechanism in static equilibrium.`,
    `القوة $P$ = ${num(Math.abs(p.P))} kN تدفع المنزلق إلى ال${p.P > 0 ? 'يسار' : 'يمين'}${p.e ? ` وتبعد ${num(Math.abs(p.e))} mm ${p.e > 0 ? 'فوق' : 'تحت'} المفصل $B$` : ''}. أوجد العزم $T_2$ الذي يحفظ اتزان الآلية.`),
  find: 'F_{34},\\; F_{14},\\; d,\\; T_2',
  params: [L('OA', 'OA', 4, 'cm', len2('O', 'A')), L('AB', 'AB', 6, 'cm', len2('A', 'B')), crankAng(45), load('P', 'P', 5, 'kN', bi('force on the slider', 'القوة على المنزلق'), { sign: LRp }), L('e', 'e', 0, 'mm', bi('height of $P$ above $B$', 'ارتفاع $P$ فوق $B$'), { min: -8, max: 8, group: 'load' })],
  presets: [{ id: 'v2', label: bi('Second slide case: 5, 8, 7', 'الحالة الثانية في السلايد: 5، 8، 7'), p: { OA: 5, AB: 8, P: 7 } }, { id: 'off', label: bi('P offset by 4 mm', 'إزاحة P بمقدار 4 mm'), p: { e: 4 } }],
  units: un('cm', 'cm', 1, 'kN', 'kN·cm', 1), scale: { F: { k: 20, paper: 'mm', L0: 110 } },
  links: { 2: { name: 'OA' }, 3: { name: 'AB' }, 4: { name: 'B' } }, fixed: ['O'],
  geo: p => {
    const a = polar(p.OA, p.th2), b = onLine(a, p.AB, O, X, 1, { x: 'B', a: 'A', params: ['AB', 'OA', 'th2'] }).pt;
    return { P: { O, A: a, B: b }, lens: [['O', 'A', p.OA], ['A', 'B', p.AB]], x: {} };
  },
  fig: (g, p) => {
    const e = p.e / 10, s = Math.sign(p.P), at: V2 = [g.P.B[0] + s * 0.9, e];
    return [{ t: 'axis', a: O, b: g.P.B }, { t: 'ground', p: O }, { t: 'slider', p: g.P.B, a: 0, n: 4, guide: 'both' }, { t: 'link', n: 2, pts: [O, g.P.A] }, { t: 'link', n: 3, pts: [g.P.A, g.P.B] },
      { t: 'len', a: O, b: g.P.A, lab: num(p.OA), n: 2 }, { t: 'len', a: g.P.A, b: g.P.B, lab: num(p.AB), n: 3 }, { t: 'angle', p: O, a0: 0, a1: p.th2, lab: `${num(p.th2)}°`, c: 'c2' },
      { t: 'arrow', p: at, u: [-s, 0], lab: 'P', c: 'load', head: true }, { t: 'joint', p: O, lab: 'O' }, { t: 'joint', p: g.P.A, lab: 'A', c: 'c2' }, { t: 'joint', p: g.P.B, lab: 'B', c: 'c4' }];
  },
  solve: (s, p) => {
    const e = p.e / 10, b = s.pt('B'), u = unit(sub(b, s.pt('A'))), P = s.load('P', 'P', [-p.P, 0]);
    const n: V2 = e && Math.abs(u[1]) > 1e-9 ? add(b, mul(u, e / u[1])) : b;
    s.prep({}); s.twoForce({ link: 3, a: 'A', b: 'B', i: 2, j: 4 });
    s.concurrent({ link: 4, at: 'B', known: [{ k: P, at: [b[0] + Math.sign(p.P) * 0.9, e] }], f1: { k: s.symF(3, 4), d: s.along('A', 'B') }, f2: { k: s.symF(1, 4), d: V, at: n },
      title: bi('Forces on slider 4', 'القوى على المنزلق 4'), act: e ? bi('Separate the slider. Extend the line of $P$ until it meets line $AB$. The guide force $F_{14}$ must pass through that point.', 'افصل المنزلق. مدّ خط $P$ حتى يلتقي الخط $AB$. يجب أن تمر قوة المجرى $F_{14}$ بهذه النقطة.') : pinAct('B', 'P'),
      why: e ? bi('Three forces must meet at one point. The offset only moves the line of $F_{14}$. The polygon, and so $T_2$, stays the same.', 'القوى الثلاث تلتقي في نقطة واحدة. الإزاحة تنقل خط $F_{14}$ فقط، أما المضلع و $T_2$ فلا يتغيران.') : sliderWhy });
    s.through(3, 4, 2); s.pass({ keys: ['F34', 'F43', 'F23', 'F32'], note: passNote(3), links: [3, 2] });
    s.torque({ link: 2, f: 'F32', at: 'A', o: 'O', T: 'T2', tex: 'T_2', ground: 'F12' });
  },
  check: (g, p) => { const r = crankSlider(g, 'O', 'A', 'B', 1, 0).clearLoads().force('3', g.P.B, [-p.P, 0]).react(); return { F32: r.F.A, F34: neg(r.F.A), F14: r.F.N, F12: r.F.O, T2: r.s.T, d: Math.abs(r.s.T) / Math.hypot(...r.F.A) }; },
  results: ['F34', 'F14', 'F32', 'd', 'T2'],
};

/* ------------------------------------------------ 4.2 ------------------------------------------------ */
const p42: Problem = {
  id: '4.2', ch: 4, slide: 'Ex 2', title: bi('Nutcracker', 'كسّارة الجوز'), topic: stat,
  text: p => bi(`In the nutcracker shown, a force of ${num(p.P)} lb is applied at the handle. Find the force in each link for static equilibrium. Neglect the weights.`, `في كسّارة الجوز المبينة تؤثر قوة ${num(p.P)} lb على المقبض. أوجد القوة في كل link عند الاتزان. أهمل الأوزان.`),
  find: 'F_{32},\\; F_{12},\\; F_{14},\\; F_{nut}',
  params: [load('P', 'P', 5, 'lb', bi('force on the handle, down', 'القوة على المقبض للأسفل')), L('a', 'a', 5, 'in', bi('from $P$ to $A$, horizontal', 'من $P$ إلى $A$ أفقيًا')), L('b', 'b', 3, 'in', bi('from $A$ to $B$, horizontal', 'من $A$ إلى $B$ أفقيًا')), L('c', 'c', 1.5, 'in', bi('from $C$ to $A$, horizontal', 'من $C$ إلى $A$ أفقيًا')), L('h1', 'h_1', 1.5, 'in', bi('height of $A$ above $B$', 'ارتفاع $A$ فوق $B$')), L('h2', 'h_2', 1, 'in', bi('depth of $C$ below $B$', 'عمق $C$ تحت $B$'))],
  units: un('in', 'in', 1, 'lb', 'lb·in', 1), scale: { F: { k: 10, paper: 'mm', L0: 60 } },
  links: { 2: { name: 'AB' }, 3: { name: 'AC' }, 4: { name: 'C' } }, fixed: ['B'],
  geo: p => ({ P: { B: O, A: [-p.b, p.h1], C: [-p.b - p.c, -p.h2], H: [-p.b - p.a, p.h1 + p.a * 0.28] }, lens: [], x: {} }),
  fig: (g, p) => {
    const { A: a, C: c, H: h } = g.P, y = -p.h2 - 0.9 * p.h1;
    return [{ t: 'ground', p: O }, { t: 'slider', p: c, a: 90, n: 4, guide: 'both' }, { t: 'link', n: 2, pts: [O, a, h] }, { t: 'link', n: 3, pts: [a, c] },
      { t: 'dim', a: [h[0], h[1]], b: [a[0], h[1]], lab: `${num(p.a)} in`, off: 2.2 }, { t: 'dim', a: [a[0], h[1]], b: [0, h[1]], lab: `${num(p.b)} in`, off: 2.2 }, { t: 'dim', a: O, b: [0, a[1]], lab: num(p.h1), off: -1.4 }, { t: 'dim', a: O, b: [0, c[1]], lab: num(p.h2), off: 1.4 }, { t: 'dim', a: [c[0], y], b: [a[0], y], lab: num(p.c), off: -1 },
      { t: 'arrow', p: h, u: [0, -1], lab: 'P', c: 'load', head: true }, { t: 'joint', p: O, lab: 'B' }, { t: 'joint', p: a, lab: 'A', c: 'c2' }, { t: 'joint', p: c, lab: 'C', c: 'c4' }];
  },
  solve: (s, p) => {
    const P = s.load('P', 'P', [0, -p.P]);
    s.prep({}); s.twoForce({ link: 3, a: 'A', b: 'C', i: 2, j: 4 });
    s.three({ link: 2, load: { k: P, at: s.pt('H') }, f1: { k: s.symF(3, 2), at: 'A', d: s.along('A', 'C') }, f2: { k: s.symF(1, 2), at: 'B' } });
    s.through(3, 2, 4); s.pass({ keys: ['F32', 'F23', 'F43', 'F34'], note: passNote(3), links: [3, 4] });
    s.def('Fnut', 'F_{nut}', 'load');
    s.concurrent({ link: 4, at: 'C', known: [{ k: 'F34' }], f1: { k: s.symF(1, 4), d: H }, f2: { k: 'Fnut', d: V }, title: bi('Forces on slider 4', 'القوى على المنزلق 4'), act: pinAct('C', 'F_{34}'), why: bi('The side walls push horizontally and the nut pushes along the motion, which is vertical.', 'الجدران الجانبية تدفع أفقيًا، والجوزة تدفع في اتجاه الحركة أي رأسيًا.') });
  },
  check: (g, p) => {
    const { A: a, B: b, C: c, H: h } = g.P, r = new Jac().body('2', b).body('3', a).pin('2', 'g', b, 'B').pin('3', '2', a, 'A').slot('3', c, 'g', Y, 'N').driveP('3', c, Y, 1).solve().force('2', h, [0, -p.P]).react();
    return { F12: r.F.B, F23: r.F.A, F32: neg(r.F.A), F14: r.F.N, Fnut: [0, r.s.F] };
  },
  results: ['F32', 'F12', 'F14', 'Fnut'],
};

/* ------------------------------------------------ 4.3 ------------------------------------------------ */
const O24 = { O2: 'O_2', O4: 'O_4' };
const p43: Problem = {
  id: '4.3', ch: 4, slide: 'Ex 3', title: bi('Four-bar with a load on the rocker', 'آلية رباعية وحمل على الـ link 4'), topic: stat,
  text: p => bi(`A torque on the crank holds the load $P$ = ${num(p.P)} lb, which acts at $Q$ at ${num(p.thP)}°. Find the torque $T_2$ and all joint forces for static equilibrium. Neglect friction and weights.`, `عزم على الكرنك يوازن الحمل $P$ = ${num(p.P)} lb المؤثر عند $Q$ بزاوية ${num(p.thP)}°. أوجد العزم $T_2$ وكل قوى المفاصل عند الاتزان. أهمل الاحتكاك والأوزان.`),
  find: 'F_{34},\\; F_{14},\\; d,\\; T_2',
  params: [L('OA', 'AO_2', 6, 'in', bi('length $AO_2$', 'الطول $AO_2$')), L('AB', 'AB', 18, 'in', len2('A', 'B')), L('BO', 'BO_4', 12, 'in', bi('length $BO_4$', 'الطول $BO_4$')), L('QO', 'QO_4', 5, 'in', bi('from $O_4$ to $Q$', 'من $O_4$ إلى $Q$')), L('OO', 'O_4O_2', 8, 'in', bi('distance between the fixed pivots', 'المسافة بين المفصلين الثابتين')), crankAng(135), load('P', 'P', 120, 'lb', bi('load at $Q$', 'الحمل عند $Q$')), A('thP', '\\theta_P', 220, bi('angle of the load', 'زاوية الحمل'), { group: 'load' })],
  units: un('in', 'in', 1, 'lb', 'lb·in', 1), scale: { F: { k: 1, paper: 'mm', L0: 120 } },
  links: { 2: { name: 'O_2A' }, 3: { name: 'AB' }, 4: { name: 'O_4B' } }, fixed: ['O2', 'O4'], names: O24,
  geo: p => {
    const a = polar(p.OA, p.th2), o: V2 = [p.OO, 0], b = circles(a, p.AB, o, p.BO, 1, { x: 'B', a: 'A', b: 'O_4', params: ['AB', 'BO', 'OA', 'OO', 'th2'] });
    needInside(p.QO, p.BO + 1e-9, 'Q', 'BO_4', ['QO', 'BO']);
    return { P: { O2: O, O4: o, A: a, B: b, Q: lerp(o, b, p.QO / p.BO) }, lens: [['O2', 'A', p.OA], ['A', 'B', p.AB], ['O4', 'B', p.BO]], x: {} };
  },
  fig: (g, p) => [{ t: 'axis', a: O, b: g.P.O4 }, { t: 'ground', p: O }, { t: 'ground', p: g.P.O4 }, { t: 'link', n: 2, pts: [O, g.P.A] }, { t: 'link', n: 3, pts: [g.P.A, g.P.B] }, { t: 'link', n: 4, pts: [g.P.O4, g.P.B] },
    { t: 'len', a: O, b: g.P.A, lab: num(p.OA), n: 2 }, { t: 'len', a: g.P.A, b: g.P.B, lab: num(p.AB), n: 3 }, { t: 'len', a: g.P.O4, b: g.P.Q, lab: num(p.QO), n: 4 }, { t: 'len', a: g.P.Q, b: g.P.B, lab: num(p.BO - p.QO), n: 4 }, { t: 'dim', a: O, b: g.P.O4, lab: `${num(p.OO)} in`, off: -1 }, { t: 'angle', p: O, a0: 0, a1: p.th2, lab: `${num(p.th2)}°`, c: 'c2' },
    { t: 'arrow', p: g.P.Q, u: polar(1, p.thP), lab: 'P', c: 'load', head: true }, { t: 'joint', p: O, lab: 'O_2' }, { t: 'joint', p: g.P.O4, lab: 'O_4' }, { t: 'joint', p: g.P.A, lab: 'A', c: 'c2' }, { t: 'joint', p: g.P.B, lab: 'B', c: 'c3' }, { t: 'joint', p: g.P.Q, lab: 'Q', c: 'c4', bare: true }],
  solve: (s, p) => {
    const P = s.load('P', 'P', polar(p.P, p.thP));
    s.prep({}); s.twoForce({ link: 3, a: 'A', b: 'B', i: 2, j: 4 });
    s.three({ link: 4, load: { k: P, at: s.pt('Q') }, f1: { k: s.symF(3, 4), at: 'B', d: s.along('A', 'B') }, f2: { k: s.symF(1, 4), at: 'O4' } });
    s.through(3, 4, 2); s.pass({ keys: ['F34', 'F43', 'F23', 'F32'], note: passNote(3), links: [3, 2] });
    s.torque({ link: 2, f: 'F32', at: 'A', o: 'O2', T: 'T2', tex: 'T_2', ground: 'F12' });
  },
  check: (g, p) => { const r = bar4(g, 'O2', 'A', 'B', 'O4', 1, 0).clearLoads().force('4', g.P.Q, polar(p.P, p.thP)).react(); return { F12: r.F.O, F32: r.F.A, F34: neg(r.F.B), F14: r.F.C, T2: r.s.T }; },
  results: ['F34', 'F14', 'F32', 'd', 'T2'],
};

/* ------------------------------------------------ 4.4 ------------------------------------------------ */
const p44: Problem = {
  id: '4.4', ch: 4, slide: 'Ex 4', title: bi('Crank, slotted lever and ram', 'كرنك ورافعة ومنزلق خارجي'), topic: stat,
  text: p => bi(`The torque $T_2$ = ${abs(p.T)} lbf·in (${dirWord(p.T).en}) acts on link $AB$. Find the force $F$ on slider $E$ that keeps the mechanism in equilibrium.`, `العزم $T_2$ = ${abs(p.T)} lbf·in (${dirWord(p.T).ar}) يؤثر على الـ link $AB$. أوجد القوة $F$ على المنزلق $E$ التي تحفظ الاتزان.`),
  find: 'F_{32},\\; F_{53},\\; F_{13},\\; F_{16},\\; F',
  params: [L('DC', 'DC', 3.5, 'in', len2('D', 'C')), L('AB', 'AB', 4.8, 'in', len2('A', 'B')), L('ED', 'ED', 5.5, 'in', len2('E', 'D')), L('GD', 'GD', 2.2, 'in', bi('length $GD$ (drawing only)', 'الطول $GD$ (للرسم فقط)')), L('EG', 'EG', 5.5, 'in', bi('length $EG$ (drawing only)', 'الطول $EG$ (للرسم فقط)')), L('xA', 'x_A', 3, 'in', bi('horizontal distance from $C$ to $A$', 'المسافة الأفقية من $C$ إلى $A$')), L('yA', 'y_A', 1.5, 'in', bi('distance of $A$ below $C$', 'بُعد $A$ تحت $C$')), A('th', '\\theta', 68, bi('angle of $CD$ from the horizontal', 'زاوية $CD$ من الأفقي'), { min: 1, max: 179 }), load('T', 'T_2', -500, 'lbf·in', bi('torque on link 2', 'العزم على الـ link 2'), { sign: CCW })],
  units: un('in', 'in', 1, 'lbf', 'lbf·in', 1), scale: { F: { k: 1, paper: 'mm', L0: 117 } },
  links: { 2: { name: 'AB' }, 3: { name: 'CD', c: 'c4' }, 5: { name: 'DE', c: 'c3' }, 6: { name: 'E' } }, fixed: ['C', 'A'],
  geo: p => {
    const a: V2 = [p.xA, -p.yA], u = polar(1, 180 - p.th), r = onLine(a, p.AB, O, u, 1, { x: 'B', a: 'A', params: ['AB', 'xA', 'yA', 'th'] });
    needInside(r.x, p.DC, 'B', 'CD', ['DC', 'AB', 'th']);
    const d = mul(u, p.DC), e = onLine(d, p.ED, O, X, -1, { x: 'E', a: 'D', params: ['ED', 'DC', 'th'] }).pt;
    return { P: { C: O, A: a, B: r.pt, D: d, E: e, G: circles(e, p.EG, d, p.GD, 1, { x: 'G', a: 'E', b: 'D', params: ['EG', 'GD', 'ED'] }) }, lens: [['A', 'B', p.AB], ['C', 'D', p.DC], ['D', 'E', p.ED]], x: {} };
  },
  fig: (g, p) => {
    const { A: a, B: b, C: c, D: d, E: e, G: q } = g.P;
    return [{ t: 'axis', a: e, b: c }, { t: 'ground', p: c }, { t: 'ground', p: a }, { t: 'slider', p: e, a: 0, n: 6, guide: 'both' }, { t: 'link', n: 5, pts: [e, d, q], plate: true }, { t: 'link', n: 3, pts: [c, d] }, { t: 'block', p: b, a: ang(d), n: 4 }, { t: 'link', n: 2, pts: [a, b] },
      { t: 'len', a, b, lab: num(p.AB), n: 2 }, { t: 'len', a: b, b: d, lab: `DC = ${num(p.DC)}`, n: 3 }, { t: 'len', a: e, b: d, lab: num(p.ED), n: 5 }, { t: 'len', a: q, b: d, lab: num(p.GD), n: 5 }, { t: 'len', a: e, b: q, lab: num(p.EG), n: 5 }, { t: 'dim', a: [c[0], a[1]], b: a, lab: `${num(p.xA)} in`, off: -1.2 }, { t: 'dim', a: c, b: [c[0], a[1]], lab: num(p.yA), off: -1.2 }, { t: 'angle', p: c, a0: 180, a1: 180 - p.th, lab: `${num(p.th)}°`, c: 'c4' },
      { t: 'spin', p: a, s: Math.sign(p.T), lab: 'T_2', c: 'c2' }, { t: 'joint', p: c, lab: 'C' }, { t: 'joint', p: a, lab: 'A' }, { t: 'joint', p: b, lab: 'B', c: 'c2' }, { t: 'joint', p: d, lab: 'D', c: 'c3' }, { t: 'joint', p: q, lab: 'G', c: 'c3' }, { t: 'joint', p: e, lab: 'E', c: 'c6' }];
  },
  solve: (s, p) => {
    s.prep({}); s.twoForce({ link: 5, a: 'D', b: 'E', i: 3, j: 6 });
    s.fromTorque({ link: 2, T: p.T, tex: 'T_2', f: [3, 2], at: 'B', o: 'A', d: s.normalTo(sub(s.pt('D'), s.pt('C')), 'CD'), ground: [1, 2] });
    s.three({ link: 3, load: { k: 'F23', at: s.pt('B') }, f1: { k: s.symF(5, 3), at: 'D', d: s.along('D', 'E') }, f2: { k: s.symF(1, 3), at: 'C' } });
    s.through(5, 3, 6); s.pass({ keys: ['F53', 'F35', 'F65', 'F56'], note: passNote(5), links: [5, 6] });
    s.def('F', 'F', 'load');
    s.concurrent({ link: 6, at: 'E', known: [{ k: 'F56' }], f1: { k: s.symF(1, 6), d: V }, f2: { k: 'F', d: H }, title: bi('Forces on slider 6', 'القوى على المنزلق 6'), act: pinAct('E', 'F_{56}'), why: sliderWhy });
  },
  check: (g, p) => {
    const { A: a, B: b, C: c, D: d, E: e } = g.P, r = new Jac().body('2', a).body('3', c).body('5', d).pin('2', 'g', a, 'A').pin('3', 'g', c, 'C').slot('2', b, '3', d, 'S').pin('5', '3', d, 'D').slot('5', e, 'g', X, 'N').driveP('5', e, X, 1).solve().force('2', a, H0, p.T).react();
    return { F12: r.F.A, F13: r.F.C, F32: r.F.S, F35: r.F.D, F53: neg(r.F.D), F16: r.F.N, F: [r.s.F, 0] };
  },
  results: ['d', 'F32', 'F53', 'F13', 'F16', 'F'],
};

/* ------------------------------------------------ 4.5 ------------------------------------------------ */
const p45: Problem = {
  id: '4.5', ch: 4, slide: 'Ex 5', title: bi('Four-bar with two loads', 'آلية رباعية بحملين'), topic: stat,
  text: p => bi(`Forces $P_C$ = ${num(p.PC)} kN at ${num(p.thC)}° and $P_B$ = ${num(p.PB)} kN at ${num(p.thB)}° act on the coupler at $C$ and $B$. Find the torque that must be applied to link 2 to keep static equilibrium.`, `القوتان $P_C$ = ${num(p.PC)} kN بزاوية ${num(p.thC)}° و $P_B$ = ${num(p.PB)} kN بزاوية ${num(p.thB)}° تؤثران عند $C$ و $B$. أوجد العزم المطلوب على الـ link 2 لحفظ الاتزان.`),
  find: 'F_3,\\; F_4,\\; F_5,\\; F_6,\\; d,\\; T_2',
  params: [L('OA', 'R_{AO_2}', 75, 'mm', bi('length $AO_2$', 'الطول $AO_2$')), L('OO', 'R_{O_4O_2}', 400, 'mm', bi('distance between the fixed pivots', 'المسافة بين المفصلين الثابتين')), L('CA', 'R_{CA}', 300, 'mm', len2('C', 'A')), L('CO', 'R_{CO_4}', 200, 'mm', bi('length $CO_4$', 'الطول $CO_4$')), L('BC', 'R_{BC}', 150, 'mm', len2('B', 'C')), L('BA', 'R_{BA}', 200, 'mm', len2('B', 'A')), crankAng(-30),
    load('PC', 'P_C', 1.8, 'kN', bi('load at $C$', 'الحمل عند $C$')), A('thC', '\\theta_C', 0, bi('angle of $P_C$', 'زاوية $P_C$'), { group: 'load' }), load('PB', 'P_B', 0.5, 'kN', bi('load at $B$', 'الحمل عند $B$')), A('thB', '\\theta_B', 135, bi('angle of $P_B$', 'زاوية $P_B$'), { group: 'load' })],
  units: un('mm', 'mm', 1, 'kN', 'N·m', 1), scale: { F: { k: 50, paper: 'mm', L0: 90 } },
  links: { 2: { name: 'O_2A' }, 3: { name: 'AC', c: 'c5' }, 4: { name: 'CO_4', c: 'c3' }, 5: { name: 'BC', c: 'c4' }, 6: { name: 'AB' }, 11: { name: 'B', joint: 'B' }, 12: { name: 'C', joint: 'C' } }, fixed: ['O2', 'O4'], names: O24,
  geo: p => {
    const a = polar(p.OA, p.th2), o: V2 = [p.OO, 0], c = circles(a, p.CA, o, p.CO, 1, { x: 'C', a: 'A', b: 'O_4', params: ['CA', 'CO', 'OA', 'OO', 'th2'] });
    const b = circles(a, p.BA, c, p.BC, -1, { x: 'B', a: 'A', b: 'C', params: ['BA', 'BC', 'CA'] });
    return { P: { O2: O, O4: o, A: a, B: b, C: c }, lens: [['O2', 'A', p.OA], ['A', 'C', p.CA], ['O4', 'C', p.CO], ['A', 'B', p.BA], ['B', 'C', p.BC]], x: {} };
  },
  fig: (g, p) => {
    const { O4: o, A: a, B: b, C: c } = g.P;
    return [{ t: 'axis', a: O, b: o }, { t: 'ground', p: O }, { t: 'ground', p: o }, { t: 'link', n: 6, pts: [a, b] }, { t: 'link', n: 5, pts: [b, c] }, { t: 'link', n: 3, pts: [a, c] }, { t: 'link', n: 2, pts: [O, a] }, { t: 'link', n: 4, pts: [o, c] },
      { t: 'len', a: O, b: a, lab: num(p.OA), n: 2 }, { t: 'len', a, b: c, lab: num(p.CA), n: 3 }, { t: 'len', a: b, b: c, lab: num(p.BC), n: 5 }, { t: 'len', a, b, lab: num(p.BA), n: 6 }, { t: 'len', a: o, b: c, lab: num(p.CO), n: 4 }, { t: 'dim', a: O, b: o, lab: `${num(p.OO)} mm`, off: -2 }, { t: 'angle', p: O, a0: 0, a1: p.th2, lab: `${num(Math.abs(p.th2))}°`, c: 'c2' },
      { t: 'arrow', p: c, u: polar(1, p.thC), lab: 'P_C', c: 'load' }, { t: 'arrow', p: b, u: polar(1, p.thB), lab: 'P_B', c: 'load', head: true }, { t: 'joint', p: O, lab: 'O_2' }, { t: 'joint', p: o, lab: 'O_4' }, { t: 'joint', p: a, lab: 'A', c: 'c2' }, { t: 'joint', p: b, lab: 'B', c: 'c4' }, { t: 'joint', p: c, lab: 'C', c: 'c3' }];
  },
  solve: (s, p) => {
    const PB = s.load('PB', 'P_B', polar(p.PB, p.thB)), PC = s.load('PC', 'P_C', polar(p.PC, p.thC)), F = (n: number, j: string) => { s.def(`F${n}${j}`, `F_{${n}${j}}`, s.lk(n).c); return `F${n}${j}`; };
    const flip = (n: number, i: string, j: string) => s.reg(F(n, j), 'vec', neg(s.q[`F${n}${i}`].vec!), 'kN');
    const why = bi('Each side of the triangle $ABC$ is loaded only at its pins, so each one is a two-force member. Its force lies along it.', 'كل ضلع من المثلث $ABC$ محمّل عند مفاصله فقط، لذلك كل ضلع عنصر ذو قوتين وقوته على امتداده.');
    s.prep({});
    s.concurrent({ link: 11, at: 'B', known: [{ k: PB }], f1: { k: F(5, 'B'), d: s.along('B', 'C') }, f2: { k: F(6, 'B'), d: s.along('A', 'B') }, title: bi('Free body of joint $B$', 'الجسم الحر للمفصل $B$'), act: bi('Treat the plate $ABC$ as three bars 3, 5 and 6. Start at $B$: one known load and two known directions.', 'اعتبر الصفيحة $ABC$ ثلاثة قضبان 3 و 5 و 6. ابدأ من $B$: حمل معلوم واتجاهان معلومان.'), why });
    flip(5, 'B', 'C'); flip(6, 'B', 'A');
    s.pass({ keys: ['F5B', 'F5C'], note: bi('Bar 5 acts on $B$ and $C$ with equal and opposite forces.', 'القضيب 5 يؤثر على $B$ و $C$ بقوتين متساويتين ومتعاكستين.'), links: [12] });
    s.concurrent({ link: 12, at: 'C', known: [{ k: PC }, { k: 'F5C' }], f1: { k: F(4, 'C'), d: s.along('O4', 'C') }, f2: { k: F(3, 'C'), d: s.along('A', 'C') }, title: bi('Free body of joint $C$', 'الجسم الحر للمفصل $C$'), act: bi('At $C$ two forces are known now. Bars 3 and 4 give the two directions.', 'عند $C$ أصبحت قوتان معلومتين. القضيبان 3 و 4 يعطيان الاتجاهين.'), why: bi('Link 4 has forces only at $C$ and $O_4$, so it is a two-force member as well.', 'الـ link 4 عليها قوى عند $C$ و $O_4$ فقط، فهي أيضًا عنصر ذو قوتين.') });
    flip(3, 'C', 'A');
    s.sum({ link: 2, at: 'A', parts: ['F3A', 'F6A'], f: [3, 2] });
    s.torque({ link: 2, f: 'F32', at: 'A', o: 'O2', T: 'T2', tex: 'T_2', ground: 'F12' });
  },
  check: (g, p) => {
    const r = bar4(g, 'O2', 'A', 'C', 'O4', 1, 0).clearLoads().force('3', g.P.C, polar(p.PC, p.thC)).force('3', g.P.B, polar(p.PB, p.thB)).react();
    return { F12: r.F.O, F32: r.F.A, F4C: r.F.B, T2: r.s.T };
  },
  results: ['F5B', 'F6B', 'F4C', 'F3C', 'F32', 'd', 'T2'],
};

/* ------------------------------------------------ 4.6 ------------------------------------------------ */
const p46: Problem = {
  id: '4.6', ch: 4, slide: 'Ex 6', title: bi('Six-link mechanism driven by a torque', 'آلية سداسية يقودها عزم'), topic: stat,
  text: p => bi(`The torque on link 2 is ${abs(p.T)} N·m (${dirWord(p.T).en}). The mechanism is in static equilibrium. Find the forces $P$ and $F_{16}$ on slider 6.`, `العزم على الـ link 2 يساوي ${abs(p.T)} N·m (${dirWord(p.T).ar}) والآلية في اتزان. أوجد القوتين $P$ و $F_{16}$ على المنزلق 6.`),
  find: 'F_{32},\\; F_{43},\\; F_{53},\\; F_{16},\\; P',
  params: [L('AB', 'AB', 50, 'mm', len2('A', 'B')), L('BC', 'BC', 50, 'mm', len2('B', 'C')), L('CD', 'CD', 40, 'mm', len2('C', 'D')), L('BD', 'BD', 80, 'mm', len2('B', 'D')), L('DE', 'DE', 50, 'mm', len2('D', 'E')), L('CG', 'CG', 90, 'mm', len2('C', 'G')), L('AE', 'AE', 150, 'mm', bi('distance between the fixed pivots', 'المسافة بين المفصلين الثابتين')), crankAng(45), load('T', 'T_2', -60, 'N·m', bi('torque on link 2', 'العزم على الـ link 2'), { sign: CCW })],
  units: un('mm', 'mm', 1, 'N', 'N·m', 1e-3), scale: { F: { k: 0.05, paper: 'mm', L0: 100 } },
  links: { 2: { name: 'AB' }, 3: { name: 'BCD' }, 4: { name: 'DE', c: 'c5' }, 5: { name: 'CG', c: 'c4' }, 6: { name: 'G' } }, fixed: ['A', 'E'],
  geo: p => {
    const b = polar(p.AB, p.th2), e: V2 = [p.AE, 0], d = circles(b, p.BD, e, p.DE, -1, { x: 'D', a: 'B', b: 'E', params: ['BD', 'DE', 'AB', 'AE', 'th2'] });
    const c = circles(b, p.BC, d, p.CD, 1, { x: 'C', a: 'B', b: 'D', params: ['BC', 'CD', 'BD'] });
    return { P: { A: O, E: e, B: b, C: c, D: d, G: onLine(c, p.CG, e, Y, 1, { x: 'G', a: 'C', params: ['CG', 'AE'] }).pt }, lens: [['A', 'B', p.AB], ['B', 'D', p.BD], ['D', 'E', p.DE], ['B', 'C', p.BC], ['C', 'D', p.CD], ['C', 'G', p.CG]], x: {} };
  },
  fig: (g, p) => {
    const { B: b, C: c, D: d, E: e, G: q } = g.P;
    return [{ t: 'axis', a: O, b: e }, { t: 'axis', a: e, b: q }, { t: 'ground', p: O }, { t: 'ground', p: e }, { t: 'slider', p: q, a: 90, n: 6, guide: 'both' }, { t: 'link', n: 3, pts: [b, c, d], plate: true }, { t: 'link', n: 4, pts: [e, d] }, { t: 'link', n: 5, pts: [c, q] }, { t: 'link', n: 2, pts: [O, b] },
      { t: 'len', a: O, b, lab: num(p.AB), n: 2 }, { t: 'len', a: b, b: c, lab: num(p.BC), n: 3 }, { t: 'len', a: c, b: d, lab: num(p.CD), n: 3 }, { t: 'len', a: b, b: d, lab: num(p.BD), n: 3 }, { t: 'len', a: d, b: e, lab: num(p.DE), n: 4 }, { t: 'len', a: c, b: q, lab: num(p.CG), n: 5 }, { t: 'dim', a: O, b: e, lab: `${num(p.AE)} mm`, off: -1.6 }, { t: 'angle', p: O, a0: 0, a1: p.th2, lab: `${num(p.th2)}°`, c: 'c2' },
      { t: 'spin', p: O, s: Math.sign(p.T), lab: 'T_2', c: 'c2', r: 1.5 }, { t: 'joint', p: O, lab: 'A' }, { t: 'joint', p: e, lab: 'E' }, { t: 'joint', p: b, lab: 'B', c: 'c2' }, { t: 'joint', p: c, lab: 'C', c: 'c3' }, { t: 'joint', p: d, lab: 'D', c: 'c3' }, { t: 'joint', p: q, lab: 'G', c: 'c6' }];
  },
  solve: (s, p) => {
    s.prep({}); s.twoForce({ link: 4, a: 'D', b: 'E', i: 3, j: 1 }); s.twoForce({ link: 5, a: 'C', b: 'G', i: 3, j: 6 });
    const f43 = s.symF(4, 3), f53 = s.symF(5, 3), l1 = { k: f43, at: 'D', d: s.along('D', 'E') }, l2 = { k: f53, at: 'C', d: s.along('C', 'G') };
    const d = s.meetLines({ link: 3, l1, l2, f: { k: s.symF(2, 3), at: 'B' } });
    s.fromTorque({ link: 2, T: p.T, tex: 'T_2', f: [3, 2], at: 'B', o: 'A', d, ground: [1, 2] });
    s.triangle({ link: 3, load: { k: 'F23', at: s.pt('B') }, f1: l1, f2: l2 });
    s.through(5, 3, 6); s.pass({ keys: ['F53', 'F35', 'F65', 'F56'], note: passNote(5), links: [5, 6] });
    s.def('P', 'P', 'load');
    s.concurrent({ link: 6, at: 'G', known: [{ k: 'F56' }], f1: { k: s.symF(1, 6), d: H }, f2: { k: 'P', d: V }, title: bi('Forces on slider 6', 'القوى على المنزلق 6'), act: pinAct('G', 'F_{56}'), why: bi('The wall is vertical and smooth, so $F_{16}$ is horizontal. $P$ acts along the motion.', 'الجدار رأسي وأملس، لذلك $F_{16}$ أفقية. و $P$ في اتجاه الحركة.') });
  },
  check: (g, p) => {
    const { B: b, C: c, D: d, E: e, G: q } = g.P, r = new Jac().body('2', O).body('3', b).body('4', e).body('5', c).pin('2', 'g', O, 'A').pin('3', '2', b, 'B').pin('3', '4', d, 'D').pin('4', 'g', e, 'E').pin('3', '5', c, 'C').slot('5', q, 'g', Y, 'N').driveP('5', q, Y, 1).solve().force('2', O, H0, p.T * 1000).react();
    return { F12: r.F.A, F23: r.F.B, F32: neg(r.F.B), F43: r.F.D, F53: r.F.C, F16: r.F.N, P: [0, r.s.F] };
  },
  results: ['d', 'F32', 'F43', 'F53', 'F16', 'P'],
};

/* ------------------------------------------------ 4.7 ------------------------------------------------ */
const aDir = (k: string, tex: string, d: number) => A(k, tex, d, bi('angle of the acceleration', 'زاوية التسارع'), { group: 'motion' });
const al = (n: number, d: number) => S('al' + n, `\\alpha_${n}`, d, 'rad/s²', bi(`angular acceleration of link ${n}`, `التسارع الزاوي للـ link ${n}`), CCW, { max: 1e5 });
const p47: Problem = {
  id: '4.7', ch: 4, slide: 'Ex 7', title: bi('Inertia of the crank, torque on link 4', 'قصور الكرنك والعزم على الـ link 4'), topic: dyn,
  text: p => bi(`For link 2: $m_2$ = ${num(p.m)} kg, $I_{G2}$ = ${num(p.I * 1e4)}·10⁻⁴ kg·m², $a_{G2}$ = ${num(p.a)} m/s² at ${num(p.tha)}°, $\\alpha_2$ = ${abs(p.al2)} rad/s² (${dirWord(p.al2).en}). A torque $T_4$ on link 4 balances the inertia of link 2. Find $T_4$.`, `للـ link 2: $m_2$ = ${num(p.m)} kg و $I_{G2}$ = ${num(p.I * 1e4)}·10⁻⁴ kg·m² و $a_{G2}$ = ${num(p.a)} m/s² بزاوية ${num(p.tha)}° و $\\alpha_2$ = ${abs(p.al2)} rad/s² (${dirWord(p.al2).ar}). عزم $T_4$ على الـ link 4 يوازن قصور الـ link 2. أوجد $T_4$.`),
  find: 'h,\\; F_{32},\\; F_{34},\\; F_{13},\\; d,\\; T_4',
  params: [L('OA', 'OA', 5, 'cm', len2('O', 'A')), L('AB', 'AB', 7, 'cm', len2('A', 'B')), L('DC', 'DC', 3.5, 'cm', len2('D', 'C')), L('yD', 'y_D', 3, 'cm', bi('height of $D$ above $B$', 'ارتفاع $D$ فوق $B$')), L('OG', 'OG_2', 3, 'cm', bi('from $O$ to $G_2$', 'من $O$ إلى $G_2$')), crankAng(150),
    mass('m', 'm_2', 0.6, 'kg', bi('mass of link 2', 'كتلة الـ link 2')), mass('I', 'I_{G2}', 1.5e-4, 'kg·m²', bi('mass moment of inertia', 'عزم القصور الذاتي'), { min: 0 }), S('a', 'a_{G2}', 4, 'm/s²', bi('acceleration of $G_2$', 'تسارع $G_2$'), undefined, { min: 0.01 }), aDir('tha', '\\theta_a', 250), al(2, -100)],
  units: un('cm', 'cm', 1, 'N', 'N·cm', 1, 0.01), scale: { F: { k: 10, paper: 'mm', L0: 60 } },
  links: { 2: { name: 'OA' }, 3: { name: 'AB' }, 4: { name: 'DC' } }, fixed: ['O', 'D'], names: { G2: 'G_2' },
  geo: p => {
    const a = polar(p.OA, p.th2), b = onLine(a, p.AB, O, X, -1, { x: 'B', a: 'A', params: ['AB', 'OA', 'th2'] }).pt, d = add(b, [0, p.yD]), c = onLine(d, p.DC, b, sub(a, b), 1, { x: 'C', a: 'D', params: ['DC', 'yD', 'AB'] });
    needInside(c.x, p.AB, 'C', 'AB', ['DC', 'AB', 'yD']);
    return { P: { O, D: d, A: a, B: b, C: c.pt, G2: polar(p.OG, p.th2) }, lens: [['O', 'A', p.OA], ['A', 'B', p.AB], ['D', 'C', p.DC]], x: {} };
  },
  fig: (g, p) => {
    const { A: a, B: b, C: c, D: d, G2: q } = g.P;
    return [{ t: 'axis', a: b, b: O }, { t: 'ground', p: O }, { t: 'ground', p: d, a: 180 }, { t: 'slider', p: b, a: 0, guide: 'both', n: 3 }, { t: 'link', n: 3, pts: [a, b] }, { t: 'block', p: c, a: ang(sub(a, b)), n: 5 }, { t: 'link', n: 4, pts: [d, c] }, { t: 'link', n: 2, pts: [O, a] },
      { t: 'len', a: q, b: a, lab: `OA = ${num(p.OA)}`, n: 2 }, { t: 'len', a, b: c, lab: `AB = ${num(p.AB)}`, n: 3 }, { t: 'len', a: d, b: c, lab: num(p.DC), n: 4 }, { t: 'dim', a: b, b: d, lab: `${num(p.yD)} cm`, off: 1.6 }, { t: 'dim', a: O, b: q, lab: num(p.OG), off: 1 }, { t: 'angle', p: O, a0: 0, a1: p.th2, lab: `${num(p.th2)}°`, c: 'c2' },
      { t: 'joint', p: O, lab: 'O' }, { t: 'joint', p: d, lab: 'D' }, { t: 'joint', p: a, lab: 'A', c: 'c2' }, { t: 'joint', p: b, lab: 'B', c: 'c3' }, { t: 'joint', p: c, lab: 'C', c: 'c4' }, { t: 'joint', p: q, lab: 'G_2', c: 'c2', cg: true }];
  },
  solve: (s, p) => {
    const l1 = { k: s.symF(1, 3), at: 'B', d: V }, l2 = { k: s.symF(4, 3), at: 'C', d: s.normalTo(sub(s.pt('A'), s.pt('B')), 'AB') };
    s.prep({});
    const d = s.meetLines({ link: 3, l1, l2, f: { k: s.symF(2, 3), at: 'A' } });
    const Ld = s.inertia({ link: 2, G: 'G2', m: p.m, aG: polar(p.a, p.tha), I: p.I, al: p.al2 });
    s.three({ link: 2, load: Ld, f1: { k: s.symF(3, 2), at: 'A', d }, f2: { k: s.symF(1, 2), at: 'O' } });
    s.pass({ keys: ['F32', 'F23'], note: react, links: [3] });
    s.triangle({ link: 3, load: { k: 'F23', at: s.pt('A') }, f1: l2, f2: l1 });
    s.pass({ keys: ['F43', 'F34'], note: react, links: [4] });
    s.torque({ link: 4, f: 'F34', at: 'C', o: 'D', T: 'T4', tex: 'T_4', ground: 'F14' });
  },
  check: (g, p) => {
    const { A: a, B: b, C: c, D: d, G2: q } = g.P, r = new Jac().body('2', O).body('3', a).body('4', d).pin('2', 'g', O, 'O').pin('2', '3', a, 'A').slot('3', b, 'g', X, 'N').pin('4', 'g', d, 'D').slot('4', c, '3', sub(a, b), 'S').drive('4', 1).solve().force('2', q, mul(polar(p.a, p.tha), -p.m), -p.I * p.al2 * 100).react();
    return { F12: r.F.O, F32: r.F.A, F13: r.F.N, F14: r.F.D, F34: r.F.S, T4: r.s.T };
  },
  results: ['h2', 'F32', 'F12', 'F34', 'F13', 'd', 'T4'],
};

/* ------------------------------------------------ 4.8 ------------------------------------------------ */
const p48: Problem = {
  id: '4.8', ch: 4, slide: 'Ex 8, 10', title: bi('Inertia of link 6, torque on the crank', 'قصور الـ link 6 والعزم على الكرنك'), topic: dyn,
  text: p => bi(`For link 6: $m_6$ = ${num(p.m)} kg, $I_{G6}$ = ${num(p.I * 1e3)}·10⁻³ kg·m², $a_{G6}$ = ${num(p.a)} m/s² at ${num(p.tha)}°, $\\alpha_6$ = ${abs(p.al6)} rad/s² (${dirWord(p.al6).en}). Find the torque $T_2$ on link 2 that balances the dynamics of link 6.`, `للـ link 6: $m_6$ = ${num(p.m)} kg و $I_{G6}$ = ${num(p.I * 1e3)}·10⁻³ kg·m² و $a_{G6}$ = ${num(p.a)} m/s² بزاوية ${num(p.tha)}° و $\\alpha_6$ = ${abs(p.al6)} rad/s² (${dirWord(p.al6).ar}). أوجد العزم $T_2$ على الـ link 2 الذي يوازن ديناميكا الـ link 6.`),
  find: 'h,\\; F_{36},\\; F_{16},\\; F_{23},\\; F_{14},\\; d,\\; T_2',
  params: [L('AB', 'AB', 150, 'mm', len2('A', 'B')), L('BD', 'BD', 350, 'mm', len2('B', 'D')), L('EC', 'EC', 260, 'mm', len2('E', 'C')), { k: 'ref', tex: '\\text{E from}', unit: '', def: 0, min: 0, max: 1, desc: bi('where $x_E$ is measured from', 'من أين تُقاس $x_E$'), group: 'len', choice: [{ v: 0, label: bi('from A', 'من A') }, { v: 1, label: bi('from D', 'من D') }] }, L('xE', 'x_E', 450, 'mm', bi('horizontal distance to $E$', 'المسافة الأفقية إلى $E$'), { min: 1, max: 2000 }), L('yD', 'y_D', 80, 'mm', bi('slider path below $A$', 'مسار المنزلق تحت $A$')), L('yE', 'y_E', 50, 'mm', bi('height of $E$ above the slider path', 'ارتفاع $E$ فوق مسار المنزلق')), crankAng(50),
    mass('m', 'm_6', 5, 'kg', bi('mass of link 6', 'كتلة الـ link 6')), mass('I', 'I_{G6}', 4e-3, 'kg·m²', bi('mass moment of inertia', 'عزم القصور الذاتي'), { min: 0 }), S('a', 'a_{G6}', 8, 'm/s²', bi('acceleration of $G_6$', 'تسارع $G_6$'), undefined, { min: 0.01 }), aDir('tha', '\\theta_a', 253), al(6, 570)],
  presets: [{ id: 'e60', label: bi('E is 60 mm right of D', 'E على بُعد 60 mm يمين D'), p: { ref: 1, xE: 60 } }],
  units: un('mm', 'mm', 1, 'N', 'N·m', 1e-3, 1e-3), scale: { F: { k: 3, paper: 'mm', L0: 120 } },
  links: { 2: { name: 'AB' }, 3: { name: 'BD' }, 6: { name: 'EC', c: 'c4' } }, fixed: ['A', 'E'], names: { G6: 'G_6' },
  geo: p => {
    const b = polar(p.AB, p.th2), d = onLine(b, p.BD, [0, -p.yD], X, 1, { x: 'D', a: 'B', params: ['BD', 'AB', 'yD', 'th2'] }).pt, e: V2 = [p.ref ? d[0] + p.xE : p.xE, p.yE - p.yD], c = onLine(e, p.EC, b, sub(d, b), 1, { x: 'C', a: 'E', params: ['EC', 'xE', 'BD'] });
    /* of the two places where EC reaches BD, keep the one on the link, as in the figure */
    let x = c.x, pt = c.pt; if (x > p.BD) { const o = onLine(e, p.EC, b, sub(d, b), -1, { x: 'C', a: 'E', params: ['EC', 'xE', 'BD'] }); x = o.x; pt = o.pt; }
    needInside(x, p.BD, 'C', 'BD', ['EC', 'BD', 'xE']);
    return { P: { A: O, E: e, B: b, D: d, C: pt, G6: lerp(pt, e, 0.5) }, lens: [['A', 'B', p.AB], ['B', 'D', p.BD], ['E', 'C', p.EC]], x: {} };
  },
  fig: (g, p) => {
    const { B: b, C: c, D: d, E: e, G6: q } = g.P, y = d[1];
    return [{ t: 'axis', a: O, b: [p.AB * 0.8, 0] }, { t: 'axis', a: [d[0] - p.AB, y], b: d }, { t: 'ground', p: O }, { t: 'ground', p: e }, { t: 'slider', p: d, a: 0, n: 4, guide: 'low' }, { t: 'link', n: 3, pts: [b, d] }, { t: 'block', p: c, a: ang(sub(d, b)), n: 5 }, { t: 'link', n: 6, pts: [e, c] }, { t: 'link', n: 2, pts: [O, b] },
      { t: 'len', a: O, b, lab: num(p.AB), n: 2 }, { t: 'len', a: c, b: d, lab: `BD = ${num(p.BD)}`, n: 3 }, { t: 'len', a: q, b: e, lab: `EC = ${num(p.EC)}`, n: 6 }, { t: 'dim', a: [p.AB * 0.5, 0], b: [p.AB * 0.5, y], lab: num(p.yD), off: 0 }, { t: 'dim', a: e, b: [e[0], y], lab: num(p.yE), off: 1.4 }, { t: 'dim', a: [p.ref ? d[0] : 0, y], b: [e[0], y], lab: `${num(p.xE)} mm`, off: -2 }, { t: 'angle', p: O, a0: 0, a1: p.th2, lab: `${num(p.th2)}°`, c: 'c2' },
      { t: 'joint', p: O, lab: 'A' }, { t: 'joint', p: e, lab: 'E' }, { t: 'joint', p: b, lab: 'B', c: 'c2' }, { t: 'joint', p: d, lab: 'D', c: 'c3' }, { t: 'joint', p: c, lab: 'C', c: 'c4' }, { t: 'joint', p: q, lab: 'G_6', c: 'c4', cg: true }];
  },
  solve: (s, p) => {
    s.prep({});
    const Ld = s.inertia({ link: 6, G: 'G6', m: p.m, aG: polar(p.a, p.tha), I: p.I, al: p.al6 });
    s.three({ link: 6, load: Ld, f1: { k: s.symF(3, 6), at: 'C', d: s.normalTo(sub(s.pt('D'), s.pt('B')), 'BD') }, f2: { k: s.symF(1, 6), at: 'E' } });
    s.pass({ keys: ['F36', 'F63'], note: react, links: [3] });
    s.three({ link: 3, load: { k: 'F63', at: s.pt('C') }, f1: { k: s.symF(1, 4), at: 'D', d: V }, f2: { k: s.symF(2, 3), at: 'B' } });
    s.pass({ keys: ['F23', 'F32'], note: react, links: [2] });
    s.torque({ link: 2, f: 'F32', at: 'B', o: 'A', T: 'T2', tex: 'T_2', ground: 'F12' });
  },
  check: (g, p) => {
    const { B: b, C: c, D: d, E: e, G6: q } = g.P, r = new Jac().body('2', O).body('3', b).body('6', e).pin('2', 'g', O, 'A').pin('2', '3', b, 'B').slot('3', d, 'g', X, 'N').pin('6', 'g', e, 'E').slot('6', c, '3', sub(d, b), 'S').drive('2', 1).solve().force('6', q, mul(polar(p.a, p.tha), -p.m), -p.I * p.al6 * 1000).react();
    return { F12: r.F.A, F32: r.F.B, F14: r.F.N, F16: r.F.E, F36: r.F.S, T2: r.s.T / 1000 };
  },
  results: ['h6', 'F36', 'F16', 'F23', 'F14', 'd', 'T2'],
};

/* ------------------------------------------------ 4.9 ------------------------------------------------ */
const wp = (d: number) => S('w2', '\\omega_2', d, 'rad/s', bi('crank angular velocity', 'السرعة الزاوية للكرنك'), CCW);
const p49: Problem = {
  id: '4.9', ch: 4, slide: 'Ex 9', title: bi('Four-bar with a heavy coupler', 'آلية رباعية وذراع ثقيلة'), topic: dyn,
  text: p => bi(`The crank rotates at a constant ${abs(p.w2)} rad/s (${dirWord(p.w2).en}). Only link 3 has mass: $m_3$ = ${num(p.m)} kg, $I_{G3}$ = ${num(p.I)} kg·m². Find the torque $T_2$ for dynamic equilibrium.`, `يدور الكرنك بسرعة ثابتة ${abs(p.w2)} rad/s (${dirWord(p.w2).ar}). الـ link 3 فقط لها كتلة: $m_3$ = ${num(p.m)} kg و $I_{G3}$ = ${num(p.I)} kg·m². أوجد العزم $T_2$ للاتزان الديناميكي.`),
  find: 'a_{G_3},\\; \\alpha_3,\\; h,\\; F_{43},\\; F_{23},\\; T_2',
  params: [L('AB', 'AB', 100, 'mm', len2('A', 'B')), L('BC', 'BC', 270, 'mm', len2('B', 'C')), L('CD', 'CD', 200, 'mm', len2('C', 'D')), L('CG', 'CG_3', 120, 'mm', bi('length $CG_3$', 'الطول $CG_3$')), L('BG', 'BG_3', 180, 'mm', bi('length $BG_3$', 'الطول $BG_3$')), L('AD', 'AD', 340, 'mm', bi('distance between the fixed pivots', 'المسافة بين المفصلين الثابتين')), crankAng(122), wp(-180), mass('m', 'm_3', 5, 'kg', bi('mass of link 3', 'كتلة الـ link 3')), mass('I', 'I_{G3}', 0.34, 'kg·m²', bi('mass moment of inertia', 'عزم القصور الذاتي'), { min: 0 })],
  units: un('mm', 'm', 1e-3, 'N', 'N·m', 1, 1), scale: { v: { k: 10, paper: 'mm', L0: 180 }, a: { k: 0.05, paper: 'mm', L0: 160 }, F: { k: 0.01, paper: 'mm', L0: 150 } },
  links: { 2: { name: 'AB' }, 3: { name: 'BC' }, 4: { name: 'DC' } }, fixed: ['A', 'D'], names: { G3: 'G_3' },
  geo: p => {
    needMotion(p.w2, 'w2', '\\omega_2');
    const k = 1e-3, b = polar(p.AB * k, p.th2), d: V2 = [-p.AD * k, 0], c = circles(d, p.CD * k, b, p.BC * k, 1, { x: 'C', a: 'D', b: 'B', params: ['CD', 'BC', 'AB', 'AD', 'th2'] });
    return { P: { A: O, D: d, B: b, C: c, G3: circles(c, p.CG * k, b, p.BG * k, -1, { x: 'G_3', a: 'C', b: 'B', params: ['CG', 'BG', 'BC'] }) }, lens: [['A', 'B', p.AB * k], ['B', 'C', p.BC * k], ['D', 'C', p.CD * k]], x: {} };
  },
  fig: (g, p) => {
    const { B: b, C: c, D: d, G3: q } = g.P;
    return [{ t: 'axis', a: d, b: O }, { t: 'ground', p: O }, { t: 'ground', p: d }, { t: 'link', n: 3, pts: [b, c, q], plate: true }, { t: 'link', n: 4, pts: [d, c] }, { t: 'link', n: 2, pts: [O, b] },
      { t: 'len', a: O, b, lab: num(p.AB), n: 2 }, { t: 'len', a: b, b: c, lab: num(p.BC), n: 3 }, { t: 'len', a: c, b: q, lab: num(p.CG), n: 3 }, { t: 'len', a: b, b: q, lab: num(p.BG), n: 3 }, { t: 'len', a: d, b: c, lab: num(p.CD), n: 4 }, { t: 'dim', a: d, b: O, lab: `${num(p.AD)} mm`, off: -1 }, { t: 'angle', p: O, a0: 0, a1: p.th2, lab: `${num(p.th2)}°`, c: 'c2' },
      { t: 'joint', p: O, lab: 'A' }, { t: 'joint', p: d, lab: 'D' }, { t: 'joint', p: b, lab: 'B', c: 'c2' }, { t: 'joint', p: c, lab: 'C', c: 'c3' }, { t: 'joint', p: q, lab: 'G_3', c: 'c3', cg: true }];
  },
  solve: (s, p) => {
    s.prep({ conv: [['A', 'B'], ['B', 'C'], ['C', 'D']] });
    s.crankV({ link: 2, o: 'A', x: 'B', w: p.w2 });
    s.join('v', 'C', { t: 'rel', base: 'B', link: 3 }, { t: 'rel', base: 'D', link: 4 });
    s.crankA({ link: 2, o: 'A', x: 'B', al: 0 });
    s.join('a', 'C', { t: 'rel', base: 'B', link: 3 }, { t: 'rel', base: 'D', link: 4 });
    s.image('a', { x: 'G3', a: 'B', b: 'C', link: 3 });
    const Ld = s.inertia({ link: 3, G: 'G3', m: p.m, aG: s.q.aG3.vec!, I: p.I, al: s.q.al3.val });
    s.twoForce({ link: 4, a: 'C', b: 'D', i: 3, j: 1 });
    s.three({ link: 3, load: Ld, f1: { k: s.symF(4, 3), at: 'C', d: s.along('C', 'D') }, f2: { k: s.symF(2, 3), at: 'B' } });
    s.pass({ keys: ['F23', 'F32'], note: react, links: [2] });
    s.torque({ link: 2, f: 'F32', at: 'B', o: 'A', T: 'T2', tex: 'T_2', ground: 'F12' });
  },
  check: (g, p) => {
    const { B: b, C: c, G3: q } = g.P, j = bar4(g, 'A', 'B', 'C', 'D', p.w2, 0), a = j.acc('3', q), r = j.clearLoads().force('3', q, mul(a, -p.m), -p.I * j.al('3')).react();
    return { vC: j.vel('3', c), w3: j.w('3'), w4: j.w('4'), al3: j.al('3'), al4: j.al('4'), aB: j.acc('2', b), aG3: a, h3: p.I * Math.abs(j.al('3')) / p.m / Math.hypot(...a), F12: r.F.O, F32: r.F.A, F43: r.F.B, T2: r.s.T };
  },
  results: ['w3', 'w4', 'al3', 'al4', 'aG3', 'h3', 'F43', 'F23', 'd', 'T2'],
};

/* ------------------------------------------------ 4.11 ------------------------------------------------ */
const p411: Problem = {
  id: '4.11', ch: 4, slide: 'Ex 11', title: bi('Slider-crank, all links with mass', 'كرنك ومنزلق وكل الـ links لها كتلة'), topic: sup,
  text: p => bi(`All links have mass: $m_2$ = ${num(p.m2)} kg, $m_3$ = ${num(p.m3)} kg, $m_4$ = ${num(p.m4)} kg, $I_{G2}$ = ${num(p.I2)} and $I_{G3}$ = ${num(p.I3)} kg·m². $G_2$ and $G_3$ are at the mid points. $\\omega_2$ = ${abs(p.w2)} rad/s (${dirWord(p.w2).en}), $\\alpha_2$ = ${abs(p.al2)} rad/s² (${dirWord(p.al2).en}) and $P$ = ${abs(p.P)} N. Find $T_2$ for dynamic equilibrium.`, `كل الـ links لها كتلة: $m_2$ = ${num(p.m2)} kg و $m_3$ = ${num(p.m3)} kg و $m_4$ = ${num(p.m4)} kg و $I_{G2}$ = ${num(p.I2)} و $I_{G3}$ = ${num(p.I3)} kg·m². $G_2$ و $G_3$ في المنتصف. $\\omega_2$ = ${abs(p.w2)} rad/s (${dirWord(p.w2).ar}) و $\\alpha_2$ = ${abs(p.al2)} rad/s² (${dirWord(p.al2).ar}) و $P$ = ${abs(p.P)} N. أوجد $T_2$ للاتزان الديناميكي.`),
  find: 'a_{G_2},\\; a_{G_3},\\; a_{G_4},\\; \\alpha_3,\\; T_2',
  params: [L('AB', 'AB', 0.3, 'm', len2('A', 'B')), L('BC', 'BC', 0.6, 'm', len2('B', 'C')), crankAng(45), wp(-50), al(2, 10), mass('m2', 'm_2', 6, 'kg', bi('mass of link 2', 'كتلة الـ link 2')), mass('m3', 'm_3', 10, 'kg', bi('mass of link 3', 'كتلة الـ link 3')), mass('m4', 'm_4', 30, 'kg', bi('mass of slider 4', 'كتلة المنزلق 4')), mass('I2', 'I_{G2}', 0.045, 'kg·m²', bi('inertia of link 2', 'عزم قصور الـ link 2'), { min: 0 }), mass('I3', 'I_{G3}', 0.3, 'kg·m²', bi('inertia of link 3', 'عزم قصور الـ link 3'), { min: 0 }), load('P', 'P', 5000, 'N', bi('force on the slider', 'القوة على المنزلق'), { sign: LRp })],
  units: un('m', 'm', 1, 'N', 'N·m', 1, 1), scale: { v: { k: 10, paper: 'mm', L0: 150 }, a: { k: 0.2, paper: 'mm', L0: 150 }, F: { k: 0.01, paper: 'mm', L0: 90 } },
  links: { 2: { name: 'AB' }, 3: { name: 'BC' }, 4: { name: 'C' } }, fixed: ['A'], names: { G2: 'G_2', G3: 'G_3' },
  geo: p => {
    needMotion(p.w2, 'w2', '\\omega_2');
    const b = polar(p.AB, p.th2), c = onLine(b, p.BC, O, X, 1, { x: 'C', a: 'B', params: ['BC', 'AB', 'th2'] }).pt;
    return { P: { A: O, B: b, C: c, G2: mul(b, 0.5), G3: lerp(b, c, 0.5) }, lens: [['A', 'B', p.AB], ['B', 'C', p.BC]], x: {} };
  },
  fig: (g, p) => {
    const { B: b, C: c, G2: q, G3: r } = g.P, s = Math.sign(p.P);
    return [{ t: 'axis', a: O, b: c }, { t: 'ground', p: O }, { t: 'slider', p: c, a: 0, n: 4, guide: 'both' }, { t: 'link', n: 2, pts: [O, b] }, { t: 'link', n: 3, pts: [b, c] }, { t: 'len', a: q, b, lab: `${num(p.AB)} m`, n: 2 }, { t: 'len', a: b, b: r, lab: `${num(p.BC)} m`, n: 3 }, { t: 'angle', p: O, a0: 0, a1: p.th2, lab: `${num(p.th2)}°`, c: 'c2' },
      { t: 'arrow', p: add(c, [s * p.AB * 0.22, 0]), u: [-s, 0], lab: 'P', c: 'load', head: true }, { t: 'joint', p: O, lab: 'A' }, { t: 'joint', p: b, lab: 'B', c: 'c2' }, { t: 'joint', p: c, lab: 'C, G_4', c: 'c4', cg: true }, { t: 'joint', p: q, lab: 'G_2', c: 'c2', cg: true }, { t: 'joint', p: r, lab: 'G_3', c: 'c3', cg: true }];
  },
  solve: (s, p) => {
    const slider = (known: string) => {
      s.twoForce({ link: 3, a: 'B', b: 'C', i: 2, j: 4 });
      s.concurrent({ link: 4, at: 'C', known: [{ k: known }], f1: { k: s.symF(3, 4), d: s.along('B', 'C') }, f2: { k: s.symF(1, 4), d: V }, title: bi('Forces on slider 4', 'القوى على المنزلق 4'), act: pinAct('C', s.raw(known)), why: sliderWhy });
      s.through(3, 4, 2); s.pass({ keys: ['F34', 'F43', 'F23', 'F32'], note: passNote(3), links: [3, 2] });
    };
    const T = (tex: string) => s.torque({ link: 2, f: 'F32', at: 'B', o: 'A', T: 'T2', tex, ground: 'F12' });
    s.prep({});
    s.crankV({ link: 2, o: 'A', x: 'B', w: p.w2 });
    s.join('v', 'C', { t: 'rel', base: 'B', link: 3 }, { t: 'guide', u: X, word: HOR });
    s.crankA({ link: 2, o: 'A', x: 'B', al: p.al2 });
    s.join('a', 'C', { t: 'rel', base: 'B', link: 3 }, { t: 'guide', u: X, word: HOR });
    s.image('a', { x: 'G2', a: 'A', b: 'B', link: 2 }); s.image('a', { x: 'G3', a: 'B', b: 'C', link: 3 });
    s.useCase('P', 'P', 'P'); slider(s.load('P', 'P', [-p.P, 0])); T('T_2^{P}');
    s.useCase('m4', 'm_4', 'm_4'); slider(s.inertia({ link: 4, G: 'C', m: p.m4, aG: s.q.aC.vec!, I: 0, al: 0 }).k); T('T_2^{m_4}');
    s.useCase('m3', 'm_3', 'm_3');
    const Ld = s.inertia({ link: 3, G: 'G3', m: p.m3, aG: s.q.aG3.vec!, I: p.I3, al: s.q.al3.val });
    s.three({ link: 3, load: Ld, f1: { k: s.symF(4, 3), at: 'C', d: V }, f2: { k: s.symF(2, 3), at: 'B' } });
    s.pass({ keys: ['F23', 'F32'], note: react, links: [2] }); T('T_2^{m_3}');
    s.useCase('m2', 'm_2', 'm_2');
    const L2 = s.inertia({ link: 2, G: 'G2', m: p.m2, aG: s.q.aG2.vec!, I: p.I2, al: p.al2 });
    s.torque({ link: 2, f: 'Fi2', at: 'G2', atP: L2.at, o: 'A', T: 'T2', tex: 'T_2^{m_2}', ground: 'F12' });
    s.total({ T: 'T2', tex: 'T_2', parts: [{ k: 'T2_P', name: 'P' }, { k: 'T2_m4', name: 'm_4' }, { k: 'T2_m3', name: 'm_3' }, { k: 'T2_m2', name: 'm_2' }] });
  },
  check: (g, p) => {
    const { B: b, C: c, G2: q, G3: u } = g.P, j = crankSlider(g, 'A', 'B', 'C', p.w2, p.al2), o: CheckOut = { vC: j.vel('3', c), w3: j.w('3'), al3: j.al('3'), aG2: j.acc('2', q), aG3: j.acc('3', u), aC: j.acc('3', c) };
    let T = 0;
    const go = (k: string, n: string, at: V2, F: V2, M: number) => { const r = j.clearLoads().force(n, at, F, M).react(); T += r.s.T; o['T2_' + k] = r.s.T; if (k !== 'm2') o['F32_' + k] = r.F.A; o[(k === 'm3' ? 'F43_' : 'F14_') + k] = r.F.N; if (k === 'm2') delete o.F14_m2; o['F12_' + k] = r.F.O; };
    go('P', '3', c, [-p.P, 0], 0); go('m4', '3', c, mul(j.acc('3', c), -p.m4), 0); go('m3', '3', u, mul(j.acc('3', u), -p.m3), -p.I3 * j.al('3')); go('m2', '2', q, mul(j.acc('2', q), -p.m2), -p.I2 * p.al2);
    void b; o.T2 = T; return o;
  },
  results: ['w3', 'al3', 'aG2', 'aG3', 'aC', 'T2_P', 'T2_m4', 'T2_m3', 'T2_m2', 'T2'],
};

/* ------------------------------------------------ 4.12 ------------------------------------------------ */
const p412: Problem = {
  id: '4.12', ch: 4, slide: 'Ex 12', title: bi('Four-bar, load and two heavy links', 'آلية رباعية وحمل و links ثقيلة'), topic: sup,
  text: p => bi(`The crank rotates at a constant ${abs(p.w2)} rad/s (${dirWord(p.w2).en}). $m_3$ = ${num(p.m3)} kg, $m_4$ = ${num(p.m4)} kg, $I_{G3}$ = ${num(p.I3)} and $I_{G4}$ = ${num(p.I4)} kg·m². $G_2$ is at $A$. A load of ${num(p.P)} N acts down at $D$ on link 4. Find the torque $T_2$.`, `يدور الكرنك بسرعة ثابتة ${abs(p.w2)} rad/s (${dirWord(p.w2).ar}). $m_3$ = ${num(p.m3)} kg و $m_4$ = ${num(p.m4)} kg و $I_{G3}$ = ${num(p.I3)} و $I_{G4}$ = ${num(p.I4)} kg·m². $G_2$ عند $A$. حمل ${num(p.P)} N يؤثر للأسفل عند $D$ على الـ link 4. أوجد العزم $T_2$.`),
  find: 'a_{G_3},\\; a_{G_4},\\; \\alpha_3,\\; \\alpha_4,\\; T_2',
  params: [L('AB', 'AB', 60, 'mm', len2('A', 'B')), L('BC', 'BC', 220, 'mm', len2('B', 'C')), L('EC', 'EC', 150, 'mm', len2('E', 'C')), L('CD', 'CD', 120, 'mm', len2('C', 'D')), L('ED', 'ED', 120, 'mm', len2('E', 'D')), L('AE', 'AE', 100, 'mm', bi('distance between the fixed pivots', 'المسافة بين المفصلين الثابتين')), L('BG', 'BG_3', 90, 'mm', bi('length $BG_3$', 'الطول $BG_3$')), A('g3', '\\beta_3', 30, bi('angle from $BC$ to $BG_3$, CCW', 'الزاوية من $BC$ إلى $BG_3$ عكس عقارب الساعة'), { min: -180, max: 180 }), L('EG', 'EG_4', 90, 'mm', bi('length $EG_4$', 'الطول $EG_4$')), A('g4', '\\beta_4', 36, bi('angle from $EC$ to $EG_4$, CW', 'الزاوية من $EC$ إلى $EG_4$ مع عقارب الساعة'), { min: -180, max: 180 }), crankAng(115), wp(48),
    mass('m3', 'm_3', 1.5, 'kg', bi('mass of link 3', 'كتلة الـ link 3')), mass('m4', 'm_4', 5, 'kg', bi('mass of link 4', 'كتلة الـ link 4')), mass('I3', 'I_{G3}', 0.012, 'kg·m²', bi('inertia of link 3', 'عزم قصور الـ link 3'), { min: 0 }), mass('I4', 'I_{G4}', 0.054, 'kg·m²', bi('inertia of link 4', 'عزم قصور الـ link 4'), { min: 0 }), load('P', 'P', 800, 'N', bi('load at $D$, down', 'الحمل عند $D$ للأسفل'))],
  units: un('mm', 'm', 1e-3, 'N', 'N·m', 1, 1), scale: { v: { k: 50, paper: 'mm', L0: 144 }, a: { k: 1, paper: 'mm', L0: 138 }, F: { k: 0.1, paper: 'mm', L0: 80 } },
  links: { 2: { name: 'AB' }, 3: { name: 'BC' }, 4: { name: 'EC' } }, fixed: ['A', 'E'], names: { G3: 'G_3', G4: 'G_4' },
  geo: p => {
    needMotion(p.w2, 'w2', '\\omega_2');
    const k = 1e-3, b = polar(p.AB * k, p.th2), e: V2 = [p.AE * k, 0], c = circles(b, p.BC * k, e, p.EC * k, 1, { x: 'C', a: 'B', b: 'E', params: ['BC', 'EC', 'AB', 'AE', 'th2'] });
    return { P: { A: O, E: e, B: b, C: c, D: circles(c, p.CD * k, e, p.ED * k, 1, { x: 'D', a: 'C', b: 'E', params: ['CD', 'ED', 'EC'] }), G3: add(b, rot(mul(unit(sub(c, b)), p.BG * k), p.g3)), G4: add(e, rot(mul(unit(sub(c, e)), p.EG * k), -p.g4)) }, lens: [['A', 'B', p.AB * k], ['B', 'C', p.BC * k], ['E', 'C', p.EC * k], ['C', 'D', p.CD * k], ['E', 'D', p.ED * k]], x: {} };
  },
  fig: (g, p) => {
    const { B: b, C: c, D: d, E: e, G3: q, G4: r } = g.P;
    return [{ t: 'axis', a: O, b: e }, { t: 'ground', p: O }, { t: 'ground', p: e }, { t: 'link', n: 4, pts: [e, c, d], plate: true }, { t: 'link', n: 3, pts: [b, c, q], plate: true }, { t: 'link', n: 2, pts: [O, b] },
      { t: 'len', a: O, b, lab: num(p.AB), n: 2 }, { t: 'len', a: b, b: c, lab: num(p.BC), n: 3 }, { t: 'len', a: b, b: q, lab: num(p.BG), n: 3 }, { t: 'len', a: e, b: c, lab: num(p.EC), n: 4 }, { t: 'len', a: c, b: d, lab: num(p.CD), n: 4 }, { t: 'len', a: e, b: d, lab: num(p.ED), n: 4 }, { t: 'dim', a: O, b: e, lab: `${num(p.AE)} mm`, off: -1 }, { t: 'angle', p: O, a0: 0, a1: p.th2, lab: `${num(p.th2)}°`, c: 'c2' },
      { t: 'arrow', p: d, u: [0, -1], lab: 'P', c: 'load' }, { t: 'joint', p: O, lab: 'A, G_2', cg: true }, { t: 'joint', p: e, lab: 'E' }, { t: 'joint', p: b, lab: 'B', c: 'c2' }, { t: 'joint', p: c, lab: 'C', c: 'c3' }, { t: 'joint', p: d, lab: 'D', c: 'c4' }, { t: 'joint', p: q, lab: 'G_3', c: 'c3', cg: true }, { t: 'joint', p: r, lab: 'G_4', c: 'c4', cg: true }];
  },
  solve: (s, p) => {
    const on4 = (Ld: Load) => {
      s.twoForce({ link: 3, a: 'B', b: 'C', i: 2, j: 4 });
      s.three({ link: 4, load: Ld, f1: { k: s.symF(3, 4), at: 'C', d: s.along('B', 'C') }, f2: { k: s.symF(1, 4), at: 'E' } });
      s.through(3, 4, 2); s.pass({ keys: ['F34', 'F43', 'F23', 'F32'], note: passNote(3), links: [3, 2] });
    };
    const T = (tex: string) => s.torque({ link: 2, f: 'F32', at: 'B', o: 'A', T: 'T2', tex, ground: 'F12' });
    s.prep({ conv: [['A', 'B'], ['B', 'C'], ['E', 'C']] });
    s.crankV({ link: 2, o: 'A', x: 'B', w: p.w2 });
    s.join('v', 'C', { t: 'rel', base: 'B', link: 3 }, { t: 'rel', base: 'E', link: 4 });
    s.crankA({ link: 2, o: 'A', x: 'B', al: 0 });
    s.join('a', 'C', { t: 'rel', base: 'B', link: 3 }, { t: 'rel', base: 'E', link: 4 });
    s.image('a', { x: 'G3', a: 'B', b: 'C', link: 3 }); s.image('a', { x: 'G4', a: 'E', b: 'C', link: 4 });
    s.useCase('P', 'P', 'P'); on4({ k: s.load('P', 'P', [0, -p.P]), at: s.pt('D') }); T('T_2^{P}');
    s.useCase('m3', 'm_3', 'm_3');
    const L3 = s.inertia({ link: 3, G: 'G3', m: p.m3, aG: s.q.aG3.vec!, I: p.I3, al: s.q.al3.val });
    s.twoForce({ link: 4, a: 'C', b: 'E', i: 3, j: 1 });
    s.three({ link: 3, load: L3, f1: { k: s.symF(4, 3), at: 'C', d: s.along('C', 'E') }, f2: { k: s.symF(2, 3), at: 'B' } });
    s.through(4, 3, 1); s.pass({ keys: ['F23', 'F32'], note: react, links: [2] }); T('T_2^{m_3}');
    s.useCase('m4', 'm_4', 'm_4'); on4(s.inertia({ link: 4, G: 'G4', m: p.m4, aG: s.q.aG4.vec!, I: p.I4, al: s.q.al4.val })); T('T_2^{m_4}');
    s.useCase('', '', '');
    s.nothing(bi('Link 2 adds nothing', 'الـ link 2 لا تضيف شيئًا'), bi('Check the inertia of link 2 before you skip it.', 'تحقق من قصور الـ link 2 قبل تجاوزه.'), bi('$G_2$ sits on the fixed pivot $A$, so it does not accelerate. The speed is constant, so $\\alpha_2 = 0$.', '$G_2$ تقع على المفصل الثابت $A$ فلا تتسارع، والسرعة ثابتة فإن $\\alpha_2 = 0$.'), ['F_{i2} = -m_2\\,a_{G2} = 0', 'M_{i2} = -I_{G2}\\,\\alpha_2 = 0']);
    s.total({ T: 'T2', tex: 'T_2', parts: [{ k: 'T2_P', name: 'P' }, { k: 'T2_m3', name: 'm_3' }, { k: 'T2_m4', name: 'm_4' }] });
  },
  check: (g, p) => {
    const { C: c, D: d, G3: q, G4: u } = g.P, j = bar4(g, 'A', 'B', 'C', 'E', p.w2, 0), o: CheckOut = { vC: j.vel('3', c), w3: j.w('3'), w4: j.w('4'), al3: j.al('3'), al4: j.al('4'), aG3: j.acc('3', q), aG4: j.acc('4', u) };
    let T = 0;
    const go = (k: string, n: string, at: V2, F: V2, M: number) => { const r = j.clearLoads().force(n, at, F, M).react(); T += r.s.T; o['T2_' + k] = r.s.T; o['F32_' + k] = r.F.A; o['F43_' + k] = r.F.B; o['F14_' + k] = r.F.C; o['F12_' + k] = r.F.O; };
    go('P', '4', d, [0, -p.P], 0); go('m3', '3', q, mul(j.acc('3', q), -p.m3), -p.I3 * j.al('3')); go('m4', '4', u, mul(j.acc('4', u), -p.m4), -p.I4 * j.al('4'));
    o.T2 = T; return o;
  },
  results: ['w3', 'w4', 'al3', 'al4', 'aG3', 'aG4', 'T2_P', 'T2_m3', 'T2_m4', 'T2'],
};
void cross; void dist; void perp;

export const CH4: Problem[] = [p41, p42, p43, p44, p45, p46, p47, p48, p49, p411, p412];
export type { Figure };
