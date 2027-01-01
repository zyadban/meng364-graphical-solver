// A very small TeX subset for SVG labels: letters, Greek, sub/superscripts, \text{}.
// SVG text stays sharp when zoomed or printed, and works in every browser (foreignObject does not).
const SYM: Record<string, string> = { omega: 'ω', alpha: 'α', theta: 'θ', varphi: 'φ', beta: 'β', perp: '⊥', parallel: '∥', times: '×', circ: '°' };
export interface Run { x: number; y: number; size: number; text: string; font: 'it' | 'rm' | 'tx' }
export interface Laid { w: number; up: number; down: number; runs: Run[] }
const FAM = { it: 'italic 400 %px KaTeX_Math', rm: '400 %px KaTeX_Main', tx: '500 %px "IBM Plex Sans"' };

let ctx: CanvasRenderingContext2D | null = null;
const cache = new Map<string, number>();
export const resetMeasure = () => cache.clear();
function width(text: string, font: Run['font'], size: number): number {
  const key = font + text; let w = cache.get(key);
  if (w === undefined) {
    ctx ??= document.createElement('canvas').getContext('2d');
    if (!ctx) return text.length * size * 0.55;
    ctx.font = FAM[font].replace('%', '100'); w = ctx.measureText(text).width / 100; cache.set(key, w);
  }
  return w * size;
}
/** reads one argument: {group}, \command or a single character */
function arg(s: string, i: number): [string, number] {
  if (s[i] === '{') { let d = 0, j = i; do { if (s[j] === '{') d++; else if (s[j] === '}') d--; j++; } while (d && j < s.length); return [s.slice(i + 1, j - 1), j]; }
  if (s[i] === '\\') { const m = /^\\([a-zA-Z]+|.)/.exec(s.slice(i))!; return [m[0], i + m[0].length]; }
  return [s[i], i + 1];
}
export function layout(s: string, size: number): Laid {
  const runs: Run[] = []; let x = 0, up = size * 0.7, down = size * 0.06, i = 0;
  const put = (text: string, font: Run['font']) => { const last = runs[runs.length - 1]; if (last && last.font === font && last.size === size && last.y === 0 && last.x + width(last.text, font, size) >= x - 0.01) { last.text += text; x = last.x + width(last.text, font, size); } else { runs.push({ x, y: 0, size, text, font }); x += width(text, font, size); } };
  while (i < s.length) {
    const c = s[i];
    if (c === '_' || c === '^') {
      const at = x; let end = x;
      while (s[i] === '_' || s[i] === '^') {
        const sup = s[i] === '^'; const [a, j] = arg(s, i + 1); i = j;
        const sub = layout(a, Math.max(size * 0.72, 9)), dy = sup ? -size * 0.4 : size * 0.22;
        for (const r of sub.runs) runs.push({ ...r, x: r.x + at + 0.5, y: r.y + dy });
        end = Math.max(end, at + sub.w + 0.5); up = Math.max(up, sub.up - dy); down = Math.max(down, sub.down + dy);
      }
      x = end; continue;
    }
    if (c === '\\') {
      const m = /^\\([a-zA-Z]+|.)/.exec(s.slice(i))!; i += m[0].length;
      if (m[1] === 'text' || m[1] === 'mathrm') { const [a, j] = arg(s, i); i = j; put(a, 'tx'); continue; }
      if (m[1] in SYM) { if (m[1] === 'perp' || m[1] === 'parallel') { put(SYM[m[1]], 'rm'); x += size * 0.12; while (s[i] === ' ') i++; } else put(SYM[m[1]], /perp|parallel|times|circ/.test(m[1]) ? 'rm' : 'it'); continue; }
      x += m[1] === ',' ? size * 0.16 : size * 0.28; continue;
    }
    if (c === '{' || c === '}') { i++; continue; }
    if (c === ' ') { i++; continue; }
    if (c === "'") { const z = Math.max(size * 0.72, 9); runs.push({ x: x + 0.5, y: -size * 0.36, size: z, text: '′', font: 'rm' }); x += width('′', 'rm', z) + 0.5; i++; continue; }
    put(c, /[A-Za-z]/.test(c) ? 'it' : 'rm'); if (c === ',') x += size * 0.16; i++;
  }
  return { w: x, up, down, runs };
}
export const plain = (text: string, size: number): Laid => ({ w: width(text, 'tx', size), up: size * 0.72, down: size * 0.2, runs: [{ x: 0, y: 0, size, text, font: 'tx' }] });
