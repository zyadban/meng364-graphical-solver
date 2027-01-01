import { CH3 } from './ch3';
import { CH4 } from './ch4';
import type { Problem } from '../core/problem';
export const PROBLEMS: Problem[] = [...CH3, ...CH4];
export const byId = (id: string) => PROBLEMS.find(p => p.id === id);
