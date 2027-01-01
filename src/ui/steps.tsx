import { useEffect, useMemo, useRef } from 'preact/hooks';
import type { Board, Eq, Phase, Step } from '../core/types';
import type { Solved } from '../core/problem';
import { BoardView } from './board';
import { closeUp } from './scene';
import { ResBox, Rich, Tex } from './tex';
import { useT, Key } from './i18n';

export function EqLine({ e }: { e: Eq }) {
  return <div class={`eq ${e.kind === 'find' ? 'find' : ''}`}>{e.kind === 'scale' ? <span class="scale big"><Tex t={e.tex} /></span> : <span class="eqt"><Tex t={`\\displaystyle ${e.tex}`} /></span>}{e.res && <ResBox r={e.res} />}</div>;
}
export function StepBody({ st }: { st: Step }) {
  const t = useT();
  return <>
    {st.extra && <p class="extra">{t('optional')}</p>}
    {st.caseName && <p class="case">{t('case')} <Tex t={st.caseName} /></p>}
    <p class="act"><Rich t={st.act} /></p>
    {st.eqs.length > 0 && <div class="eqs">{st.eqs.map((e, i) => <EqLine key={i} e={e} />)}</div>}
    {st.why && <div class="why"><b>{t('why')}</b><p><Rich t={st.why} /></p></div>}
  </>;
}
/** steps grouped by phase: a progress bar that is also a menu */
export function Track({ steps, cur, go, done }: { steps: Step[]; cur: number; go: (i: number) => void; done?: (i: number) => boolean }) {
  const t = useT(), groups: { ph: Phase; c?: string; list: Step[] }[] = [];
  for (const s of steps) { const g = groups[groups.length - 1]; if (g && g.ph === s.phase && g.c === s.caseName) g.list.push(s); else groups.push({ ph: s.phase, c: s.caseName, list: [s] }); }
  const many = groups.length > 4, on = groups.find(g => g.list.some(s => s.i === cur));
  return <nav class={`track${many ? ' many' : ''}`} aria-label={t('steps')}><div class="grps">{groups.map((g, i) => <div key={i} class={`grp${g.list.some(s => s.i === cur) ? ' on' : ''}`} style={{ flexGrow: g.list.length }}>
    <div class="dots">{g.list.map(s => <button key={s.i} class={s.i === cur ? 'cur' : (done ? done(s.i) : s.i < cur) ? 'past' : ''} aria-current={s.i === cur ? 'step' : undefined} aria-label={`${t('step')} ${s.i + 1}: ${s.title.en.replace(/\$/g, '')}`} title={s.title.en.replace(/[$\\]/g, '')} onClick={() => go(s.i)} />)}</div>
    {!many && <span>{t(g.ph as Key)}</span>}</div>)}</div>{many && on && <p>{t(on.ph as Key)}{on.c && <> <Tex t={`(${on.c})`} /></>}</p>}</nav>;
}
/** on a phone every new step starts at the drawings, so nobody has to scroll to find it */
export function useTop(key: unknown) {
  const ref = useRef<HTMLDivElement>(null), first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } if (ref.current && matchMedia('(max-width: 820px)').matches) window.scrollTo({ top: ref.current.getBoundingClientRect().top + window.scrollY - 2 }); }, [key]);
  return ref;
}
/** mechanism and polygon stay side by side */
export function Boards({ sol, step, show }: { sol: Solved; step: number; show?: string[] }) {
  const strip = useRef<HTMLDivElement>(null);
  const near = useMemo(() => Object.fromEntries(Object.values(sol.s.boards).map(b => [b.id, closeUp(b)])), [sol]);
  const ids = (show ?? sol.s.steps[step].boards).filter(b => sol.s.boards[b]), list = ids.map(b => sol.s.boards[b]) as Board[];
  const pts = list[0]?.kind === 'mech' ? (list[0].figure ?? []).flatMap(e => e.t === 'link' ? e.pts : 'p' in e ? [e.p] : []) : [], ext = (k: 0 | 1) => Math.max(...pts.map(p => p[k])) - Math.min(...pts.map(p => p[k])), poly = list.length === 2 && !!list[1].scale, wide = !poly && pts.length > 1 && ext(0) > 1.5 * ext(1);
  const zoomed = list.length === 2 ? near[list[1].id] : null, z = zoomed && zoomed.board.els.some(e => e.t === 'vec' && e.from <= step) ? zoomed : null;
  const key = list.map(b => b.id).join() + step;
  useEffect(() => { const s = strip.current, last = s?.lastElementChild as HTMLElement | null; if (s && last && s.scrollWidth > s.clientWidth + 4) s.scrollTo({ left: last.offsetLeft - s.offsetLeft }); }, [key]);
  if (z) return <div ref={strip} class="boards n3 near"><BoardView key={`${sol.pb.id}-${list[0].id}`} board={list[0]} step={step} /><BoardView key={`${sol.pb.id}-${z.board.id}`} board={z.board} step={step} /><BoardView key={`${sol.pb.id}-${list[1].id}`} board={list[1]} step={step} mark={z.of} /></div>;
  return <div ref={strip} class={`boards n${list.length}${wide ? ' wide' : poly ? ' poly' : ''}`}>{list.map(b => <BoardView key={`${sol.pb.id}-${b.id}`} board={b} step={step} />)}</div>;
}

export function Solution({ sol, step, go, all, setAll }: { sol: Solved; step: number; go: (i: number) => void; all: boolean; setAll: (v: boolean) => void }) {
  const t = useT(), steps = sol.s.steps, st = steps[step], last = steps.length - 1, box = useRef<HTMLDivElement>(null), top = useTop(all ? -1 : step);
  useEffect(() => { if (all) box.current?.querySelector(`[data-step="${step}"]`)?.scrollIntoView({ block: 'nearest' }); else box.current?.scrollTo({ top: 0 }); }, [step, all]);
  return <div class="work" ref={top}>
    <div class="side">
      <Track steps={steps} cur={step} go={go} />
      <div class="card" ref={box} aria-live="polite">
        {all ? steps.map(s => <article key={s.i} data-step={s.i} class={`mini${s.i === step ? ' on' : ''}`} onClick={() => go(s.i)}><h2><span class="no">{s.i + 1}</span><span><Rich t={s.title} /></span></h2><StepBody st={s} /></article>)
          : <article key={step} class="one"><h2><span class="no">{step + 1}</span><span><Rich t={st.title} /></span></h2><StepBody st={st} /></article>}
      </div>
      <div class="ctl">
        <button onClick={() => go(step - 1)} disabled={step === 0}>{t('back')}</button>
        <button class="main" onClick={() => go(step + 1)} disabled={step === last}>{t('next')}</button>
        <span class="count" dir="ltr">{step + 1} / {steps.length}</span>
        <button class="text" aria-pressed={all} onClick={() => setAll(!all)}>{all ? t('one') : t('all')}</button>
      </div>
    </div>
    <Boards sol={sol} step={step} />
  </div>;
}
