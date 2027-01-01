import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Board } from '../core/types';
import { num, scaleText } from '../core/fmt';
import { buildScene, Prim, Scene, Shape } from './scene';
import { Tex, Rich } from './tex';
import { useUi } from './i18n';

const FONT = { it: 'KaTeX_Math', rm: 'KaTeX_Main', tx: 'IBM Plex Sans' };
const shape = (s: Shape, i: number, draw: boolean) => s.s === 'circle' ? <circle key={i} cx={s.x} cy={s.y} r={s.r} class={s.cls} />
  : s.s === 'hit' ? <path key={i} d={s.d} class="hit" />
    : <path key={i} d={s.d} class={s.cls + (draw && s.cls === 'ln' && !s.dash ? ' draw' : draw ? ' pop' : '')} stroke-width={s.w} stroke-dasharray={s.dash} pathLength={draw && s.cls === 'ln' && !s.dash ? 1 : undefined} />;

export function SceneSvg({ sc, step, anim, title, mm }: { sc: Scene; step: number; anim?: boolean; title: string; mm?: number }) {
  const id = useMemo(() => 'g' + Math.random().toString(36).slice(2, 8), []), z = sc.mark;
  return <svg class="scene" viewBox={`0 0 ${sc.W} ${sc.H}`} role="img" aria-label={title} {...(mm ? { style: { width: `${sc.W * mm}mm`, height: `${sc.H * mm}mm` } } : { width: sc.W, height: sc.H })}>
    {sc.grid && <><defs><pattern id={id} width={sc.grid.step} height={sc.grid.step} patternUnits="userSpaceOnUse" x={sc.grid.x0} y={sc.grid.y0}><path d={`M0 0H${sc.grid.step}M0 0V${sc.grid.step}`} class="gridl" /></pattern></defs><rect width={sc.W} height={sc.H} fill={`url(#${id})`} /></>}
    <Prims sc={sc} step={step} anim={anim} />
    {z && <rect class="zoomof" x={z[0]} y={z[1]} width={z[2]} height={z[3]} rx="3" />}
  </svg>;
}
function Prims({ sc, step, anim }: { sc: Scene; step: number; anim?: boolean }) {
  const on = (p: Prim) => p.from <= step && (p.until === undefined || step < p.until);
  return <>
    {sc.prims.map((p, i) => on(p) && <g key={i} class={`${p.c}${p.k ? ` k k-${p.k}` : ''}`} style={anim && p.from === step ? { '--d': `${(p.draw ?? 0) * 0.28}s` } as never : undefined}>
      {(p.solid && step >= (p.solidFrom ?? 0) ? p.solid : p.shapes).map((s, j) => shape(s, j, !!anim && p.from === step))}</g>)}
    {sc.prims.map((p, i) => on(p) && p.labels.map((l, j) => { let y = l.y + (l.ring ? 4 : 1.5); return <g key={`${i}-${j}`} class={`lab ${l.c}${p.k ? ` k k-${p.k}` : ''}${anim && p.from === step ? ' pop' : ''}`} style={anim && p.from === step ? { '--d': `${(p.draw ?? 0) * 0.28 + 0.15}s` } as never : undefined}>
      {l.ring && <circle class="tag" cx={l.x + l.w / 2} cy={l.y + l.h / 2} r={Math.max(l.w, l.h) / 2 + 0.5} />}
      {l.lines.map((n, q) => { const base = y + n.up, x0 = l.x + (l.w - n.w) / 2; y = base + n.down + 2; return n.runs.map((r, z) => <text key={`${q}-${z}`} x={x0 + r.x} y={base + r.y} font-size={r.size} font-family={FONT[r.font]} font-style={r.font === 'it' ? 'italic' : 'normal'} font-weight={r.font === 'tx' ? 500 : 400} class={r.font === 'tx' ? undefined : 'mt'}>{r.text}</text>); })}
    </g>; }))}
  </>;
}

/** One diagram panel. It keeps the same frame for the whole solution, so nothing jumps between steps. */
export function BoardView({ board, step, big, mark }: { board: Board; step: number; big?: boolean; mark?: [number, number, number, number] }) {
  const ui = useUi(), ref = useRef<HTMLDivElement>(null), [sz, setSz] = useState<[number, number] | null>(null);
  useEffect(() => {
    const el = ref.current!; const go = () => { const r = el.getBoundingClientRect(); if (r.width > 20 && r.height > 20) setSz(s => s && Math.abs(s[0] - r.width) < 1 && Math.abs(s[1] - r.height) < 1 ? s : [Math.floor(r.width), Math.floor(r.height)]); };
    go(); const ob = new ResizeObserver(go); ob.observe(el); return () => ob.disconnect();
  }, []);
  const sc = useMemo(() => sz && buildScene(board, { W: sz[0], H: sz[1], mark, font: sz[0] > 640 ? 19 : sz[0] > 430 ? 17 : sz[0] > 340 ? 15 : 14 }), [board, sz, ui.fonts, mark]);
  return <section class={`board ${board.kind}${big ? ' big' : ''}`}>
    <header><h3><Rich t={board.title} /></h3>
      {board.scale && <span class="scale"><Tex t={scaleText(board.scale.k, board.scale.unit, board.scale.paper)} /></span>}
      {sc?.grid && <span class="sq"><i /> <span dir="ltr">{num(sc.grid.paper)} {board.scale!.paper}</span></span>}</header>
    <div class="canvas" ref={ref}>{sc && <SceneSvg sc={sc} step={step} anim={!ui.calm} title={board.title[ui.lang].replace(/\$/g, '')} />}</div>
  </section>;
}
