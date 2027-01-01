import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { byId, PROBLEMS } from '../problems';
import { defaults, Problem, solve, Solved } from '../core/problem';
import { ConfigError } from '../core/geom';
import { parseNum } from '../core/grade';
import type { P, Param } from '../core/types';
import { Lang, tr, UiCtx, useT, useUi } from './i18n';
import { Rich, Tex } from './tex';
import { Solution } from './steps';
import { TryIt } from './tryit';
import { Report, Results } from './report';
import { QuizView } from './quiz';
import { CodeBox, CodeInput } from './code';
import { Tour } from './tour';
import { newSeed, problemCode, quizCode, readCode } from '../core/code';
import type { Bi } from '../core/geom';
import { resetMeasure } from './mathtext';
import kau from '../assets/kau_logo.png';
import eng from '../assets/engineering_logo.png';

type Mode = 'solution' | 'tryit' | 'quiz' | 'report';
const store = { get(k: string) { try { return localStorage.getItem('meng364.' + k); } catch { return null; } }, set(k: string, v: string) { try { localStorage.setItem('meng364.' + k, v); } catch { /* the tool works without it */ } } };
const START = '3.10', fromLink = () => location.hash.length > 1 ? readCode(location.hash, byId) : null;

function Field({ d, v, bad, set }: { d: Param; v: number; bad: boolean; set: (v: number) => void }) {
  const { lang } = useUi(), t = useT(), mag = d.sign ? Math.abs(v) : v, [txt, setTxt] = useState(num2(mag)), mine = useRef(true);
  useEffect(() => { if (!mine.current) setTxt(num2(mag)); mine.current = false; }, [mag]);
  const sg = v < 0 ? -1 : 1, blank = parseNum(txt) === undefined, err = bad || blank;
  return <div class={`field${err ? ' bad' : ''}`}><label><span class="fl"><Tex t={d.tex} /><small><Rich t={d.desc} /></small></span>
    {d.choice ? <select value={v} onChange={e => set(+(e.target as HTMLSelectElement).value)}>{d.choice.map(c => <option key={c.v} value={c.v}>{c.label[lang]}</option>)}</select>
      : <span class="in"><input dir="ltr" inputMode="decimal" value={txt} aria-invalid={err} onFocus={e => (e.target as HTMLInputElement).select()} onInput={e => { const s = (e.target as HTMLInputElement).value; setTxt(s); const n = parseNum(s); if (n !== undefined) { mine.current = true; set(d.sign ? Math.abs(n) * sg : n); } }} /><i dir="ltr">{d.unit}</i></span>}</label>
    {blank && <p class="why" role="alert">{t('notnum')}</p>}
    {d.sign && <span class="seg" role="radiogroup">{([1, -1] as const).map(k => <button key={k} type="button" role="radio" aria-checked={sg === k} onClick={() => set(Math.abs(v) * k)}>{(k > 0 ? d.sign!.pos : d.sign!.neg)[lang]}</button>)}</span>}</div>;
}
const num2 = (v: number) => String(+v.toPrecision(10));
function Data({ pb, p, setP, bad, close, openCode }: { pb: Problem; p: P; setP: (p: P) => void; bad: string[]; close: () => void; openCode: (s: string) => Bi | null }) {
  const t = useT();
  return <aside class="data" aria-label={t('given')}><header><h2>{t('given')}</h2><button class="text" onClick={close}>{t('close')}</button></header><p>{t('hint_edit')}</p>
    <div class="fields">{pb.params.map(d => <Field key={pb.id + d.k} d={d} v={p[d.k]} bad={bad.includes(d.k)} set={v => setP({ ...p, [d.k]: v })} />)}</div>
    <div class="row"><button onClick={() => setP(defaults(pb))}>{t('reset')}</button>{pb.presets?.map(x => <button key={x.id} onClick={() => setP({ ...defaults(pb), ...x.p })}><Rich t={x.label} /></button>)}</div>
    {bad.length === 0 && <CodeBox code={problemCode(pb, p)} />}<CodeInput open={openCode} /></aside>;
}
/** each unknown on its own, so the line can wrap on a phone */
const Find = ({ t }: { t: string }) => <span dir="ltr">{t.split(/,(?:\\[,;: ]|\s)*/).map((x, i, l) => <span key={i} class="nb"><Tex t={x} />{i < l.length - 1 ? ', ' : ''}</span>)}</span>;
function Picker({ cur, pick, close, openCode }: { cur: string; pick: (id: string) => void; close: () => void; openCode: (s: string) => Bi | null }) {
  const t = useT();
  return <div class="sheet" role="dialog" aria-label={t('problems')}>{([3, 4] as const).map(ch => <section key={ch}><h2>{t(ch === 3 ? 'ch3' : 'ch4')}</h2><div class="list">{PROBLEMS.filter(x => x.ch === ch).map(x => { return <button key={x.id} aria-current={x.id === cur} onClick={() => { pick(x.id); close(); }}><b dir="ltr">{x.id}</b><span><Rich t={x.title} /><small><Rich t={x.topic} /></small></span></button>; })}</div></section>)}<CodeInput open={s => { const e = openCode(s); if (!e) close(); return e; }} /></div>;
}

export function App() {
  const link = useMemo(fromLink, []), good = link && link.kind !== 'bad' ? link : null;
  const [lang, setLang] = useState<Lang>(() => store.get('lang') === 'ar' ? 'ar' : 'en'), [fonts, setFonts] = useState(0), [id, setId] = useState(good?.pb.id ?? START), pb = byId(id)!;
  const [seed, setSeed] = useState<string | null>(good?.kind === 'quiz' ? good.seed : null), [note, setNote] = useState<Bi | null>(link?.kind === 'bad' ? link.msg : null), [tour, setTour] = useState(() => store.get('tour') !== '1');
  const [p, setP0] = useState<P>(() => good?.kind === 'problem' ? good.p : defaults(pb)), [mode, setMode0] = useState<Mode>(good?.kind === 'quiz' ? 'quiz' : 'solution'), [step, setStep] = useState(0), [all, setAll] = useState(false), [edit, setEdit] = useState(false), [menu, setMenu] = useState(false), [hot, setHot] = useState<string | null>(null), [run, setRun] = useState(0);
  const t = (k: Parameters<typeof tr>[1]) => tr(lang, k), calm = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; store.set('lang', lang); }, [lang]);
  useEffect(() => { const ready = () => { resetMeasure(); setFonts(f => f + 1); }; Promise.all(['italic 16px KaTeX_Math', '16px KaTeX_Main', '500 16px "IBM Plex Sans"'].map(f => document.fonts.load(f, 'Aω⊥'))).then(ready, ready); }, []);
  const out = useMemo<{ sol?: Solved; err?: ConfigError }>(() => { try { return { sol: solve(pb, p) }; } catch (e) { if (e instanceof ConfigError) return { err: e }; throw e; } }, [pb, p]);
  const sol = out.sol, n = sol?.s.steps.length ?? 1, at = Math.min(step, n - 1), go = (i: number) => setStep(Math.max(0, Math.min(n - 1, i))), move = (d: number) => setStep(s => Math.max(0, Math.min(n - 1, Math.min(s, n - 1) + d)));
  const setP = (q: P) => { setP0(q); setRun(r => r + 1); };
  const setMode = (m: Mode) => { if (m === 'quiz' && !seed) setSeed(newSeed()); setMode0(m); };
  const load = (x: Problem, q: P) => { setId(x.id); setP0(q); setStep(0); setRun(r => r + 1); setNote(null); };
  const open = (x: string) => { const y = byId(x)!; load(y, defaults(y)); setSeed(mode === 'quiz' ? newSeed() : null); };
  /* a pasted code or link; a wrong one changes nothing and says why */
  const openCode = (s: string): Bi | null => { const c = readCode(s, byId); if (c.kind === 'bad') return c.msg; if (c.kind === 'quiz') { load(c.pb, c.pb.id === id ? p : defaults(c.pb)); setSeed(c.seed); setMode0('quiz'); setEdit(false); } else { load(c.pb, c.p); setSeed(null); if (mode === 'quiz') setMode0('solution'); } return null; };
  /* the address always holds the code of what is on the screen, so it can be copied from there too */
  const here = mode === 'quiz' && seed ? quizCode(id, seed) : problemCode(pb, p);
  useEffect(() => { try { history.replaceState(null, '', '#' + here); } catch { /* some viewers forbid it */ } }, [here]);
  const latest = useRef({ here, openCode }); latest.current = { here, openCode };
  useEffect(() => { const f = () => { let h = location.hash.slice(1); try { h = decodeURIComponent(h); } catch { /* keep the raw text */ } if (h && h !== latest.current.here) setNote(latest.current.openCode(h)); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const endTour = () => { store.set('tour', '1'); setTour(false); };
  /* hover or tap: the same vector lights up in the equation, the polygon and the mechanism */
  const keyOf = (e: Event) => { const el = (e.target as Element).closest?.('.k'); return el ? [...el.classList].find(c => c.startsWith('k-'))?.slice(2) ?? null : null; };
  const pinned = useRef<string | null>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setMenu(false); pinned.current = null; setHot(null); return; }
      if ((e.target as Element).closest('input,select,textarea') || mode !== 'solution' || e.altKey || e.ctrlKey || e.metaKey) return;
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); move(d * (lang === 'ar' ? -1 : 1)); } else if (e.key === 'Home') go(0); else if (e.key === 'End') go(n - 1);
    };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, [at, n, mode, lang]);
  const ui = useMemo(() => ({ lang, calm, fonts }), [lang, calm, fonts]);
  return <UiCtx.Provider value={ui}>
    {hot && <style>{`.k.k-${hot}{--hot:1}.hoton svg.scene .k:not(.k-${hot}){opacity:.22}.hoton .tex .k-${hot},.hoton tr.k-${hot}{background:#ffe45c;border-radius:3px;box-shadow:0 0 0 2px #ffe45c}.hoton svg.scene g.k-${hot} .ln{stroke-width:5}`}</style>}
    <div class={`app${hot ? ' hoton' : ''}`} onPointerOver={e => { if (e.pointerType === 'mouse' && !pinned.current) setHot(keyOf(e)); }} onClick={e => { const k = keyOf(e); pinned.current = k && k !== pinned.current ? k : null; setHot(pinned.current); }}>
      <header class="top"><img src={kau} alt="King Abdulaziz University" /><div><h1>MENG 364 <span>{t('title')}</span></h1><p>{t('sub')}</p></div><img src={eng} alt="Faculty of Engineering" /></header>
      <div class="bar"><button class="prob" aria-expanded={menu} onClick={() => setMenu(!menu)}><b dir="ltr">{pb.id}</b> <Rich t={pb.title} /><i class="chev" /></button>
        <div class="tabs" role="tablist">{(['solution', 'tryit', 'quiz', 'report'] as Mode[]).map(m => <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}>{t(m)}</button>)}</div>
        {mode !== 'quiz' && <button class="edit" aria-pressed={edit} onClick={() => setEdit(!edit)}>{t('edit')}</button>}
        <button class="help" onClick={() => setTour(true)}>{t('help')}</button>
        <button class="lang" lang={lang === 'ar' ? 'en' : 'ar'} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'العربية'}</button></div>
      {menu && <><div class="veil" onClick={() => setMenu(false)} /><Picker cur={id} pick={open} close={() => setMenu(false)} openCode={openCode} /></>}
      {tour && <Tour close={endTour} other={lang === 'ar' ? 'English' : 'العربية'} swap={() => setLang(lang === 'ar' ? 'en' : 'ar')} />}
      <main class={edit && mode !== 'quiz' ? 'withdata' : ''}>
        {edit && mode !== 'quiz' && <Data pb={pb} p={p} setP={setP} bad={out.err?.params ?? []} close={() => setEdit(false)} openCode={openCode} />}
        <div class="stage">
          {note && <section class="note" role="alert"><p><Rich t={note} /></p><button class="text" onClick={() => setNote(null)}>{t('close')}</button></section>}
          {mode === 'quiz' && seed && <QuizView key={id + seed} pb={pb} seed={seed} again={() => setSeed(newSeed())} solution={(q, s) => { setP0(q); setRun(r => r + 1); setStep(s); setMode0('solution'); }} />}
          {mode !== 'report' && mode !== 'quiz' && <section class="ask0"><p><Rich t={pb.text(p)} /></p><p class="findp"><b>{t('find')}</b> <Find t={pb.find} /></p></section>}
          {out.err && mode !== 'quiz' && <section class="error" role="alert"><h2>{t('cannot')}</h2><p><Rich t={out.err.msg} /></p><p>{t('changeone')}</p><div class="row"><button class="main" onClick={() => setEdit(true)}>{t('edit')}</button><button onClick={() => setP(defaults(pb))}>{t('reset')}</button></div></section>}
          {sol && mode === 'solution' && <><Solution sol={sol} step={at} go={go} all={all} setAll={setAll} />{at === n - 1 && <section class="final"><h2>{t('results')}</h2><Results sol={sol} /><p class="ver">{t('verified')}</p></section>}</>}
          {sol && mode === 'tryit' && <TryIt key={`${id}-${run}`} sol={sol} toSolution={s => { setStep(s); setMode('solution'); }} />}
          {sol && mode === 'report' && <Report sol={sol} />}
        </div>
      </main>
      <footer class="foot">{mode !== 'report' && <p>{t('legend')}</p>}<p>{t('credit')}</p></footer>
    </div>
  </UiCtx.Provider>;
}
