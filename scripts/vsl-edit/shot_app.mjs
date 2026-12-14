/* Print da Home do app atual (para o mockup dos inserts das VSLs).
   Uso: (cd site && python3 -m http.server 8765) e depois
        node scripts/vsl-edit/shot_app.mjs scripts/vsl-edit/assets/app-home.png
   Viewport 390×812 (a tela do mockup é 420×910, menos 36 px da barra de status), escala 2, relógio fixo às 7h30 ("Bom dia"). Libera só o front (?unlock= funciona só em localhost). */
import { createRequire } from 'module';
const { chromium } = createRequire('/usr/lib/node_modules/')('playwright');

const out = process.argv[2] || 'scripts/vsl-edit/assets/app-home.png';
const B = process.env.BASE || 'http://localhost:8765';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' });
const p = await ctx.newPage();
await p.clock.setFixedTime(new Date('2026-12-15T07:30:00-03:00'));
await p.goto(`${B}/app/?unlock=front`);
await p.evaluate(() => { localStorage.setItem('eb_welcome', '1'); localStorage.setItem('eb_quiz', JSON.stringify({ nome: 'Linda', r: {} })); });
await p.goto(`${B}/app/#hoje`);
await p.waitForSelector('#start');
for (let k = 0; k < 6 && await p.$('.modal-box [data-next]'); k++) { await p.click('.modal-box [data-next]'); await p.waitForTimeout(250); }
await p.waitForTimeout(800);   // imagens e fontes
await p.screenshot({ path: out });
console.log('ok', out);
await b.close();
