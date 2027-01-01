// Finds labels that cover each other, on every step of every problem: node tools/labels.mjs [sizes lang ids], for example: node tools/labels.mjs 1440x900,1240x760 en 3.15
// Problems are shared between 4 separate browsers (a background tab does not draw), so the whole check takes a few seconds.
import puppeteer from 'puppeteer-core'; import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
const [sizes = '1440x900,1240x760', lang = 'en', only = ''] = process.argv.slice(2);
const launch = () => puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 20000 }), nap = ms => new Promise(r => setTimeout(r, ms));
const url = pathToFileURL(resolve('dist/index.html')).href, rows = [];
const ids = only ? only.split(',') : ['3.1', '3.2', '3.3', '3.4', '3.5', '3.6', '3.7', '3.8', '3.9', '3.10', '3.15', '3.16', '4.1', '4.2', '4.3', '4.4', '4.5', '4.6', '4.7', '4.8', '4.9', '4.11', '4.12'];
const jobs = sizes.split(',').flatMap(z => ids.map(id => [id, z])), long = ['4.11', '4.12', '3.16', '3.15', '3.9', '3.5'], queue = jobs.sort((a, c) => (long.includes(c[0]) ? 1 : 0) - (long.includes(a[0]) ? 1 : 0));
await Promise.all(Array.from({ length: 4 }, async () => {
  const b = await launch(), pg = await b.newPage(), seen = new Set(); let cur = ''; pg.on('pageerror', e => { const m = `${cur} PAGE ERROR ${e.message}`; if (!seen.has(m)) { seen.add(m); console.log(m); } });
  try {
  await pg.evaluateOnNewDocument(() => { try { localStorage.setItem('meng364.tour', '1'); } catch { /* */ } });
  await pg.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  for (let job; (job = queue.shift());) {
    const [id, z] = job, [w, h] = z.split('x'); cur = id; await pg.setViewport({ width: +w, height: +h }); await pg.goto('about:blank'); await pg.goto(url + '#' + id); await nap(120);
    if (lang === 'ar' && await pg.evaluate(() => document.documentElement.dir !== 'rtl')) { await pg.click('.lang'); await nap(100); }
    const res = await pg.evaluate(async key => {
      const bad = {}, n = +document.querySelector('.count').textContent.split('/')[1]; let worst = 0, total = 0, text = 0, nan = 0;
      for (let i = 1; i <= n; i++) {
        await new Promise(r => setTimeout(r, 20));
        if (/NaN|undefined|Infinity/.test(document.querySelector('.app').innerHTML.replace(/data:[^"]*/g, ''))) nan++;
        const c = document.querySelector('.card'); text = Math.max(text, c.scrollHeight - c.clientHeight);
        for (const svg of document.querySelectorAll('svg.scene')) {
          const L = [...svg.querySelectorAll('.lab')].map(g => ({ t: g.textContent, r: g.getBoundingClientRect() }));
          for (let p = 0; p < L.length; p++) for (let q = p + 1; q < L.length; q++) {
            const A = L[p].r, B = L[q].r, x = Math.min(A.right, B.right) - Math.max(A.left, B.left), y = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
            if (x > 2 && y > 4) { const a = x * y / Math.min(A.width * A.height, B.width * B.height); if (a > 0.12) { const k = `${svg.getAttribute('aria-label').slice(0, 12)}: ${L[p].t} / ${L[q].t}`; (bad[k] ??= [i, i, 0])[1] = i; bad[k][2] = Math.max(bad[k][2], a); worst = Math.max(worst, a); total++; } }
          }
        }
        document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      }
      return { n, bad, worst, total, text, nan };
    }, lang === 'ar' ? 'ArrowLeft' : 'ArrowRight');
    rows.push([id, res, z]);
  }
  } catch (e) { console.log(cur, 'FAILED', e.message.slice(0, 120)); process.exitCode = 1; } finally { await b.close(); }
}));
let all = 0;
for (const [id, r, z] of rows.sort((a, c) => ids.indexOf(a[0]) - ids.indexOf(c[0]) || (a[2] < c[2] ? 1 : -1))) { const k = Object.entries(r.bad); all += k.length; if (k.length || r.nan || only) console.log(`${id.padEnd(5)} ${z} steps ${String(r.n).padStart(2)}  text overflow ${r.text}px  NaN ${r.nan}  pairs ${k.length}` + k.sort((a, c) => c[1][2] - a[1][2]).slice(0, 6).map(([t, v]) => `\n        ${(v[2] * 100).toFixed(0)}%  steps ${v[0]}-${v[1]}  ${t}`).join('')); }
console.log(`checked ${rows.length} of ${jobs.length + rows.length - jobs.length} screens sets, ${rows.reduce((t, r) => t + r[1].n, 0)} steps; most text overflow ${Math.max(...rows.map(r => r[1].text))}px; overlapping label pairs: ${all}`);
