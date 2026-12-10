#!/usr/bin/env node
/**
 * آزمونِ چیدمانِ فهرستِ هنرمندان — v4.1.6
 * =================================================================
 * باگِ گزارش‌شده (دو بار): «صفحهٔ آرشیوِ هنرمند به‌هم‌ریخته می‌آید.»
 *
 * دو تشخیصِ قبلی غلط بود:
 *   ۱) در ۴.۱.۵ فکر کردم FOUC است و CSS بحرانی نوشتم — قاعده‌ام
 *      `display:grid` را به کلاسی داد که در `style.css` **هرگز**
 *      grid نبود. خودش چیدمان را خراب‌تر کرد.
 *   ۲) آزمونم فیکسچری را می‌سنجید که `tara-artist.css` را هم بار
 *      می‌کرد — چیزی که در صفحهٔ واقعی اتفاق نمی‌افتد.
 *
 * ریشهٔ واقعی: در `artist-template.php` یک `<ul>` **بدونِ کلاس** بود
 * و `li.ab-artist` فقط `height:auto` داشت. نه grid، نه float، نه
 * عرض. پس هر کارت تمامِ عرض را می‌گرفت و کارت‌ها **زیرِ هم** می‌آمدند
 * — در هر بار، نه فقط بار اول. رفرش هم درستش نمی‌کرد.
 *
 * این آزمون مارک‌آپِ واقعی را از `artist-template.php` می‌خواند.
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

const tpl = fs.readFileSync(path.join(THEME, 'artist-template.php'), 'utf8');

/* ۱) مارک‌آپ: `<ul>` باید کلاس داشته باشد. */
const hasUlClass = /<ul class="ab-artists__list">/.test(tpl);
t('لیستِ هنرمندان کلاس دارد', hasUlClass);

/* ۲) قاعدهٔ grid واقعاً در style.css باشد — نه در CSS بحرانی. */
const styleSrc = fs.readFileSync(path.join(THEME, 'style.css'), 'utf8');
const gridRule = /\.ab-artists__list\{[^}]*display:\s*grid[^}]*grid-template-columns:[^}]*minmax/s.test(styleSrc.replace(/\n/g, ''));
t('style.css قاعدهٔ grid دارد', gridRule);

/* ۳) در CSS بحرانی هیچ قاعده‌ای برای این کلاس نباشد — تکراری/ناهم‌خوان. */
const crit = fs.readFileSync(path.join(THEME, 'inc/tara-critical.php'), 'utf8');
t('CSS بحرانی قاعدهٔ متناقض ندارد', !/ab-artists__list|ab-artists__grid/.test(crit));

/* ۴) اجرای واقعی: کارت‌ها باید کنارِ هم باشند، نه زیرِ هم. */
const b = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH, headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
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
  if (u === 'file:///artists.html') {
    /* همان ساختارِ واقعیِ artist-template.php: گروه ← حرف ← ul.ab-artists__list ← li.ab-artist */
    const cards = Array.from({ length: 12 }, (_, i) => `
      <li class="ab-artist" data-ab-name="هنرمند ${i}">
        <a class="ab-artist__link" href="#">
          <span class="ab-artist__thumb"><img class="ab-artist__img" alt="" width="300" height="300"></span>
          <span class="ab-artist__name">هنرمند ${i}</span>
        </a>
      </li>`).join('');
    const html = `<!doctype html><html dir="rtl"><head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/theme/style.css"><link rel="stylesheet" href="/theme/css/tara-ui.css">
</head><body class="home"><div class="tarlanweb_center">
<div class="ab-artists">
  <div class="ab-artists__toolbar"><a class="ab-artists__chip">آ</a><a class="ab-artists__chip">ب</a></div>
  <div class="ab-artists__group"><div class="ab-artists__letter"><span class="ab-artists__letter-char">آ</span></div>
    <ul class="ab-artists__list">${cards}</ul>
  </div>
</div></div></body></html>`;
    return req.respond({ status: 200, contentType: 'text/html', body: html });
  }
  req.continue().catch(() => {});
});

const probe = () => {
  const ul = document.querySelector('.ab-artists__list');
  const lis = [...document.querySelectorAll('.ab-artists__list > li')];
  if (!ul || !lis.length) return null;
  const ur = ul.getBoundingClientRect();
  const tops = lis.map((l) => Math.round(l.getBoundingClientRect().top));
  const rows = new Set(tops).size;
  const firstRowCount = tops.filter((y) => y === tops[0]).length;
  return {
    display: getComputedStyle(ul).display,
    perRow: firstRowCount,
    rows,
    cardW: Math.round(lis[0].getBoundingClientRect().width),
    ulW: Math.round(ur.width),
    overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
  };
};

for (const [name, w] of [['۳۶۰', 360], ['۳۹۰', 390], ['۷۶۸', 768], ['۱۲۸۰', 1280]]) {
  await p.setViewport({ width: w, height: 900 });
  await p.goto('file:///artists.html', { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 100));
  const r = await p.evaluate(probe);
  const ok = r && r.display === 'grid' && r.perRow >= 2 && !r.overflowX;
  t(`${name}px — کارت‌ها کنارِ هم`, ok, r ? `grid، ${r.perRow} در ردیف، کارت ${r.cardW}px، ${r.rows} ردیف` : 'نبود');
}

await b.close();
console.log(`\n${pass} pass · ${fail} fail`);
process.exit(fail ? 1 : 0);
