// Uses the tool with the keyboard only, with browser storage blocked: node tools/keys.mjs
import puppeteer from 'puppeteer-core'; import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 20000 }), nap = (ms = 60) => new Promise(r => setTimeout(r, ms)); let bad = 0;
const ok = (what, yes, more = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'FAIL', what, more); };
try {
  const pg = await b.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message)); await pg.setViewport({ width: 1366, height: 768 });
  await pg.evaluateOnNewDocument(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }); });
  await pg.goto(pathToFileURL(resolve('dist/index.html')).href); await nap(300);
  const at = () => pg.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e); return { tag: e.tagName, cls: e.className, txt: (e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 30), ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 || s.boxShadow !== 'none', inTour: !!e.closest('dialog') }; });
  const tabTo = async (test, max = 60) => { for (let i = 0; i < max; i++) { await pg.keyboard.press('Tab'); const a = await at(); if (test(a)) return a; } return null; };
  ok('the tour opens even when storage is blocked', await pg.evaluate(() => !!document.querySelector('dialog[open]')));
  await pg.keyboard.press('Tab'); ok('focus stays inside the tour', (await at()).inTour); await pg.keyboard.press('Escape'); await nap(); ok('Escape closes the tour', await pg.evaluate(() => !document.querySelector('dialog[open]')));
  const a = await tabTo(x => /prob/.test(x.cls)); ok('Tab reaches the problem menu, with a visible ring', a?.ring); await pg.keyboard.press('Enter'); await nap(); ok('Enter opens the menu', await pg.evaluate(() => !!document.querySelector('.sheet')));
  ok('Tab reaches 3.1 in the menu', !!await tabTo(x => x.txt.startsWith('3.1'), 40)); await pg.keyboard.press('Enter'); await nap(); ok('Enter picks the problem', await pg.evaluate(() => location.hash === '#3.1'), await pg.evaluate(() => location.hash));
  await pg.evaluate(() => document.activeElement?.blur()); await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('ArrowRight'); await nap(); ok('arrow keys move through the steps', await pg.evaluate(() => document.querySelector('.count').textContent.startsWith('3 ')));
  await pg.keyboard.press('End'); await nap(); ok('End shows the results', await pg.evaluate(() => !!document.querySelector('.final')));
  const t = await tabTo(x => x.txt === 'Try it yourself'); ok('Tab reaches Try it yourself', !!t); await pg.keyboard.press('Enter'); await nap(150);
  for (let i = 0; i < 6 && !await pg.evaluate(() => document.activeElement.tagName === 'INPUT' || !!document.querySelector('form.ask')); i++) { const c = await tabTo(x => x.txt === 'Continue'); if (!c) break; await pg.keyboard.press('Enter'); await nap(); }
  const inp = await pg.evaluate(() => document.activeElement.tagName === 'INPUT') || await tabTo(x => x.tag === 'INPUT'); ok('an answer box has the focus', !!inp); await pg.keyboard.type('12'); await pg.keyboard.press('Enter'); await nap(); ok('Enter checks and a message appears', await pg.evaluate(() => !!document.querySelector('form.ask .msg')), await pg.evaluate(() => document.querySelector('form.ask .msg')?.textContent));
  const q = await tabTo(x => x.txt === 'Quiz'); ok('Tab reaches Quiz', !!q); await pg.keyboard.press('Enter'); await nap(200); const o = await tabTo(x => /^[a]\)/.test(x.txt)); ok('Tab reaches option a)', !!o); await pg.keyboard.press('Space'); await nap(); await tabTo(x => x.txt === 'Check'); await pg.keyboard.press('Enter'); await nap(); ok('the quiz answer is checked', await pg.evaluate(() => !!document.querySelector('.explain')));
  const noname = await pg.evaluate(() => [...document.querySelectorAll('button,input,select,a')].filter(e => !(e.getAttribute('aria-label') || e.textContent.trim() || e.closest('label')?.textContent.trim())).length); ok('every control has a name', noname === 0, String(noname));
  ok('no errors on the page', !errs.length, errs.join('; '));
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
