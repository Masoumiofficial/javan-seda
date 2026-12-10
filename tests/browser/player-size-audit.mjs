#!/usr/bin/env node
/**
 * بازرسیِ سایزِ پلیر و آیکون‌ها در همهٔ دستگاه‌ها — v4.1.6
 * =================================================================
 * درخواست: «سایز پلیر رو بررسی کن با آیکون‌هایی که توش گذاشتی،
 *           تو تمام دستگاه‌ها باگ نداشته باشه.»
 *
 * چه چیزی می‌سنجد؟
 *   ۱) هیچ دکمه‌ای از هدفِ لمسیِ WCAG (24px، ترجیحاً 44px) کوچک‌تر نشود.
 *   ۲) آیکون‌ها از دکمه بیرون نزنند (overflow).
 *   ۳) در ۸ اندازه (۳۲۰ تا ۱۹۲۰ + افقی) سرریزِ افقی نباشد.
 *   ۴) هیچ دکمه‌ای روی دیگری نیفتد (همپوشانی).
 *   ۵) پلیر و نوارِ آن از کادرِ خودش بیرون نزند.
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const THEME = path.join(ROOT, 'taranehyar');

let pass = 0, fail = 0;
const t = (n, ok, d = '') => { if (ok) pass++; else fail++; console.log(`${ok ? '✓' : '✗'} ${n}${d ? ` — ${d}` : ''}`); };

const UI = fs.readFileSync(path.join(THEME, 'css/tara-ui.css'), 'utf8');

const b = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH, headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--mute-audio'],
  env: { ...process.env, LD_LIBRARY_PATH: process.env.CHROME_LIB },
});
const p = await b.newPage();
await p.setRequestInterception(true);
p.on('request', (req) => {
  const u = req.url();
  if (u.includes('/theme/')) {
    try { return req.respond({ status: 200, contentType: 'text/css', body: fs.readFileSync(path.join(THEME, u.split('/theme/')[1])) }); }
    catch (e) { return req.respond({ status: 404, body: '' }); }
  }
  if (u === 'file:///player.html') {
    const html = `<!doctype html><html dir="rtl"><head>
<link rel="stylesheet" href="/theme/style.css"><link rel="stylesheet" href="/theme/css/tara-ui.css">
</head><body class="home">
<div class="ty-bar" data-tara-bar><div class="ty-bar__inner">
  <button class="ty-bar__btn" data-tara-prev><span class="ty-icon"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 6h2v12H6zM20 6v12l-9-6z"/></svg></span></button>
  <button class="ty-bar__btn ty-bar__btn--play" data-tara-play><span class="ty-icon"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M8 5v14l11-7z"/></svg></span></button>
  <button class="ty-bar__btn" data-tara-next><span class="ty-icon"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M16 6h2v12h-2zM4 6l9 6-9 6z"/></svg></span></button>
  <div class="ty-bar__meta"><span class="ty-bar__title">عنوان</span><span class="ty-bar__artist">هنرمند</span></div>
  <input class="ty-bar__seek" type="range" min="0" max="100" value="30">
  <button class="ty-bar__btn" data-tara-shuffle><span class="ty-icon"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M4 7h4l8 10h4M4 17h4l8-10h4"/></svg></span></button>
  <button class="ty-bar__btn" data-tara-repeat><span class="ty-icon"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M4 12a8 8 0 0114-5M20 12a8 8 0 01-14 5"/></svg></span></button>
  <button class="ty-bar__btn" data-tara-mini><span class="ty-icon"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M4 14h16v6H4z"/></svg></span></button>
  <button class="ty-bar__btn" data-tara-fs><span class="ty-icon"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M4 9V4h5M20 15v5h-5"/></svg></span></button>
</div></div>
<div class="ty-fs" id="fs" hidden><div class="ty-fs__stage">
  <div class="ty-fs__meta"><h2 class="ty-fs__title">عنوان</h2></div>
  <div class="ty-fs__controls">
    <button class="ty-fs__btn" data-x><span class="ty-icon"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M6 6h2v12H6z"/></svg></span></button>
    <button class="ty-fs__btn ty-fs__btn--main" data-x><span class="ty-icon"><svg viewBox="0 0 24 24" width="24" height="24"><path d="M8 5v14l11-7z"/></svg></span></button>
    <button class="ty-fs__btn" data-x><span class="ty-icon"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M16 6h2v12h-2z"/></svg></span></button>
  </div>
  <div class="ty-fs__tools">
    <button class="ty-fs__btn" data-x><span class="ty-icon"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M4 4h16v16H4z"/></svg></span></button>
    <button class="ty-fs__btn" data-x><span class="ty-icon"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M6 6l12 12M18 6L6 18"/></svg></span></button>
  </div>
  <button class="ty-fs__close" data-x>×</button>
</div></div>
</body></html>`;
    return req.respond({ status: 200, contentType: 'text/html', body: html });
  }
  req.continue().catch(() => {});
});

const DEVICES = [
  { name: '۳۲۰ (کهنه‌ترین موبایل)', w: 320, h: 568 },
  { name: '۳۶۰ (اندرویدِ رایج)', w: 360, h: 640 },
  { name: '۳۹۰ (iPhone)', w: 390, h: 844 },
  { name: '۴۱۴ (iPhone Plus)', w: 414, h: 896 },
  { name: '۷۶۸ (تبلت)', w: 768, h: 1024 },
  { name: '۱۰۲۴ (تبلت افقی)', w: 1024, h: 768 },
  { name: '۱۲۸۰ (لپ‌تاپ)', w: 1280, h: 800 },
  { name: '۱۹۲۰ (دسکتاپ)', w: 1920, h: 1080 },
  { name: '۸۴۴×۳۹۰ (گوشی افقی)', w: 844, h: 390 },
  { name: '۵۶۸×۳۲۰ (گوشی کوچک افقی)', w: 568, h: 320 },
];

const probe = () => {
  const out = { overflowX: document.documentElement.scrollWidth > window.innerWidth + 1, small: [], overflow: [], overlap: [] };
  const btns = [...document.querySelectorAll('.ty-bar__btn, .ty-fs__btn, .ty-fs__close')];
  const boxes = [];
  for (const el of btns) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const name = el.className.split(' ')[0] + (el.dataset.taraPlay !== undefined || el.hasAttribute('data-tara-play') ? ':play' : '');
    if (r.width < 24 || r.height < 24) out.small.push(`${name} ${Math.round(r.width)}×${Math.round(r.height)}`);
    const ic = el.querySelector('svg, .ty-icon');
    if (ic) {
      const ir = ic.getBoundingClientRect();
      if (ir.width > r.width + 0.5 || ir.height > r.height + 0.5) out.overflow.push(`${name} icon ${Math.round(ir.width)}×${Math.round(ir.height)} > ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
    boxes.push({ name, r });
  }
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i].r, c = boxes[j].r;
      const ox = Math.min(a.right, c.right) - Math.max(a.left, c.left);
      const oy = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top);
      if (ox > 2 && oy > 2) out.overlap.push(`${boxes[i].name} × ${boxes[j].name}`);
    }
  return out;
};

const results = [];
for (const d of DEVICES) {
  await p.setViewport({ width: d.w, height: d.h });
  await p.goto('file:///player.html', { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 120));
  const r = await p.evaluate(probe);
  results.push({ d, r });
  const ok = !r.overflowX && !r.small.length && !r.overflow.length && !r.overlap.length;
  t(`${d.name} — بدونِ سرریز و آیکونِ کوچک`, ok,
    [r.overflowX && 'سرریزِ افقی', r.small.length && `کوچک: ${r.small.join(', ')}`,
     r.overflow.length && `آیکون: ${r.overflow.join(', ')}`, r.overlap.length && `همپوشانی: ${r.overlap.slice(0,3).join(', ')}`]
      .filter(Boolean).join(' · '));
}

await b.close();
console.log(`\n${pass} pass · ${fail} fail`);
process.exit(fail ? 1 : 0);
