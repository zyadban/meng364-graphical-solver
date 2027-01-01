// Opens a problem, puts one value in one field and reports errors: node tools/probe.mjs <html> id:field=value[:mode] ...
import puppeteer from 'puppeteer-core'; import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
const [html, ...list] = process.argv.slice(2), nap = ms => new Promise(r => setTimeout(r, ms));
await Promise.all(list.map(async item => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 20000 });
  try {
    const [id, set = '', mode = '0'] = item.split(':'), [k, v] = set.split('='), pg = await b.newPage(), log = []; pg.on('pageerror', e => log.push((e.stack ?? e.message).split('\n').slice(0, 7).join('\n     ')));
    await pg.evaluateOnNewDocument(() => { try { localStorage.setItem('meng364.tour', '1'); } catch { /* */ } }); await pg.setViewport({ width: 1366, height: 768 }); await pg.goto(pathToFileURL(resolve(html)).href + '#' + id); await nap(200);
    await pg.evaluate(async (i, k, v) => { const nap = m => new Promise(r => setTimeout(r, m)); if (+i) { document.querySelectorAll('[role=tab]')[+i].click(); await nap(80); } if (!k) return; document.querySelector('.edit').click(); await nap(80); const e = [...document.querySelectorAll('aside.data .field input')][+k]; e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); await nap(150); }, mode, k, v);
    const s = await pg.evaluate(() => ({ err: document.querySelector('section.error')?.innerText.slice(0, 260), bad: document.querySelectorAll('.field.bad').length, svg: document.querySelectorAll('svg.scene').length, scale: document.querySelector('.paper .scale')?.textContent, html: document.querySelector('.paper .scale')?.innerHTML.slice(0, 200) }));
    console.log(item, JSON.stringify(s), log.length ? '\n     ' + log.join('\n     ') : '');
  } finally { await b.close(); }
}));
