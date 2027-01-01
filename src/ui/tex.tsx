import katex from 'katex';
import { useMemo } from 'preact/hooks';
import type { Bi } from '../core/geom';
import type { Res } from '../core/types';
import { num, uTex } from '../core/fmt';
import { useUi } from './i18n';

const cache = new Map<string, string>();
export function texHtml(t: string, block = false): string {
  const k = (block ? 'B' : 'I') + t; let h = cache.get(k);
  if (!h) { h = katex.renderToString(t, { displayMode: block, throwOnError: false, trust: c => c.command === '\\htmlClass', strict: false, output: 'html' }); if (cache.size > 4000) cache.clear(); cache.set(k, h); }
  return h;
}
export const Tex = ({ t, block }: { t: string; block?: boolean }) => <span dir="ltr" class="tex" dangerouslySetInnerHTML={{ __html: texHtml(t, block) }} />;
/** text with $math$ inside, in the current language */
export function Rich({ t }: { t: Bi }) {
  const { lang } = useUi(), s = t[lang];
  return useMemo(() => <>{s.split('$').map((x, i, all) => { /* a comma or full stop never starts a new line */ const p = (q: string) => /^[.,;:)?!؟،؛]+/.exec(q)?.[0] ?? ''; if (i % 2) { const c = p(all[i + 1] ?? ''); return c ? <span key={i} class="nb"><Tex t={x} />{c}</span> : <Tex key={i} t={x} />; } return i ? x.slice(p(x).length) : x; })}</>, [s]);
}
/** small arrow at the true angle */
export const Dir = ({ a, size = 22 }: { a: number; size?: number }) => <svg class="dir" width={size} height={size} viewBox="-12 -12 24 24" aria-hidden="true"><g transform={`rotate(${-a})`}><path d="M-9.5 0H5" stroke="currentColor" stroke-width="2.6" /><path d="M10.5 0L2.5 4.6L4.4 0L2.5 -4.6Z" fill="currentColor" /></g></svg>;
export const Spin = ({ s, size = 22 }: { s: number; size?: number }) => <svg class="dir" width={size} height={size} viewBox="-12 -12 24 24" aria-hidden="true"><g transform={s > 0 ? undefined : 'scale(-1 1)'}><path d="M6.5 5.5A8.5 8.5 0 1 0 -7 4.8" transform="scale(-1 1)" fill="none" stroke="currentColor" stroke-width="2.5" /><path d="M-10.8 1.8L-6.9 10.2L-2.6 2.9Z" transform="rotate(-18 -7 5)" fill="currentColor" /></g></svg>;
export const spinTxt = (s: number) => s > 0 ? 'CCW' : 'CW';
/** green result box, yellow direction box, as on the slides */
export function ResBox({ r }: { r: Res }) {
  return <span class="res" dir="ltr"><span class="val"><Tex t={`${r.tex} = ${num(r.val)}${uTex(r.unit)}`} /></span>
    {r.ang !== undefined && r.val > 0 && <span class="way"><Dir a={r.ang} /> {num(Math.round(r.ang * 100) / 100 % 360)}°</span>}
    {!!r.spin && <span class="way"><Spin s={r.spin} /> {spinTxt(r.spin)}</span>}</span>;
}
