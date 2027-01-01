// Uses every mode of every problem like a student would, with the network off: node tools/walk.mjs [chrome|edge] [en|ar] [WxH] [ids]
// Try it yourself: every second number is answered right, the others wrong three times and then shown. Quiz: answers a) everywhere.
// Report: measures every printed vector against its own label and scale. Data panel: puts bad values in every field.
import puppeteer from 'puppeteer-core'; import { createServer } from 'vite'; import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
const [app = 'chrome', lang = 'en', size = '1366x768', only = ''] = process.argv.slice(2), [w, h] = size.split('x').map(Number), t0 = Date.now();
const exe = { chrome: 'C:/Program Files/Google/Chrome/Application/chrome.exe', edge: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' }[app];
const v = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' }), { PROBLEMS } = await v.ssrLoadModule('/src/problems/index.ts'), { solve, defaults } = await v.ssrLoadModule('/src/core/problem.ts');
const jobs = PROBLEMS.filter(p => !only || only.split(',').includes(p.id)).map(pb => {
  const s = solve(pb, defaults(pb)).s;
  return { id: pb.id, asks: s.steps.map(x => x.asks.map(a => ({ val: a.val, ang: a.ang, spin: a.spin, ch: !!a.choices }))), vals: Object.fromEntries(Object.values(s.q).map(q => [q.k, Math.abs(q.val)])), names: pb.params.map(d => d.k) };
}).sort((a, c) => a.asks.length - c.asks.length);
await v.close();
const url = pathToFileURL(resolve(process.env.WALK_HTML ?? 'dist/index.html')).href, rows = [], faults = [];

/* runs inside the page */
const inPage = async job => {
  const nap = (ms = 0) => new Promise(r => setTimeout(r, ms)), $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], bad = [], out = {};
  const dirty = at => { const m = /NaN|undefined|Infinity|\[object/.exec($('.app').innerHTML.replace(/data:[^"]*/g, '')); if (m) bad.push(`${at}: shows ${m[0]}`); };
  const wide = at => { const d = document.documentElement.scrollWidth - innerWidth; if (d > 0) bad.push(`${at}: page is ${d}px too wide`); };
  const until = async f => { for (let i = 0; i < 200; i++) { const r = f(); if (r) return r; await nap(5); } return null; };
  const type = async (e, s) => { e.value = s; e.dispatchEvent(new Event('input', { bubbles: true })); await nap(); }, tab = async i => { $$('[role=tab]')[i].click(); await nap(30); };

  /* ---- try it yourself ---- */
  await tab(1); let n = 0, right = 0, shown = 0, tested = 0; const openForm = () => $$('form.ask').find(f => !f.classList.contains('good') && !f.classList.contains('seen'));
  for (let s = 0; s < job.asks.length; s++) {
    if (+$('.count').textContent.split('/')[0] !== s + 1) { bad.push(`try it: expected step ${s + 1}, is ${$('.count').textContent}`); break; }
    for (let q = 0; q < job.asks[s].length; q++) {
      const a = job.asks[s][q], at = `try it step ${s + 1} question ${q + 1}`; let f = openForm(); if (!f) { bad.push(`${at}: not offered`); break; } n++;
      const send = async () => { $('button.main', f).click(); await nap(); await nap(); }, msg = () => $('.msg', f)?.textContent.trim() ?? '';
      const pick = async off => { if (a.ang !== undefined) { const l = $$('.pick button', f), d = b => Math.abs(((parseFloat(b.getAttribute('aria-label')) - a.ang - off) % 360 + 540) % 360 - 180); l.sort((x, y) => d(x) - d(y))[0].click(); } else if (a.spin) $$('.pick button', f)[(a.spin > 0) === !off ? 0 : 1].click(); await nap(); };
      if (!tested++) { await send(); if (!msg()) bad.push(`${at}: empty answer gives no message`); }
      if (a.ch) { const k = $$('.opts button', f).length; for (let i = 0; i < k && !f.classList.contains('good'); i++) { $$('.opts button', f)[i].click(); await nap(); await send(); if (!f.classList.contains('good') && !msg()) bad.push(`${at}: wrong choice gives no message`); } if (f.classList.contains('good')) right++; else bad.push(`${at}: no choice is right`); }
      else {
        const wrong = n % 2 === 0;
        if (!wrong) { if (a.val !== undefined) await type($('input', f), String(+a.val.toPrecision(4))); await pick(0); await send(); if (f.classList.contains('good')) right++; else { bad.push(`${at}: right answer ${a.val} refused: ${msg()}`); } }
        if (!f.classList.contains('good')) { for (let i = 0; i < 3; i++) { if (a.val !== undefined) await type($('input', f), String(+(a.val * (i ? 1.3 : 7) + Math.abs(a.val) + 5.37).toPrecision(4))); await pick(180); await send(); if (f.classList.contains('good')) bad.push(`${at}: wrong answer accepted`); if (!msg()) bad.push(`${at}: wrong answer gives no message`); } const b = $$('button.text', f).pop(); if (b) { b.click(); shown++; } else if (!f.classList.contains('good')) bad.push(`${at}: no button to show the step`); await nap(); }
      }
      dirty(at);
    }
    if (!await until(() => !$('.ctl .main').disabled)) { bad.push(`try it: step ${s + 1} cannot continue`); break; }
    dirty(`try it step ${s + 1}`); wide(`try it step ${s + 1}`); $('.ctl .main').click(); await nap(2);
  }
  const sc = await until(() => $('.score b')); if (!sc) bad.push('try it: no score at the end'); out.tryit = `${n} asked, ${right} right, ${shown} shown, score ${sc?.textContent}`;

  /* ---- quiz ---- */
  await tab(2); const count = await until(() => $$('.qtrack button').length); let good = 0;
  for (let i = 0; i < count; i++) { const o = $$('.polys button, .opts button'); if (o.length < 2) bad.push(`quiz ${i + 1}: ${o.length} options`); if ($$('.polys svg').some(s => !$('.ln', s))) bad.push(`quiz ${i + 1}: empty picture`); o[0].click(); await nap(); $('form button.main').click(); await nap(); if (!$('.explain')) bad.push(`quiz ${i + 1}: no explanation`); if ($('.explain .yes')) good++; if (!$('button.hit')) bad.push(`quiz ${i + 1}: right answer not marked`); dirty(`quiz ${i + 1}`); wide(`quiz ${i + 1}`); $('.ctl .main').click(); await nap(2); }
  const qs = $('.score b')?.textContent.replace(/\s/g, ''); if (qs !== `${good}/${count}`) bad.push(`quiz: score ${qs}, counted ${good}/${count}`); out.quiz = qs;

  /* ---- report: every vector on the page is measured and compared with its label, its scale and the answer ---- */
  await tab(3); await until(() => $('.paper .rfigs figure')); dirty('report'); let meas = 0, worst = 0;
  for (const fig of $$('.paper figure.full')) {
    const svg = $('svg.scene', fig), ctm = svg.getScreenCTM(), mm = Math.hypot(ctm.a, ctm.b) * 25.4 / 96 /* as really laid out on the page */, sTex = $('.scale .tex', fig)?.textContent ?? '', m = /^\s*([\d.]+)[^=]*=\s*([\d.]+)/.exec(sTex), k = m ? +m[2] / +m[1] : NaN; if (!(k > 0)) { bad.push(`report: no scale on ${svg.getAttribute('aria-label')}`); continue; }
    for (const g of $$('g:not(.lab)', svg)) { const key = [...g.classList].find(c => c.startsWith('k-'))?.slice(2), hit = $('.hit', g); if (!key || !hit || !(key in job.vals)) continue; const L = hit.getTotalLength() * mm, want = job.vals[key] * k, e = Math.abs(L - want); if (want < 0.3 && L < 0.5) continue; meas++; worst = Math.max(worst, e); if (e > 0.1 + want * 0.001) bad.push(`report: ${key} measures ${L.toFixed(2)} mm, should be ${want.toFixed(2)} mm`);
      const lab = [...g.parentNode.querySelectorAll('.lab.k-' + CSS.escape(key))].map(x => /^([\d.]+) mm$/.exec([...x.querySelectorAll('text')].pop()?.textContent ?? '')?.[1]).find(Boolean); if (lab && Math.abs(+lab - want) > 0.02 + want * 0.001) bad.push(`report: ${key} is labelled ${lab} mm, should be ${want.toFixed(2)}`); }
  }
  out.report = `${meas} vectors, worst ${worst.toFixed(3)} mm`; if (!meas) bad.push('report: nothing measured');

  /* ---- bad values in every field ---- */
  await tab(0); if (!$('aside.data')) { $('.edit').click(); await nap(20); } const res = {}; const fields = () => $$('aside.data .field'), reset = async () => { $('aside.data .row button').click(); await nap(5); };
  for (let i = 0; i < fields().length; i++) {
    if (!$('input', fields()[i])) continue;
    for (const s of ['', 'abc', '0', '-7', '1e9', '0.000001', '179.99']) {
      await type($('input', fields()[i]), s); await nap(2); const f = fields()[i], err = $('section.error'), at = `${job.names[i]} = "${s}"`, text = err ? $$('p', err)[0].textContent.trim() : '';
      const said = text || $('.why', f)?.textContent.trim() || ''; dirty(at); if (err && text.length < 15) bad.push(`${at}: message too short: ${text}`); if (err && !$('aside.data .field.bad')) bad.push(`${at}: error without a marked field`);
      if (!err && f.classList.contains('bad') && !said) bad.push(`${at}: marked, but not explained`); if ((s === '' || s === 'abc') && !f.classList.contains('bad')) bad.push(`${at}: accepted`); if (!err && !await until(() => $('svg.scene'))) bad.push(`${at}: blank screen`);
      const c = err ? 'refused' : said ? 'asked for a number' : 'solved'; res[c] = (res[c] ?? 0) + 1;
    }
    await reset(); await until(() => !$('section.error'));
  }
  if ($('section.error')) bad.push('slide values do not come back'); out.inputs = Object.entries(res).map(x => x.join(' ')).join(', ').replace(/([a-z ]+) (\d+)/g, '$2 $1'); return { out, bad };
};
await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, async () => {
  const b = await puppeteer.launch({ executablePath: exe, headless: true, protocolTimeout: 60000 }); let cur = '';
  try {
    const pg = await b.newPage(); pg.on('pageerror', e => faults.push(`${cur} PAGE ERROR ${(e.stack ?? e.message).split('\n').slice(0, 5).join(' < ')}`)); pg.on('request', r => { if (/^(https?|wss?):/.test(r.url())) faults.push(`${cur} asks the network for ${r.url()}`); });
    await pg.setOfflineMode(true); await pg.setViewport({ width: w, height: h, isMobile: w < 600, hasTouch: w < 600 }); await pg.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await pg.evaluateOnNewDocument(l => { try { localStorage.setItem('meng364.tour', '1'); localStorage.setItem('meng364.lang', l); } catch { /* */ } }, lang);
    for (let job; (job = jobs.pop());) { cur = job.id; await pg.goto('about:blank'); await pg.goto(url + '#' + job.id); await new Promise(r => setTimeout(r, 150)); try { const r = await pg.evaluate(inPage, job); rows.push([job.id, r.out]); faults.push(...r.bad.map(x => `${job.id} ${x}`)); } catch (e) { faults.push(`${job.id} FAILED ${e.message.slice(0, 200)} ${(e.stack ?? '').split('\n').slice(1, 3).join(' ')}`); } }
  } finally { await b.close(); }
}));
const num = x => x.split('.').reduce((t, n) => t * 100 + +n, 0);
if (only || process.env.WALK_ROWS) for (const [id, o] of rows.sort((a, c) => num(a[0]) - num(c[0]))) console.log(`${id.padEnd(5)} try it: ${o.tryit} | quiz ${o.quiz} | report: ${o.report} | inputs: ${o.inputs}`);
const mm = Math.max(...rows.map(r => +/worst ([\d.]+)/.exec(r[1].report)[1])), nv = rows.reduce((t, r) => t + parseInt(r[1].report), 0);
console.log(`${app} ${lang} ${size}: ${rows.length} problems, ${nv} printed vectors measured, worst ${mm} mm, ${faults.length} faults, ${((Date.now() - t0) / 1000).toFixed(0)} s`); for (const f of faults.slice(0, 60)) console.log('  ', f);
process.exit(faults.length ? 1 : 0);
