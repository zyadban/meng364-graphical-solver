import { useEffect, useRef, useState } from 'preact/hooks';
import type { Ask } from '../core/types';
import type { Solved } from '../core/problem';
import { arrows, grade, Mark, parseNum, Reply } from '../core/grade';
import { uTex } from '../core/fmt';
import { Dir, Rich, Spin, Tex } from './tex';
import { Boards, StepBody, Track, useTop } from './steps';
import { useT } from './i18n';

export interface AskState { text: string; reply: Reply; mark?: Mark; tries: number; solved: boolean; shown?: boolean }
export const fresh = (): AskState => ({ text: '', reply: {}, tries: 0, solved: false });

/** a fixed but irregular order, so the right answer is not always the first one */
const mix = (a: Ask): number[] => { let h = 7; for (const c of a.id + a.prompt.en) h = (h * 31 + c.charCodeAt(0)) >>> 0; const o = a.choices!.map((_, i) => i); for (let i = o.length - 1; i > 0; i--) { h = (h * 1103515245 + 12345) >>> 0; const j = (h >>> 8) % (i + 1); [o[i], o[j]] = [o[j], o[i]]; } return o; };
export function DirPick({ a, st, set, locked }: { a: Ask; st: AskState; set: (r: Reply) => void; locked: boolean }) {
  const t = useT();
  if (a.ang !== undefined) return <div class="pick" role="radiogroup" aria-label={t('dir')}>{arrows(a).map(x => <button key={x} type="button" role="radio" aria-checked={st.reply.ang === x} aria-label={`${Math.round(x)}°`} disabled={locked} onClick={() => set({ ...st.reply, ang: x })}><Dir a={x} size={34} /></button>)}</div>;
  if (a.spin) return <div class="pick" role="radiogroup" aria-label={t('dir')}>{[1, -1].map(x => <button key={x} type="button" role="radio" aria-checked={st.reply.spin === x} disabled={locked} onClick={() => set({ ...st.reply, spin: x })}><Spin s={x} size={26} /> {x > 0 ? 'CCW' : 'CW'}</button>)}</div>;
  return null;
}
function AskCard({ a, st, set, auto }: { a: Ask; st: AskState; set: (s: AskState) => void; auto: boolean }) {
  const t = useT(), [need, setNeed] = useState<'' | 'needval' | 'needdir' | 'pick'>(''), inp = useRef<HTMLInputElement>(null), say = useRef<HTMLDivElement>(null), done = st.solved || !!st.shown, m = st.mark;
  useEffect(() => { if (auto && matchMedia('(pointer:fine)').matches) inp.current?.focus({ preventScroll: true }); }, [auto]);
  useEffect(() => { if (st.tries || need) say.current?.scrollIntoView({ block: 'nearest' }); }, [st.tries, need]);
  const reply = (r: Reply) => { setNeed(''); set({ ...st, reply: r, mark: undefined }); };
  const submit = (e: Event) => {
    e.preventDefault(); if (done) return;
    const r = { ...st.reply };
    if (a.choices) { if (r.choice === undefined) return setNeed('pick'); }
    else { if (a.val !== undefined) { r.val = parseNum(st.text); if (r.val === undefined) return setNeed('needval'); } if (a.ang !== undefined && r.ang === undefined || a.spin && r.spin === undefined) return setNeed('needdir'); }
    const k = grade(a, r); setNeed(''); set({ ...st, reply: r, mark: k, tries: st.tries + 1, solved: k.ok });
  };
  return <form class={`ask${st.solved ? ' good' : st.shown ? ' seen' : ''}`} onSubmit={submit}>
    <p class="q"><Rich t={a.prompt} /></p>
    {a.choices && <div class="opts" role="radiogroup">{mix(a).map(i => { const c = a.choices![i]; return <button key={i} type="button" role="radio" aria-checked={st.reply.choice === i} disabled={done} class={m && st.reply.choice === i ? (m.ok ? 'hit' : 'miss') : ''} onClick={() => reply({ choice: i })}><Rich t={c.label} /></button>; })}</div>}
    {a.val !== undefined && <label class="num"><Tex t={`${a.tex ?? ''} =`} /><input ref={inp} dir="ltr" inputMode="decimal" autocomplete="off" aria-label={t('yours')} class={m ? (m.val ? 'hit' : 'miss') : ''} value={st.text} disabled={done} onInput={e => { setNeed(''); set({ ...st, text: (e.target as HTMLInputElement).value, mark: undefined }); }} /><Tex t={uTex(a.unit ?? '')} /></label>}
    <DirPick a={a} st={st} set={reply} locked={done} />
    {!done && <button class="main">{t('check')}</button>}
    <div aria-live="polite" ref={say}>
      {need && <p class="msg">{t(need)}</p>}
      {st.solved && <p class="msg yes">{t('right')}</p>}
      {m && !m.ok && !done && <div class="msg bad">
        {a.val !== undefined && (a.ang !== undefined || !!a.spin) && <p><b>{t(m.val ? 'valok' : 'valbad')}</b> <b>{t(m.dir ? 'dirok' : 'dirbad')}</b></p>}
        {a.val !== undefined && a.ang === undefined && !a.spin && <p><b>{t('valbad')}</b></p>}
        {m.msgs.map((x, i) => <p key={i}><Rich t={x} /></p>)}
        <p><Rich t={a.hint1} /></p>
        {st.tries > 1 && <p>{t('eqhint')} <Tex t={a.hint2} /></p>}
      </div>}
      {st.tries > 2 && !done && <button type="button" class="text" onClick={() => set({ ...st, shown: true })}>{t('show')}</button>}
      {st.shown && <p class="msg">{t('shown')}</p>}
    </div>
  </form>;
}

export function TryIt({ sol, toSolution }: { sol: Solved; toSolution: (step: number) => void }) {
  const t = useT(), steps = sol.s.steps, [i, setI] = useState(0), [ans, setAns] = useState<Record<string, AskState>>({}), [end, setEnd] = useState(false), side = useRef<HTMLDivElement>(null), top = useTop(i + (end ? 1000 : 0));
  const st = steps[i], id = (s: number, a: Ask) => `${s}:${a.id}`, get = (s: number, a: Ask) => ans[id(s, a)] ?? fresh(), closed = (s: AskState) => s.solved || !!s.shown;
  const ready = (s: number) => steps[s].asks.every(a => closed(get(s, a))), open = ready(i), reach = steps.findIndex((_, s) => !ready(s)), max = reach < 0 ? steps.length - 1 : reach;
  const firstOpen = st.asks.findIndex(a => !closed(get(i, a)));
  useEffect(() => { side.current?.scrollTo({ top: 0 }); }, [i, end]);
  const all = steps.flatMap(s => s.asks.map(a => get(s.i, a))), first = all.filter(a => a.solved && a.tries === 1).length;
  /* until the step is solved, the drawing shows only what came before */
  const shown = open ? i : Math.max(0, i - 1), boards = (open ? st.boards : st.boards.filter(b => sol.s.boards[b].els.some(e => e.from < i) || b === 'mech'));
  return <div class="work try" ref={top}>
    <div class="side">
      <Track steps={steps} cur={i} go={s => { if (s <= max) { setEnd(false); setI(s); } }} done={s => s < max || (s === max && ready(s))} />
      <div class="card" ref={side}>
        {end ? <article class="one"><h2>{t('done')}</h2><p class="score"><span>{t('score')}</span><b dir="ltr">{first} / {all.length}</b></p><div class="row"><button class="main" onClick={() => toSolution(0)}>{t('seeSol')}</button><button onClick={() => { setAns({}); setI(0); setEnd(false); }}>{t('again')}</button></div></article>
          : <article key={i} class="one"><h2><span class="no">{i + 1}</span><span><Rich t={st.title} /></span></h2>
            {!open && <p class="act"><Rich t={st.act} /></p>}
            {st.asks.map((a, n) => (n <= firstOpen || firstOpen < 0) && <AskCard key={id(i, a)} a={a} st={get(i, a)} auto={n === firstOpen} set={s => setAns({ ...ans, [id(i, a)]: s })} />)}
            {open && <div class="reveal"><StepBody st={st} /></div>}
          </article>}
      </div>
      <div class="ctl">
        <button onClick={() => { setEnd(false); setI(i - 1); }} disabled={i === 0}>{t('back')}</button>
        <button class="main" disabled={!open || end} onClick={() => i === steps.length - 1 ? setEnd(true) : setI(i + 1)}>{t('cont')}</button>
        <span class="count" dir="ltr">{i + 1} / {steps.length}</span>
        <span class="tol">{t('tol')}</span>
      </div>
    </div>
    <Boards sol={sol} step={shown} show={boards} />
  </div>;
}
