// Contact sheets of every step: node tools/sheet.mjs <outDir> <ids comma> [w h cols perSheet]
import puppeteer from 'puppeteer-core'; import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url'; import { mkdirSync } from 'node:fs';
const [out, ids, w = '1240', h = '760', cols = '2', per = '6', lang = 'en'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true }), nap = ms => new Promise(r => setTimeout(r, ms));
for (const id of ids.split(',')) {
  const pg = await b.newPage(); pg.on('pageerror', e => console.log(id, 'ERR', e.message)); await pg.setViewport({ width: +w, height: +h }); await pg.setOfflineMode(true); await pg.evaluateOnNewDocument(() => { try { localStorage.setItem('meng364.tour', '1'); } catch { /* */ } }); await pg.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await pg.goto(pathToFileURL(resolve('dist/index.html')).href + '#' + id); await nap(300); if (lang === 'ar') { await pg.click('.lang'); await nap(100); }
  const n = await pg.evaluate(() => +document.querySelector('.count').textContent.split('/')[1]), shots = [];
  await pg.evaluate(() => { document.querySelector('.top').style.display = 'none'; document.querySelector('.bar').style.display = 'none'; document.querySelector('.foot').style.display = 'none'; const s = document.createElement('style'); s.textContent = '.work{height:calc(100vh - 110px)!important}.final{display:none}.stage{padding:8px!important}'; document.head.append(s); });
  for (let i = 0; i < n; i++) { await nap(40); const over = await pg.evaluate(() => { const c = document.querySelector('.card'); return c.scrollHeight - c.clientHeight; }); shots.push([i + 1, over, await pg.screenshot({ encoding: 'base64' })]); await pg.keyboard.press(lang === 'ar' ? 'ArrowLeft' : 'ArrowRight'); }
  await pg.close();
  for (let k = 0; k * +per < n; k++) { const p2 = await b.newPage(), cw = Math.round(+w * 0.62), c = +cols; await p2.setViewport({ width: cw * c, height: 100 }); await p2.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${c},1fr);gap:2px;background:#000">${shots.slice(k * +per, (k + 1) * +per).map(s => `<img style="width:100%" src="data:image/png;base64,${s[2]}">`).join('')}`); await nap(60); await p2.screenshot({ path: `${out}/${id}-${k + 1}.png`, fullPage: true }); await p2.close(); }
  console.log(id, 'steps', n, 'text overflow px', shots.map(s => s[1]).join(' '));
}
await b.close();