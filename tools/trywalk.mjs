import puppeteer from 'puppeteer-core'; import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
const out=process.argv[2]; const b=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const pg=await b.newPage(); await pg.evaluateOnNewDocument(() => { try { localStorage.setItem('meng364.tour', '1'); } catch { /* */ } }); await pg.setViewport({width:1440,height:900}); await pg.setOfflineMode(true); await pg.goto(pathToFileURL(resolve('dist/index.html')).href+'#3.10'); const nap=ms=>new Promise(r=>setTimeout(r,ms)); await nap(300);
pg.on('pageerror',e=>console.log('ERR',e.message));
await pg.evaluate(()=>document.querySelectorAll('[role=tab]')[1].click()); await nap(100);
let shots=0,prev='';
for(let g=0;g<80;g++){
 const r=await pg.evaluate(()=>{const f=[...document.querySelectorAll('form.ask')].find(f=>!f.classList.contains('good')&&!f.classList.contains('seen')); if(!f) return null; const tx=e=>{const c=e.cloneNode(true); c.querySelectorAll('.katex-html').forEach(x=>x.remove()); c.querySelectorAll('.katex-mathml mrow,.katex-mathml semantics > :not(annotation)').forEach(x=>x.remove()); return c.textContent.trim();}; return {q:tx(f.querySelector('.q')),opts:[...f.querySelectorAll('.opts button')].map(tx),num:!!f.querySelector('input'),pick:[...f.querySelectorAll('.pick button')].map(b=>b.getAttribute('aria-label')||b.textContent.trim())};});
 if(!r){ const more=await pg.evaluate(()=>{const c=document.querySelector('.ctl .main'); if(!c||c.disabled) return false; c.click(); return document.querySelector('.count').textContent;}); await nap(40); if(!more) break; continue; }
 const key=JSON.stringify(r)+await pg.evaluate(()=>document.querySelector('.count').textContent+document.querySelectorAll('form.ask').length); if(key===prev){console.log('STUCK');break;} prev=key; console.log(JSON.stringify(r));
 for(let k=0;k<3;k++){ await pg.evaluate(k=>{const f=[...document.querySelectorAll('form.ask')].find(f=>!f.classList.contains('good')&&!f.classList.contains('seen')); if(!f)return; const o=f.querySelectorAll('.opts button'); if(o.length)o[Math.min(k,o.length-1)].click(); const i=f.querySelector('input'); if(i){i.value='999';i.dispatchEvent(new Event('input',{bubbles:true}));}},k); await nap(25); await pg.evaluate(k=>{const f=[...document.querySelectorAll('form.ask')].find(f=>!f.classList.contains('good')&&!f.classList.contains('seen')); const p=f?.querySelectorAll('.pick button'); if(p?.length)p[k%p.length].click();},k); await nap(25);
  await pg.evaluate(()=>{const f=[...document.querySelectorAll('form.ask')].find(f=>!f.classList.contains('good')&&!f.classList.contains('seen')); f?.querySelector('button.main')?.click();}); await nap(25);
  const m=await pg.evaluate(()=>[...document.querySelectorAll('form.ask')].pop()?.querySelector('.msg')?.innerText.replace(/\s+/g,' ').slice(0,230)); console.log('   ',k,m);
  if(k===1&&shots<3){await pg.screenshot({path:`${out}/try-wrong${shots++}.png`});}
  if(/^Correct/.test(m||''))break; }
 await pg.evaluate(()=>[...document.querySelectorAll('form.ask button.text')].pop()?.click()); await nap(30);
}
await pg.screenshot({path:`${out}/try-end.png`});
// invalid input
await pg.evaluate(()=>document.querySelectorAll('[role=tab]')[0].click()); await pg.click('.edit'); await nap(100);
const inp=(await pg.$$('.field input'))[1]; await inp.click(); await inp.type('50'); await nap(150); await pg.screenshot({path:`${out}/invalid.png`});
console.log('fonts',await pg.evaluate(()=>[...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family+f.weight).join()));
await b.close();