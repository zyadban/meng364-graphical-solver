// Screenshots of any state: node tools/modes.mjs <outDir> <width>x<height> <en|ar> <list>
// list: name=code[;click selector][;wait] separated by spaces, for example: quiz=Q3.10-7F3KD "ans=Q3.10-7F3KD;.polys button;form .main"
import puppeteer from 'puppeteer-core'; import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url'; import { mkdirSync } from 'node:fs';
const [out, size, lang, ...list] = process.argv.slice(2), [w, h] = size.split('x').map(Number), nap = ms => new Promise(r => setTimeout(r, ms)); mkdirSync(out, { recursive: true });
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 20000 });
try {
  const pg = await b.newPage(); pg.on('pageerror', e => console.log('PAGE ERROR', e.message)); pg.on('request', r => { if (/^https?:/.test(r.url())) console.log('NETWORK', r.url()); });
  await pg.setViewport({ width: w, height: h, isMobile: w < 600, hasTouch: w < 600, deviceScaleFactor: 1 }); await pg.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  for (const item of list) {
    const k = item.indexOf('='), name = item.slice(0, k), [code, ...clicks] = item.slice(k + 1).split(';'), first = name.startsWith('tour');
    await pg.evaluateOnNewDocument((l, t) => { try { localStorage.setItem('meng364.lang', l); if (t) localStorage.removeItem('meng364.tour'); else localStorage.setItem('meng364.tour', '1'); } catch { /* */ } }, lang, first);
    await pg.goto('about:blank'); await pg.goto(pathToFileURL(resolve('dist/index.html')).href + (code ? '#' + code : '')); await nap(250);
    for (const c of clicks) { if (/^\d+$/.test(c)) await pg.evaluate(y => scrollTo(0, y), +c); else await pg.evaluate(s => { const m = /^(.*)@(\d+)$/.exec(s), l = document.querySelectorAll(m ? m[1] : s), e = l[m ? +m[2] : 0]; if (!e) throw new Error('no ' + s); e.click(); }, c); await nap(90); }
    const d = await pg.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight]);
    await pg.screenshot({ path: `${out}/${name}.png` }); console.log(name, 'side scroll', d[0], 'page height', d[1]);
  }
} finally { await b.close(); }
