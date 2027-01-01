// Solver A: the graphical constructor. It really builds each polygon by drawing lines and intersecting them,
// and records every stroke as a teaching step. Problems call these building blocks in the doctor's order.
import { V2, add, sub, mul, neg, cross, perp, unit, len, ang, meet, lerp, dist, rot } from './vec';
import { Bi, bi, circles, ConfigError } from './geom';
import { num, uTex, nice, spinWord, overK, timesK, scaleText } from './fmt';
import type { Ask, Board, Col, ElIn, Eq, Figure, Geo, LinkDef, Mist, P, Phase, Qty, Res, Scale, ScaleRef, Step, Units } from './types';

export interface ScriptCfg {
  units: Units; scale: { v?: ScaleRef; a?: ScaleRef; F?: ScaleRef };
  links: Record<number, LinkDef>; fixed: string[]; names?: Record<string, string>; figure: Figure; params: string[];
}

/** One of the two vector equations that locate an unknown point of the polygon. */
export type Branch =
  /** X and base are two points of the same rigid link */
  | { t: 'rel'; base: string; link: number }
  /** X moves in a fixed guide with direction u */
  | { t: 'guide'; u: V2; word: Bi }
  /** X is the slider; `base` is the coincident point of the slotted link and is already known */
  | { t: 'slotFrom'; base: string; link: number; u: V2; slot: string }
  /** X is the point of the slotted link; `known` is the slider point and is already known */
  | { t: 'slotTo'; known: string; link: number; u: V2; slot: string };

const Z: V2 = [0, 0];
const LINKCOL: Record<number, Col> = { 2: 'c2', 3: 'c3', 4: 'c4', 5: 'c5', 6: 'c6' };
export const MIN_SIN = 0.012;

export class Script {
  steps: Step[] = [];
  boards: Record<string, Board> = {};
  q: Record<string, Qty> = {};
  tipV: Record<string, V2> = {};
  tipA: Record<string, V2> = {};
  om: Record<number, number> = {};
  al: Record<number, number> = {};
  /** set once the questions of the problem are answered: later steps are optional */
  extra = false;
  protected cur!: Step;
  protected sfx = '';
  protected sfxTex = '';
  protected caseName = '';
  private syms: Record<string, { tex: string; c: Col }> = {};
  private pend: Record<'v' | 'a', { k: string; from: V2; to: V2; tip?: string; res?: string }[]> = { v: [], a: [] };

  constructor(public cfg: ScriptCfg, public geo: Geo, public p: P) {
    for (const f of cfg.fixed) { this.tipV[f] = Z; this.tipA[f] = Z; }
    this.boards.mech = { id: 'mech', kind: 'mech', title: bi('Mechanism', 'الآلية'), els: [], figure: cfg.figure, cols: this.cols };
  }

  /* ---------- small helpers ---------- */
  pt(n: string): V2 { const v = this.geo.P[n]; if (!v) throw new Error('no point ' + n); return v; }
  pn(n: string): string { return this.cfg.names?.[n] ?? n; }
  lk(n: number) {
    const d = this.cfg.links[n] ?? { name: '' };
    return { n, name: d.name, w: d.w ?? `w${n}`, al: d.al ?? `al${n}`, wt: d.wt ?? `\\omega_{${n}}`, alt: d.alt ?? `\\alpha_{${n}}`, c: d.c ?? LINKCOL[n] ?? 'gnd' as Col };
  }
  get cols(): Record<number, Col> { return Object.fromEntries([2, 3, 4, 5, 6].map(n => [n, this.lk(n).c])); }
  /** a segment is called by its link name when it is a whole link, so r_{BC} and not r_{CB} */
  seg(a: string, b: string) { const x = this.pn(a), y = this.pn(b); return Object.values(this.cfg.links).some(l => l.name === y + x) ? y + x : x + y; }
  isFixed(n: string) { return this.cfg.fixed.includes(n); }
  L(a: string, b: string) { return dist(this.pt(a), this.pt(b)); }
  get poleName() { return this.cfg.fixed.map(f => this.pn(f)).join(','); }
  def(k: string, tex: string, c: Col) { this.syms[k] = { tex, c }; }
  raw(k: string) { return this.syms[k]?.tex ?? k; }
  col(k: string): Col { return this.syms[k]?.c ?? 'gnd'; }
  /** symbol as highlightable TeX; vec=true puts an arrow on it */
  t(k: string, vec = false) {
    const s = this.syms[k]; if (!s) throw new Error('no symbol ' + k);
    let x = s.tex;
    if (vec) x = `\\vec{${x[0]}}` + x.slice(1).replace(/^\^\{/, '^{\\,');
    return `\\htmlClass{k k-${k} ${s.c}}{${x}}`;
  }
  tl(n: number, al = false) { const l = this.lk(n); this.def(l.w, l.wt, l.c); this.def(l.al, l.alt, l.c); return this.t(al ? l.al : l.w); }
  reg(k: string, kind: Qty['kind'], v: V2 | number, unit: string) {
    const vec = Array.isArray(v) ? v as V2 : undefined;
    const val = vec ? len(vec) : v as number;
    if (!Number.isFinite(val)) throw new ConfigError('verify', bi('The calculation did not give a finite number.', 'لم تنتج الحسابات رقمًا محددًا.'));
    this.q[k] = { k, tex: this.raw(k), kind, vec, val, unit, c: this.col(k) };
  }
  res(k: string): Res {
    const q = this.q[k];
    return { k, tex: this.t(k), val: Math.abs(q.val), unit: q.unit, ang: q.vec && q.val > 0 ? ang(q.vec) : undefined, spin: q.kind === 'spin' || q.kind === 'torque' ? Math.sign(q.val) : undefined };
  }
  step(phase: Phase, boards: string[], title: Bi, act: Bi, why: Bi | null = null): Step {
    this.cur = { i: this.steps.length, phase, title, act, why, eqs: [], boards, asks: [], keys: [], caseName: this.caseName || undefined, extra: this.extra || undefined };
    const prev = this.steps[this.steps.length - 1]; this.steps.push(this.cur);
    /* arrows of the motion part, or of another load case, would only confuse the force part */
    const mot = (p: Phase) => p === 'vel' || p === 'acc' || p === 'cor'; if (prev && this.boards.mech && ((mot(prev.phase) && !mot(phase)) || prev.caseName !== this.cur.caseName)) this.clearMech();
    return this.cur;
  }
  eq(tex: string, res?: Res, kind?: Eq['kind']) { this.cur.eqs.push({ tex, res, kind }); if (res?.k) this.cur.keys.push(res.k); }
  ask(a: Ask) { this.cur.asks.push(a); }
  el(board: string, e: ElIn) { this.boards[board].els.push({ from: this.cur.i, ...e } as never); }
  /** hide the overlays of one group from this step on */
  clear(board: string, test: (e: ElIn) => boolean) { for (const e of this.boards[board].els) if (e.until === undefined && e.from < this.cur.i && test(e)) e.until = this.cur.i; }
  clearMech() { this.clear('mech', () => true); }
  private board(id: 'vel' | 'acc', title: Bi) { this.boards[id] ??= { id, kind: id, title, els: [] }; return this.boards[id]; }

  pickScale(ref: ScaleRef | undefined, mag: number, unit: string): Scale {
    const r = ref ?? { k: 1, paper: 'mm', L0: 300 };
    const d = mag * r.k;
    return { k: d >= r.L0 / 4 && d <= r.L0 * 4 ? r.k : nice(r.L0 / mag), paper: r.paper, unit };
  }
  scaleTex(s: Scale) { return scaleText(s.k, s.unit, s.paper); }
  drawn(s: Scale, mag: number) { return `${num(mag * s.k)} ${s.paper}`; }
  spinHow(base: string, x: string, s: number): Bi {
    const w = spinWord(s), b = this.pn(base), X = this.pn(x);
    return s === 0 ? bi('The length is zero, so the link does not rotate at this instant.', 'الطول صفر، إذن الـ link لا تدور في هذه اللحظة.')
      : bi(`Put the vector at $${X}$ on the real link: it turns $${X}$ around $${b}$ ${w.en}.`, `ضع المتجه عند $${X}$ على الـ link الحقيقية: ستجده يدير $${X}$ حول $${b}$ ${w.ar}.`);
  }
  /** four arrows at right angles, the true one among them */
  protected dirMist(opposite: Bi, side: Bi) { return [{ off: 180, msg: opposite }, { off: 90, msg: side }, { off: -90, msg: side }]; }

  /* ---------- data ---------- */
  /** unit conversions, speeds in rpm, lengths read from the scaled figure */
  prep(o: { conv?: [string, string][]; rpm?: { link: number; n: number }; read?: { k: string; tex: string; a: string; b: string; c: Col }[]; extra?: () => void }) {
    const u = this.cfg.units;
    this.step('data', ['mech'], bi('Read the figure', 'اقرأ الشكل'),
      bi('Draw the mechanism to scale and collect the data in one set of units.', 'ارسم الآلية بمقياس رسم واجمع المعطيات بوحدات موحدة.'),
      bi('Every direction in the polygons is copied from this drawing, so it must be to scale.', 'كل اتجاه في المضلعات يُنقل من هذا الرسم، لذلك يجب أن يكون بمقياس صحيح.'));
    if (o.rpm) {
      const l = this.lk(o.rpm.link), w = o.rpm.n * 2 * Math.PI / 60;
      this.def(l.w, l.wt, l.c); this.om[o.rpm.link] = w; this.reg(l.w, 'spin', w, 'rad/s');
      this.eq(`${this.t(l.w)} = \\dfrac{2\\pi n}{60} = \\dfrac{2\\pi\\,(${num(Math.abs(o.rpm.n))})}{60}`, this.res(l.w));
      this.ask({ id: 'rpm', k: l.w, prompt: bi('Convert the crank speed to rad/s.', 'حوّل سرعة الكرنك إلى rad/s.'), tex: l.wt, val: Math.abs(w), unit: 'rad/s', spin: Math.sign(w),
        mist: [{ val: Math.abs(o.rpm.n), msg: bi('That is still in rpm. One revolution is $2\\pi$ rad and one minute is 60 s.', 'هذه ما زالت بوحدة rpm. الدورة الواحدة $2\\pi$ rad والدقيقة 60 ثانية.') },
          { val: Math.abs(o.rpm.n) / 60, msg: bi('You divided by 60 but forgot the $2\\pi$.', 'قسمت على 60 لكن نسيت $2\\pi$.') }],
        hint1: bi('Revolutions per minute must become radians per second.', 'يجب تحويل الدورات في الدقيقة إلى راديان في الثانية.'), hint2: '\\omega = \\dfrac{2\\pi n}{60}' });
    }
    if (u.given !== u.len) for (const [a, b] of o.conv ?? []) this.eq(`r_{${this.pn(a)}${this.pn(b)}} = ${num(this.L(a, b) / u.k)}${uTex(u.given)} = ${num(this.L(a, b))}${uTex(u.len)}`);
    for (const r of o.read ?? []) {
      this.def(r.k, r.tex, r.c); this.reg(r.k, 'len', this.L(r.a, r.b), u.len);
      this.eq(`${this.t(r.k)}\\;\\text{(measured)}`, this.res(r.k));
      this.el('mech', { t: 'seg', a: this.pt(r.a), b: this.pt(r.b), c: 'img', lab: r.tex, dash: true, w: 2, k: r.k });
    }
    o.extra?.();
  }

  /* ---------- velocity of a crank pin or a driven slider ---------- */
  crankV(o: { link: number; o: string; x: string; w?: number; also?: string[] }) {
    const l = this.lk(o.link), O = this.pn(o.o), X = this.pn(o.x), r = this.L(o.o, o.x);
    const w = o.w ?? this.om[o.link]; this.om[o.link] = w;
    const v = mul(perp(sub(this.pt(o.x), this.pt(o.o))), w), k = 'v' + o.x;
    this.def(l.w, l.wt, l.c); if (!this.q[l.w]) this.reg(l.w, 'spin', w, 'rad/s');
    this.def(k, `v_{${X}}`, l.c); this.reg(k, 'vec', v, this.cfg.units.v); this.tipV[o.x] = v;
    this.step('vel', ['mech'], bi(`Velocity of $${X}$`, `سرعة النقطة $${X}$`),
      bi(`Multiply the speed of link ${o.link} by its length $${O}${X}$.`, `اضرب سرعة الـ link ${o.link} في طولها $${O}${X}$.`),
      bi(`$${X}$ moves on a circle around $${O}$. So its velocity is perpendicular to $${O}${X}$ and points the way $${l.wt}$ turns.`,
        `النقطة $${X}$ تتحرك على دائرة حول $${O}$. لذلك سرعتها عمودية على $${O}${X}$ وفي اتجاه دوران $${l.wt}$.`));
    this.eq(`${this.t(k, true)} = \\vec{v}_{${O}} + \\vec{v}_{${X}/${O}}, \\qquad \\vec{v}_{${O}} = 0`);
    this.eq(`${this.t(k)} = ${this.t(l.w)}\\, r_{${O}${X}} = ${num(Math.abs(w))} \\times ${num(r)}`, this.res(k));
    this.onMechSpin(o.link, o.o, w, 'w'); if (w) this.boards.mech.els[this.boards.mech.els.length - 1].from = 0; /* the given sense is part of the figure */
    this.onMech(o.x, v, k); this.el('mech', { t: 'right', p: this.pt(o.x), u: sub(this.pt(o.o), this.pt(o.x)), v, c: l.c });
    const u = this.cfg.units, m: Mist[] = [
      { val: Math.abs(w) * Math.abs(w) * r, msg: bi('That is $\\omega^2 r$, the normal acceleration. Velocity needs $\\omega r$.', 'هذه $\\omega^2 r$ وهي التسارع العمودي. السرعة هي $\\omega r$.') }];
    if (u.k !== 1) m.push({ val: Math.abs(w) * r / u.k, msg: bi(`The length is still in ${u.given}. Convert it to ${u.len} first.`, `الطول ما زال بوحدة ${u.given}. حوّله إلى ${u.len} أولًا.`) });
    m.push({ val: Math.abs(w) * r * 60 / (2 * Math.PI), msg: bi('It looks like the speed is still in rpm. Convert it to rad/s.', 'يبدو أن السرعة ما زالت بوحدة rpm. حوّلها إلى rad/s.') });
    this.ask({ id: k, k, prompt: bi(`Find the velocity of $${X}$.`, `أوجد سرعة النقطة $${X}$.`), tex: `v_{${X}}`, val: len(v), unit: u.v, ang: ang(v), mist: m,
      dirMist: this.dirMist(bi('That is the opposite sense. Look again at which way the crank turns.', 'هذا عكس الاتجاه. انظر مرة أخرى إلى اتجاه دوران الكرنك.'), bi(`That arrow is along the crank. A point on a rotating link moves perpendicular to it.`, 'هذا السهم على امتداد الكرنك. النقطة على link دوّارة تتحرك عموديًا عليها.')),
      hint1: bi(`$${X}$ travels on a circle with centre $${O}$.`, `النقطة $${X}$ تتحرك على دائرة مركزها $${O}$.`), hint2: `v_{${X}} = \\omega\\, r_{${O}${X}}` });
    this.pend.v.push({ k, from: Z, to: v, tip: o.x });
  }
  /** a slider whose velocity and acceleration are given */
  sliderIn(o: { x: string; v: V2; a: V2 }) {
    const X = this.pn(o.x), k = 'v' + o.x, u = this.cfg.units;
    this.def(k, `v_{${X}}`, 'gnd'); this.reg(k, 'vec', o.v, u.v); this.tipV[o.x] = o.v;
    this.step('vel', ['mech'], bi(`Velocity of slider $${X}$`, `سرعة المنزلق $${X}$`),
      bi(`The slider velocity is given, so the polygon starts with it.`, 'سرعة المنزلق معطاة، لذلك يبدأ المضلع بها.'),
      bi(`$${X}$ can only move along its guide, so $v_{${X}}$ is parallel to the guide.`, `$${X}$ لا يتحرك إلا على امتداد مجراه، لذلك $v_{${X}}$ موازية للمجرى.`));
    this.eq(`${this.t(k)}\\;\\text{(given)}`, this.res(k)); this.onMech(o.x, o.v, k);
    this.pend.v.push({ k, from: Z, to: o.v, tip: o.x });
    this.sliderA = o;
  }
  private sliderA: { x: string; a: V2 } | null = null;

  /* ---------- mechanism overlays ---------- */
  protected onMech(x: string, v: V2, k: string, o: { dash?: boolean; both?: boolean; lab?: string } = {}) {
    if (len(v) < 1e-12 && !o.both) return;
    this.el('mech', { t: 'mvec', p: this.pt(x), u: unit(v), m: 1, lab: o.lab ?? this.raw(k), c: this.col(k), k, dash: o.dash, both: o.both });
  }
  protected onMechSpin(n: number, at: string | V2, s: number, which: 'w' | 'al') {
    if (Math.abs(s) < 1e-12) return;
    const l = this.lk(n), p = typeof at === 'string' ? this.pt(at) : at;
    this.el('mech', { t: 'spin', p, s: Math.sign(s), lab: which === 'w' ? l.wt : l.alt, c: l.c, k: which === 'w' ? l.w : l.al });
  }
  private mid(link: number, a: string, b: string): V2 { void link; return lerp(this.pt(a), this.pt(b), 0.5); }

  /** first drawing step of a diagram: scale, pole, known vectors */
  private drawKnown(ph: 'v' | 'a', next = 0) {
    const vel = ph === 'v', id = vel ? 'vel' : 'acc'; if (!this.pend[ph].length && this.boards[id]?.scale) return;
    const u = vel ? this.cfg.units.v : this.cfg.units.a;
    const b = this.board(id, vel ? bi('Velocity diagram', 'مخطط السرعة') : bi('Acceleration diagram', 'مخطط التسارع'));
    const list = this.pend[ph].filter(x => dist(x.from, x.to) > 0);
    const first = list.length ? list[0] : undefined, mag = Math.max(0, ...list.map(x => dist(x.from, x.to))) || next;
    if (!(mag > 0)) throw new ConfigError('zero', vel ? bi('The input speed is zero, so nothing moves and there is no velocity diagram. Enter a speed that is not zero.', 'سرعة الدخل صفر، إذن لا شيء يتحرك ولا يوجد مخطط سرعة. أدخل سرعة لا تساوي صفرًا.') : bi('Every acceleration is zero here, so there is no acceleration diagram to draw. Change the input motion.', 'كل التسارعات صفر هنا، لذلك لا يوجد مخطط تسارع لرسمه. غيّر حركة الدخل.'));
    b.scale ??= this.pickScale(vel ? this.cfg.scale.v : this.cfg.scale.a, mag, u);
    const names = list.map(x => `$${this.raw(x.k)}$`).join(', ');
    this.step(vel ? 'vel' : 'acc', ['mech', id], bi('Choose a scale and draw what is known', 'اختر مقياس رسم وارسم المعلوم'),
      !first ? bi(`Mark the pole $${this.poleName}$. The given acceleration is zero, so its point sits at the pole too.`, `ضع القطب $${this.poleName}$. التسارع المعطى صفر، لذلك تقع نقطته عند القطب أيضًا.`) : bi(`Mark the pole $${this.poleName}$. Draw ${names} to scale${list.length > 1 ? ', head to tail' : ' from the pole'}.`, `ضع القطب $${this.poleName}$. ارسم ${names} بالمقياس${list.length > 1 ? ' بحيث يبدأ كل متجه من رأس الذي قبله' : ' ابتداءً من القطب'}.`),
      bi('All fixed points have zero ' + (vel ? 'velocity' : 'acceleration') + ', so they all sit at the pole.', `كل النقاط الثابتة ${vel ? 'سرعتها' : 'تسارعها'} صفر، لذلك تقع جميعها عند القطب.`));
    this.eq(this.scaleTex(b.scale), undefined, 'scale');
    this.el(id, { t: 'pt', p: Z, lab: this.poleName, c: 'gnd', pole: true });
    for (const x of list) {
      const m = dist(x.from, x.to);
      this.eq(`${this.t(x.k)}: \\; ${num(m)} ${timesK(b.scale.k)} = ${num(m * b.scale.k)}${uTex(b.scale.paper)}`);
      this.el(id, { t: 'vec', a: x.from, b: x.to, lab: this.raw(x.k), L: this.drawn(b.scale, m), c: this.col(x.k), k: x.k });
    }
    for (const x of this.pend[ph]) {
      if (x.res) { this.el(id, { t: 'vec', a: Z, b: x.to, lab: this.raw(x.res), L: this.drawn(b.scale, len(x.to)), c: this.col(x.res), k: x.res, thin: true, dash: true }); this.el(id, { t: 'right', p: x.from, u: neg(x.from), v: sub(x.to, x.from), c: this.col(x.k) }); }
      if (x.tip) this.tipPoint(id, x.tip, x.to, this.col(x.k));
    }
    this.pend[ph] = []; if (!first) return;
    const m0 = dist(first.from, first.to), sc = b.scale;
    this.ask({ id: id + '-scale', k: first.k, prompt: bi(`With the scale $${this.scaleTex(sc)}$, how long do you draw $${this.raw(first.k)}$?`, `بمقياس الرسم $${this.scaleTex(sc)}$، كم طول $${this.raw(first.k)}$ على الورق؟`), tex: '\\text{length}', val: m0 * sc.k, unit: sc.paper,
      mist: sc.k === 1 ? [] : [{ val: m0 / sc.k, msg: bi('You divided by the scale. Going from the real value to the paper, multiply.', 'قسمت على المقياس. من القيمة الحقيقية إلى الورق نضرب.') }, { val: m0, msg: bi('That is the real value, not the length on paper.', 'هذه القيمة الحقيقية وليست الطول على الورق.') }],
      hint1: bi('The scale says how many ' + sc.paper + ' stand for one unit.', `المقياس يخبرك كم ${sc.paper} تمثل الوحدة الواحدة.`), hint2: `\\text{length} = ${this.raw(first.k)} ${timesK(sc.k)}` });
  }
  private tipPoint(id: string, x: string, p: V2, c: Col) { this.el(id, { t: 'pt', p, lab: this.pn(x), c }); }

  /* ---------- the heart of the method: two equations, two lines, one intersection ---------- */
  private plan(ph: 'v' | 'a', X: string, b: Branch) {
    const px = this.pt(X), tip = ph === 'v' ? this.tipV : this.tipA, L = ph === 'v' ? 'v' : 'a', N = (n: string) => this.pn(n);
    if (b.t === 'rel') {
      const l = this.lk(b.link), r = sub(px, this.pt(b.base)), fx = this.isFixed(b.base);
      const pre: { k: string; v: V2 }[] = [];
      let s = tip[b.base], k = fx ? 'v' + X : `v${X}${b.base}`, tex = `v_{${N(X)}/${N(b.base)}}`;
      if (ph === 'a') {
        const w = this.om[b.link], an = mul(r, -w * w), kn = `an${X}${b.base}`;
        this.def(kn, `a^{n}_{${N(X)}/${N(b.base)}}`, l.c); this.reg(kn, 'vec', an, this.cfg.units.a);
        pre.push({ k: kn, v: an }); s = add(s, an); k = `at${X}${b.base}`; tex = `a^{t}_{${N(X)}/${N(b.base)}}`;
      }
      this.def(k, tex, l.c);
      return { b, s, s0: tip[b.base], u: perp(unit(r)), k, rev: false, pre, lab: `\\perp ${this.seg(b.base, X)}`, c: l.c, how: bi(`perpendicular to $${this.seg(b.base, X)}$`, `عمودي على $${this.seg(b.base, X)}$`) };
    }
    if (b.t === 'guide') {
      const k = L + X; this.def(k, `${L}_{${N(X)}}`, 'gnd');
      return { b, s: Z, s0: Z, u: unit(b.u), k, rev: false, pre: [], lab: `\\text{${b.word.en}}`, c: 'gnd' as Col, how: b.word.en.startsWith('along') ? b.word : bi(`${b.word.en}, along the guide of $${N(X)}$`, `${b.word.ar} على امتداد مجرى $${N(X)}$`) };
    }
    const from = b.t === 'slotFrom', other = from ? b.base : b.known, k = ph === 'v' ? 'vrel' : 'arel', l = this.lk(b.link);
    const rel = from ? `${N(X)}/${N(other)}` : `${N(other)}/${N(X)}`;
    this.def(k, ph === 'v' ? `v_{${rel}}` : `a^{r}_{${rel}}`, l.c);
    const pre: { k: string; v: V2 }[] = [];
    let s = tip[other];
    if (ph === 'a') { const c = this.q.cor.vec!; pre.push({ k: 'cor', v: c }); s = from ? add(s, c) : sub(s, c); }
    return { b, s, s0: tip[other], u: unit(b.u), k, rev: !from, pre, lab: `\\parallel ${b.slot}`, c: l.c, how: bi(`parallel to the slot $${b.slot}$`, `موازٍ لمجرى الانزلاق $${b.slot}$`) };
  }
  private vecEq(ph: 'v' | 'a', X: string, pl: ReturnType<Script['plan']>) {
    const A = ph, N = (n: string) => this.pn(n), abs = (n: string) => `\\vec{${A}}_{${N(n)}}`, b = pl.b;
    const pre = pl.pre.map(x => this.t(x.k, true) + ' + ').join('');
    if (b.t === 'guide') return `${this.t(pl.k, true)}\\;\\text{: ${b.word.en}}`;
    if (b.t === 'rel') return this.isFixed(b.base) ? `${abs(X)} = \\underbrace{${abs(b.base)}}_{0} + ${pre}${this.t(pl.k, true)}` : `${abs(X)} = ${abs(b.base)} + ${pre}${this.t(pl.k, true)}`;
    return b.t === 'slotFrom' ? `${abs(X)} = ${abs(b.base)} + ${pre}${this.t(pl.k, true)}` : `${abs(b.known)} = ${abs(X)} + ${pre}${this.t(pl.k, true)}`;
  }

  /** Locate point X of the polygon from two vector equations. */
  join(ph: 'v' | 'a', X: string, b1: Branch, b2: Branch) {
    const vel = ph === 'v', id = vel ? 'vel' : 'acc', phase: Phase = vel ? 'vel' : 'acc', N = this.pn(X), un = vel ? this.cfg.units.v : this.cfg.units.a;
    const A = this.plan(ph, X, b1), B = this.plan(ph, X, b2), word = vel ? bi('velocity', 'السرعة') : bi('acceleration', 'التسارع');
    const hit = meet(A.s, A.u, B.s, B.u);
    if (hit.sin < MIN_SIN) throw new ConfigError('toggle',
      bi(`This is a dead (toggle) position: the two directions that locate $${N}$ are parallel, so they never cross and the ${word.en} is not defined. Change the crank angle or one link length a little.`,
        `هذا وضع ميت (toggle): الاتجاهان اللذان يحددان $${N}$ متوازيان فلا يتقاطعان، و${word.ar} غير محددة. غيّر زاوية الكرنك أو طول إحدى الـ links قليلًا.`), this.cfg.params);
    const P = hit.pt;

    /* 1. equations and directions */
    if (vel) {
      this.step(phase, ['mech', ...(this.boards.vel ? ['vel'] : [])], bi(`Two equations for $${N}$`, `معادلتان للنقطة $${N}$`),
        bi(`Write the velocity of $${N}$ in two ways. In each one only the length is unknown, the direction is known.`, `اكتب سرعة $${N}$ بطريقتين. في كل طريقة الاتجاه معلوم والطول فقط مجهول.`),
        this.whyDirs(X, A, B));
      const keep = [A, B].map(z => 'v' + (z.b.t === 'slotTo' ? z.b.known : z.b.t === 'guide' ? '' : z.b.base)); this.clear('mech', e => (e.t === 'spin' && e.from !== 0) || ((e.t === 'mvec' || e.t === 'right') && !keep.includes(e.k ?? keep[0])));
      for (const z of [A, B]) { this.eq(this.vecEq(ph, X, z)); this.eq(`\\text{direction: } ${this.t(z.k)} ${z.b.t === 'guide' ? '\\;' : ''}${z.b.t === 'guide' ? `\\text{is ${z.b.word.en}}` : z.lab}`, undefined, 'find'); }
      for (const z of [A, B]) this.onMech(z.b.t === 'slotTo' ? z.b.known : X, z.u, z.k, { both: true, dash: true });
      for (const z of [A, B]) this.askDir(z, X);
    } else {
      const pres = [...A.pre, ...B.pre].filter(x => x.k !== 'cor');
      if (pres.length) {
        this.step(phase, ['mech', ...(this.boards.acc ? ['acc'] : ['vel'])], bi(`Normal components for $${N}$`, `المركبات العمودية للنقطة $${N}$`),
          bi(`Write $a_{${N}}$ in two ways and compute every normal part now.`, `اكتب $a_{${N}}$ بطريقتين واحسب كل مركبة عمودية الآن.`),
          bi('We already know every $\\omega$, so each $a^n = \\omega^2 r$ is fully known: along the link, toward the centre of rotation.', 'كل قيم $\\omega$ معلومة، لذلك $a^n = \\omega^2 r$ معلومة بالكامل: على امتداد الـ link ونحو مركز الدوران.'));
        this.clearMech();
        for (const z of [A, B]) {
          this.eq(this.vecEq(ph, X, z));
          if (z.b.t !== 'rel') continue;
          const w = this.om[z.b.link], r = this.L(z.b.base, X), k = z.pre[0].k, l = this.lk(z.b.link), c = this.pn(z.b.base);
          this.eq(`${this.t(k)} = ${this.tl(z.b.link)}^2\\, r_{${this.seg(z.b.base, X)}} = ${num(Math.abs(w))}^2 \\times ${num(r)}`, this.res(k));
          this.onMech(X, z.pre[0].v, k);
          if (z.pre[0].v[0] === 0 && z.pre[0].v[1] === 0) continue;
          this.ask({ id: k, k, prompt: bi(`Find $${this.raw(k)}$.`, `أوجد $${this.raw(k)}$.`), tex: this.raw(k), val: this.q[k].val, unit: un, ang: ang(z.pre[0].v), mist: [
            { val: Math.abs(w) * r, msg: bi(`That is $\\omega r$, a velocity. The normal acceleration uses $\\omega^2$.`, 'هذه $\\omega r$ وهي سرعة. التسارع العمودي يستخدم $\\omega^2$.') },
            ...(this.cfg.units.k !== 1 ? [{ val: w * w * r / this.cfg.units.k, msg: bi(`The length is still in ${this.cfg.units.given}.`, `الطول ما زال بوحدة ${this.cfg.units.given}.`) }] : [])],
            dirMist: this.dirMist(bi(`$a^n$ never points outward. It always points from $${N}$ toward the centre $${c}$.`, `$a^n$ لا تتجه للخارج أبدًا، بل دائمًا من $${N}$ نحو المركز $${c}$.`), bi('That is the tangential direction. The normal part lies along the link.', 'هذا اتجاه المركبة المماسية. المركبة العمودية تكون على امتداد الـ link.')),
            hint1: bi(`Use the angular velocity you found for link ${l.n}, and think about where the centre of rotation is.`, `استخدم السرعة الزاوية للـ link ${l.n}، وفكّر أين مركز الدوران.`), hint2: `a^n = \\omega^2 r` });
        }
      }
    }
    this.drawKnown(ph, Math.max(0, ...[...A.pre, ...B.pre].map(x => len(x.v))));
    const brd = this.board(id, vel ? bi('Velocity diagram', 'مخطط السرعة') : bi('Acceleration diagram', 'مخطط التسارع'));
    const sc = brd.scale!;

    /* 2. known starting pieces of the acceleration branches */
    const pre = [A, B].filter(z => z.pre.some(x => len(x.v) > 0));
    if (pre.length) {
      const nm = pre.flatMap(z => z.pre).filter(x => len(x.v) > 0);
      this.step(phase, ['mech', id], bi('Add the known parts', 'أضف الأجزاء المعلومة'),
        bi(`Draw ${nm.map(x => `$${this.raw(x.k)}$`).join(' and ')} on the diagram.`, `ارسم ${nm.map(x => `$${this.raw(x.k)}$`).join(' و ')} على المخطط.`),
        this.whyPre(pre, X));
      for (const z of pre) for (const x of z.pre) {
        const m = len(x.v); if (!m) continue;
        const a = z.rev ? z.s : z.s0, e = z.rev ? z.s0 : z.s;
        this.eq(`${this.t(x.k)}: \\; ${num(m)} ${timesK(sc.k)} = ${num(m * sc.k)}${uTex(sc.paper)}`);
        this.el(id, { t: 'vec', a, b: e, lab: this.raw(x.k), L: this.drawn(sc, m), c: this.col(x.k), k: x.k });
      }
    }

    /* 3. the two construction lines */
    this.step(phase, ['mech', id], bi('Draw the two unknown directions', 'ارسم الاتجاهين المجهولين'),
      bi(`Draw a light line ${A.how.en}, and another one ${B.how.en}.`, `ارسم خطًا خفيفًا ${A.how.ar}، وخطًا آخر ${B.how.ar}.`),
      bi(`$${N}$ must lie on both lines, because both equations describe the same point.`, `يجب أن تقع $${N}$ على الخطين معًا لأن المعادلتين تصفان النقطة نفسها.`));
    for (const z of [A, B]) {
      const last = z.pre.filter(x => len(x.v) > 0).pop(), from = z.b.t === 'guide' ? bi('the pole', '') : z.b.t === 'rel' && !last ? bi(this.isFixed(z.b.base) ? 'the pole' : this.pn(z.b.base), '') : null;
      const at = last ? (z.rev ? `\\text{start of } ${this.t(last.k)}` : `\\text{end of } ${this.t(last.k)}`) : from && from.en !== 'the pole' ? from.en : from ? '\\text{the pole}' : this.pn(z.b.t === 'slotTo' ? z.b.known : (z.b as { base: string }).base);
      this.eq(`${this.t(z.k)}: \\; {${z.b.t === 'guide' ? `\\text{${z.b.word.en}}` : z.lab}}, \\;\\text{from } {${at}}`, undefined, 'find');
      this.el(id, { t: 'line', p: z.s, u: z.u, c: z.c, lab: z.lab, k: z.k });
      if (last && z.pre.length === 1 && Math.abs(unit(last.v)[0] * z.u[0] + unit(last.v)[1] * z.u[1]) < 1e-9) { const P0 = (z.rev ? 1 : -1); this.el(id, { t: 'right', p: z.s, u: mul(last.v, P0), v: sub(P, z.s), c: z.c }); }
      if (!vel) { this.clear('mech', e => e.k === z.pre[0]?.k && e.k !== 'cor'); this.onMech(z.b.t === 'slotTo' ? z.b.known : X, z.u, z.k, { both: true, dash: true }); }
    }
    if (!vel) for (const z of [A, B]) this.askDir(z, X);

    /* 4. intersection, measuring */
    this.step(phase, ['mech', id], bi(`The crossing point is $${N}$`, `نقطة التقاطع هي $${N}$`),
      bi('Mark the crossing, put the arrowheads, measure the lengths and divide by the scale.', 'حدّد نقطة التقاطع، ضع رؤوس الأسهم، قِس الأطوال ثم اقسم على المقياس.'),
      bi('The arrowheads follow the equations: start at the known point and end at the crossing.', 'اتجاه الأسهم يتبع المعادلات: ابدأ من النقطة المعلومة وانتهِ عند التقاطع.'));
    (vel ? this.tipV : this.tipA)[X] = P;
    this.tipPoint(id, X, P, 'gnd');
    this.clear('mech', e => (e.k === A.k || e.k === B.k) && e.t === 'mvec');
    for (const z of [A, B]) {
      const a = z.rev ? P : z.s, e = z.rev ? z.s : P, v = sub(e, a), m = len(v);
      this.reg(z.k, 'vec', v, un);
      this.el(id, { t: 'vec', a, b: e, lab: this.raw(z.k), L: this.drawn(sc, m), c: z.c, k: z.k, dash: true, solidFrom: this.cur.i + 1 });
      this.eq(`${this.t(z.k)} = ${overK(`${num(m * sc.k)}${uTex(sc.paper)}`, sc.k)}`, this.res(z.k));
      this.onMech(z.b.t === 'slotTo' ? z.b.known : X, v, z.k, { dash: true });
      if (m > 0) this.ask({ id: z.k, k: z.k, prompt: bi(`The ruler reads ${num(m * sc.k)} ${sc.paper}. Find $${this.raw(z.k)}$.`, `قراءة المسطرة ${num(m * sc.k)} ${sc.paper}. أوجد $${this.raw(z.k)}$.`), tex: this.raw(z.k), val: m, unit: un, ang: ang(v),
        mist: sc.k === 1 ? [] : [{ val: m * sc.k, msg: bi('That is the length on paper. Divide it by the scale.', 'هذا هو الطول على الورق. اقسمه على المقياس.') }, { val: m * sc.k * sc.k, msg: bi('You multiplied by the scale. From paper to the real value, divide.', 'ضربت في المقياس. من الورق إلى القيمة الحقيقية نقسم.') }],
        dirMist: this.dirMist(bi('Opposite sense. The arrow starts at the known point and ends at the crossing.', 'عكس الاتجاه. السهم يبدأ من النقطة المعلومة وينتهي عند التقاطع.'), bi('That direction is not on the construction line you drew.', 'هذا الاتجاه ليس على خط الإنشاء الذي رسمته.')),
        hint1: bi('The scale was multiplied when you drew, so now go back.', 'ضربنا في المقياس عند الرسم، والآن نعود بالعكس.'), hint2: `${this.raw(z.k)} = ${overK('\\text{length}', sc.k)}` });
    }
    for (const z of [A, B]) if (vel && z.b.t === 'rel' && this.isFixed(z.b.base)) { this.eq(`v_{${N}} = ${this.t(z.k)} \\quad (v_{${this.pn(z.b.base)}} = 0)`); this.q[z.k].tex = `v_{${N}} = ${this.raw(z.k)}`; }
    const kx = (vel ? 'v' : 'a') + X;
    if (!this.q[kx]) {
      this.def(kx, `${ph}_{${N}}`, vel ? 'gnd' : (A.b.t === 'rel' && this.isFixed(A.b.base) ? A.c : B.c));
      this.reg(kx, 'vec', P, un);
      if (!vel) {
        this.eq(`${this.t(kx)} = ${overK(`${num(len(P) * sc.k)}${uTex(sc.paper)}`, sc.k)}`, this.res(kx));
        this.el(id, { t: 'vec', a: Z, b: P, lab: this.raw(kx), L: this.drawn(sc, len(P)), c: this.col(kx), k: kx, thin: true, dash: true });
      }
    }

    /* 5. rotation of the links */
    const rels = [A, B].filter(z => z.b.t === 'rel' && (vel ? this.om : this.al)[(z.b as { link: number }).link] === undefined);
    if (rels.length) {
      const g = vel ? '\\omega' : '\\alpha';
      this.step(phase, ['mech', id], bi(vel ? 'Angular velocities' : 'Angular accelerations', vel ? 'السرعات الزاوية' : 'التسارعات الزاوية'),
        bi(vel ? 'Divide each relative velocity by the length of its link, then find the sense of rotation.' : 'Divide each tangential part by the length of its link, then find the sense.', vel ? 'اقسم كل سرعة نسبية على طول الـ link ثم حدّد اتجاه الدوران.' : 'اقسم كل مركبة مماسية على طول الـ link ثم حدّد الاتجاه.'), null);
      const why: Bi[] = [];
      for (const z of rels) {
        const b = z.b as { base: string; link: number }, l = this.lk(b.link), r = sub(this.pt(X), this.pt(b.base)), v = this.q[z.k].vec!, R = len(r);
        const s = Math.sign(cross(r, v)) * len(v) / R, key = vel ? l.w : l.al, bn = this.pn(b.base);
        (vel ? this.om : this.al)[b.link] = s; this.tl(b.link); this.reg(key, 'spin', s, vel ? 'rad/s' : 'rad/s²');
        this.eq(`${this.t(key)} = \\dfrac{${this.t(z.k)}}{r_{${this.seg(b.base, X)}}} = \\dfrac{${num(len(v))}}{${num(R)}}`, this.res(key));
        this.onMechSpin(b.link, this.mid(b.link, b.base, X), s, vel ? 'w' : 'al');
        why.push(this.spinHow(b.base, X, Math.sign(s)));
        const un2 = vel ? 'rad/s' : 'rad/s²';
        if (s) this.ask({ id: key, k: key, prompt: bi(`Find $${vel ? l.wt : l.alt}$ of link $${l.name}$ and its direction.`, `أوجد $${vel ? l.wt : l.alt}$ للـ link $${l.name}$ واتجاهها.`), tex: vel ? l.wt : l.alt, val: Math.abs(s), unit: un2, spin: Math.sign(s),
          mist: [{ val: len(v) * R, msg: bi(`You multiplied by the length. $${g} = \\text{(vector)}/r$.`, `ضربت في الطول. $${g}$ تساوي المتجه مقسومًا على $r$.`) },
            ...(this.cfg.units.k !== 1 ? [{ val: len(v) / R * this.cfg.units.k, msg: bi(`The length must be in ${this.cfg.units.len}, not ${this.cfg.units.given}.`, `يجب أن يكون الطول بوحدة ${this.cfg.units.len} وليس ${this.cfg.units.given}.`) }] : [])],
          dirMist: [{ off: 180, msg: bi(`CW and CCW are swapped. Place the vector at $${N}$ and see which way it pushes the link around $${bn}$.`, `الاتجاهان CW و CCW معكوسان. ضع المتجه عند $${N}$ وانظر كيف يدفع الـ link حول $${bn}$.`) }],
          hint1: bi(`The size is the relative ${vel ? 'velocity' : 'tangential acceleration'} divided by the length of the link. For the sense, place the vector at $${N}$ and let it push the link around $${bn}$.`, `المقدار هو ${vel ? 'السرعة النسبية' : 'التسارع المماسي النسبي'} مقسومًا على طول الـ link. ولمعرفة الاتجاه: خذ المتجه من المضلع وضعه عند $${N}$ ودعه يدفع الـ link حول $${bn}$.`), hint2: `${g} = \\dfrac{${this.raw(z.k)}}{r_{${this.seg(b.base, X)}}}` });
      }
      this.cur.why = { en: [...new Set(why.map(w => w.en))].join(' '), ar: [...new Set(why.map(w => w.ar))].join(' ') };
    }
  }
  private whyDirs(X: string, A: { b: Branch }, B: { b: Branch }): Bi {
    const N = this.pn(X), en: string[] = [], ar: string[] = [];
    for (const b of [A.b, B.b]) {
      if (b.t === 'rel') { en.push(`$${this.seg(b.base, X)}$ is rigid, so $${N}$ can only circle around $${this.pn(b.base)}$: the vector is perpendicular to $${this.seg(b.base, X)}$.`); ar.push(`الـ link $${this.seg(b.base, X)}$ صلبة، لذلك $${N}$ تدور فقط حول $${this.pn(b.base)}$: المتجه عمودي على $${this.seg(b.base, X)}$.`); }
      else if (b.t === 'guide') { en.push(`The guide lets $${N}$ move only ${b.word.en}ly.`.replace('along the guidely', 'along the guide')); ar.push(`المجرى يسمح للنقطة $${N}$ بالحركة في اتجاه واحد فقط (${b.word.ar}).`); }
      else { en.push(`The slider can only slide along the slot, so the relative velocity is parallel to $${b.slot}$.`); ar.push(`المنزلق يتحرك على امتداد المجرى فقط، لذلك السرعة النسبية موازية لـ $${b.slot}$.`); }
    }
    return bi(en.join(' '), ar.join(' '));
  }
  private whyPre(pre: { b: Branch; rev: boolean; pre: { k: string }[] }[], X: string): Bi {
    const en: string[] = [], ar: string[] = [];
    for (const z of pre) for (const x of z.pre) {
      const k = `$${this.raw(x.k)}$`;
      if (z.rev) { en.push(`${k} ends at $${this.pn((z.b as { known: string }).known)}$, because the equation of $${this.pn((z.b as { known: string }).known)}$ adds it to $${this.pn(X)}$.`); ar.push(`${k} ينتهي عند $${this.pn((z.b as { known: string }).known)}$ لأن معادلتها تضيفه إلى $${this.pn(X)}$.`); continue; }
      const base = (z.b as { base: string }).base, fx = this.isFixed(base);
      en.push(`${k} is added to ${fx ? 'a fixed point, so it starts at the pole' : `$${this.pn(base)}$, so it starts at point $${this.pn(base)}$`}.`); ar.push(`${k} يُضاف إلى ${fx ? 'نقطة ثابتة، لذلك يبدأ من القطب' : `$${this.pn(base)}$، لذلك يبدأ من النقطة $${this.pn(base)}$`}.`);
    }
    return bi(en.join(' '), ar.join(' '));
  }
  private askDir(z: { b: Branch; k: string; how: Bi; lab: string }, X: string) {
    const b = z.b, sym = `$${this.raw(z.k)}$`;
    if (b.t === 'guide') return;
    const isRel = b.t === 'rel', ln = isRel ? this.seg(b.base, X) : b.slot;
    this.ask({ id: 'dir-' + z.k, k: z.k, prompt: bi(`Which direction must ${sym} have?`, `ما الاتجاه الذي يجب أن يكون عليه ${sym}؟`), choices: [
      { label: bi(`perpendicular to $${ln}$`, `عمودي على $${ln}$`), ok: isRel, msg: bi('The slider cannot cross the slot, it can only slide along it.', 'المنزلق لا يستطيع عبور المجرى، بل ينزلق على امتداده فقط.') },
      { label: bi(`parallel to $${ln}$`, `موازٍ لـ $${ln}$`), ok: !isRel, msg: bi('That would mean the link gets longer or shorter. A rigid link cannot.', 'هذا يعني أن الـ link تطول أو تقصر، والـ link الصلبة لا يمكنها ذلك.') },
      { label: bi('unknown, it must be measured', 'مجهول ويجب قياسه'), ok: false, msg: bi('The direction is known from the constraint. Only the length is unknown.', 'الاتجاه معلوم من القيد، والمجهول هو الطول فقط.') }],
      hint1: isRel ? bi('Ask: how can this point move if the other end of the link is held still?', 'اسأل: كيف تتحرك هذه النقطة لو ثبّتنا الطرف الآخر للوصلة؟') : bi('Ask: where does the slot allow the slider to go?', 'اسأل: إلى أين يسمح المجرى للمنزلق بالحركة؟'), hint2: `${this.raw(z.k)} ${z.lab}` });
  }

  /* ---------- image of a third point on a link ---------- */
  image(ph: 'v' | 'a', o: { x: string; a: string; b: string; link: number }) {
    const vel = ph === 'v', id = vel ? 'vel' : 'acc', tip = vel ? this.tipV : this.tipA, un = vel ? this.cfg.units.v : this.cfg.units.a;
    const A = this.pt(o.a), B = this.pt(o.b), X = this.pt(o.x), a = tip[o.a], b = tip[o.b], [na, nb, nx] = [o.a, o.b, o.x].map(n => this.pn(n));
    const AB = dist(A, B), AX = dist(A, X), BX = dist(B, X), ab = dist(a, b), side = cross(sub(B, A), sub(X, A)), straight = Math.abs(side) < 1e-9 * AB * AB;
    const sc = this.boards[id].scale!, f = ab / AB;
    let x: V2, wrong: V2 | null = null;
    if (ab === 0) x = a;
    else if (straight) x = add(a, mul(sub(b, a), Math.sign((X[0] - A[0]) * (B[0] - A[0]) + (X[1] - A[1]) * (B[1] - A[1])) * AX / AB));
    else {
      const what = { x: nx, a: na, b: nb, params: [] };
      x = circles(a, AX * f, b, BX * f, side > 0 ? 1 : -1, what); wrong = circles(a, AX * f, b, BX * f, side > 0 ? -1 : 1, what);
    }
    tip[o.x] = x;
    const k = ph + o.x, word = vel ? bi('Velocity', 'السرعة') : bi('Acceleration', 'التسارع');
    this.def(k, `${ph}_{${nx}}`, 'img'); this.reg(k, 'vec', x, un);
    this.step(vel ? 'vel' : 'acc', ['mech', id], bi(`${word.en} image: point $${nx}$`, `صورة ${word.ar}: النقطة $${nx}$`),
      straight ? bi(`Place $${nx}$ on the line $${na}${nb}$ of the diagram, at the same proportion as on the link.`, `ضع $${nx}$ على الخط $${na}${nb}$ في المخطط بنفس النسبة الموجودة على الـ link.`)
        : bi(`Build a small triangle $${na}${nb}${nx}$ on the line $${na}${nb}$ of the diagram, similar to the real plate.`, `ارسم مثلثًا صغيرًا $${na}${nb}${nx}$ على الخط $${na}${nb}$ في المخطط مشابهًا للـ link الحقيقية.`),
      straight ? bi('A rigid link appears in the diagram as a scaled copy of itself, so ratios stay the same.', 'الـ link الصلبة تظهر في المخطط كنسخة مصغرة منها، لذلك تبقى النسب نفسها.')
        : bi(`The image is a turned and scaled copy, never a mirrored one. Going $${na}\\to ${nb}\\to ${nx}$ must turn the same way as on the link.`, `الصورة نسخة مُدارة ومصغّرة وليست معكوسة أبدًا. المرور $${na}\\to ${nb}\\to ${nx}$ يجب أن يدور بنفس اتجاه الـ link.`));
    const im = (p: string, q: string) => `\\overline{${p}${q}}`;
    if (straight) this.eq(`\\dfrac{${im(na, nx)}}{${im(na, nb)}} = \\dfrac{r_{${na}${nx}}}{r_{${na}${nb}}} = \\dfrac{${num(AX)}}{${num(AB)}} = ${num(AX / AB)}`);
    else {
      this.eq(`${im(na, nx)} = ${im(na, nb)}\\,\\dfrac{r_{${na}${nx}}}{r_{${na}${nb}}} = ${num(ab * sc.k)} \\times \\dfrac{${num(AX)}}{${num(AB)}} = ${num(AX * f * sc.k)}${uTex(sc.paper)}`);
      this.eq(`${im(nb, nx)} = ${im(na, nb)}\\,\\dfrac{r_{${nb}${nx}}}{r_{${na}${nb}}} = ${num(ab * sc.k)} \\times \\dfrac{${num(BX)}}{${num(AB)}} = ${num(BX * f * sc.k)}${uTex(sc.paper)}`);
    }
    this.eq(`${this.t(k)} = ${overK(`${num(len(x) * sc.k)}${uTex(sc.paper)}`, sc.k)}`, this.res(k));
    if (wrong) { this.el(id, { t: 'tri', pts: [a, b, x], c: 'img' }); this.el(id, { t: 'tri', pts: [a, b, wrong], c: 'aux', wrong: true, until: this.cur.i + 1 }); }
    this.tipPoint(id, o.x, x, 'img');
    if (straight && dist(x, a) > ab) this.el(id, { t: 'seg', a: b, b: x, c: 'img', dash: true });
    this.el(id, { t: 'vec', a: Z, b: x, lab: this.raw(k), L: this.drawn(sc, len(x)), c: 'img', k, thin: straight && this.isFixed(o.a) });
    this.onMech(o.x, x, k);
    const mm = len(x);
    if (!straight) this.ask({ id: 'img-' + k, prompt: bi(`On the diagram, in which order must $${na}$, $${nb}$, $${nx}$ turn?`, `على المخطط، بأي اتجاه يجب أن تدور $${na}$ ثم $${nb}$ ثم $${nx}$؟`), choices: [
      { label: bi('the same way as on the real link', 'بنفس اتجاه الـ link الحقيقية'), ok: true },
      { label: bi('the opposite way (mirrored)', 'بالاتجاه المعاكس (صورة معكوسة)'), ok: false, msg: bi('That is the mirrored image. The link only turns and scales in the diagram, it never flips over.', 'هذه صورة معكوسة. الـ link في المخطط تدور وتصغر فقط ولا تنقلب.') }],
      hint1: bi('Trace the letters on the real plate first.', 'تتبّع الحروف على الـ link الحقيقية أولًا.'), hint2: `${na}\\to ${nb}\\to ${nx}` });
    if (mm > 0) this.ask({ id: k, k, prompt: bi(`From the pole to $${nx}$ the ruler reads ${num(mm * sc.k)} ${sc.paper}. Find $${this.raw(k)}$.`, `من القطب إلى $${nx}$ قراءة المسطرة ${num(mm * sc.k)} ${sc.paper}. أوجد $${this.raw(k)}$.`), tex: this.raw(k), val: mm, unit: un, ang: ang(x),
      mist: sc.k === 1 ? [] : [{ val: mm * sc.k, msg: bi('That is the length on paper. Divide it by the scale.', 'هذا هو الطول على الورق. اقسمه على المقياس.') }],
      dirMist: this.dirMist(bi('Opposite sense. Absolute vectors start at the pole.', 'عكس الاتجاه. المتجهات المطلقة تبدأ من القطب.'), bi(`Draw it from the pole to $${nx}$.`, `ارسمه من القطب إلى $${nx}$.`)),
      hint1: bi('An absolute vector always starts at the pole.', 'المتجه المطلق يبدأ دائمًا من القطب.'), hint2: `${this.raw(k)} = ${overK('\\text{length}', sc.k)}` });
  }

  /* ---------- Coriolis ---------- */
  /** the slider moves with v_rel relative to slotted link `link` */
  coriolis(o: { link: number; num: string; den: string }) {
    const l = this.lk(o.link), w = this.om[o.link], vr = this.q.vrel.vec!, c = mul(perp(vr), 2 * w), rel = `${this.pn(o.num)}/${this.pn(o.den)}`, un = this.cfg.units.a;
    this.def('cor', `a^{c}_{${rel}}`, l.c); this.reg('cor', 'vec', c, un);
    const has = len(c) > 0;
    if (has) this.boards.cor = { id: 'cor', kind: 'cor', title: bi('Coriolis direction', 'اتجاه Coriolis'), els: [] };
    this.step('cor', ['mech', has ? 'cor' : 'vel'], bi('Coriolis acceleration', 'تسارع Coriolis'),
      has ? bi(`Compute $2\\,\\omega\\, v$. For the direction, take $${this.raw('vrel')}$ and rotate it 90° the way link ${o.link} turns.`, `احسب $2\\,\\omega\\, v$. لمعرفة الاتجاه خذ $${this.raw('vrel')}$ وأدره 90° بنفس اتجاه دوران الـ link ${o.link}.`)
        : bi(`Check if the slotted link rotates. Here $${l.wt} = 0$ or nothing slides, so there is no Coriolis part.`, `تحقق هل الـ link ذات المجرى تدور. هنا $${l.wt} = 0$ أو لا يوجد انزلاق، لذلك لا يوجد جزء Coriolis.`),
      has ? bi('A point sliding on a link that is turning is also swept sideways. That sideways part is perpendicular to the slot.', 'النقطة التي تنزلق على link تدور تُدفع أيضًا إلى الجانب. هذا الجزء الجانبي عمودي على المجرى.')
        : bi('Coriolis needs both: sliding and rotation of the link that carries the slot.', 'تسارع Coriolis يحتاج الأمرين معًا: انزلاق ودوران الـ link التي تحمل المجرى.'));
    this.eq(`${this.t('cor')} = 2\\,${this.tl(o.link)}\\,${this.t('vrel')} = 2 \\times ${num(Math.abs(w))} \\times ${num(len(vr))}`, this.res('cor'));
    this.clearMech();
    this.onMech(o.num, vr, 'vrel'); if (has) this.onMech(o.num, c, 'cor');
    this.onMechSpin(o.link, this.cfg.fixed.find(f => l.name.includes(f)) ?? this.mid(o.link, o.num, o.den), w, 'w');
    const u = unit(vr);
    if (has) {
      this.el('cor', { t: 'line', p: Z, u, c: 'aux', lab: '\\text{slot}' });
      this.el('cor', { t: 'vec', a: Z, b: u, lab: this.raw('vrel'), c: this.col('vrel'), k: 'vrel' });
      this.el('cor', { t: 'vec', a: Z, b: unit(c), lab: this.raw('cor'), c: 'img', k: 'cor' });
      this.el('cor', { t: 'right', p: Z, u, v: c, c: 'aux' });
      this.el('cor', { t: 'spin', p: Z, s: Math.sign(w), lab: l.wt, c: l.c, r: 0.55, k: l.w });
      this.el('cor', { t: 'pt', p: rot(mul(u, -0.35), 0), c: 'aux', fit: true });
      this.ask({ id: 'cor', k: 'cor', prompt: bi('Find the Coriolis acceleration.', 'أوجد تسارع Coriolis.'), tex: this.raw('cor'), val: len(c), unit: un, ang: ang(c),
        mist: [{ val: len(c) / 2, msg: bi('You forgot the factor 2.', 'نسيت المعامل 2.') }, { val: 2 * w * w * len(vr), msg: bi('$\\omega$ is not squared here.', '$\\omega$ ليست مربعة هنا.') }],
        dirMist: this.dirMist(bi(`Coriolis is rotated the wrong way. Turn $${this.raw('vrel')}$ by 90° in the sense of $${l.wt}$.`, `أدرت Coriolis بالاتجاه الخطأ. أدر $${this.raw('vrel')}$ بمقدار 90° في اتجاه $${l.wt}$.`), bi('That is along the slot. Coriolis is always perpendicular to it.', 'هذا على امتداد المجرى. Coriolis دائمًا عمودي عليه.')),
        hint1: bi('Magnitude: two times omega times the sliding velocity. Direction: turn the sliding velocity the way the slotted link turns.', 'المقدار: ضعف omega في سرعة الانزلاق. الاتجاه: أدر سرعة الانزلاق باتجاه دوران الـ link ذات المجرى.'), hint2: 'a^c = 2\\,\\omega\\, v_{rel}' });
    } else this.ask({ id: 'cor', k: 'cor', prompt: bi('How large is the Coriolis acceleration here?', 'كم يساوي تسارع Coriolis هنا؟'), choices: [
      { label: bi('zero', 'صفر'), ok: true }, { label: bi(`$2\\,\\omega_2\\,v_{rel}$`, `$2\\,\\omega_2\\,v_{rel}$`), ok: false, msg: bi('Use the rotation of the link that carries the slot, not the crank.', 'استخدم دوران الـ link التي تحمل المجرى وليس الكرنك.') }],
      hint1: bi('Which link carries the slot, and does it rotate?', 'أي link تحمل المجرى، وهل تدور؟'), hint2: 'a^c = 2\\,\\omega\\, v_{rel}' });
  }

  /* ---------- acceleration of a crank pin ---------- */
  crankA(o: { link: number; o: string; x: string; al: number }) {
    const l = this.lk(o.link), O = this.pn(o.o), X = this.pn(o.x), rv = sub(this.pt(o.x), this.pt(o.o)), r = len(rv), w = this.om[o.link], u = this.cfg.units;
    this.al[o.link] = o.al; this.tl(o.link); this.reg(l.al, 'spin', o.al, 'rad/s²');
    const an = mul(rv, -w * w), at = mul(perp(rv), o.al), a = add(an, at), kn = `an${o.x}${o.o}`, kt = `at${o.x}${o.o}`, ka = 'a' + o.x;
    this.def(kn, `a^{n}_{${X}/${O}}`, l.c); this.def(kt, `a^{t}_{${X}/${O}}`, l.c); this.def(ka, `a_{${X}}`, l.c);
    this.reg(kn, 'vec', an, u.a); this.reg(kt, 'vec', at, u.a); this.reg(ka, 'vec', a, u.a); this.tipA[o.x] = a;
    this.step('acc', ['mech', ...(this.boards.vel ? ['vel'] : [])], bi(`Acceleration of $${X}$`, `تسارع النقطة $${X}$`),
      bi(`Split $a_{${X}}$ into a normal part and a tangential part.`, `قسّم $a_{${X}}$ إلى مركبة عمودية ومركبة مماسية.`),
      bi(`The normal part always points from $${X}$ to the centre $${O}$. The tangential part is perpendicular to $${O}${X}$ and follows $${l.alt}$${o.al ? '' : ', which is zero here because the speed is constant'}.`,
        `المركبة العمودية تتجه دائمًا من $${X}$ إلى المركز $${O}$. المركبة المماسية عمودية على $${O}${X}$ وتتبع اتجاه $${l.alt}$${o.al ? '' : '، وهي صفر هنا لأن السرعة ثابتة'}.`));
    this.clearMech();
    this.eq(`${this.t(ka, true)} = ${this.t(kn, true)} + ${this.t(kt, true)}`);
    this.eq(`${this.t(kn)} = ${this.t(l.w)}^2\\, r_{${O}${X}} = ${num(Math.abs(w))}^2 \\times ${num(r)}`, this.res(kn));
    this.eq(`${this.t(kt)} = ${this.t(l.al)}\\, r_{${O}${X}} = ${num(Math.abs(o.al))} \\times ${num(r)}`, this.res(kt));
    this.eq(`${this.t(ka)} = \\sqrt{(${num(len(an))})^2 + (${num(len(at))})^2}`, this.res(ka));
    this.onMech(o.x, an, kn); this.onMech(o.x, at, kt); this.onMechSpin(o.link, o.o, o.al, 'al');
    this.ask({ id: kn, k: kn, prompt: bi(`Find the normal acceleration of $${X}$.`, `أوجد التسارع العمودي للنقطة $${X}$.`), tex: this.raw(kn), val: len(an), unit: u.a, ang: ang(an),
      mist: [{ val: Math.abs(w) * r, msg: bi('That is $\\omega r$, the velocity. Square $\\omega$.', 'هذه $\\omega r$ وهي السرعة. ربّع $\\omega$.') },
        ...(u.k !== 1 ? [{ val: w * w * r / u.k, msg: bi(`The length is still in ${u.given}.`, `الطول ما زال بوحدة ${u.given}.`) }] : []),
        ...(o.al ? [{ val: len(at), msg: bi('That is the tangential part $\\alpha r$.', 'هذه المركبة المماسية $\\alpha r$.') }] : [])],
      dirMist: this.dirMist(bi(`$a^n$ never points outward. It points from $${X}$ toward the centre $${O}$.`, `$a^n$ لا تتجه للخارج أبدًا، بل من $${X}$ نحو المركز $${O}$.`), bi('That is the tangential direction.', 'هذا هو الاتجاه المماسي.')),
      hint1: bi('A point on a circle is always pulled toward the centre.', 'النقطة على دائرة تُسحب دائمًا نحو المركز.'), hint2: `a^n = \\omega^2 r` });
    if (o.al) this.ask({ id: kt, k: kt, prompt: bi(`Find the tangential acceleration of $${X}$.`, `أوجد التسارع المماسي للنقطة $${X}$.`), tex: this.raw(kt), val: len(at), unit: u.a, ang: ang(at),
      mist: [{ val: len(an), msg: bi('That is the normal part $\\omega^2 r$.', 'هذه المركبة العمودية $\\omega^2 r$.') }, ...(u.k !== 1 ? [{ val: len(at) / u.k, msg: bi(`The length is still in ${u.given}.`, `الطول ما زال بوحدة ${u.given}.`) }] : [])],
      dirMist: this.dirMist(bi(`Opposite sense. Follow $${l.alt}$, not $${l.wt}$.`, `عكس الاتجاه. اتبع $${l.alt}$ وليس $${l.wt}$.`), bi('That is along the link. The tangential part is perpendicular to it.', 'هذا على امتداد الـ link. المركبة المماسية عمودية عليها.')),
      hint1: bi('The tangential part changes the speed, so it follows the angular acceleration.', 'المركبة المماسية تغيّر مقدار السرعة، لذلك تتبع التسارع الزاوي.'), hint2: `a^t = \\alpha\\, r` });
    this.pend.a.push({ k: kn, from: Z, to: an }, { k: kt, from: an, to: a, tip: o.x, res: o.al ? ka : undefined });
  }
  /** given slider acceleration, used when the input is a slider */
  sliderInA() {
    const s = this.sliderA!, X = this.pn(s.x), k = 'a' + s.x, v = this.q['v' + s.x].vec!, u = this.cfg.units;
    this.def(k, `a_{${X}}`, 'gnd'); this.reg(k, 'vec', s.a, u.a); this.tipA[s.x] = s.a;
    const slow = s.a[0] * v[0] + s.a[1] * v[1] < 0;
    this.step('acc', ['mech', 'vel'], bi(`Acceleration of slider $${X}$`, `تسارع المنزلق $${X}$`),
      bi('The slider acceleration is given. Only its direction needs care.', 'تسارع المنزلق معطى، لكن انتبه لاتجاهه.'),
      slow ? bi('The slider is slowing down, so its acceleration is opposite to its velocity.', 'المنزلق يتباطأ، لذلك تسارعه عكس اتجاه سرعته.') : bi('The slider is speeding up, so its acceleration has the same direction as its velocity.', 'المنزلق يتسارع، لذلك تسارعه بنفس اتجاه سرعته.'));
    this.clearMech(); this.eq(`${this.t(k)}\\;\\text{(given)}`, this.res(k)); this.onMech(s.x, s.a, k);
    if (len(s.a)) this.ask({ id: k, k, prompt: bi('Which way does the slider acceleration point?', 'إلى أين يتجه تسارع المنزلق؟'), ang: ang(s.a),
      dirMist: this.dirMist(bi('Compare it with the velocity: is the slider speeding up or slowing down?', 'قارنه بالسرعة: هل المنزلق يتسارع أم يتباطأ؟'), bi('The slider can only accelerate along its guide.', 'المنزلق لا يتسارع إلا على امتداد مجراه.')),
      hint1: bi('Slowing down means the acceleration works against the motion.', 'التباطؤ يعني أن التسارع يعمل عكس الحركة.'), hint2: `a_{${X}}\\;\\text{opposes}\\;v_{${X}}\\;\\text{if slowing}` });
    this.pend.a.push({ k, from: Z, to: s.a, tip: s.x });
  }
}
