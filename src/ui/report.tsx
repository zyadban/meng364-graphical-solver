import { useMemo, useState } from 'preact/hooks';
import type { Board } from '../core/types';
import type { Solved } from '../core/problem';
import { nice, num, scaleText, uTex } from '../core/fmt';
import { buildScene, closeUp, Scene } from './scene';
import { SceneSvg } from './board';
import { EqLine } from './steps';
import { Dir, Rich, Spin, spinTxt, Tex } from './tex';
import { useT, useUi } from './i18n';
import kau from '../assets/kau_logo.png';
import eng from '../assets/engineering_logo.png';

const MM = 96 / 25.4, WMM = 178, HMM = 150;
/** picks the largest round scale that fits the page, so a ruler on the paper gives the real values */
function paperScene(b: Board, last: number, maxW: number, maxH: number): { sc: Scene; k: number } {
  const els = b.els.filter(e => e.t === 'vec'), pts = els.flatMap(e => e.t === 'vec' ? [e.a, e.b] : []), w = Math.max(...pts.map(p => p[0]), 0) - Math.min(...pts.map(p => p[0]), 0), h = Math.max(...pts.map(p => p[1]), 0) - Math.min(...pts.map(p => p[1]), 0);
  const fit = Math.min((maxW - 38) / (w || 1e-9), (maxH - 24) / (h || 1e-9)); let k = nice(fit); while (k > fit) k = nice(k * 0.7) < k ? nice(k * 0.7) : k / 2;
  return { k, sc: buildScene(b, { W: maxW * MM, H: maxH * MM, px: k * MM, paperK: k, paper: 'mm', font: 13, last }) };
}
export const dirCell = (sol: Solved, k: string) => { const q = sol.s.q[k]; if (!q.val || q.kind === 'len') return <></>; if (q.vec) return <><Dir a={Math.atan2(q.vec[1], q.vec[0]) * 180 / Math.PI} size={18} /> {num(Math.round(((Math.atan2(q.vec[1], q.vec[0]) * 180 / Math.PI + 360) % 360) * 100) / 100)}°</>; return <><Spin s={q.val} size={18} /> {spinTxt(q.val)}</>; };
export function Results({ sol }: { sol: Solved }) {
  const t = useT();
  return <table class="results"><thead><tr><th>{t('quantity')}</th><th>{t('value')}</th><th>{t('direction')}</th></tr></thead><tbody>{sol.pb.results.map(k => { const q = sol.s.q[k]; return <tr key={k} class={`k k-${k}`}><td class={q.c}><Tex t={q.tex} /></td><td dir="ltr"><Tex t={num(Math.abs(q.val)) + uTex(q.unit)} /></td><td dir="ltr" class="way">{dirCell(sol, k)}</td></tr>; })}</tbody></table>;
}

export function Report({ sol }: { sol: Solved }) {
  const t = useT(), ui = useUi(), [name, setName] = useState(''), [sid, setSid] = useState(''), { pb, p, s } = sol, main = s.steps.filter(x => !x.extra), last = main[main.length - 1].i;
  const figs = useMemo(() => {
    const out: { b: Board; sc: Scene; k?: number }[] = [];
    for (const b of Object.values(s.boards)) {
      if (!b.els.some(e => e.from <= last)) { if (b.id !== 'mech') continue; }
      if (b.id === 'mech') out.push({ b, sc: buildScene({ ...b, els: b.els.filter(e => e.t === 'spin' && e.from === 0) }, { W: 92 * MM, H: 66 * MM, font: 13, last: 0 }) });
      else if (b.scale) { const r = paperScene({ ...b, els: b.els.filter(e => e.from <= last) }, last, WMM, HMM); out.push({ b, ...r }); const z = closeUp(b); if (z) out.push({ b: z.board, sc: buildScene({ ...z.board, els: z.board.els.filter(e => e.from <= last) }, { W: 150 * MM, H: 90 * MM, font: 13, paperK: r.k, paper: 'mm', last }) }); }
      else out.push({ b, sc: buildScene(b, { W: 84 * MM, H: 66 * MM, font: 12 }) });
    }
    return out;
  }, [sol, ui.fonts]);
  const caseOf = (id: string) => s.steps.find(x => x.boards.includes(id))?.caseName;
  const mech = figs.find(f => f.b.id === 'mech')!, rest = figs.filter(f => f.b.id !== 'mech');
  return <div class="reportpage">
    <div class="rtool noprint"><div class="row"><label>{t('name')}<input value={name} maxLength={80} autocomplete="off" onInput={e => setName((e.target as HTMLInputElement).value)} /></label><label>{t('sid')}<input value={sid} maxLength={20} dir="ltr" autocomplete="off" onInput={e => setSid((e.target as HTMLInputElement).value)} /></label><button class="main" onClick={() => window.print()}>{t('print')}</button></div><p>{t('private')} {t('printhint')}</p></div>
    <article class="paper">
      <header class="phead"><img src={kau} alt="King Abdulaziz University" /><div><h1>MENG 364 Machine Dynamics</h1><p>{t('report')}: <span dir="ltr">{pb.id}</span> <Rich t={pb.title} /></p></div><img src={eng} alt="Faculty of Engineering" /></header>
      {(name || sid) && <p class="who">{name && <span>{t('name').split('(')[0]}: <b>{name}</b></span>}{sid && <span>{t('sid').split('(')[0]}: <b dir="ltr">{sid}</b></span>}</p>}
      <section class="rtop"><p><Rich t={pb.text(p)} /></p><p><b>{t('find')}:</b> <Tex t={pb.find} /></p></section>
      <section class="rcols keep"><div><h2>{t('given')}</h2><table class="given"><tbody>{pb.params.map(d => <tr key={d.k}><td><Tex t={d.tex} /></td><td dir="ltr">{d.choice ? d.choice.find(c => c.v === p[d.k])?.label[ui.lang] : `${num(d.sign ? Math.abs(p[d.k]) : p[d.k])}${d.unit === '°' ? '' : ' '}${d.unit}`}{d.sign && p[d.k] ? ` ${(p[d.k] > 0 ? d.sign.pos : d.sign.neg)[ui.lang]}` : ''}</td><td><Rich t={d.desc} /></td></tr>)}</tbody></table></div>
        <figure><SceneSvg sc={mech.sc} step={0} title={t('mech')} mm={25.4 / 96} /><figcaption>{t('mech')}</figcaption></figure></section>
      <section class="keepall"><h2>{t('results')}</h2><Results sol={sol} /><p class="ver">{t('verified')}</p></section>
      <section class="rsteps"><h2>{t('steps')}</h2>{main.map(x => <div key={x.i} class="rstep"><h3><span class="no">{x.i + 1}</span><span><Rich t={x.title} /></span>{x.caseName && <em> (<Tex t={x.caseName} />)</em>}</h3><p><Rich t={x.act} /></p>{x.eqs.map((e, i) => <EqLine key={i} e={e} />)}{x.why && <p class="rwhy"><Rich t={x.why} /></p>}</div>)}</section>
      {rest.length > 0 && <section class="rfigs"><h2>{t('diagrams')}</h2>{rest.map(f => <figure key={f.b.id} class={f.k ? 'full' : 'half'}><figcaption><b><Rich t={f.b.title} /></b>{caseOf(f.b.id) && <span>(<Tex t={caseOf(f.b.id)!} />)</span>}{f.k && <span class="scale">{t('onpage')}: <Tex t={scaleText(f.k, f.b.scale!.unit, 'mm')} /></span>}{f.k && <span>{t('square')}</span>}{f.b.id.endsWith('+') && <span>{t('zoomnote')}</span>}</figcaption><SceneSvg sc={f.sc} step={last} title={f.b.title.en} mm={25.4 / 96} /></figure>)}</section>}
      <footer>{t('credit')}</footer>
    </article>
  </div>;
}
