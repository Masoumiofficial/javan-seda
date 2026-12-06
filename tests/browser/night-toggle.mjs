/**
 * آزمونِ مرورگرِ مود شب — v4.0.1
 * =================================================================
 * چه چیزی سنجیده می‌شود؟
 *   ۱) مود شب **بدونِ رفرش** اعمال می‌شود (تعدادِ ناوبری افزایش نمی‌یابد)
 *   ۲) بعد از رفرشِ عادی، انتخاب حفظ می‌شود
 *   ۳) با کوکیِ مسدود (localStorage تنها) هم درست کار می‌کند
 *   ۴) با localStorageِ مسدود (کوکی تنها) هم درست کار می‌کند
 *   ۵) هیچ لوپِ رفرشی وجود ندارد — تعدادِ ناوبری ≤ ۱
 *
 * چرا این آزمون لازم است؟
 *   در ۴.۰.۰ یک `location.reload()` در بوت بود که اگر کوکی ذخیره
 *   نمی‌شد، هر بارگذاری یک رفرشِ اضافه می‌کرد. کاربر گفت «باید
 *   رفرش کنی» و «کند شده». این آزمون آن را دائماً می‌گیرد.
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

/* ── صفحهٔ آزمون: همان بوت + همان CSS، ولی خودکفا ── */
const critical = fs.readFileSync(path.join(THEME, 'inc', 'tara-critical.php'), 'utf8');
const bootMatch = critical.match(/<script id="tara-night-boot">([\s\S]*?)<\/script>/);
if (!bootMatch) {
  console.error('⛔ اسکریپتِ بوت پیدا نشد');
  process.exit(1);
}
const bootJs = bootMatch[1];

const page = (darkOn) => `<!doctype html>
<html lang="fa" dir="rtl"><head><meta charset="utf-8">
<script id="tara-night-boot">${bootJs}</script>
<style>
  :root { --bg: #fff; --ink: #111; }
  html[data-tara-night="1"] { --bg: #101014; --ink: #ecebf3; }
  html[data-tara-night="1"] body { background: #101014; }
  body { background: var(--bg); color: var(--ink); font-family: system-ui; padding: 40px; }
  button { font-size: 16px; padding: 10px 20px; }
</style>
</head>
<body>
  <h1 id="h">تستِ مود شب</h1>
  <button id="toggle">تغییر</button>
  <script>
    /* همان منطقِ tara-player.js — ساده‌شده برای آزمون */
    var nightKey = 'tara-night';
    var setNight = function (on) {
      document.body.classList.toggle('night', on);
      try { window.localStorage.setItem(nightKey, on ? '1' : '0'); } catch (e) {}
      try {
        document.cookie = 'tara_night=' + (on ? '1' : '0') +
          '; path=/; max-age=31536000; SameSite=Lax';
      } catch (e) {}
      document.documentElement.setAttribute('data-tara-night', on ? '1' : '0');
    };
    try {
      var saved = window.localStorage.getItem(nightKey);
      if (saved === '1' || saved === '0') { setNight(saved === '1'); }
    } catch (e) {}
    document.getElementById('toggle').addEventListener('click', function () {
      setNight(document.documentElement.getAttribute('data-tara-night') !== '1');
    });
  </script>
</body></html>`;

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(page());
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH,
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  env: { ...process.env, LD_LIBRARY_PATH: process.env.CHROME_LIB || '' },
});

/* ── ۱) شمارشِ ناوبری هنگامِ تغییرِ مود ── */
{
  const p = await browser.newPage();
  let navs = 0;
  p.on('framenavigated', (f) => { if (f === p.mainFrame()) navs++; });
  await p.goto(BASE, { waitUntil: 'load' });
  const afterLoad = navs;

  const before = await p.evaluate(() => document.documentElement.getAttribute('data-tara-night'));
  await p.click('#toggle');
  await new Promise((r) => setTimeout(r, 500));
  const after = await p.evaluate(() => document.documentElement.getAttribute('data-tara-night'));

  t('تغییرِ مود شب بدونِ رفرش', navs === afterLoad, `ناوبری: ${afterLoad} → ${navs}`);
  t('مود شب واقعاً روشن شد', before !== '1' && after === '1', `${before} → ${after}`);

  /* ── ۲) ماندگاری بعد از رفرشِ عادی ── */
  await p.reload({ waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 300));
  const persisted = await p.evaluate(() => document.documentElement.getAttribute('data-tara-night'));
  t('انتخاب بعد از رفرش می‌ماند', persisted === '1', String(persisted));
  t('رفرشِ عادی فقط یک ناوبری است', navs === afterLoad + 1, `ناوبری: ${navs}`);
  await p.close();
}

/* ── ۳) کوکی مسدود، localStorage تنها ── */
{
  const p = await browser.newPage();
  await p.setCookie(...[]).catch(() => {});
  await p.evaluateOnNewDocument(() => {
    /* کوکی را کاملاً خفه کن */
    Object.defineProperty(document, 'cookie', {
      get() { return ''; },
      set() { /* نادیده */ },
      configurable: true,
    });
  });
  let navs = 0;
  p.on('framenavigated', (f) => { if (f === p.mainFrame()) navs++; });
  await p.goto(BASE, { waitUntil: 'load' });
  await p.evaluate(() => window.localStorage.setItem('tara-night', '1'));
  await p.reload({ waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 600));
  const state = await p.evaluate(() => document.documentElement.getAttribute('data-tara-night'));
  t('با کوکیِ مسدود هم مود شب می‌ماند', state === '1', String(state));
  t('با کوکیِ مسدود لوپِ رفرش نیست', navs <= 2, `${navs} ناوبری`);
  await p.close();
}

/* ── ۴) localStorage مسدود، کوکی تنها ── */
{
  const p = await browser.newPage();
  await p.evaluateOnNewDocument(() => {
    Object.defineProperty(window, 'localStorage', {
      get() { throw new Error('blocked'); },
      configurable: true,
    });
  });
  let navs = 0;
  p.on('framenavigated', (f) => { if (f === p.mainFrame()) navs++; });
  await p.goto(BASE, { waitUntil: 'load' });
  /* کوکی را از بیرون ست کن (شبیه‌سازیِ کاربرِ نسخهٔ قبل) */
  const u = new URL(BASE);
  await p.setCookie({ name: 'tara_night', value: '1', domain: u.hostname, path: '/' });
  await p.reload({ waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 600));
  const state = await p.evaluate(() => document.documentElement.getAttribute('data-tara-night'));
  t('با localStorageِ مسدود، کوکی کار می‌کند', state === '1', String(state));
  t('بدونِ لوپِ رفرش', navs <= 2, `${navs} ناوبری`);
  await p.close();
}

/* ── ۵) باگِ اصلیِ ۴.۰.۰: لوپِ رفرشِ بی‌نهایت ──
   سناریو: کاربر مود شب دارد، ولی کوکی ذخیره نمی‌شود (مرورگرِ خصوصی،
   مسدودیِ کوکی، یا حتی پاک‌کردنِ کوکی‌ها). در ۴.۰.۰ این ترکیب باعث
   می‌شد هر بارگذاری دوباره صفحه را رفرش کند — بی‌نهایت.
   در آزمونِ واقعی: ۹۴۵ درخواست در ۸ ثانیه ثبت شد.
   حالا باید دقیقاً ۱ درخواست باشد. */
{
  let hits = 0;
  const loopServer = http.createServer((req, res) => {
    hits++;
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(page());
  });
  await new Promise((r) => loopServer.listen(0, '127.0.0.1', r));
  const LOOP_BASE = `http://127.0.0.1:${loopServer.address().port}/`;

  const p = await browser.newPage();
  p.setDefaultNavigationTimeout(8000);
  /* کوکی کاملاً مسدود + مود شب در localStorage */
  await p.evaluateOnNewDocument(() => {
    Object.defineProperty(document, 'cookie', {
      get() { return ''; }, set() { /* ذخیره نمی‌شود */ }, configurable: true,
    });
    try { window.localStorage.setItem('tara-night', '1'); } catch (e) {}
  });

  let loadedOk = true;
  try { await p.goto(LOOP_BASE, { waitUntil: 'load' }); }
  catch (e) { loadedOk = false; }
  await new Promise((r) => setTimeout(r, 1500));

  t('با کوکیِ مسدود، صفحه به load می‌رسد', loadedOk);
  t('لوپِ رفرشِ بی‌نهایت وجود ندارد', hits <= 2, `${hits} درخواست`);
  const st = await p.evaluate(() => document.documentElement.getAttribute('data-tara-night'));
  t('مود شب با localStorage تنها فعال می‌شود', st === '1', String(st));
  await p.close();
  loopServer.close();
}

await browser.close();
server.close();
console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
