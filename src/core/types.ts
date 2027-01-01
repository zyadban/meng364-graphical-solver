import type { V2 } from './vec';
import type { Bi } from './geom';

/** Colour roles. Links keep the slide colours: 2 red, 3 blue, 4 green; black = ground, magenta = image points. */
export type Col = 'c2' | 'c3' | 'c4' | 'c5' | 'c6' | 'gnd' | 'img' | 'load' | 'aux';

interface Life { from: number; until?: number; k?: string }
export type El = Life & (
  | { t: 'vec'; a: V2; b: V2; lab?: string; L?: string; c: Col; dash?: boolean; solidFrom?: number; thin?: boolean }
  | { t: 'line'; p: V2; u: V2; c: Col; lab?: string; fit?: boolean }
  | { t: 'seg'; a: V2; b: V2; c: Col; lab?: string; dash?: boolean; w?: number }
  | { t: 'pt'; p: V2; lab?: string; c: Col; pole?: boolean; fit?: boolean }
  | { t: 'right'; p: V2; u: V2; v: V2; c: Col }
  | { t: 'tri'; pts: V2[]; c: Col; wrong?: boolean }
  | { t: 'spin'; p: V2; s: number; lab: string; c: Col; r?: number; dash?: boolean }
  | { t: 'ring'; p: V2; r: number; c: Col; lab?: string }
  | { t: 'dim'; a: V2; b: V2; lab: string; c: Col }
  | { t: 'mvec'; p: V2; u: V2; m: number; lab: string; c: Col; dash?: boolean; both?: boolean; head?: boolean }
  | { t: 'note'; p: V2; text: string; c: Col }
);
/** Distributes over the union, so each element keeps its own fields. */
type Omit2<T> = T extends unknown ? Omit<T, 'from'> & { from?: number } : never;
export type ElIn = Omit2<El>;

export type Phase = 'data' | 'vel' | 'cor' | 'acc' | 'static' | 'inertia' | 'force' | 'result';
export interface Scale { k: number; paper: string; unit: string }
export interface Board { id: string; kind: 'mech' | 'vel' | 'acc' | 'cor' | 'fbd' | 'force'; title: Bi; els: El[]; scale?: Scale; link?: number; figure?: Figure; cols?: Record<number, Col> }

export interface Res { tex: string; val: number; unit: string; ang?: number; spin?: number; k?: string }
export interface Eq { tex: string; res?: Res; kind?: 'scale' | 'find' }

export interface Mist { val: number; msg: Bi }
export interface Ask {
  id: string; k?: string; prompt: Bi; tex?: string;
  /** numeric answer (magnitude) */
  val?: number; unit?: string; mist?: Mist[];
  /** direction answer */
  spin?: number; ang?: number; dirMist?: { off: number; msg: Bi }[];
  choices?: { label: Bi; ok: boolean; msg?: Bi }[];
  hint1: Bi; hint2: string;
}

export interface Step {
  i: number; phase: Phase; title: Bi; act: Bi; why: Bi | null; eqs: Eq[]; boards: string[]; asks: Ask[]; keys: string[]; caseName?: string;
  /** beyond what the problem asks: shown as optional */ extra?: boolean;
}

export interface Qty { k: string; tex: string; kind: 'vec' | 'spin' | 'torque' | 'len'; vec?: V2; val: number; unit: string; c: Col }

/* ---------- mechanism figure ---------- */
export type FigEl =
  | { t: 'link'; n: number; pts: V2[]; plate?: boolean; w?: number }
  | { t: 'ground'; p: V2; a?: number }
  | { t: 'slider'; p: V2; a: number; n?: number; guide?: 'both' | 'low' | 'none' }
  | { t: 'block'; p: V2; a: number; n: number }
  | { t: 'joint'; p: V2; lab: string; c?: Col; cg?: boolean; bare?: boolean }
  | { t: 'axis'; a: V2; b: V2 }
  | { t: 'dim'; a: V2; b: V2; lab: string; off?: number }
  | { t: 'len'; a: V2; b: V2; lab: string; n: number }
  | { t: 'angle'; p: V2; a0: number; a1: number; lab: string; c?: Col; r?: number }
  | { t: 'tag'; p: V2; n: number }
  | { t: 'arrow'; p: V2; u: V2; lab: string; c: Col; head?: boolean }
  | { t: 'spin'; p: V2; s: number; lab: string; c: Col; r?: number };
export type Figure = FigEl[];

/* ---------- problem definition ---------- */
export interface Param {
  k: string; tex: string; unit: string; def: number; min: number; max: number; desc: Bi;
  group: 'len' | 'angle' | 'motion' | 'load' | 'mass';
  /** signed inputs: the user types a magnitude and picks one of two directions */
  sign?: { pos: Bi; neg: Bi };
  choice?: { v: number; label: Bi }[];
}
export type P = Record<string, number>;
export interface Geo { P: Record<string, V2>; lens: [string, string, number][]; x: Record<string, number> }
export interface LinkDef { name: string; w?: string; al?: string; wt?: string; alt?: string; c?: Col; joint?: string }
export interface Units { given: string; len: string; k: number; v: string; a: string; F: string; T: string;
  /** torque display unit per (force unit x calculation length) */ kT: number;
  /** metres per calculation length, for inertia terms */ m?: number }
export interface ScaleRef { k: number; paper: string; L0: number }

export type CheckOut = Record<string, V2 | number>;
