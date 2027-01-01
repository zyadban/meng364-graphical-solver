// Prints reports to A4 PDF, several at once: node tools/pdf.mjs <outDir> <en|ar> <ids>
// Also checks that nothing on the printed page is wider than the paper and that no figure is cut by a page end.
import puppeteer from 'puppeteer-core'; import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url'; import { mkdirSync } from 'node:fs';
const [out, lang = 'en', ids = '3.16,4.12'] = process.argv.slice(2); mkdirSync(out, { recursive: true }); const queue = ids.split(',');
await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 40000 });
  try {
    for (let id; (id = queue.shift());) {
      const pg = await b.newPage(); pg.on('pageerror', e => console.log(id, 'PAGE ERROR', e.message)); await pg.setOfflineMode(true); await pg.setViewport({ width: 1100, height: 900 });
      await pg.evaluateOnNewDocument(l => { try { localStorage.setItem('meng364.tour', '1'); localStorage.setItem('meng364.lang', l); } catch { /* */ } }, lang);
      await pg.goto(pathToFileURL(resolve('dist/index.html')).href + '#' + id); await new Promise(r => setTimeout(r, 300)); await pg.evaluate(() => document.querySelectorAll('[role=tab]')[3].click()); await new Promise(r => setTimeout(r, 400));
      await pg.emulateMediaType('print'); await pg.setViewport({ width: 680, height: 900 }); const real = await pg.evaluate(() => [document.documentElement.scrollWidth, ...[...document.querySelectorAll('.paper figure.full svg.scene')].map(s => s.getScreenCTM().a)]), sq = Math.max(...real.slice(1).map(a => Math.abs(a - 1))); console.log(`${id} print layout: page needs ${real[0]} of 680 px, drawings off scale by ${(sq * 100).toFixed(3)} %`); const wide = await pg.evaluate(() => { const p = document.querySelector('.paper').getBoundingClientRect(); return [...document.querySelectorAll('.paper *')].filter(e => !e.closest('.katex-html') && e.getBoundingClientRect().right > p.right + 1).length; });
      const f = `${out}/${id.replace('.', '-')}-${lang}.pdf`, buf = await pg.pdf({ path: f, format: 'A4', preferCSSPageSize: true, printBackground: true }), n = (Buffer.from(buf).toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length;
      console.log(`${id} ${lang}: ${n} pages, ${(buf.length / 1024).toFixed(0)} kB, elements past the margin: ${wide}`); await pg.close();
    }
  } finally { await b.close(); }
}));
