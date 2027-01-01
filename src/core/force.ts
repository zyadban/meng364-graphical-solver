// Graphical force analysis: free bodies, lines of action, force polygons closed by intersection, moment arms.
import { V2, add, sub, mul, neg, cross, dot, perp, unit, len, ang, meet, dist, lerp } from './vec';
import { Bi, bi, ConfigError } from './geom';
import { num, uTex, spinWord, overK, timesK } from './fmt';
import { Script, MIN_SIN } from './script';
import type { Col, FigEl, Scale } from './types';

export interface Load { k: string; at: V2; M?: number }
export interface Dir { u: V2; lab: string; word: Bi }
const Z: V2 = [0, 0];
const near = (a: V2, b: V2) => dist(a, b) < 1e-9 * (1 + len(a));

export class ForceScript extends Script {
  private fsc: Scale | null = null;
  private pairs: { link: number; i: number; j: number; sfx: string }[] = [];
  /** a body is a link, or a single joint treated as a free body */
  ln(link: number): Bi { const j = this.cfg.links[link]?.joint; return j ? bi(`joint $${j}$`, `المفصل $${j}$`) : bi(`link ${link}`, `الـ link ${link}`); }
  F(k: string): V2 { const q = this.q[k + this.sfx]; if (!q?.vec) throw new Error('no force ' + k); return q.vec; }
  f(k: string) { return k + this.sfx; }

  /** define F_ij (force of link i on link j) and its reaction F_ji */
  setF(i: number, j: number, v: V2) {
    for (const [a, b, w] of [[i, j, v], [j, i, neg(v)]] as [number, number, V2][]) {
      if (b === 1) continue;
      const k = this.f(`F${a}${b}`); this.symF(a, b); this.reg(k, 'vec', w, this.cfg.units.F);
    }
  }
  symF(i: number, j: number) { const k = this.f(`F${i}${j}`); this.def(k, `F_{${i}${j}}${this.sfxTex}`, i === 1 ? 'gnd' : this.lk(i).c); return k; }
  load(k: string, tex: string, v: V2, c: Col = 'load') { this.def(this.f(k), tex, c); this.reg(this.f(k), 'vec', v, this.cfg.units.F); return this.f(k); }

  /** start one superposition case: only one load acts */
  useCase(sfx: string, tex: string, name: string) { this.sfx = sfx ? '_' + sfx : ''; this.sfxTex = tex ? `^{\\,${tex}}` : ''; this.caseName = name; this.fsc = null; }

  /* ---------- free-body boards ---------- */
  fbd(link: number): string {
    const id = `fbd${link}${this.sfx}`;
    if (!this.boards[id]) {
      const jt = this.cfg.links[link]?.joint, nm = this.ln(link);
      if (jt) { this.boards[id] = { id, kind: 'fbd', link, title: bi(`Free body of ${nm.en}`, `الجسم الحر: ${nm.ar}`), els: [], figure: [{ t: 'joint', p: this.pt(jt), lab: jt }] }; return id; }
      const fig = this.cfg.figure, own = fig.filter(e => (e.t === 'link' || e.t === 'slider' || e.t === 'block') && e.n === link) as FigEl[];
      const pts = own.flatMap(e => e.t === 'link' ? e.pts : 'p' in e ? [e.p] : []);
      const onLink = (p: V2) => pts.some(q => near(p, q)) || own.some(e => e.t === 'link' && e.pts.length === 2 && Math.abs(cross(sub(e.pts[1], e.pts[0]), sub(p, e.pts[0]))) < 1e-6 * dist(e.pts[0], e.pts[1]) ** 2 && dot(sub(p, e.pts[0]), sub(p, e.pts[1])) < 0);
      const joints = fig.filter(e => e.t === 'joint' && onLink(e.p));
      this.boards[id] = { id, kind: 'fbd', link, title: bi(`Free body of ${nm.en}`, `الجسم الحر: ${nm.ar}`), els: [], figure: [...own, ...joints], cols: this.cols };
    }
    return id;
  }
  private centre(link: number): V2 { const b = this.boards[this.fbd(link)], p = b.figure!.flatMap(e => e.t === 'link' ? e.pts : 'p' in e ? [e.p] : []); return p.length ? mul(p.reduce(add, Z), 1 / p.length) : Z; }
  drawF(link: number, k: string, at: V2, o: { dash?: boolean; both?: boolean; u?: V2; m?: number } = {}) {
    const v = o.u ?? this.q[k].vec!; if (len(v) < 1e-12) return;
    const c = this.centre(link), u = unit(v); this.clear(this.fbd(link), e => e.t === 'mvec' && e.k === k);
    this.el(this.fbd(link), { t: 'mvec', p: at, u, m: o.m ?? 1, lab: this.raw(k), c: this.col(k), k, dash: o.dash, both: o.both, head: !o.both && dot(sub(c, at), u) > 1e-9 * len(sub(c, at)) });
  }
  private lineF(link: number, p: V2, u: V2, c: Col, lab?: string) { this.el(this.fbd(link), { t: 'line', p, u: unit(u), c, lab }); }

  /** a link with two pins and nothing else on it */
  twoForce(o: { link: number; a: string; b: string; i: number; j: number }) {
    const [a, b] = [this.pn(o.a), this.pn(o.b)], A = this.pt(o.a), B = this.pt(o.b), id = this.fbd(o.link), u = unit(sub(B, A));
    this.symF(o.i, o.link); this.symF(o.j, o.link); this.pairs.push({ link: o.link, i: o.i, j: o.j, sfx: this.sfx });
    this.step('static', ['mech', id], bi(`Link ${o.link} is a two-force member`, `الـ link ${o.link} عنصر ذو قوتين`),
      bi(`Separate link ${o.link}. Draw one line through its two pins $${a}$ and $${b}$.`, `افصل الـ link ${o.link}. ارسم خطًا واحدًا يمر بالمفصلين $${a}$ و $${b}$.`),
      bi('Only two forces act on it. They balance only if they are equal, opposite and on the same line.', 'تؤثر عليها قوتان فقط، ولا تتزنان إلا إذا كانتا متساويتين ومتعاكستين وعلى خط واحد.'));
    this.eq(`${this.t(this.f(`F${o.i}${o.link}`), true)} = -${this.t(this.f(`F${o.j}${o.link}`), true)}`);
    this.eq(`\\text{both forces lie on line } ${a}${b}`, undefined, 'find');
    this.lineF(o.link, A, u, 'aux', `${a}${b}`);
    for (const [k, p] of [[this.f(`F${o.i}${o.link}`), A], [this.f(`F${o.j}${o.link}`), B]] as [string, V2][]) this.el(id, { t: 'mvec', p, u, m: 1, lab: this.raw(k), c: this.col(k), k, both: true, dash: true });
    this.ask({ id: `two${o.link}${this.sfx}`, prompt: bi(`Along which line do the forces on link ${o.link} act?`, `على أي خط تؤثر القوى على الـ link ${o.link}؟`), choices: [
      { label: bi(`along $${a}${b}$`, `على امتداد $${a}${b}$`), ok: true },
      { label: bi(`perpendicular to $${a}${b}$`, `عمودي على $${a}${b}$`), ok: false, msg: bi('Two equal and opposite forces that are not on one line make a couple, and the link would spin.', 'قوتان متساويتان ومتعاكستان ليستا على خط واحد تكوّنان عزمًا فتدور الـ link.') },
      { label: bi('it cannot be known yet', 'لا يمكن معرفته الآن'), ok: false, msg: bi('The line is known from the two pins. The size and sense come later.', 'الخط معلوم من المفصلين، أما المقدار والاتجاه فلاحقًا.') }],
      hint1: bi('Count the forces on this link. Is there any load or torque on it?', 'عدّ القوى على هذه الـ link. هل عليها حمل أو عزم؟'), hint2: `F_1 = -F_2,\\; \\text{collinear}` });
  }

  /* ---------- closing a polygon ---------- */
  private close(link: number, known: string[], f1: { k: string; d: Dir }, f2: { k: string; d: Dir }, title?: Bi) {
    const id = `F${link}${this.sfx}`, fb = this.fbd(link), vs = known.map(k => this.q[k].vec!), tot = vs.reduce(add, Z), un = this.cfg.units.F;
    const mag = Math.max(...vs.map(len));
    if (!(mag > 0)) throw new ConfigError('zero', bi('The load on this link is zero, so there is no force polygon to draw. Enter a load that is not zero.', 'الحمل على هذه الـ link صفر فلا يوجد مضلع قوى لرسمه. أدخل حملًا لا يساوي صفرًا.'), this.cfg.params);
    const u1 = unit(f1.d.u), u2 = unit(f2.d.u), hit = meet(tot, u1, Z, u2);
    if (hit.sin < MIN_SIN) throw new ConfigError('toggle', bi(`The two unknown forces on ${this.ln(link).en} are almost parallel, so the polygon cannot close (dead position). Change an angle or a length a little.`, `القوتان المجهولتان على ${this.ln(link).ar} شبه متوازيتين فلا يُغلق المضلع (وضع ميت). غيّر زاوية أو طولًا قليلًا.`), this.cfg.params);
    const X = hit.pt, F1 = sub(X, tot), F2 = neg(X);
    const ref = this.cfg.scale.F, sc = this.fsc && mag * this.fsc.k > (ref?.L0 ?? 300) / 5 && mag * this.fsc.k < (ref?.L0 ?? 300) * 3 ? this.fsc : this.pickScale(ref, mag, un);
    this.fsc = sc;
    this.boards[id] = { id, kind: 'force', link, title: title ?? bi(`Force polygon of ${this.ln(link).en}`, `مضلع القوى: ${this.ln(link).ar}`), els: [], scale: sc };
    const ks = known.map(k => `$${this.raw(k)}$`).join(', ');
    this.step('force', ['mech', fb, id], bi(`Start the force polygon of ${this.ln(link).en}`, `ابدأ مضلع القوى: ${this.ln(link).ar}`),
      bi(`Draw ${ks} to scale. From its end draw a line ${f1.d.word.en}. Through its start draw a line ${f2.d.word.en}.`, `ارسم ${ks} بالمقياس. من نهايته ارسم خطًا ${f1.d.word.ar}. ومن بدايته ارسم خطًا ${f2.d.word.ar}.`),
      bi('Equilibrium means the forces added head to tail return to the start: the polygon must close.', 'الاتزان يعني أن القوى عند رسمها رأسًا لذيل تعود إلى نقطة البداية، أي أن المضلع يُغلق.'));
    this.eq(`${known.map(k => this.t(k, true)).join(' + ')} + ${this.t(f1.k, true)} + ${this.t(f2.k, true)} = 0`);
    this.eq(this.scaleTex(sc), undefined, 'scale');
    let p = Z;
    known.forEach((k, i) => { const e = add(p, vs[i]); if (len(vs[i]) > 0) { this.el(id, { t: 'vec', a: p, b: e, lab: this.raw(k), L: this.drawn(sc, len(vs[i])), c: this.col(k), k }); this.eq(`${this.t(k)}: \\; ${num(len(vs[i]))} ${timesK(sc.k)} = ${num(len(vs[i]) * sc.k)}${uTex(sc.paper)}`); } p = e; });
    this.el(id, { t: 'line', p: tot, u: u1, c: this.col(f1.k), lab: f1.d.lab, k: f1.k });
    this.el(id, { t: 'line', p: Z, u: u2, c: this.col(f2.k), lab: f2.d.lab, k: f2.k });
    this.step('force', ['mech', fb, id], bi(`Close the polygon and measure`, 'أغلق المضلع وقِس'),
      bi('Put the arrowheads so that all arrows follow each other around the polygon. Measure and divide by the scale.', 'ضع رؤوس الأسهم بحيث يتبع كل سهم الآخر حول المضلع. قِس الأطوال ثم اقسم على المقياس.'),
      bi('The known force fixes the direction of travel. The other two must continue it.', 'القوة المعلومة تحدد اتجاه السير حول المضلع، والقوتان الأخريان تكملانه.'));
    this.clear(fb, e => e.t === 'mvec' && (e.k === f1.k || e.k === f2.k));
    for (const [k, a, v] of [[f1.k, tot, F1], [f2.k, X, F2]] as [string, V2, V2][]) {
      const m = len(v);
      this.reg(k, 'vec', v, un);
      const mm = /^F(\d)(\d)/.exec(k); if (mm) this.setF(+mm[1], +mm[2], v);
      this.el(id, { t: 'vec', a, b: add(a, v), lab: this.raw(k), L: this.drawn(sc, m), c: this.col(k), k, dash: true, solidFrom: this.cur.i + 1 });
      this.eq(`${this.t(k)} = ${overK(`${num(m * sc.k)}${uTex(sc.paper)}`, sc.k)}`, this.res(k));
      if (m > 1e-9 * mag) this.ask({ id: k, k, prompt: bi(`The ruler reads ${num(m * sc.k)} ${sc.paper}. Find $${this.raw(k)}$.`, `قراءة المسطرة ${num(m * sc.k)} ${sc.paper}. أوجد $${this.raw(k)}$.`), tex: this.raw(k), val: m, unit: un, ang: ang(v),
        mist: sc.k === 1 ? [] : [{ val: m * sc.k, msg: bi('That is the length on paper. Divide it by the scale.', 'هذا هو الطول على الورق. اقسمه على المقياس.') }],
        dirMist: this.dirMist(bi('Opposite sense. With that arrow the polygon does not close: two arrowheads would meet.', 'عكس الاتجاه. بهذا السهم لا يُغلق المضلع لأن رأسي سهمين سيلتقيان.'), bi('That direction is not along the line of action you drew.', 'هذا الاتجاه ليس على خط العمل الذي رسمته.')),
        hint1: bi('Follow the arrows around the polygon, starting with the known force.', 'اتبع الأسهم حول المضلع بدءًا من القوة المعلومة.'), hint2: `${this.raw(k)} = ${overK('\\text{length}', sc.k)}` });
    }
    return { F1, F2 };
  }

  /** a body whose forces all pass through one pin (slider or joint) */
  concurrent(o: { link: number; at: string; known: { k: string; at?: V2 }[]; f1: { k: string; d: Dir }; f2: { k: string; d: Dir; at?: V2 }; title: Bi; act: Bi; why: Bi; poly?: Bi }) {
    const P = this.pt(o.at), fb = this.fbd(o.link);
    this.step('static', ['mech', fb], o.title, o.act, o.why);
    for (const k of o.known) { this.drawF(o.link, k.k, k.at ?? P); this.eq(`${this.t(k.k)}\\;\\text{(known)}`, this.res(k.k)); }
    for (const f of [o.f1, o.f2]) {
      const at = (f as { at?: V2 }).at ?? P;
      this.lineF(o.link, at, f.d.u, this.col(f.k)); this.drawF(o.link, f.k, at, { u: f.d.u, both: true, dash: true });
      this.eq(`\\text{line of action: } ${this.t(f.k)}\\; ${f.d.lab}`, undefined, 'find');
    }
    const r = this.close(o.link, o.known.map(k => k.k), o.f1, o.f2, o.poly);
    this.drawF(o.link, o.f1.k, P); this.drawF(o.link, o.f2.k, o.f2.at ?? P);
    return r;
  }

  /** three-force member: known load, one force with a known line, one pin reaction */
  three(o: { link: number; load: Load; f1: { k: string; at: string; d: Dir }; f2: { k: string; at: string } }) {
    const fb = this.fbd(o.link), F = this.q[o.load.k]?.vec ?? Z, P1 = this.pt(o.f1.at), P2 = this.pt(o.f2.at), u1 = unit(o.f1.d.u), M = o.load.M ?? 0;
    const size = Math.max(dist(P1, P2), 1e-12), n1 = this.pn(o.f1.at), n2 = this.pn(o.f2.at), un = this.cfg.units.F;
    const arm1 = cross(sub(P1, P2), u1);
    if (Math.abs(arm1) < MIN_SIN * size) throw new ConfigError('toggle', bi(`The line of $${this.raw(o.f1.k)}$ passes through $${n2}$, so link ${o.link} cannot be balanced (dead position). Change an angle or a length a little.`, `خط عمل $${this.raw(o.f1.k)}$ يمر بالنقطة $${n2}$ فلا يمكن اتزان الـ link ${o.link} (وضع ميت). غيّر زاوية أو طولًا قليلًا.`), this.cfg.params);
    const h = len(F) > 0 ? meet(o.load.at, F, P1, u1) : { pt: Z, sin: 0 };
    if (len(F) > 0 && M === 0 && h.sin > MIN_SIN) {
      const K = h.pt, line = sub(K, P2), ln = `${n2}K`;
      this.step('static', ['mech', fb], bi(`Link ${o.link} is a three-force member`, `الـ link ${o.link} عنصر ذو ثلاث قوى`),
        bi(`Extend the line of $${this.raw(o.load.k)}$ and the line of $${this.raw(o.f1.k)}$ until they meet at $K$. Then join $K$ to $${n2}$.`, `مدّ خط عمل $${this.raw(o.load.k)}$ وخط عمل $${this.raw(o.f1.k)}$ حتى يلتقيا عند $K$. ثم صِل $K$ بالنقطة $${n2}$.`),
        bi(`Three forces balance only if their lines meet at one point. Otherwise they would turn the link. So $${this.raw(o.f2.k)}$ must also pass through $K$.`, `ثلاث قوى لا تتزن إلا إذا التقت خطوط عملها في نقطة واحدة، وإلا دارت الـ link. لذلك يجب أن تمر $${this.raw(o.f2.k)}$ أيضًا بالنقطة $K$.`));
      this.eq(`\\textstyle\\sum M_K = 0 \\;\\Rightarrow\\; ${this.t(o.f2.k)} \\text{ passes through } K`);
      this.eq(`${this.t(o.load.k)}\\;\\text{(known)}`, this.res(o.load.k));
      this.eq(`\\text{line of action: } ${this.t(o.f1.k)} \\; ${o.f1.d.lab}`, undefined, 'find'); this.eq(`\\text{line of action: } ${this.t(o.f2.k)} \\; \\parallel ${ln}`, undefined, 'find');
      this.drawF(o.link, o.load.k, o.load.at);
      const far = dist(K, P1) > 4 * size && dist(K, P2) > 4 * size;
      this.lineF(o.link, o.load.at, F, this.col(o.load.k)); this.lineF(o.link, P1, u1, this.col(o.f1.k)); this.lineF(o.link, P2, line, this.col(o.f2.k));
      this.el(fb, { t: 'pt', p: K, lab: 'K', c: 'img', fit: !far });
      this.drawF(o.link, o.f1.k, P1, { u: u1, both: true, dash: true }); this.drawF(o.link, o.f2.k, P2, { u: line, both: true, dash: true });
      this.ask({ id: `three${o.link}${this.sfx}`, prompt: bi(`How do you find the direction of $${this.raw(o.f2.k)}$?`, `كيف تجد اتجاه $${this.raw(o.f2.k)}$؟`), choices: [
        { label: bi(`join $${n2}$ to the point where the other two lines meet`, `نصل $${n2}$ بنقطة التقاء الخطين الآخرين`), ok: true },
        { label: bi(`it is along the link $${n2}${n1}$`, `على امتداد الـ link $${n2}${n1}$`), ok: false, msg: bi('That is true only for a two-force member. This link also carries a third force.', 'هذا صحيح فقط للعنصر ذي القوتين. هذه الـ link عليها قوة ثالثة.') },
        { label: bi(`it is parallel to $${this.raw(o.load.k)}$`, `موازٍ لـ $${this.raw(o.load.k)}$`), ok: false, msg: bi('Then the three lines would not meet at one point and the link would rotate.', 'عندها لن تلتقي الخطوط الثلاثة في نقطة واحدة وستدور الـ link.') }],
        hint1: bi('Take moments about the point where two of the lines meet.', 'خذ العزوم حول نقطة التقاء خطين من الثلاثة.'), hint2: '\\textstyle\\sum M_K = 0' });
      const r = this.close(o.link, [o.load.k], o.f1, { k: o.f2.k, d: { u: line, lab: `\\parallel ${ln}`, word: bi(`parallel to $${ln}$`, `موازٍ لـ $${ln}$`) } });
      this.drawF(o.link, o.f1.k, P1); this.drawF(o.link, o.f2.k, P2);
      return r;
    }
    /* parallel lines of action, or a pure couple: one moment equation replaces the concurrency point */
    const MF = cross(sub(o.load.at, P2), F) + M, s = -MF / arm1, F1 = mul(u1, s), F2 = neg(add(F, F1)), couple = len(F) === 0;
    this.step('force', ['mech', fb], couple ? bi(`Link ${o.link} carries a pure couple`, `الـ link ${o.link} عليها عزم فقط`) : bi(`Link ${o.link}: parallel forces`, `الـ link ${o.link}: قوى متوازية`),
      couple ? bi(`Balance the couple with two equal and opposite forces at $${n1}$ and $${n2}$.`, `وازن العزم بقوتين متساويتين ومتعاكستين عند $${n1}$ و $${n2}$.`) : bi(`The lines never meet, so take moments about $${n2}$ instead.`, `الخطوط لا تلتقي، لذلك خذ العزوم حول $${n2}$.`),
      couple ? bi('Only a couple can balance a couple.', 'لا يوازن العزم إلا عزم آخر.') : bi('The meeting point has gone to infinity. The moment equation gives the same answer.', 'نقطة الالتقاء صارت في اللانهاية. معادلة العزوم تعطي الجواب نفسه.'));
    const u = this.cfg.units, arm = Math.abs(arm1);
    this.eq(`\\textstyle\\sum M_{${n2}} = 0`);
    this.reg(o.f1.k, 'vec', F1, un); this.reg(o.f2.k, 'vec', F2, un);
    for (const k of [o.f1.k, o.f2.k]) { const mm = /^F(\d)(\d)/.exec(k); if (mm) this.setF(+mm[1], +mm[2], this.q[k].vec!); }
    this.eq(`${this.t(o.f1.k)} = \\dfrac{${num(Math.abs(MF))}}{${num(arm)}${uTex(u.len)}}`, this.res(o.f1.k));
    this.eq(`${this.t(o.f2.k, true)} = -(${couple ? '' : this.t(o.load.k, true) + ' + '}${this.t(o.f1.k, true)})`, this.res(o.f2.k));
    if (!couple) this.drawF(o.link, o.load.k, o.load.at);
    else this.el(fb, { t: 'spin', p: o.load.at, s: Math.sign(M), lab: 'M_i', c: 'load' });
    this.lineF(o.link, P1, u1, this.col(o.f1.k)); this.drawF(o.link, o.f1.k, P1); this.drawF(o.link, o.f2.k, P2);
    return { F1, F2 };
  }

  /** lines of action that are known before any size is known: they fix the line of the third force */
  meetLines(o: { link: number; l1: { k: string; at: string; d: Dir }; l2: { k: string; at: string; d: Dir }; f: { k: string; at: string } }): Dir {
    const fb = this.fbd(o.link), P1 = this.pt(o.l1.at), P2 = this.pt(o.l2.at), P = this.pt(o.f.at), n = this.pn(o.f.at), h = meet(P1, o.l1.d.u, P2, o.l2.d.u), par = h.sin < 1e-9;
    const [a, b, c] = [o.l1.k, o.l2.k, o.f.k].map(k => `$${this.raw(k)}$`);
    this.step('static', ['mech', fb], bi(`Line of ${c} on link ${o.link}`, `خط عمل ${c} على الـ link ${o.link}`),
      par ? bi(`The lines of ${a} and ${b} are parallel, so ${c} is parallel to them too.`, `خطا ${a} و ${b} متوازيان، إذن ${c} موازية لهما أيضًا.`) : bi(`Extend the lines of ${a} and ${b} until they meet at $K$. Join $K$ to $${n}$.`, `مدّ خطي ${a} و ${b} حتى يلتقيا عند $K$. ثم صِل $K$ بالنقطة $${n}$.`),
      bi(`Link ${o.link} is a three-force member. Its three lines of action meet at one point, even before we know any size.`, `الـ link ${o.link} عنصر ذو ثلاث قوى. خطوط عملها الثلاثة تلتقي في نقطة واحدة حتى قبل معرفة أي مقدار.`));
    const u = par ? unit(o.l1.d.u) : sub(h.pt, P);
    if (!par && len(u) < 1e-9 * dist(P1, P2)) throw new ConfigError('toggle', bi(`The two lines cross exactly at $${n}$, so the direction of ${c} is not defined. Change an angle or a length a little.`, `يتقاطع الخطان عند $${n}$ تمامًا فلا يتحدد اتجاه ${c}. غيّر زاوية أو طولًا قليلًا.`), this.cfg.params);
    const d: Dir = par ? { u, lab: o.l1.d.lab, word: o.l1.d.word } : { u, lab: `\\parallel ${n}K`, word: bi(`parallel to $${n}K$`, `موازيًا لـ $${n}K$`) };
    for (const l of [o.l1, o.l2]) { this.eq(`\\text{line of action: } ${this.t(l.k)} \\; ${l.d.lab}`, undefined, 'find'); this.lineF(o.link, this.pt(l.at), l.d.u, this.col(l.k)); this.drawF(o.link, l.k, this.pt(l.at), { u: l.d.u, both: true, dash: true }); }
    this.eq(`\\text{line of action: } ${this.t(o.f.k)} \\; ${d.lab}`, undefined, 'find'); this.lineF(o.link, P, u, this.col(o.f.k)); this.drawF(o.link, o.f.k, P, { u, both: true, dash: true });
    if (!par) this.el(fb, { t: 'pt', p: h.pt, lab: 'K', c: 'img', fit: dist(h.pt, P) < 5 * dist(P1, P2) });
    this.ask({ id: `meet${o.link}${this.sfx}`, prompt: bi(`How do you find the line of ${c}?`, `كيف تجد خط عمل ${c}؟`), choices: [
      { label: bi(`through $${n}$ and the crossing of ${a} and ${b}`, `يمر بالنقطة $${n}$ ونقطة تقاطع ${a} و ${b}`), ok: true },
      { label: bi(`perpendicular to the link at $${n}$`, `عمودي على الـ link عند $${n}$`), ok: false, msg: bi('Nothing forces it to be perpendicular. Use the three-force rule.', 'لا شيء يفرض أن تكون عمودية. استخدم قاعدة القوى الثلاث.') },
      { label: bi('it cannot be known before the sizes', 'لا يمكن معرفته قبل المقادير'), ok: false, msg: bi('Lines of action need only geometry, not sizes.', 'خطوط العمل تحتاج الشكل الهندسي فقط وليس المقادير.') }],
      hint1: bi('Three forces in balance must be concurrent.', 'ثلاث قوى متزنة يجب أن تلتقي في نقطة.'), hint2: '\\textstyle\\sum M_K = 0' });
    return d;
  }
  /** close the polygon of a three-force link whose three lines are already known */
  triangle(o: { link: number; load: Load; f1: { k: string; at: string; d: Dir }; f2: { k: string; at: string; d: Dir } }) {
    if (meet(Z, o.f1.d.u, Z, o.f2.d.u).sin < MIN_SIN) return this.three(o);
    const r = this.close(o.link, [o.load.k], o.f1, o.f2), fb = this.fbd(o.link);
    this.clear(fb, e => e.t === 'mvec' && e.k === o.load.k);
    this.drawF(o.link, o.load.k, o.load.at); this.drawF(o.link, o.f1.k, this.pt(o.f1.at)); this.drawF(o.link, o.f2.k, this.pt(o.f2.at));
    return r;
  }
  /** add several forces that act on the same pin into one */
  sum(o: { link: number; at: string; parts: string[]; f: [number, number] }) {
    const ks = o.parts.map(k => this.f(k)), vs = ks.map(k => this.q[k].vec!), tot = vs.reduce(add, Z), un = this.cfg.units.F, A = this.pn(o.at), k = this.symF(...o.f), id = `Fsum${o.link}${this.sfx}`, fb = this.fbd(o.link), mag = Math.max(...vs.map(len));
    const sc = this.fsc ?? this.pickScale(this.cfg.scale.F, mag, un);
    this.setF(...o.f, tot);
    this.boards[id] = { id, kind: 'force', link: o.link, title: bi(`Forces at pin $${A}$`, `القوى عند المفصل $${A}$`), els: [], scale: sc };
    this.step('force', ['mech', fb, id], bi(`Total force at $${A}$`, `القوة الكلية عند $${A}$`), bi(`Add ${ks.map(x => `$${this.raw(x)}$`).join(' and ')} head to tail. The closing arrow, from start to end, is $${this.raw(k)}$.`, `اجمع ${ks.map(x => `$${this.raw(x)}$`).join(' و ')} رأسًا لذيل. السهم من البداية إلى النهاية هو $${this.raw(k)}$.`),
      bi(`Both members push on the same pin, so link ${o.link} feels their vector sum.`, `كلا العنصرين يؤثران على المفصل نفسه، لذلك تشعر الـ link ${o.link} بمجموعهما الاتجاهي.`));
    this.eq(`${this.t(k, true)} = ${ks.map(x => this.t(x, true)).join(' + ')}`); this.eq(this.scaleTex(sc), undefined, 'scale');
    let p = Z; ks.forEach((x, i) => { const e = add(p, vs[i]); this.el(id, { t: 'vec', a: p, b: e, lab: this.raw(x), L: this.drawn(sc, len(vs[i])), c: this.col(x), k: x }); this.drawF(o.link, x, this.pt(o.at)); p = e; });
    this.el(id, { t: 'vec', a: Z, b: tot, lab: this.raw(k), L: this.drawn(sc, len(tot)), c: this.col(k), k, dash: true, solidFrom: this.cur.i + 1 });
    this.eq(`${this.t(k)} = ${overK(`${num(len(tot) * sc.k)}${uTex(sc.paper)}`, sc.k)}`, this.res(k));
    if (len(tot) > 1e-9 * mag) this.ask({ id: k, k, prompt: bi(`The ruler reads ${num(len(tot) * sc.k)} ${sc.paper}. Find $${this.raw(k)}$.`, `قراءة المسطرة ${num(len(tot) * sc.k)} ${sc.paper}. أوجد $${this.raw(k)}$.`), tex: this.raw(k), val: len(tot), unit: un, ang: ang(tot),
      mist: [{ val: vs.reduce((s, v) => s + len(v), 0), msg: bi('You added the sizes. Forces add as vectors.', 'جمعت المقادير. القوى تُجمع كمتجهات.') }],
      dirMist: this.dirMist(bi('Opposite sense. A resultant goes from the start of the chain to its end.', 'عكس الاتجاه. المحصلة تتجه من بداية السلسلة إلى نهايتها.'), bi('The resultant closes the chain of the two forces.', 'المحصلة تغلق سلسلة القوتين.')), hint1: bi('Draw one force, then the second from its head.', 'ارسم قوة ثم الثانية من رأسها.'), hint2: '\\vec F = \\vec F_a + \\vec F_b' });
  }

  /** follow the force through two-force links: F34 = -F43 = ... */
  pass(o: { keys: string[]; note: Bi; links: number[] }) {
    this.step('static', ['mech', ...o.links.map(l => this.fbd(l))], bi('Pass the force to the next link', 'انقل القوة إلى الـ link التالية'), o.note,
      bi('The force of link $i$ on link $j$ is equal and opposite to the force of $j$ on $i$.', 'قوة الـ link $i$ على الـ link $j$ تساوي وتعاكس قوة $j$ على $i$.'));
    const ks = o.keys.map(k => this.f(k)), v0 = this.q[ks[0]].vec!;
    this.eq(ks.map((k, i) => (i && dot(this.q[k].vec!, v0) < 0 ? '-' : '') + this.t(k, true)).join(' = '));
    for (const k of ks.slice(1)) this.eq(`${this.t(k)}`, this.res(k));
    /* each force at the pin where it acts, on the body that feels it */
    for (const k of ks) { const m = /^F(\d)(\d)/.exec(k); if (!m || !o.links.includes(+m[2])) continue; const opp = this.f(`F${m[2]}${m[1]}`); let at: V2 | undefined; for (const b of Object.values(this.boards)) if (b.kind === 'fbd') for (const e of b.els) if (e.t === 'mvec' && (e.k === k || e.k === opp)) at = e.p; if (at) this.drawF(+m[2], k, at); }
    for (const k of ks) for (const l of o.links) { const j = this.cfg.links[l]?.joint; if (j && new RegExp('^F\\d' + j).test(k)) this.drawF(l, k, this.pt(j)); }
    const last = ks[ks.length - 1], v = this.q[last].vec!;
    if (len(v) > 0) this.ask({ id: 'pass' + last, k: last, prompt: bi(`Which way does $${this.raw(last)}$ point?`, `إلى أين تتجه $${this.raw(last)}$؟`), ang: ang(v),
      dirMist: this.dirMist(bi('Action and reaction are swapped. Read the two numbers: first the link that pushes, then the link that is pushed.', 'تبدّل الفعل ورد الفعل. اقرأ الرقمين: الأول الـ link المؤثِّرة والثاني الـ link المتأثرة.'), bi('The force stays on the same line of action.', 'القوة تبقى على خط العمل نفسه.')),
      hint1: bi('Change the sign once for every time you swap the two link numbers or cross a two-force link.', 'غيّر الإشارة مرة كلما بدّلت رقمي الـ links أو انتقلت عبر link ذات قوتين.'), hint2: 'F_{ij} = -F_{ji}' });
  }
  /** set the pin forces at the two ends of a two-force link from one of them (F on `link` at the `from` end) */
  through(link: number, i: number, j: number) { this.setF(j, link, neg(this.q[this.f(`F${i}${link}`)].vec!)); }

  /** at the end every two-way arrow on a two-force link gets its real sense */
  private settle() {
    for (const p of this.pairs) {
      if (p.sfx !== this.sfx) continue;
      const ka = this.f(`F${p.i}${p.link}`), kb = this.f(`F${p.j}${p.link}`), va = this.q[ka]?.vec, vb = this.q[kb]?.vec;
      if (!va && vb) this.reg(ka, 'vec', neg(vb), this.cfg.units.F); if (va && !vb) this.reg(kb, 'vec', neg(va), this.cfg.units.F);
      for (const k of [ka, kb]) { const e = this.boards[this.fbd(p.link)].els.filter(x => x.t === 'mvec' && x.k === k).pop(); if (e && e.t === 'mvec' && e.both && this.q[k]?.vec) this.drawF(p.link, k, e.p); }
    }
  }
  /** crank: two equal forces form a couple, the applied torque balances it */
  torque(o: { link: number; f: string; at: string; atP?: V2; o: string; T: string; tex: string; ground: string; known?: boolean }) {
    const fb = this.fbd(o.link), A = o.atP ?? this.pt(o.at), O = this.pt(o.o), k = this.f(o.f), F = this.q[k].vec!, r = sub(A, O), M = cross(r, F), m = len(F), u = this.cfg.units, l = this.lk(o.link);
    const d = m > 0 ? Math.abs(cross(r, unit(F))) : 0, g = this.f(o.ground);
    const gi = /^F(\d)(\d)/.exec(o.ground)!; this.setF(+gi[1], +gi[2], neg(F));
    const Tk = this.f(o.T), dk = this.f('d'), Mk = this.f('M');
    this.def(Tk, o.tex, l.c); this.def(dk, `d${this.sfxTex}`, 'img'); this.def(Mk, `M${this.sfxTex}`, 'aux');
    this.reg(dk, 'len', d, u.len); this.reg(Mk, 'torque', M * u.kT, u.T); this.reg(Tk, 'torque', -M * u.kT, u.T);
    const [a, oo] = [this.pn(o.at), this.pn(o.o)];
    this.step('result', ['mech', fb], bi(`Torque on link ${o.link}`, `العزم على الـ link ${o.link}`),
      bi(`Draw $${this.raw(k)}$ at $${a}$ and the equal, opposite $${this.raw(g)}$ at $${oo}$. Measure the distance $d$ between the two lines.`, `ارسم $${this.raw(k)}$ عند $${a}$ و $${this.raw(g)}$ المساوية والمعاكسة عند $${oo}$. قِس المسافة $d$ بين الخطين.`),
      bi(`The two forces turn the link ${spinWord(M).en}. The outside torque must turn it the other way, so $T = -M$.`, `القوتان تديران الـ link ${spinWord(M).ar}. العزم الخارجي يجب أن يديرها بالعكس، لذلك $T = -M$.`));
    this.settle();
    this.eq(`${this.t(g, true)} = -${this.t(k, true)}`, this.res(g));
    this.eq(`${this.t(dk)}\\;\\text{(measured)}`, this.res(dk));
    this.eq(`${this.t(Mk)} = ${this.t(k)} \\times ${this.t(dk)} = ${num(m)} \\times ${num(d)}${u.kT !== 1 ? ` \\times ${num(u.kT)}` : ''}`, this.res(Mk));
    this.eq(`${this.t(Tk)} = -${this.t(Mk)}`, this.res(Tk));
    if (m > 0) {
      this.lineF(o.link, A, F, this.col(k)); this.lineF(o.link, O, F, 'gnd'); this.drawF(o.link, k, A); this.drawF(o.link, g, O);
      const foot = add(A, mul(unit(F), dot(sub(O, A), unit(F))));
      if (d > 0) { this.el(fb, { t: 'dim', a: O, b: foot, lab: 'd', c: 'img', k: dk }); this.el(fb, { t: 'right', p: foot, u: sub(O, foot), v: F, c: 'img' }); }
    }
    if (M) this.el(fb, { t: 'spin', p: lerp(O, A, 0.5), s: -Math.sign(M), lab: o.tex, c: l.c, k: Tk });
    this.clear('mech', e => e.t === 'spin' && e.k === Tk); if (M) this.el('mech', { t: 'spin', p: O, s: -Math.sign(M), lab: o.tex, c: l.c, k: Tk });
    if (M) this.ask({ id: Tk, k: Tk, prompt: bi(`The arm is $d = ${num(d)}${uTex(u.len)}$. Find the torque $${o.tex}$ that keeps the link in equilibrium.`, `الذراع $d = ${num(d)}${uTex(u.len)}$. أوجد العزم $${o.tex}$ الذي يحفظ اتزان الـ link.`), tex: o.tex, val: Math.abs(M * u.kT), unit: u.T, spin: -Math.sign(M),
      mist: [{ val: m * len(r) * u.kT, msg: bi(`You used the link length. The arm is the perpendicular distance $d$ between the two lines.`, 'استخدمت طول الـ link. الذراع هو المسافة العمودية $d$ بين الخطين.') },
        ...(u.kT !== 1 ? [{ val: m * d, msg: bi(`Check the units: the answer is asked in $${uTex(u.T)}$.`, `تحقق من الوحدات: المطلوب بوحدة $${uTex(u.T)}$.`) }] : [])],
      dirMist: [{ off: 180, msg: bi('That is $M$, the turning effect of the forces. The torque you apply is opposite: $T = -M$.', 'هذا هو $M$ أي تأثير القوى. العزم الذي نطبقه معاكس له: $T = -M$.') }],
      hint1: bi('First see which way the two forces turn the link. Then reverse it.', 'انظر أولًا كيف تدير القوتان الـ link، ثم اعكس الاتجاه.'), hint2: 'M = F\\,d, \\qquad T = -M' });
  }

  /** the torque is given, the force on the crank pin has a known line */
  fromTorque(o: { link: number; T: number; tex: string; f: [number, number]; at: string; o: string; d: Dir; ground: [number, number] }) {
    const fb = this.fbd(o.link), A = this.pt(o.at), O = this.pt(o.o), r = sub(A, O), u = unit(o.d.u), un = this.cfg.units, l = this.lk(o.link), arm = cross(r, u);
    if (!o.T) throw new ConfigError('zero', bi('The torque is zero, so there is no force to transmit. Enter a torque that is not zero.', 'العزم صفر فلا توجد قوة تنتقل. أدخل عزمًا لا يساوي صفرًا.'), this.cfg.params);
    if (Math.abs(arm) < MIN_SIN * len(r)) throw new ConfigError('toggle', bi(`The force line passes through $${this.pn(o.o)}$, so its arm is zero and no finite force can balance the torque. Change an angle or a length a little.`, `خط القوة يمر بالنقطة $${this.pn(o.o)}$ فذراعها صفر ولا توجد قوة محددة توازن العزم. غيّر زاوية أو طولًا قليلًا.`), this.cfg.params);
    const F = mul(u, -o.T / un.kT / arm), d = Math.abs(arm), m = len(F), k = this.symF(...o.f), g = this.symF(...o.ground);
    this.def('T2', o.tex, l.c); this.reg('T2', 'torque', o.T, un.T); this.def('d', 'd', 'img'); this.reg('d', 'len', d, un.len);
    this.setF(...o.f, F); this.setF(...o.ground, neg(F));
    this.step('static', ['mech', fb], bi(`Force on link ${o.link} from the torque`, `القوة على الـ link ${o.link} من العزم`),
      bi(`Draw the line of $${this.raw(k)}$ through $${this.pn(o.at)}$ (${o.d.word.en}). Measure its distance $d$ from $${this.pn(o.o)}$.`, `ارسم خط عمل $${this.raw(k)}$ مارًا بالنقطة $${this.pn(o.at)}$ (${o.d.word.ar}). قِس بُعده $d$ عن $${this.pn(o.o)}$.`),
      bi(`The pair $${this.raw(k)}$, $${this.raw(g)}$ must turn the link against $${o.tex}$.`, `القوتان $${this.raw(k)}$ و $${this.raw(g)}$ يجب أن تديرا الـ link عكس $${o.tex}$.`));
    this.eq(`${this.t('T2')}\\;\\text{(given)}`, this.res('T2')); this.eq(`${this.t('d')}\\;\\text{(measured)}`, this.res('d'));
    this.eq(`${this.t(k)} = \\dfrac{${this.t('T2')}}{${this.t('d')}} = \\dfrac{${num(Math.abs(o.T) / un.kT)}}{${num(d)}}`, this.res(k));
    this.eq(`${this.t(g, true)} = -${this.t(k, true)}`, this.res(g));
    this.lineF(o.link, A, F, this.col(k)); this.lineF(o.link, O, F, 'gnd'); this.drawF(o.link, k, A); this.drawF(o.link, g, O);
    const foot = add(A, mul(unit(F), dot(sub(O, A), unit(F))));
    this.el(fb, { t: 'dim', a: O, b: foot, lab: 'd', c: 'img', k: 'd' }); this.el(fb, { t: 'right', p: foot, u: sub(O, foot), v: F, c: 'img' });
    this.el(fb, { t: 'spin', p: lerp(O, A, 0.5), s: Math.sign(o.T), lab: o.tex, c: l.c, k: 'T2' });
    this.ask({ id: k, k, prompt: bi(`The arm is $d = ${num(d)}${uTex(un.len)}$. Find $${this.raw(k)}$.`, `الذراع $d = ${num(d)}${uTex(un.len)}$. أوجد $${this.raw(k)}$.`), tex: this.raw(k), val: m, unit: un.F, ang: ang(F),
      mist: [{ val: Math.abs(o.T) / un.kT / len(r), msg: bi('You divided by the link length. Use the perpendicular arm $d$.', 'قسمت على طول الـ link. استخدم الذراع العمودي $d$.') }, ...(un.kT !== 1 ? [{ val: Math.abs(o.T) / d, msg: bi('Convert the torque to the length unit of $d$ first.', 'حوّل العزم أولًا إلى وحدة طول الذراع $d$.') }] : [])],
      dirMist: this.dirMist(bi('With that sense the force helps the torque instead of balancing it.', 'بهذا الاتجاه تساعد القوة العزم بدل أن توازنه.'), bi('That is not on the line of action.', 'هذا ليس على خط العمل.')),
      hint1: bi('Force times arm must equal the torque, in the opposite sense.', 'القوة في الذراع تساوي العزم وبالاتجاه المعاكس.'), hint2: 'F = T/d' });
  }

  /** d'Alembert: inertia force and couple, then one force offset by h */
  inertia(o: { link: number; G: string; m: number; aG: V2; I: number; al: number }): Load {
    const fb = this.fbd(o.link), G = this.pt(o.G), u = this.cfg.units, lm = u.m ?? 1, n = o.link, Fi = mul(o.aG, -o.m), Mi = -o.I * o.al, l = this.lk(n), g = this.pn(o.G);
    const kF = this.f(`Fi${n}`), kM = this.f(`Mi${n}`), kh = this.f(`h${n}`);
    this.def(kF, `F_{i${n}}`, 'load'); this.def(kM, `M_{i${n}}`, 'load'); this.def(kh, `h_{${n}}`, 'img');
    this.reg(kF, 'vec', Fi, u.F); this.reg(kM, 'torque', Mi, 'N·m');
    this.step('inertia', ['mech', fb], bi(`Inertia of link ${n}`, `قصور الـ link ${n}`),
      bi(`Add the inertia force at $${g}$ and the inertia couple.`, `أضف قوة القصور عند $${g}$ وعزم القصور.`),
      bi("d'Alembert: both are opposite to the motion terms. The force is opposite to $a_G$, the couple is opposite to $\\alpha$. Then the moving link can be solved like a static one.", 'مبدأ d\'Alembert: كلاهما عكس الحركة. القوة عكس $a_G$ والعزم عكس $\\alpha$. بعدها تُحل الـ link المتحركة كأنها ساكنة.'));
    this.eq(`${this.t(kF, true)} = -m_{${n}}\\,\\vec{a}_{G${n}}, \\quad ${num(o.m)} \\times ${num(len(o.aG))}`, this.res(kF));
    this.eq(`${this.t(kM)} = -I_{G${n}}\\,\\alpha_{${n}}, \\quad ${num(o.I)} \\times ${num(Math.abs(o.al))}`, this.res(kM));
    if (len(o.aG)) this.el(fb, { t: 'mvec', p: G, u: unit(o.aG), m: 0.8, lab: `a_{G${n}}`, c: 'aux', dash: true, until: this.cur.i + 2 });
    if (len(Fi)) this.el(fb, { t: 'mvec', p: G, u: unit(Fi), m: 1, lab: this.raw(kF), c: 'load', k: kF, until: this.cur.i + (Mi && len(Fi) ? 1 : 2) });
    if (Mi) this.el(fb, { t: 'spin', p: G, s: Math.sign(Mi), lab: this.raw(kM), c: 'load', k: kM, until: this.cur.i + 1 });
    if (len(Fi)) this.ask({ id: kF, k: kF, prompt: bi(`Find the inertia force of link ${n}.`, `أوجد قوة القصور للـ link ${n}.`), tex: this.raw(kF), val: len(Fi), unit: u.F, ang: ang(Fi), mist: [],
      dirMist: this.dirMist(bi('That is along $a_G$. The inertia force is always opposite to $a_G$.', 'هذا باتجاه $a_G$. قوة القصور دائمًا عكس $a_G$.'), bi('The inertia force lies on the line of $a_G$.', 'قوة القصور تقع على خط $a_G$.')),
      hint1: bi('A passenger feels pushed backward when the car accelerates forward.', 'الراكب يشعر بدفعة للخلف عندما تتسارع السيارة للأمام.'), hint2: 'F_i = -m\\,a_G' });
    if (Mi) this.ask({ id: kM, k: kM, prompt: bi(`Find the inertia couple of link ${n}.`, `أوجد عزم القصور للـ link ${n}.`), tex: this.raw(kM), val: Math.abs(Mi), unit: 'N·m', spin: Math.sign(Mi), mist: [],
      dirMist: [{ off: 180, msg: bi('The inertia couple is opposite to $\\alpha$.', 'عزم القصور عكس اتجاه $\\alpha$.') }], hint1: bi('Same idea as the force: it resists the angular acceleration.', 'نفس فكرة القوة: يقاوم التسارع الزاوي.'), hint2: 'M_i = -I_G\\,\\alpha' });
    const small = !(len(Fi) * 1e9 > Math.abs(Mi) / lm) || len(Fi) < 1e-9;
    if (small) return { k: kF, at: G, M: Mi / lm };
    if (!Mi) { this.reg(kh, 'len', 0, u.len); return { k: kF, at: G }; }
    const h = Math.abs(Mi) / len(Fi) / lm, f = unit(Fi), H = add(G, mul(perp(f), -Math.sign(Mi) * h));
    this.reg(kh, 'len', h, u.len);
    this.step('inertia', ['mech', fb], bi('One force instead of two', 'قوة واحدة بدل اثنتين'),
      bi(`Draw a circle of radius $${this.raw(kh)}$ at $${g}$. Move $${this.raw(kF)}$ to the tangent that turns the link ${spinWord(Mi).en}.`, `ارسم دائرة نصف قطرها $${this.raw(kh)}$ عند $${g}$. انقل $${this.raw(kF)}$ إلى المماس الذي يدير الـ link ${spinWord(Mi).ar}.`),
      bi(`A force moved sideways by $h$ makes the moment $F_i h$. We choose $h$ so that this moment equals $${this.raw(kM)}$.`, `القوة إذا أُزيحت مسافة $h$ تصنع عزمًا $F_i h$. نختار $h$ ليساوي هذا العزم $${this.raw(kM)}$.`));
    this.eq(`${this.t(kh)} = \\dfrac{|I_G\\,\\alpha|}{|m\\,a_G|} = \\dfrac{${num(Math.abs(Mi))}}{${num(len(Fi))}}${lm !== 1 ? ` = ${num(h * lm)}\\;\\mathrm{m}` : ''}`, this.res(kh));
    this.el(fb, { t: 'ring', p: G, r: h, c: 'img', lab: this.raw(kh), k: kh });
    this.el(fb, { t: 'line', p: H, u: f, c: 'load' }); this.el(fb, { t: 'dim', a: G, b: H, lab: this.raw(kh), c: 'img', k: kh, until: this.cur.i + 1 });
    this.drawF(n, kF, H); void l;
    this.ask({ id: kh, k: kh, prompt: bi('How far is the inertia force moved?', 'كم المسافة التي تُزاح بها قوة القصور؟'), tex: this.raw(kh), val: h, unit: u.len, mist: [{ val: len(Fi) / Math.abs(Mi) / lm, msg: bi('The fraction is upside down.', 'الكسر مقلوب.') }, ...(lm !== 1 ? [{ val: h * lm, msg: bi(`That is in metres. Convert it to ${u.len}.`, `هذه بالمتر. حوّلها إلى ${u.len}.`) }] : [])],
      hint1: bi('Moment equals force times distance.', 'العزم يساوي القوة في المسافة.'), hint2: 'h = \\dfrac{|I_G\\,\\alpha|}{|m\\,a_G|}' });
    return { k: kF, at: H };
  }

  /** superposition: add the signed torques */
  total(o: { T: string; tex: string; parts: { k: string; name: string }[]; also?: { k: string; tex: string; i: number }[] }) {
    this.useCase('', '', '');
    const u = this.cfg.units, sum = o.parts.reduce((s, x) => s + this.q[x.k].val, 0);
    this.def(o.T, o.tex, 'c2'); this.reg(o.T, 'torque', sum, u.T);
    this.step('result', ['mech'], bi('Superposition: add the torques', 'مبدأ التراكب: اجمع العزوم'), bi('Add the torque of every load. Count CCW as plus and CW as minus.', 'اجمع عزم كل حمل. اعتبر CCW موجبًا و CW سالبًا.'),
      bi('The force equations are linear, so the effect of all loads together is the sum of the separate effects.', 'معادلات القوى خطية، لذلك تأثير الأحمال معًا يساوي مجموع تأثيراتها منفردة.'));
    for (const x of o.parts) this.eq(`${this.t(x.k)}\\;(${x.name})`, this.res(x.k));
    this.eq(`${this.t(o.T)} = ${o.parts.map((x, i) => (this.q[x.k].val < 0 ? '-' : i ? '+' : '') + num(Math.abs(this.q[x.k].val))).join(' ')}`, this.res(o.T));
    this.clearMech(); if (sum) this.el('mech', { t: 'spin', p: this.pt(this.cfg.fixed[0]), s: Math.sign(sum), lab: o.tex, c: 'c2', k: o.T });
    if (sum) this.ask({ id: o.T, k: o.T, prompt: bi('Add the signed torques.', 'اجمع العزوم مع إشاراتها.'), tex: o.tex, val: Math.abs(sum), unit: u.T, spin: Math.sign(sum),
      mist: [{ val: o.parts.reduce((s, x) => s + Math.abs(this.q[x.k].val), 0), msg: bi('You added all sizes. CW and CCW torques have opposite signs.', 'جمعت المقادير كلها. عزوم CW و CCW إشاراتها متعاكسة.') }],
      dirMist: [{ off: 180, msg: bi('The sign of the sum tells the direction: plus is CCW, minus is CW.', 'إشارة المجموع تحدد الاتجاه: الموجب CCW والسالب CW.') }], hint1: bi('Give each torque a sign first.', 'أعطِ كل عزم إشارته أولًا.'), hint2: 'T = \\sum \\pm T_i' });
    for (const a of o.also ?? []) { const v = o.parts.map(x => this.q[a.k + '_' + x.k.split('_')[1]]?.vec ?? Z).reduce(add, Z); this.def(a.k, a.tex, a.i === 1 ? 'gnd' : this.lk(a.i).c); this.reg(a.k, 'vec', v, u.F); this.eq(`${this.t(a.k, true)} = \\textstyle\\sum \\vec{F}`, this.res(a.k)); }
  }
  /** a load that produces no force or torque is still worth one sentence */
  nothing(title: Bi, act: Bi, why: Bi, eqs: string[]) { this.step('inertia', ['mech'], title, act, why); for (const e of eqs) this.eq(e); }

  /** direction helpers */
  along(a: string, b: string): Dir { const s = `${this.pn(a)}${this.pn(b)}`; return { u: sub(this.pt(b), this.pt(a)), lab: `\\parallel ${s}`, word: bi(`parallel to $${s}$`, `موازيًا لـ $${s}$`) }; }
  normalTo(u: V2, s: string): Dir { return { u: perp(u), lab: `\\perp ${s}`, word: bi(`perpendicular to $${s}$`, `عموديًا على $${s}$`) }; }
  static H: Dir = { u: [1, 0], lab: '\\text{horizontal}', word: bi('horizontally', 'أفقيًا') };
  static V: Dir = { u: [0, 1], lab: '\\text{vertical}', word: bi('vertically', 'رأسيًا') };
}
