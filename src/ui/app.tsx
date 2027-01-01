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
import { resetMeasure } from './mathtext';
import kau from '../assets/kau_logo.png';
import eng from '../assets/engineering_logo.png';

/** problems whose screens were compared with their slide page */
export const READY = new Set(['3.10']);
type Mode = 'solution' | 'tryit' | 'report';
const store = { get(k: string) { try { return localStorage.getItem('meng364.' + k); } catch { return null; } }, set(k: string, v: string) { try { localStorage.setItem('meng364.' + k, v); } catch { /* the tool works without it */ } } };
const fromHash = (): string => { const m = /^#?([34]\.\d+)/.exec(location.hash.replace(/^#/, '')); return m && byId(m[1]) && READY.has(m[1]) ? m[1] : '3.10'; };

function Field({ d, v, bad, set }: { d: Param; v: number; bad: boolean; set: (v: number) => void }) {
  const { lang } = useUi(), mag = d.sign ? Math.abs(v) : v, [txt, setTxt] = useState(num2(mag)), mine = useRef(false);
  useEffect(() => { if (!mine.current) setTxt(num2(mag)); mine.current = false; }, [mag]);
  const sg = v < 0 ? -1 : 1, err = bad || parseNum(txt) === undefined;
  return <div class={`field${err ? ' bad' : ''}`}><label><span class="fl"><Tex t={d.tex} /><small><Rich t={d.desc} /></small></span>
    {d.choice ? <select value={v} onChange={e => set(+(e.target as HTMLSelectElement).value)}>{d.choice.map(c => <option key={c.v} value={c.v}>{c.label[lang]}</option>)}</select>
      : <span class="in"><input dir="ltr" inputMode="decimal" value={txt} aria-invalid={err} onFocus={e => (e.target as HTMLInputElement).select()} onInput={e => { const s = (e.target as HTMLInputElement).value; setTxt(s); const n = parseNum(s); if (n !== undefined) { mine.current = true; set(d.sign ? Math.abs(n) * sg : n); } }} /><i dir="ltr">{d.unit}</i></span>}</label>
    {d.sign && <span class="seg" role="radiogroup">{([1, -1] as const).map(k => <button key={k} type="button" role="radio" aria-checked={sg === k} onClick={() => set(Math.abs(v) * k)}>{(k > 0 ? d.sign!.pos : d.sign!.neg)[lang]}</button>)}</span>}</div>;
}
const num2 = (v: number) => String(+v.toPrecision(10));
function Data({ pb, p, setP, bad, close }: { pb: Problem; p: P; setP: (p: P) => void; bad: string[]; close: () => void }) {
  const t = useT();
  return <aside class="data" aria-label={t('given')}><header><h2>{t('given')}</h2><button class="text" onClick={close}>{t('close')}</button></header><p>{t('hint_edit')}</p>
    <div class="fields">{pb.params.map(d => <Field key={pb.id + d.k} d={d} v={p[d.k]} bad={bad.includes(d.k)} set={v => setP({ ...p, [d.k]: v })} />)}</div>
    <div class="row"><button onClick={() => setP(defaults(pb))}>{t('reset')}</button>{pb.presets?.map(x => <button key={x.id} onClick={() => setP({ ...defaults(pb), ...x.p })}><Rich t={x.label} /></button>)}</div></aside>;
}
function Picker({ cur, pick, close }: { cur: string; pick: (id: string) => void; close: () => void }) {
  const t = useT();
  return <div class="sheet" role="dialog" aria-label={t('problems')}>{([3, 4] as const).map(ch => <section key={ch}><h2>{t(ch === 3 ? 'ch3' : 'ch4')}</h2><div class="list">{PROBLEMS.filter(x => x.ch === ch).map(x => { const ok = READY.has(x.id); return <button key={x.id} disabled={!ok} aria-current={x.id === cur} onClick={() => { pick(x.id); close(); }}><b dir="ltr">{x.id}</b><span><Rich t={x.title} /><small><Rich t={x.topic} />{ok ? '' : ` (${t('soon')})`}</small></span></button>; })}</div></section>)}</div>;
}

export function App() {
  const [lang, setLang] = useState<Lang>(() => store.get('lang') === 'ar' ? 'ar' : 'en'), [fonts, setFonts] = useState(0), [id, setId] = useState(fromHash), pb = byId(id)!;
  const [p, setP0] = useState<P>(() => defaults(pb)), [mode, setMode] = useState<Mode>('solution'), [step, setStep] = useState(0), [all, setAll] = useState(false), [edit, setEdit] = useState(false), [menu, setMenu] = useState(false), [hot, setHot] = useState<string | null>(null), [run, setRun] = useState(0);
  const t = (k: Parameters<typeof tr>[1]) => tr(lang, k), calm = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; store.set('lang', lang); }, [lang]);
  useEffect(() => { const ready = () => { resetMeasure(); setFonts(f => f + 1); }; Promise.all(['italic 16px KaTeX_Math', '16px KaTeX_Main', '500 16px "IBM Plex Sans"'].map(f => document.fonts.load(f, 'Aω⊥'))).then(ready, ready); }, []);
  const out = useMemo<{ sol?: Solved; err?: ConfigError }>(() => { try { return { sol: solve(pb, p) }; } catch (e) { if (e instanceof ConfigError) return { err: e }; throw e; } }, [pb, p]);
  const sol = out.sol, n = sol?.s.steps.length ?? 1, at = Math.min(step, n - 1), go = (i: number) => setStep(Math.max(0, Math.min(n - 1, i))), move = (d: number) => setStep(s => Math.max(0, Math.min(n - 1, Math.min(s, n - 1) + d)));
  const setP = (q: P) => { setP0(q); setRun(r => r + 1); };
  const open = (x: string) => { setId(x); setP0(defaults(byId(x)!)); setStep(0); setRun(r => r + 1); history.replaceState(null, '', '#' + x); };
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
        <div class="tabs" role="tablist">{(['solution', 'tryit', 'report'] as Mode[]).map(m => <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}>{t(m)}</button>)}</div>
        <button class="edit" aria-pressed={edit} onClick={() => setEdit(!edit)}>{t('edit')}</button>
        <button class="lang" lang={lang === 'ar' ? 'en' : 'ar'} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'العربية'}</button></div>
      {menu && <><div class="veil" onClick={() => setMenu(false)} /><Picker cur={id} pick={open} close={() => setMenu(false)} /></>}
      <main class={edit ? 'withdata' : ''}>
        {edit && <Data pb={pb} p={p} setP={setP} bad={out.err?.params ?? []} close={() => setEdit(false)} />}
        <div class="stage">
          {mode !== 'report' && <section class="ask0"><p><Rich t={pb.text(p)} /></p><p class="findp"><b>{t('find')}</b> <Tex t={pb.find} /></p></section>}
          {out.err && <section class="error" role="alert"><h2>{t('cannot')}</h2><p><Rich t={out.err.msg} /></p><p>{t('changeone')}</p><div class="row"><button class="main" onClick={() => setEdit(true)}>{t('edit')}</button><button onClick={() => setP(defaults(pb))}>{t('reset')}</button></div></section>}
          {sol && mode === 'solution' && <><Solution sol={sol} step={at} go={go} all={all} setAll={setAll} />{at === n - 1 && <section class="final"><h2>{t('results')}</h2><Results sol={sol} /><p class="ver">{t('verified')}</p></section>}</>}
          {sol && mode === 'tryit' && <TryIt key={`${id}-${run}`} sol={sol} toSolution={s => { setStep(s); setMode('solution'); }} />}
          {sol && mode === 'report' && <Report sol={sol} />}
        </div>
      </main>
      <footer class="foot">{mode !== 'report' && <p>{t('legend')}</p>}<p>{t('credit')}</p></footer>
    </div>
  </UiCtx.Provider>;
}
