import { useEffect, useRef, useState } from 'preact/hooks';
import type { Bi } from '../core/geom';
import { Rich } from './tex';
import { Key, useT, useUi } from './i18n';

/** works on a page opened from a file too, where the clipboard interface may be missing */
async function copyText(s: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(s); return true; } catch { /* try the older way */ }
  const a = document.createElement('textarea'); a.value = s; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* the code stays visible and can be selected */ } a.remove(); return ok;
}
export const linkOf = (code: string) => location.href.replace(/#.*$/, '') + '#' + code;
function Copy({ text, label }: { text: string; label: Key }) {
  const t = useT(), [say, setSay] = useState<'' | 'copied' | 'copyfail'>(''), timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  return <button type="button" onClick={async () => { setSay(await copyText(text) ? 'copied' : 'copyfail'); clearTimeout(timer.current); timer.current = window.setTimeout(() => setSay(''), 1800); }}><span aria-live="polite">{t(say || label)}</span></button>;
}
export const CopyLink = ({ code }: { code: string }) => <Copy text={linkOf(code)} label="copylink" />;
export function CodeBox({ code }: { code: string }) {
  const t = useT();
  return <section class="codebox"><h3>{t('pcode')}</h3><p>{t('pcodehint')}</p><output dir="ltr" class="code">{code}</output><div class="row"><Copy text={code} label="copycode" /><CopyLink code={code} /></div></section>;
}
/** opens a problem code or a quiz code; returns a message when the code is wrong */
export function CodeInput({ open }: { open: (s: string) => Bi | null }) {
  const t = useT(), { lang } = useUi(), [s, setS] = useState(''), [err, setErr] = useState<Bi | null>(null);
  return <form class="codein" onSubmit={e => { e.preventDefault(); setErr(open(s)); }}><label>{t('havecode')}<span class="row"><input dir="ltr" value={s} spellcheck={false} autocapitalize="off" autocomplete="off" aria-invalid={!!err} placeholder="3.10:OA=320" onInput={e => { setS((e.target as HTMLInputElement).value); setErr(null); }} /><button>{t('open')}</button></span></label>{err && <p class="bad" role="alert" lang={lang}><Rich t={err} /></p>}</form>;
}
