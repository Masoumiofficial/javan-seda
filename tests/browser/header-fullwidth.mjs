/**
 * آزمونِ هدرِ تمام‌عرض — v4.0.1
 * =================================================================
 * درخواستِ مالک: «منو هدر رو تو دسکتاپ تمام صفحه کن، کمی از گوشه‌ها
 * فاصله بگیره».
 *
 * قبل: هدر داخلِ `.tarlanweb_center` بود که در دسکتاپ `max-width`
 *      ۱۳۰۰px دارد ⇒ هدر از لبه‌ها فاصلهٔ زیادی می‌گرفت.
 * بعد:  در ≥۸۰۱px، ظرفِ هدر ۱۰۰٪ با سقفِ ۱۶۸۰px و ۲۰px فاصله.
 *
 * نکتهٔ مهم: آزمون باید ثابت کند **موبایل تغییر نکرده** — چون مالک
 * صریحاً گفت طراحیِ موبایل نباید دست بخورد.
 */
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const THEME = path.join(ROOT, 'taranehyar');

let pass = 0;
let fail = 0;
const t = (name, ok, detail = '') => {
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};

/* ── CSSِ واقعیِ هدر را از header.php بردار ── */
const headerPhp = fs.readFileSync(path.join(THEME, 'header.php'), 'utf8');
const m = headerPhp.match(/<style[^>]*id="ab-header-critical"[^>]*>([\s\S]*?)<\/style>/);
if (!m) { console.error('⛔ استایلِ ab-header-critical پیدا نشد'); process.exit(1); }
const headerCss = m[1];

/* ── CSSِ پایهٔ سایت که عرضِ .tarlanweb_center را تعیین می‌کند ── */
const styleCss = fs.readFileSync(path.join(THEME, 'style.css'), 'utf8');
const centerRule = styleCss.match(/\.tarlanweb_center\s*\{[^}]*\}/);
console.log(`ℹ CSSِ هدر: ${headerCss.length} بایت`);
console.log(`ℹ قاعدهٔ .tarlanweb_center: ${centerRule ? centerRule[0].slice(0, 120) : 'پیدا نشد'}\n`);

const HTML = `<!doctype html>
<html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  *, *::before, *::after { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui; }
  /* همان قاعده‌ای که در style.css عرضِ محتوا را محدود می‌کند */
  .tarlanweb_center { width: 100%; max-width: 1300px; margin: 0 auto; }
  /* قاعدهٔ هدر از خودِ header.php */
  ${headerCss}
  /* چیدمانِ سادهٔ داخلِ هدر برای سنجش */
  #header .logo_top { float: right; }
  #header .menu_right { float: left; }
  #header::after { content: ""; display: table; clear: both; }
  .spacer { height: 400px; }
</style>
</head>
<body>
  <header id="header">
    <div class="tarlanweb_center">
      <div class="logo_top"><figure><a href="#">لوگو</a></figure></div>
      <nav class="menu_right"><a href="#">خانه</a> <a href="#">آهنگ‌ها</a> <a href="#">هنرمندان</a></nav>
    </div>
  </header>
  <main class="tarlanweb_center"><div class="spacer">محتوا</div></main>
</body></html>`;

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(HTML);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH,
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  env: { ...process.env, LD_LIBRARY_PATH: process.env.CHROME_LIB || '' },
});

const page = await browser.newPage();

/* عرض‌ها: ۳۶۰ (موبایل) · ۸۰۰ (مرزِ موبایل) · ۸۰۱ (اولین پیکسلِ دسکتاپ) · ۱۲۰۰ · ۱۴۴۰ · ۱۹۲۰ */
const widths = [360, 800, 801, 1200, 1440, 1920];
const results = {};

for (const w of widths) {
  await page.setViewport({ width: w, height: 900, deviceScaleFactor: 1 });
  await page.goto(BASE, { waitUntil: 'load' });
  results[w] = await page.evaluate(() => {
    const center = document.querySelector('#header > .tarlanweb_center');
    const header = document.getElementById('header');
    const main = document.querySelector('main.tarlanweb_center');
    const r = center.getBoundingClientRect();
    const hr = header.getBoundingClientRect();
    const mr = main.getBoundingClientRect();
    const cs = getComputedStyle(center);
    return {
      headerW: Math.round(hr.width),
      centerW: Math.round(r.width),
      centerLeft: Math.round(r.left),
      centerRight: Math.round(window.innerWidth - r.right),
      paddingL: Math.round(parseFloat(cs.paddingLeft) || 0),
      paddingR: Math.round(parseFloat(cs.paddingRight) || 0),
      mainW: Math.round(mr.width),
      vw: window.innerWidth,
      docW: document.documentElement.scrollWidth,
    };
  });
}

console.log('عرض | هدر | ظرفِ هدر | فاصله چپ/راست | padding | محتوا | سرریز');
for (const w of widths) {
  const r = results[w];
  console.log(
    `${String(w).padStart(4)} | ${String(r.headerW).padStart(4)} | ${String(r.centerW).padStart(4)} | ` +
    `${String(r.centerLeft).padStart(3)}/${String(r.centerRight).padStart(3)} | ` +
    `${r.paddingL}/${r.paddingR} | ${String(r.mainW).padStart(4)} | ${r.docW > r.vw ? '⛔' : '✓'}`
  );
}
console.log('');

/* ── دسکتاپ: تمام‌عرض با فاصلهٔ کم ── */
for (const w of [801, 1200, 1440, 1920]) {
  const r = results[w];
  /* سقفِ ۱۶۸۰px: در ۱۹۲۰ عرضِ ظرف ۱۶۸۰ است، پس فاصله = (۱۹۲۰−۱۶۸۰)/۲ = ۱۲۰ */
  const expectedGap = w > 1680 ? (w - 1680) / 2 : 0;
  t(`در ${w}px ظرفِ هدر تمام‌عرض است`, r.centerW >= Math.min(w, 1680) - 2, `${r.centerW}px از ${w}px`);
  t(`در ${w}px فاصلهٔ افقی کم است (≤ ۲۰px + حاشیه)`, r.centerLeft <= expectedGap + 21,
    `چپ=${r.centerLeft}px، راست=${r.centerRight}px (انتظار ≤ ${expectedGap + 20})`);
  t(`در ${w}px paddingِ ۲۰px اعمال شده`, r.paddingL === 20 && r.paddingR === 20, `${r.paddingL}/${r.paddingR}`);
  t(`در ${w}px سرریزِ افقی ندارد`, r.docW <= r.vw);
}

/* ── محتوای صفحه باید دست‌نخورده بماند (۱۳۰۰px سقف) ── */
{
  const r = results[1920];
  t('محتوای صفحه در دسکتاپ همان ۱۳۰۰px مانده', r.mainW === 1300, `${r.mainW}px`);
}

/* ── موبایل: هیچ تغییری نباید بکند ──
   نکته: در موبایل `#header{display:none}` است و هدرِ موبایل
   (`#mobiles_header`) جای آن را می‌گیرد. پس سنجشِ عرضِ ظرفِ هدرِ
   دسکتاپ این‌جا صفر است و **معنایی ندارد**. چیزی که واقعاً باید
   تضمین شود این است که قاعدهٔ تازهٔ دسکتاپ در موبایل اعمال نشود و
   قاعدهٔ فاصلهٔ ۱۲px موبایل دست‌نخورده بماند. */
for (const w of [360, 800]) {
  const r = results[w];
  t(`موبایل ${w}px: قاعدهٔ تمام‌عرضِ دسکتاپ اعمال نمی‌شود`, r.paddingL === 0 && r.paddingR === 0,
    `padding=${r.paddingL}/${r.paddingR}`);
  t(`موبایل ${w}px: ظرفِ هدرِ دسکتاپ پنهان است (هدرِ موبایل جایش را می‌گیرد)`, r.centerW === 0, `${r.centerW}px`);
  t(`موبایل ${w}px: سرریزِ افقی ندارد`, r.docW <= r.vw);
}

/* ── قاعدهٔ ۱۲pxِ موبایل باید در CSS دست‌نخورده باشد ── */
{
  const mobileRule = headerCss.match(/@media \(max-width: 800px\)[\s\S]*?\.tarlanweb_center\{[^}]*margin-right:12px;margin-left:12px;[^}]*\}/);
  t('قاعدهٔ فاصلهٔ ۱۲px موبایل دست‌نخورده مانده', !!mobileRule);
}

await browser.close();
server.close();
console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
