// Solver B (independent check): planar bodies, pin / pin-in-slot / driver constraints.
// Velocities and accelerations come from the constraint Jacobian, forces from Lagrange multipliers.
// It shares nothing with the graphical constructor except the joint coordinates.
import { V2, add, sub, mul, dot, cross, perp, unit } from './vec';

interface Body { i: number; o: V2 }
type Row = { c: number[]; v: number; a: (qd: number[]) => number; name: string; on: string; n: V2 | null };

export function linsolve(A: number[][], b: number[]): number[] {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (!(Math.abs(M[p][c]) > 1e-12)) throw new Error('singular');
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      if (f !== 0) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / M[r][r];
  }
  return x;
}

export class Jac {
  private b: Record<string, Body> = {};
  private nb = 0;
  private defs: ((n: number) => Row[])[] = [];
  private rows: Row[] = [];
  private Q: number[] = [];
  v: number[] = [];
  a: number[] = [];

  body(name: string, o: V2) { this.b[name] = { i: this.nb++, o }; return this; }
  private loc(n: string, p: V2): V2 { return sub(p, this.b[n].o); }
  /** adds sign * (n . velocity of point s on body) to a row */
  private put(c: number[], body: string, s: V2, n: V2, k: number) {
    if (body === 'g') return;
    const i = 3 * this.b[body].i;
    c[i] += k * n[0]; c[i + 1] += k * n[1]; c[i + 2] += k * dot(n, perp(s));
  }
  private wIdx(body: string) { return body === 'g' ? -1 : 3 * this.b[body].i + 2; }

  /** a and b share the point p. Reaction = force ON a. */
  pin(a: string, b: string, p: V2, name: string) {
    this.defs.push(N => ([[1, 0], [0, 1]] as V2[]).map((e, k) => {
      const c = new Array<number>(N).fill(0);
      const sa: V2 = a === 'g' ? [0, 0] : this.loc(a, p), sb: V2 = b === 'g' ? [0, 0] : this.loc(b, p);
      this.put(c, a, sa, e, 1); this.put(c, b, sb, e, -1);
      const ia = this.wIdx(a), ib = this.wIdx(b);
      return { c, v: 0, name: name + 'xy'[k], on: a, n: e,
        a: (qd: number[]) => (ia < 0 ? 0 : qd[ia] ** 2 * dot(e, sa)) - (ib < 0 ? 0 : qd[ib] ** 2 * dot(e, sb)) };
    }));
    return this;
  }
  /** point p of body a slides on body b along u. Reaction = force ON a along the normal of u. */
  slot(a: string, p: V2, b: string, u: V2, name: string) {
    const n = perp(unit(u));
    this.defs.push(N => {
      const c = new Array<number>(N).fill(0), sa = this.loc(a, p), sb: V2 = b === 'g' ? [0, 0] : this.loc(b, p);
      this.put(c, a, sa, n, 1); this.put(c, b, sb, n, -1);
      const ia = this.wIdx(a), ib = this.wIdx(b);
      return [{ c, v: 0, name, on: a, n, a: (qd: number[]) => {
        const wa = qd[ia], wb = ib < 0 ? 0 : qd[ib];
        const va = add([qd[ia - 2], qd[ia - 1]], mul(perp(sa), wa));
        const vb: V2 = ib < 0 ? [0, 0] : add([qd[ib - 2], qd[ib - 1]], mul(perp(sb), wb));
        // n.(a_a - a_b) + 2 wb n'.(v_a - v_b) = 0, with n' = perp(n)
        return wa * wa * dot(n, sa) - wb * wb * dot(n, sb) - 2 * wb * dot(perp(n), sub(va, vb));
      } }];
    });
    return this;
  }
  noTurn(a: string) {
    this.defs.push(N => { const c = new Array<number>(N).fill(0); c[this.wIdx(a)] = 1; return [{ c, v: 0, name: 'rot', on: a, n: null, a: () => 0 }]; });
    return this;
  }
  /** rotation driver; its multiplier is the torque ON the body */
  drive(a: string, w: number, al = 0, name = 'T') {
    this.defs.push(N => { const c = new Array<number>(N).fill(0); c[this.wIdx(a)] = 1; return [{ c, v: w, name, on: a, n: null, a: () => al }]; });
    return this;
  }
  /** point driver along u; its multiplier is the force ON the body along u */
  driveP(a: string, p: V2, u: V2, v: number, acc = 0, name = 'F') {
    const e = unit(u);
    this.defs.push(N => {
      const c = new Array<number>(N).fill(0), s = this.loc(a, p), i = this.wIdx(a);
      this.put(c, a, s, e, 1);
      return [{ c, v, name, on: a, n: e, a: (qd: number[]) => acc + qd[i] ** 2 * dot(e, s) }];
    });
    return this;
  }
  solve() {
    const N = 3 * this.nb;
    this.rows = this.defs.flatMap(f => f(N));
    if (this.rows.length !== N) throw new Error(`constraint count ${this.rows.length} != ${N}`);
    const J = this.rows.map(r => r.c);
    this.v = linsolve(J, this.rows.map(r => r.v));
    this.a = linsolve(J, this.rows.map(r => r.a(this.v)));
    this.Q = new Array<number>(N).fill(0);
    return this;
  }
  w(n: string) { return this.v[3 * this.b[n].i + 2]; }
  al(n: string) { return this.a[3 * this.b[n].i + 2]; }
  vel(n: string, p: V2): V2 { const i = 3 * this.b[n].i; return add([this.v[i], this.v[i + 1]], mul(perp(this.loc(n, p)), this.w(n))); }
  acc(n: string, p: V2): V2 {
    const i = 3 * this.b[n].i, l = this.loc(n, p);
    return sub(add([this.a[i], this.a[i + 1]], mul(perp(l), this.al(n))), mul(l, this.w(n) ** 2));
  }
  clearLoads() { this.Q.fill(0); return this; }
  force(n: string, p: V2, F: V2, M = 0) {
    const i = 3 * this.b[n].i;
    this.Q[i] += F[0]; this.Q[i + 1] += F[1]; this.Q[i + 2] += cross(this.loc(n, p), F) + M;
    return this;
  }
  /** Reactions: J^T R + Q = 0. Pins and slots come back as vectors on the first body, drivers as signed numbers. */
  react(): { F: Record<string, V2>; s: Record<string, number> } {
    const N = this.rows.length;
    const JT = Array.from({ length: N }, (_, r) => this.rows.map(row => row.c[r]));
    const R = linsolve(JT, this.Q.map(x => -x));
    const F: Record<string, V2> = {}, s: Record<string, number> = {};
    this.rows.forEach((row, k) => {
      s[row.name] = R[k];
      if (!row.n) return;
      const isPin = /[xy]$/.test(row.name) && row.name.length > 1;
      const key = isPin ? row.name.slice(0, -1) : row.name;
      F[key] = add(F[key] ?? [0, 0], mul(row.n, R[k]));
    });
    return { F, s };
  }
}
