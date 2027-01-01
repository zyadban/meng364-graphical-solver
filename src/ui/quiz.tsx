import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Board, El } from '../core/types';
import type { Problem } from '../core/problem';
import { makeQuiz, Question, Quiz } from '../core/quiz';
import { buildScene } from './scene';
import { BoardView, SceneSvg } from './board';
import { StepBody, useTop } from './steps';
import { Dir, Rich, Spin, Tex } from './tex';
import { CopyLink } from './code';
import { useT, useUi } from './i18n';
import type { P } from '../core/types';

const ABCD = ['a', 'b', 'c', 'd'];
/** what an exam sheet shows: the mechanism with its data, and the finished diagram with a scale but without the lengths */
function sheetBoard(b: Board): Board {
  if (b.kind === 'mech') return { ...b, els: b.els.flatMap((e): El[] => e.t === 'spin' && e.from === 0 ? [{ ...e, until: undefined }] : []) };
  return { ...b, els: b.els.flatMap((e): El[] => e.until !== undefined || e.t === 'line' || (e.t === 'tri' && e.wrong) ? [] : e.t === 'vec' ? [{ ...e, from: 0, L: undefined, solidFrom: 0 }] : [{ ...e, from: 0 }]) };
}
function Poly({ b, name }: { b: Board; name: string }) {
  const ui = useUi(), small = matchMedia('(max-width: 820px)').matches, sc = useMemo(() => buildScene(b, small ? { W: 166, H: 150, font: 13, lens: false } : { W: 230, H: 176, font: 14, lens: false }), [b, ui.fonts, small]);
  return <SceneSvg sc={sc} step={0} title={name} />;
}
function Ask({ q, pick, checked, set, check }: { q: Question; pick?: number; checked: boolean; set: (i: number) => void; check: () => void }) {
  const t = useT(), say = useRef<HTMLDivElement>(null), good = q.opts.findIndex(o => o.ok), won = pick === good;
  useEffect(() => { if (checked) say.current?.scrollIntoView({ block: 'nearest' }); }, [checked]);
  return <form onSubmit={e => { e.preventDefault(); if (pick !== undefined && !checked) check(); }}>
    <p class="q"><Rich t={q.prompt} /></p>
    <div class={q.kind === 'poly' ? 'polys' : 'opts'} role="radiogroup">{q.opts.map((o, i) => <button key={i} type="button" role="radio" aria-checked={pick === i} disabled={checked} class={checked ? (i === good ? 'hit' : i === pick ? 'miss' : '') : ''} onClick={() => set(i)}>
      <b dir="ltr">{ABCD[i]})</b>{o.board ? <Poly b={o.board} name={`${t('option')} ${ABCD[i]}`} /> : <>{o.ang !== undefined && <Dir a={o.ang} size={24} />}{o.spin !== undefined && <Spin s={o.spin} size={22} />}<Rich t={o.label!} /></>}{checked && (i === good || i === pick) && <i class="sign" aria-label={t(i === good ? 'rightone' : 'wrongone')}>{i === good ? '✓' : '✗'}</i>}</button>)}</div>
    {!checked && <button class="main" disabled={pick === undefined}>{t('check')}</button>}
    <div aria-live="polite" ref={say}>{checked && <div class="explain">
      <p class={won ? 'yes' : 'nope'}><b>{won ? t('right') : t('notright')}</b>{!won && <> {t('answeris')} <b dir="ltr">{ABCD[good]})</b></>}</p>
      {!won && q.opts[pick!].msg && <p><Rich t={q.opts[pick!].msg!} /></p>}
      <p><Rich t={q.explain} /></p>
      {q.eq && <p class="eqs"><Tex t={`\\displaystyle ${q.eq}`} /></p>}{q.answer && <p><Tex t={q.answer} /></p>}
    </div>}</div>
  </form>;
}

export function QuizView({ pb, seed, again, solution }: { pb: Problem; seed: string; again: () => void; solution: (p: P, step: number) => void }) {
  const t = useT(), quiz: Quiz = useMemo(() => makeQuiz(pb, seed), [pb, seed]), { qs, sol } = quiz;
  const [i, setI] = useState(0), [pick, setPick] = useState<Record<number, number>>({}), [done, setDone] = useState<Record<number, boolean>>({}), card = useRef<HTMLDivElement>(null), top = useTop(i);
  const end = i >= qs.length, q = qs[Math.min(i, qs.length - 1)], ok = (n: number) => !!done[n] && !!qs[n].opts[pick[n]]?.ok, score = qs.filter((_, n) => ok(n)).length;
  useEffect(() => { card.current?.scrollTo({ top: 0 }); }, [i]);
  const show = end ? ['mech'] : q.kind === 'poly' ? ['mech'] : q.boards, boards = useMemo(() => Object.fromEntries(Object.values(sol.s.boards).map(b => [b.id, sheetBoard(b)])), [sol]);
  const st = sol.s.steps[q.step];
  return <>
    <section class="ask0"><p><Rich t={pb.text(quiz.p)} /></p></section>
    <div class="work quizw" ref={top}>
      <div class="side">
        <nav class="qtrack" aria-label={t('questions')}>{qs.map((_, n) => <button key={n} class={`${n === i ? 'cur' : ''}${done[n] ? (ok(n) ? ' hit' : ' miss') : ''}`} aria-current={n === i ? 'step' : undefined} aria-label={`${t('question')} ${n + 1}${done[n] ? `, ${t(ok(n) ? 'rightone' : 'wrongone')}` : ''}`} onClick={() => setI(n)}>{n + 1}{done[n] && <i>{ok(n) ? '✓' : '✗'}</i>}</button>)}</nav>
        <div class="card" ref={card}>
          {end ? <article class="one"><h2>{t('quizdone')}</h2><p class="score"><span>{t('yourscore')}</span><b dir="ltr">{score} / {qs.length}</b></p>
            {Object.keys(done).length < qs.length && <p class="act">{t('unanswered')} <span dir="ltr">{qs.length - Object.keys(done).length}</span></p>}
            <div class="row"><button class="main" onClick={again}>{t('newquiz')}</button><button onClick={() => solution(quiz.p, 0)}>{t('seeSol')}</button><button onClick={() => { setPick({}); setDone({}); setI(0); }}>{t('again')}</button></div></article>
            : <article key={i} class="one"><h2><span class="no">{i + 1}</span><span>{t(q.kind === 'poly' ? 'qpoly' : q.kind === 'val' ? 'qval' : q.kind === 'ang' ? 'qang' : 'qspin')}</span></h2>
              <Ask q={q} pick={pick[i]} checked={!!done[i]} set={n => setPick({ ...pick, [i]: n })} check={() => setDone({ ...done, [i]: true })} />
              {done[i] && <details class="worked"><summary>{t('workedstep')}</summary><h3><Rich t={st.title} /></h3><StepBody st={st} /></details>}</article>}
          <div class="qcode"><span>{t('quizcode')} <b dir="ltr" class="code">{quiz.code}</b></span><CopyLink code={quiz.code} /></div>
        </div>
        <div class="ctl">
          <button onClick={() => setI(i - 1)} disabled={i === 0}>{t('back')}</button>
          <button class="main" disabled={end} onClick={() => setI(i + 1)}>{i === qs.length - 1 ? t('finish') : t('next')}</button>
          <span class="count" dir="ltr">{Math.min(i + 1, qs.length)} / {qs.length}</span>
          <button class="text" onClick={again}>{t('newquiz')}</button>
        </div>
      </div>
      <div class={`boards n${show.length}${show.length === 2 ? ' poly' : ''}`}>{show.map(id => <BoardView key={`${quiz.code}-${id}`} board={boards[id]} step={99} />)}</div>
    </div>
  </>;
}
