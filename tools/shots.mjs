// Opens dist/index.html by file:// with the network blocked and takes screenshots.
// node tools/shots.mjs <outDir> <problem> <what> [width height]   what: 0,3,7 | try | report | pdf | menu | data | ar:<step>
import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const [out = 'shots', id = '3.10', what = '0', w = '1440', h = '900'] = process.argv.slice(2);
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(existsSync);
mkdirSync(out, { recursive: true });
const b = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--allow-file-access-from-files'] });
const pg = await b.newPage(); await pg.evaluateOnNewDocument(() => { try { localStorage.setItem('meng364.tour', '1'); } catch { /* */ } }); await pg.setViewport({ width: +w, height: +h, deviceScaleFactor: 1 });
const net = [], errs = []; pg.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) net.push(r.url()); }); pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
await pg.setOfflineMode(true); await pg.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
await pg.goto(pathToFileURL(resolve('dist/index.html')).href + '#' + id); await pg.evaluate(() => document.fonts.ready); const nap = ms => new Promise(r => setTimeout(r, ms)); await nap(250);
const tab = i => pg.evaluate(k => document.querySelectorAll('[role=tab]')[k].click(), i), shot = (n, full) => pg.screenshot({ path: `${out}/${n}.png`, fullPage: !!full });
if (what.startsWith('ar')) { await pg.click('.lang'); await nap(80); }
if (what === 'try') { await tab(1); await nap(150); await shot(`${id}-try`); }
else if (what === 'report' || what === 'pdf') { await tab(2); await nap(300); if (what === 'pdf') await pg.pdf({ path: `${out}/${id}.pdf`, preferCSSPageSize: true, printBackground: true }); else await shot(`${id}-report`, true); }
else if (what === 'menu') { await pg.click('.prob'); await nap(100); await shot('menu'); }
else if (what === 'data') { await pg.click('.edit'); await nap(200); await shot(`${id}-data`); }
else for (const s of what.replace('ar:', '').split(',')) { await pg.keyboard.press('Home'); for (let i = 0; i < +s; i++) await pg.keyboard.press('ArrowRight'); if (what.startsWith('ar')) { await pg.keyboard.press('End'); } await nap(150); await shot(`${id}-${what.startsWith('ar') ? 'ar' : 's' + s}`, +h < 100); }
console.log('network requests:', net.length, 'errors:', errs.length ? errs : 'none', 'overflow x:', await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth));
await b.close();
