import { useEffect, useRef, useState } from 'preact/hooks';
import { Key, useT } from './i18n';

const CARDS: [Key, Key][] = [['t1', 't1b'], ['t2', 't2b'], ['t3', 't3b'], ['t4', 't4b']];
/** four short cards, shown on the first visit and from the Help button */
export function Tour({ close, other, swap }: { close: () => void; other: string; swap: () => void }) {
  const t = useT(), box = useRef<HTMLDialogElement>(null), [i, setI] = useState(0), last = i === CARDS.length - 1;
  useEffect(() => { const d = box.current!; if (!d.open) { try { d.showModal(); } catch { d.setAttribute('open', ''); } } }, []);
  return <dialog class="tour" ref={box} aria-labelledby="tourh" onClose={close} onClick={e => { if (e.target === box.current) close(); }}>
    <div class="tcard">
      <p class="tnum"><span dir="ltr">{i + 1} / {CARDS.length}</span><button type="button" class="text" onClick={swap}>{other}</button></p>
      <div aria-live="polite"><h2 id="tourh">{t(CARDS[i][0])}</h2><p>{t(CARDS[i][1])}</p></div>
      <div class="row"><button type="button" class="text" onClick={close}>{t('skip')}</button>{i > 0 && <button type="button" onClick={() => setI(i - 1)}>{t('back')}</button>}<button type="button" class="main" autofocus onClick={() => last ? close() : setI(i + 1)}>{t(last ? 'start' : 'next')}</button></div>
    </div></dialog>;
}
