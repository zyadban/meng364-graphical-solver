// Fills the delivery folder: node tools/deliver.mjs   (run "npm run build" first)
// delivery/index.html is the built tool, delivery/README.pdf is README.md on one A4 page.
import puppeteer from 'puppeteer-core'; import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
mkdirSync('delivery', { recursive: true }); copyFileSync('dist/index.html', 'delivery/index.html');
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'), inl = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*]+)\*/g, '<i>$1</i>').replace(/https:\/\/[^\s<]+/g, '<a href="$&">$&</a>');
let html = '', list = ''; const end = () => { if (list) html += `</${list}>`; list = ''; };
for (const l of readFileSync('README.md', 'utf8').split(/\r?\n/)) {
  const h = /^(#+) (.*)/.exec(l), u = /^- (.*)/.exec(l), o = /^\d+\. (.*)/.exec(l), want = u ? 'ul' : o ? 'ol' : ''; if (want !== list) { end(); if (want) html += `<${list = want}>`; }
  if (h) html += `<h${h[1].length}>${inl(h[2])}</h${h[1].length}>`; else if (want) html += `<li>${inl((u ?? o)[1])}</li>`; else if (l.trim()) html += `<p>${inl(l)}</p>`;
}
end();
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const pg = await b.newPage(); await pg.setContent(`<html lang="en"><title>MENG 364 Graphical Solver</title><style>@page{size:A4;margin:17mm 19mm}body{font:10.6pt/1.42 "Segoe UI",Arial,sans-serif;color:#1c2733;margin:0}h1{font-size:19pt;margin:0 0 6pt}h2{font-size:12.5pt;margin:12pt 0 3pt}p{margin:0 0 5pt}ul,ol{margin:0 0 5pt;padding-left:17pt}li{margin:0 0 2pt}code{font:9.8pt Consolas,monospace;background:#eef2f5;padding:0 3pt;border-radius:2pt}body>p:last-child{margin-top:12pt;color:#55626f;font-size:9pt}</style><body>${html}</body></html>`);
  const buf = await pg.pdf({ path: 'delivery/README.pdf', preferCSSPageSize: true, printBackground: true }); const n = (Buffer.from(buf).toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length; console.log('README.pdf pages:', n); if (n !== 1) process.exitCode = 1;
} finally { await b.close(); }
