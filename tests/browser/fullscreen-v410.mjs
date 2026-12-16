#!/usr/bin/env node
/**
 * آزمونِ مرورگرِ پنلِ تمام‌صفحه — v4.1.0
 * ====================================================================
 * این آزمون از روی چیزی می‌سنجد که کاربر واقعاً می‌بیند:
 *   • آیا پنل روی تُخسِ صفحه باز می‌شود یا زیرِ هدر می‌رود؟
 *   • آیا Escape می‌بندد، یا فوکوس در پنل گیر می‌کند؟
 *   • آیا نوارِ پیشرفت دنبالِ صدا می‌آید، یا خودش می‌لرزد؟
 *   • آیا با کلیک روی «صف»، صف باز می‌شود؟
 *
 * چرا این‌ها را نمی‌شود ایستا سنجید: چون همه‌شان رفتارِ runtime‌اند.
 * استایلِ درست داشتن یعنی هیچ؛ سوال این است که آیا با هم کار می‌کنند.
 *
 * اجرا:
 *   CHROME_PATH=... CHROME_LIB=... node tests/browser/fullscreen-v410.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { dockFromPhp } from './lib/dock-markup.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
/* dock از PHPِ واقعی — به lib/dock-markup.mjs نگاه کنید. */
const __uiPhp = fs.readFileSync(path.join(ROOT, 'taranehyar/inc/tara-ui.php'), 'utf8');
const dockHtml = dockFromPhp(__uiPhp);

let pass = 0;
let fail = 0;
const failures = [];

function t(name, ok, detail) {
  if (ok) {
    pass++;
    console.log(`  ✓ ${name}`);
  } else {
    fail++;
    failures.push(name + (detail ? ' — ' + detail : ''));
    console.log(`  ✗ ${name}${detail ? ' — ' + detail : ''}`);
  }
}

/* ───────────────────────────────────────────────────────────────────
 * محیط
 * ─────────────────────────────────────────────────────────────────── */
const CHROME = process.env.CHROME_PATH || '';
const LIB = process.env.CHROME_LIB || '';
if (!CHROME || !fs.existsSync(CHROME)) {
  console.error('CHROME_PATH تنظیم نشده یا فایل نیست: ' + CHROME);
  process.exit(2);
}
if (LIB) {
  process.env.LD_LIBRARY_PATH = LIB + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
}

const puppeteer = (await import('puppeteer-core')).default;

/* ───────────────────────────────────────────────────────────────────
 * صفحهٔ آزمایشی
 * ───────────────────────────────────────────────────────────────────
 * مارک‌آپِ PHP را نمی‌توانیم اجرا کنیم (PHP CLI نیست). پس همان
 * ساختار را دستی می‌سازیم — ولی *از همان فایل* می‌خوانیم تا اگر
 * کلاسی تغییر کرد، آزمون هم دنبالش برود.
 *
 * ⚠ این یک صرفه‌جویی است که بهایی دارد: اگر مارک‌آپِ PHP با این
 * نسخه فرق کند، آزمون سبز می‌ماند ولی محصول خراب است. به همین
 * دلیل tools/check-fullscreen.mjs به‌صورتِ ایستا همان مارک‌آپ را
 * می‌سنجد. دو آزمون، دو زاویه.
 */
const phpSrc = fs.readFileSync(path.join(ROOT, 'taranehyar/inc/tara-fullscreen.php'), 'utf8');

/* بدنهٔ HTML پنل را از بین ob_start و بستنش بیرون بکش */
function extractMarkup(src) {
  const start = src.indexOf('?>', src.indexOf('ob_start();'));
  const end = src.indexOf('<?php', start);
  if (start < 0 || end < 0) {
    return '';
  }
  return src.slice(start + 2, end);
}

const panelHtml = extractMarkup(phpSrc)
  /* حذفِ wrapperهای PHP */
  .replace(/<\?php[\s\S]*?\?>/g, '')
  /* تابع‌های PHP در attributeها را ساده کن */
  .replace(/<\?php[\s\S]*$/g, '');

const cssMain = fs.readFileSync(path.join(ROOT, 'taranehyar/css/tara-ui.css'), 'utf8');
const jsMain = fs.readFileSync(path.join(ROOT, 'taranehyar/js/tara-player.js'), 'utf8');

/* WAVِ بی‌صدا — همان ترفندِ player-modes */
function silentWav(seconds = 2, rate = 8000) {
  const n = seconds * rate;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  return buf;
}
const WAV = silentWav(2);

const PAGE = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>آزمونِ پنل</title>
<style>${cssMain}</style>
</head>
<body>
<div style="height:300px">محتوای بالا</div>

<!-- کارتِ ساده: Engine به data-tara-tracks و دکمه‌ها نیاز دارد -->
<section data-tara-player data-tara-tracks='${JSON.stringify([
  { src: '/a.wav', title: 'آهنگِ یک', artist: 'هنرمندِ یک', cover: '/cover.svg', url: '/song-1' },
  { src: '/b.wav', title: 'آهنگِ دو', artist: 'هنرمندِ دو', cover: '/cover.svg', url: '/song-2' }
])}'>
  <button type="button" data-tara-save aria-pressed="false">ذخیره</button>
  <button type="button" data-tara-play>پخش</button>
</section>

<!-- dock -->
${dockHtml}

${panelHtml}

<div class="ty-modal" data-tara-modal hidden>
  <div class="ty-modal__panel">
    <div class="ty-modal__head"><h2 class="ty-modal__title">فهرست پخش</h2>
      <button type="button" class="ty-modal__close" data-tara-modal-close aria-label="بستن"><span class="ty-icon-close"></span></button>
    </div>
    <div class="ty-modal__body"><div class="ty-modal__list" data-tara-modal-list></div></div>
  </div>
</div>

<script>${jsMain}</script>
</body>
</html>`;

const COVER = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640">
<rect width="640" height="640" fill="#3b5b8c"/>
<circle cx="320" cy="320" r="140" fill="#d6a04a"/>
</svg>`;

/* ───────────────────────────────────────────────────────────────────
 * سرور
 * ─────────────────────────────────────────────────────────────────── */
const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/' || url === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(PAGE);
    return;
  }
  if (url === '/cover.svg') {
    res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
    res.end(COVER);
    return;
  }
  if (url === '/a.wav' || url === '/b.wav') {
    const range = req.headers.range;
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      const start = m[1] ? parseInt(m[1], 10) : 0;
      const end = m[2] ? parseInt(m[2], 10) : WAV.length - 1;
      res.writeHead(206, {
        'Content-Type': 'audio/wav',
        'Accept-Ranges': 'bytes',
        'Content-Range': `bytes ${start}-${end}/${WAV.length}`,
        'Content-Length': end - start + 1
      });
      res.end(WAV.subarray(start, end + 1));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'audio/wav', 'Accept-Ranges': 'bytes', 'Content-Length': WAV.length });
    res.end(WAV);
    return;
  }
  res.writeHead(404);
  res.end('not found');
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const PORT = server.address().port;
const BASE = `http://127.0.0.1:${PORT}`;

/* ───────────────────────────────────────────────────────────────────
 * مرورگر
 * ─────────────────────────────────────────────────────────────────── */
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--autoplay-policy=no-user-gesture-required',
    '--mute-audio'
  ]
});

const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 768 });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));
page.on('console', (m) => {
  if (m.type() === 'error') {
    pageErrors.push(m.text());
  }
});

await page.goto(BASE + '/', { waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 300));

/* ⚠ درسِ آزمون: اول پنل را باز کردم و state خالی بود — چون هیچ آهنگی
 * بارگذاری نشده بود. Engine تا کسی `load` را صدا نزند هیچ آهنگی
 * ندارد و این درست است: صفحه می‌تواند چند کارت داشته باشد و هیچ‌کدام
 * نباید خودکار پخش شود (وگرنه مرورگرها بلاک می‌کنند).
 * پس آزمون باید مثلِ کاربر اول چیزی را پخش کند.
 *
 * چرا از دکمهٔ dock نه از API؟ چون مسیرِ واقعیِ کاربر همین است. */
await page.evaluate(() => {
  var card = document.querySelector('[data-tara-player]');
  var tracks = JSON.parse(card.getAttribute('data-tara-tracks'));
  window.__tracks = tracks;
  window.__card = card;
  /* autoplay=false — چون headless بدونِ gestureِ واقعی پخش را رد می‌کند
     و رویدادِ blocked می‌دهد. پایین‌تر با کلیکِ واقعیِ Puppeteer پخش
     را شروع می‌کنیم؛ همان کاری که کاربر می‌کند. */
  window.TaraPlayer.load(tracks, 0, card, false, false);
});
await new Promise((r) => setTimeout(r, 300));

/* پخش را با کلیکِ واقعی شروع کن — Engine باید با gesture کار کند. */
await page.evaluate(() => {
  var dock = document.querySelector('[data-tara-dock]');
  dock.hidden = false;
  dock.classList.add('is-visible');
});
await page.click('[data-tara-dock-toggle]');
await new Promise((r) => setTimeout(r, 400));

/* ───────────────────────────────────────────────────────────────────
 * بخش ۱: حضور و پنهان‌بودن
 * ─────────────────────────────────────────────────────────────────── */
console.log('\n── حضور ────────────────────────────────────────────────────');

const initial = await page.evaluate(() => {
  var p = document.querySelector('[data-tara-fs]');
  return {
    exists: !!p,
    hidden: p ? p.hidden : null,
    display: p ? getComputedStyle(p).display : null,
    role: p ? p.getAttribute('role') : null,
    api: !!(window.TaraPlayer && window.TaraPlayer.fullscreen)
  };
});
t('پنل در DOM هست', initial.exists);
t('در ابتدا پنهان است', initial.hidden === true);
t('display:none است', initial.display === 'none');
t('API در دسترس است', initial.api);
if (!initial.api) {
  console.log('  خطاهای صفحه:', pageErrors.slice(0, 5).join('\n  '));
  const has = await page.evaluate(() => ({
    tp: typeof window.TaraPlayer,
    eng: typeof window.TaraPlayerReload,
    keys: window.TaraPlayer ? Object.keys(window.TaraPlayer) : []
  }));
  console.log('  debug:', JSON.stringify(has));
}

/* ───────────────────────────────────────────────────────────────────
 * بخش ۲: باز شدن با دکمهٔ dock
 * ─────────────────────────────────────────────────────────────────── */
console.log('\n── باز شدن ─────────────────────────────────────────────────');

/* اول dock را آشکار کن (در آزمون hidden است و کلیک‌پذیر نیست) */
await page.evaluate(() => {
  var dock = document.querySelector('[data-tara-dock]');
  dock.hidden = false;
  dock.classList.add('is-visible');
});

/* ⚠ درسِ آزمون: اول با `b.click()` در evaluate باز کردم. این کلیک
 * فوکوس نمی‌دهد، پس `lastFocus` همان <body> می‌شد و «بازگشتِ فوکوس»
 * هرگز نمی‌توانست پاس شود. کلیکِ واقعیِ Puppeteer هم فوکوس می‌دهد
 * هم gestureِ کاربر است — همان چیزی که در دنیای واقعی رخ می‌دهد. */
await page.click('[data-tara-dock-expand]');
await new Promise((r) => setTimeout(r, 320));

const opened = await page.evaluate(() => {
  var p = document.querySelector('[data-tara-fs]');
  var r = p.getBoundingClientRect();
  return {
    hidden: p.hidden,
    top: Math.round(r.top),
    left: Math.round(r.left),
    w: Math.round(r.width),
    h: Math.round(r.height),
    z: getComputedStyle(p).zIndex,
    position: getComputedStyle(p).position,
    locked: document.documentElement.classList.contains('ty-fs-locked'),
    focus: document.activeElement ? document.activeElement.getAttribute('data-tara-fs-close') !== null : false,
    open: window.TaraPlayer.fullscreen.isOpen(),
    title: (p.querySelector('[data-tara-fs-title]') || {}).textContent
  };
});
t('پنل باز شد', opened.hidden === false);
t('تمامِ صفحه را می‌پوشاند', opened.top === 0 && opened.left === 0, `top=${opened.top} left=${opened.left}`);
t('عرض = عرضِ دیدنی', opened.w === 1024, String(opened.w));
t('ارتفاع = ارتفاعِ دیدنی', opened.h === 768, String(opened.h));
t('position:fixed', opened.position === 'fixed');
t('z-index بالاست', Number(opened.z) >= 9999);
t('اسکرولِ صفحه قفل شد', opened.locked === true);
t('فوکوس روی «بستن» است', opened.focus === true);
t('isOpen() درست است', opened.open === true);
t('عنوان از state پر شد', opened.title === 'آهنگِ یک', JSON.stringify(opened.title));
const glass = await page.evaluate(() => {
  const root = document.querySelector('[data-tara-fs]');
  const stage = root.querySelector('.ty-fs__stage');
  const control = root.querySelector('.ty-fs__btn');
  return {
    rootFilter: getComputedStyle(root).backdropFilter || getComputedStyle(root).webkitBackdropFilter,
    stageBg: getComputedStyle(stage).backgroundImage,
    stageBorder: getComputedStyle(stage).borderTopWidth,
    controlFilter: getComputedStyle(control).backdropFilter || getComputedStyle(control).webkitBackdropFilter,
  };
});
t('سطحِ پلیر شیشه‌ای و لایه‌دار است', glass.stageBorder === '1px' && glass.stageBg.includes('linear-gradient'));
t('blur روی کلِ viewport اعمال نشده', !glass.rootFilter || glass.rootFilter === 'none', String(glass.rootFilter));
t('blur فقط به کنترل‌های کوچک محدود است', !!glass.controlFilter && glass.controlFilter !== 'none', String(glass.controlFilter));

/* ───────────────────────────────────────────────────────────────────
 * بخش ۳: focus trap
 * ─────────────────────────────────────────────────────────────────── */
console.log('\n── دامِ فوکوس ──────────────────────────────────────────────');

/* آخرین عنصر، Shift+Tab → باید به اولی برود */
const trap = await page.evaluate(() => {
  var p = document.querySelector('[data-tara-fs]');
  var f = Array.prototype.slice.call(
    p.querySelectorAll('button, [href], input, [tabindex]:not([tabindex="-1"])')
  ).filter(function (el) {
    return !el.disabled && !el.hidden && el.offsetParent !== null;
  });
  return { count: f.length, first: f[0] ? f[0].className : null, last: f[f.length - 1] ? f[f.length - 1].className : null };
});
t('عناصرِ قابلِ فوکوس پیدا شدند', trap.count > 8, String(trap.count));

/* Tab از آخرین → اولی */
await page.evaluate(() => {
  var p = document.querySelector('[data-tara-fs]');
  var f = Array.prototype.slice.call(
    p.querySelectorAll('button, [href], input, [tabindex]:not([tabindex="-1"])')
  ).filter(function (el) { return !el.disabled && !el.hidden && el.offsetParent !== null; });
  f[f.length - 1].focus();
});
await page.keyboard.press('Tab');
await new Promise((r) => setTimeout(r, 60));
const afterTab = await page.evaluate(() => {
  var p = document.querySelector('[data-tara-fs]');
  var f = Array.prototype.slice.call(
    p.querySelectorAll('button, [href], input, [tabindex]:not([tabindex="-1"])')
  ).filter(function (el) { return !el.disabled && !el.hidden && el.offsetParent !== null; });
  return { atFirst: document.activeElement === f[0], el: document.activeElement ? document.activeElement.className : null };
});
t('Tab از آخرین به اولی می‌چرخد', afterTab.atFirst === true, JSON.stringify(afterTab.el));

/* بیرون از پنل نباید فوکوس‌پذیر باشد */
const outside = await page.evaluate(() => {
  var outsideBtns = document.querySelectorAll('body > section button, .ty-dock button');
  var inPanel = 0;
  for (var i = 0; i < outsideBtns.length; i++) {
    outsideBtns[i].focus();
    if (document.activeElement === outsideBtns[i]) {
      inPanel++;
    }
  }
  return { focusable: inPanel };
});
t('فوکوس به بیرون نمی‌رود (دام)', outside.focusable === 0, `${outside.focusable} دکمه`);

/* ───────────────────────────────────────────────────────────────────
 * بخش ۴: کنترل‌ها
 * ─────────────────────────────────────────────────────────────────── */
console.log('\n── کنترل‌ها ────────────────────────────────────────────────');

/* پخش — از قبل در حالِ پخش است (با کلیکِ dock شروع شد).
 * دکمهٔ پنل را دو بار می‌زنیم تا مسیرِ toggle هم آزموده شود. */
const preState = await page.evaluate(() => window.TaraPlayer.state().playing);
t('پخش از قبل در جریان است', preState === true);
const preUi = await page.evaluate(() => {
  const btn = document.querySelector('[data-tara-fs-toggle]');
  return {
    state: btn.getAttribute('data-playback-state'),
    label: btn.getAttribute('aria-label'),
    play: getComputedStyle(btn.querySelector('.ty-fs__svg--play')).display !== 'none',
    pause: getComputedStyle(btn.querySelector('.ty-fs__svg--pause')).display !== 'none',
  };
});
t('هنگام پخش، آیکونِ مکث و برچسب همگام‌اند',
  preUi.state === 'playing' && preUi.label === 'مکث' && !preUi.play && preUi.pause, JSON.stringify(preUi));

await page.evaluate(() => { document.querySelector('[data-tara-fs-toggle]').click(); });
await new Promise((r) => setTimeout(r, 200));
const afterPause = await page.evaluate(() => {
  const root = document.querySelector('[data-tara-fs]');
  const btn = root.querySelector('[data-tara-fs-toggle]');
  return {
    playing: window.TaraPlayer.state().playing,
    cls: root.classList.contains('is-playing'),
    state: btn.getAttribute('data-playback-state'),
    label: btn.getAttribute('aria-label'),
    play: getComputedStyle(btn.querySelector('.ty-fs__svg--play')).display !== 'none',
    pause: getComputedStyle(btn.querySelector('.ty-fs__svg--pause')).display !== 'none',
  };
});
t('دکمهٔ پنل واقعاً مکث کرد', afterPause.playing === false);
t('پس از مکث، کلاس/دیتا/ARIA و آیکون Play هم‌زمان‌اند',
  !afterPause.cls && afterPause.state === 'paused' && afterPause.label === 'پخش' && afterPause.play && !afterPause.pause,
  JSON.stringify(afterPause));

await page.evaluate(() => { document.querySelector('[data-tara-fs-toggle]').click(); });
await new Promise((r) => setTimeout(r, 400));
const playing = await page.evaluate(() => {
  const root = document.querySelector('[data-tara-fs]');
  const btn = root.querySelector('[data-tara-fs-toggle]');
  return {
    state: window.TaraPlayer.state(),
    cls: root.classList.contains('is-playing'),
    playback: btn.getAttribute('data-playback-state'),
    label: btn.getAttribute('aria-label'),
    play: getComputedStyle(btn.querySelector('.ty-fs__svg--play')).display !== 'none',
    pause: getComputedStyle(btn.querySelector('.ty-fs__svg--pause')).display !== 'none',
  };
});
t('پخش شروع شد', playing.state.playing === true);
t('کلاسِ is-playing روی پنل', playing.cls === true);
t('پس از پخش، آیکون مکث و ARIA همگام‌اند',
  playing.playback === 'playing' && playing.label === 'مکث' && !playing.play && playing.pause, JSON.stringify(playing));

/* پیشرفت دنبالِ صدا */
await new Promise((r) => setTimeout(r, 500));
const progress = await page.evaluate(() => {
  var s = document.querySelector('[data-tara-fs-seek]');
  var now = document.querySelector('[data-tara-fs-now]');
  var left = document.querySelector('[data-tara-fs-left]');
  return {
    value: Number(s.value),
    p: s.style.getPropertyValue('--p'),
    now: now.textContent,
    left: left.textContent,
    aria: s.getAttribute('aria-valuetext')
  };
});
t('نوارِ پیشرفت جلو رفته', progress.value > 0, JSON.stringify(progress));
t('--p روی نوار ست شده', /%/.test(progress.p), progress.p);
t('زمانِ گذشته فارسی است', /[۰-۹]/.test(progress.now), progress.now);
t('زمانِ باقی منفی است', /^−/.test(progress.left), progress.left);
t('aria-valuetext متنی است', /از/.test(progress.aria), progress.aria);

/* شبیه‌سازی seek */
await page.evaluate(() => {
  var s = document.querySelector('[data-tara-fs-seek]');
  s.value = '500';
  s.dispatchEvent(new Event('input', { bubbles: true }));
});
await new Promise((r) => setTimeout(r, 250));
const seeked = await page.evaluate(() => window.TaraPlayer.state().currentTime);
t('seek به نیمه کار کرد', seeked > 0.7 && seeked < 1.5, String(seeked));

/* shuffle */
await page.evaluate(() => { document.querySelector('[data-tara-fs-shuffle]').click(); });
await new Promise((r) => setTimeout(r, 80));
const shuf = await page.evaluate(() => ({
  on: window.TaraPlayer.state().shuffle,
  pressed: document.querySelector('[data-tara-fs-shuffle]').getAttribute('aria-pressed'),
  cls: document.querySelector('[data-tara-fs-shuffle]').classList.contains('is-on')
}));
t('shuffle روشن شد', shuf.on === true);
t('aria-pressed=true', shuf.pressed === 'true');
t('کلاسِ is-on', shuf.cls === true);

/* repeat سه‌حالته */
await page.evaluate(() => { document.querySelector('[data-tara-fs-repeat]').click(); });
await new Promise((r) => setTimeout(r, 80));
const r1 = await page.evaluate(() => window.TaraPlayer.state().repeat);
await page.evaluate(() => { document.querySelector('[data-tara-fs-repeat]').click(); });
await new Promise((r) => setTimeout(r, 80));
const r2 = await page.evaluate(() => ({
  mode: window.TaraPlayer.state().repeat,
  cls: document.querySelector('[data-tara-fs-repeat]').classList.contains('is-one'),
  label: document.querySelector('[data-tara-fs-repeat]').getAttribute('aria-label')
}));
t('repeat: off → all', r1 === 'all', String(r1));
t('repeat: all → one', r2.mode === 'one', String(r2.mode));
t('کلاسِ is-one', r2.cls === true);
t('برچسب «همین قطعه»', r2.label === 'تکرار: همین قطعه', JSON.stringify(r2.label));

/* صدا */
await page.evaluate(() => {
  var v = document.querySelector('[data-tara-fs-vol]');
  v.value = '40';
  v.dispatchEvent(new Event('input', { bubbles: true }));
});
await new Promise((r) => setTimeout(r, 100));
const vol = await page.evaluate(() => window.TaraPlayer.state().volume);
t('صدا ۰.۴ شد', Math.abs(vol - 0.4) < 0.02, String(vol));

/* بی‌صدا */
await page.evaluate(() => { document.querySelector('[data-tara-fs-mute]').click(); });
await new Promise((r) => setTimeout(r, 100));
const muted = await page.evaluate(() => ({
  m: window.TaraPlayer.state().muted,
  cls: document.querySelector('[data-tara-fs]').classList.contains('is-muted')
}));
t('بی‌صدا شد', muted.m === true);
t('کلاسِ is-muted', muted.cls === true);

/* ───────────────────────────────────────────────────────────────────
 * بخش ۵: پروکسیِ ذخیره
 * ─────────────────────────────────────────────────────────────────── */
console.log('\n── ابزارها ─────────────────────────────────────────────────');

await page.evaluate(() => {
  var card = document.querySelector('[data-tara-player]');
  var save = card.querySelector('[data-tara-save]');
  window.__saveClicks = 0;
  save.addEventListener('click', function () { window.__saveClicks++; });
});
await page.evaluate(() => { document.querySelector('[data-tara-fs-like]').click(); });
await new Promise((r) => setTimeout(r, 120));
const like = await page.evaluate(() => window.__saveClicks);
t('«ذخیره» کلیکِ کارت را می‌زند', like === 1, String(like));

/* ───────────────────────────────────────────────────────────────────
 * بخش ۶: Escape و بستن
 * ─────────────────────────────────────────────────────────────────── */
console.log('\n── بستن ────────────────────────────────────────────────────');

/* اول متن */
await page.evaluate(() => { document.querySelector('[data-tara-fs-lyrics]').click(); });
await new Promise((r) => setTimeout(r, 150));
const lyricsOpen = await page.evaluate(() => {
  var lb = document.querySelector('[data-tara-fs-lyrics-panel]');
  return { hidden: lb.hidden, text: (lb.querySelector('[data-tara-fs-lyrics-body]') || {}).textContent };
});
t('پنلِ شعر باز شد', lyricsOpen.hidden === false);
t('پیامِ «متنی ثبت نشده»', /ثبت نشده/.test(lyricsOpen.text || ''), JSON.stringify((lyricsOpen.text || '').slice(0, 40)));

await page.keyboard.press('Escape');
await new Promise((r) => setTimeout(r, 150));
const afterEsc1 = await page.evaluate(() => ({
  lyrics: document.querySelector('[data-tara-fs-lyrics-panel]').hidden,
  panel: document.querySelector('[data-tara-fs]').hidden
}));
t('Escape اول شعر را بست', afterEsc1.lyrics === true);
t('پنل هنوز باز است', afterEsc1.panel === false);

await page.keyboard.press('Escape');
await new Promise((r) => setTimeout(r, 200));
const afterEsc2 = await page.evaluate(() => ({
  hidden: document.querySelector('[data-tara-fs]').hidden,
  locked: document.documentElement.classList.contains('ty-fs-locked'),
  open: window.TaraPlayer.fullscreen.isOpen()
}));
t('Escape دوم پنل را بست', afterEsc2.hidden === true);
t('قفلِ اسکرول برداشته شد', afterEsc2.locked === false);
t('isOpen() false', afterEsc2.open === false);

/* بازگشتِ فوکوس به دکمهٔ expand */
const focusBack = await page.evaluate(() => {
  return document.activeElement === document.querySelector('[data-tara-dock-expand]');
});
t('فوکوس به دکمهٔ بازکننده برگشت', focusBack === true);

/* ───────────────────────────────────────────────────────────────────
 * بخش ۷: کلیدِ F
 * ─────────────────────────────────────────────────────────────────── */
console.log('\n── کلیدِ F ─────────────────────────────────────────────────');

await page.keyboard.press('f');
await new Promise((r) => setTimeout(r, 250));
const byF = await page.evaluate(() => window.TaraPlayer.fullscreen.isOpen());
t('F پنل را باز کرد', byF === true);

await page.keyboard.press('f');
await new Promise((r) => setTimeout(r, 250));
const byF2 = await page.evaluate(() => window.TaraPlayer.fullscreen.isOpen());
t('F دوباره بست', byF2 === false);

/* F در فیلدِ متنی نباید کار کند */
await page.evaluate(() => {
  var inp = document.createElement('input');
  inp.id = 'test-field';
  document.body.appendChild(inp);
  inp.focus();
});
await page.keyboard.type('f');
await new Promise((r) => setTimeout(r, 200));
const byField = await page.evaluate(() => ({
  open: window.TaraPlayer.fullscreen.isOpen(),
  value: document.getElementById('test-field').value
}));
t('F در فیلد متنی پنل را باز نمی‌کند', byField.open === false);
t('حرف f در فیلد تایپ شد', byField.value === 'f');
await page.evaluate(() => { document.getElementById('test-field').remove(); });

/* ───────────────────────────────────────────────────────────────────
 * بخش ۸: موبایل
 * ─────────────────────────────────────────────────────────────────── */
console.log('\n── موبایل ──────────────────────────────────────────────────');

await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await new Promise((r) => setTimeout(r, 200));

await page.evaluate(() => { window.TaraPlayer.fullscreen.open(); });
await new Promise((r) => setTimeout(r, 350));

const mobile = await page.evaluate(() => {
  var p = document.querySelector('[data-tara-fs]');
  var art = p.querySelector('.ty-fs__art-wrap');
  var main = p.querySelector('[data-tara-fs-toggle]');
  var r = p.getBoundingClientRect();
  var ar = art.getBoundingClientRect();
  var mr = main.getBoundingClientRect();
  return {
    w: Math.round(r.width),
    h: Math.round(r.height),
    artW: Math.round(ar.width),
    artVisible: ar.width > 100,
    mainW: Math.round(mr.width),
    mainH: Math.round(mr.height),
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    scrollH: p.scrollHeight,
    clientH: p.clientHeight
  };
});
t('عرض = ۳۹۰', mobile.w === 390, String(mobile.w));
t('کاور دیده می‌شود', mobile.artVisible === true, String(mobile.artW));
t('دکمهٔ پخش بزرگ (≥56px)', mobile.mainW >= 56 && mobile.mainH >= 56, `${mobile.mainW}×${mobile.mainH}`);
t('سرریزِ افقی ندارد', mobile.overflowX === false);
t('محتوا در ارتفاع جا می‌شود', mobile.scrollH <= mobile.clientH + 2, `scroll=${mobile.scrollH} client=${mobile.clientH}`);

/* همهٔ دکمه‌های مهم در دیدِ صفحه */
const inView = await page.evaluate(() => {
  var sel = ['[data-tara-fs-close]', '[data-tara-fs-toggle]', '[data-tara-fs-next]', '[data-tara-fs-seek]', '[data-tara-fs-vol]'];
  var out = {};
  sel.forEach(function (s) {
    var el = document.querySelector(s);
    var r = el.getBoundingClientRect();
    out[s] = r.top >= -1 && r.bottom <= window.innerHeight + 1 && r.width > 0;
  });
  return out;
});
t('همهٔ کنترل‌ها در دید', Object.values(inView).every(Boolean), JSON.stringify(inView));

/* هدفِ لمسی */
const targets = await page.evaluate(() => {
  var btns = Array.prototype.slice.call(document.querySelectorAll(
    '.ty-fs__btn, .ty-fs__close, .ty-fs__tool, .ty-fs__vol-btn, .ty-fs__lyrics-close'
  ));
  var small = btns.filter(function (b) {
    var r = b.getBoundingClientRect();
    /* کنترل‌های نمایان حداقل ۴۴px هستند؛ هدف استاندارد لمسی */
    return r.width > 0 && (r.width < 44 || r.height < 44);
  });
  return { total: btns.length, small: small.length, names: small.map(function (b) { return b.className; }) };
});
t('هیچ هدفِ لمسی زیر ۴۴px', targets.small === 0, `${targets.small}/${targets.total} — ${JSON.stringify(targets.names)}`);

/* SVGهای کامل با viewBox و اندازهٔ یکسان؛ share عمداً حذف شده است. */
const vectors = await page.evaluate(() => {
  const p = document.querySelector('[data-tara-fs]');
  const all = [...p.querySelectorAll('svg.ty-fs__svg')];
  const visible = all.filter((svg) => getComputedStyle(svg).display !== 'none' && svg.getBoundingClientRect().width > 0);
  const missing = all.filter((svg) => svg.getAttribute('viewBox') !== '0 0 24 24' || !svg.querySelector('path'));
  const badBox = visible.filter((svg) => {
    const box = svg.getBBox();
    return box.width <= 0 || box.height <= 0 || box.x < -0.5 || box.y < -0.5 || box.x + box.width > 24.5 || box.y + box.height > 24.5;
  });
  const badSize = visible.filter((svg) => {
    const r = svg.getBoundingClientRect();
    return r.width < 18 || r.height < 18 || r.width > 32 || r.height > 32;
  });
  return {
    all: all.length,
    missing: missing.length,
    badBox: badBox.length,
    badSize: badSize.length,
    share: !!p.querySelector('[data-tara-fs-share]')
  };
});
t('همهٔ آیکون‌ها SVG با viewBox استانداردند', vectors.all >= 14 && vectors.missing === 0, `${vectors.all} SVG · ${vectors.missing} ناقص`);
t('مسیرهای برداری بریده یا صفر نیستند', vectors.badBox === 0, `${vectors.badBox} مسیر مشکل‌دار`);
t('اندازهٔ SVGها استاندارد است', vectors.badSize === 0, `${vectors.badSize} آیکون خارج از بازه`);
t('دکمهٔ اشتراک در پلیر نیست', vectors.share === false);

console.log('\n── ابزارهای واکنش‌گرا ───────────────────────────────────────');
for (const width of [320, 360, 390, 768, 1280]) {
  await page.setViewport({ width, height: width < 400 ? 720 : 800, isMobile: width < 500, hasTouch: width < 500 });
  await new Promise((r) => setTimeout(r, 100));
  const layout = await page.evaluate(() => {
    const p = document.querySelector('[data-tara-fs]');
    const tools = p.querySelector('.ty-fs__tools');
    const box = tools.getBoundingClientRect();
    const buttons = [...tools.querySelectorAll('button')].filter((button) => button.getBoundingClientRect().width > 0);
    const outside = buttons.filter((button) => {
      const r = button.getBoundingClientRect();
      return r.left < box.left - 1 || r.right > box.right + 1;
    });
    return {
      toolsWidth: tools.clientWidth,
      toolsScrollWidth: tools.scrollWidth,
      outside: outside.length,
      pageWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth
    };
  });
  t(`ابزارها در عرض ${width}px بریده نمی‌شوند`, layout.toolsScrollWidth <= layout.toolsWidth + 1 && layout.outside === 0,
    `tools=${layout.toolsWidth}/${layout.toolsScrollWidth} · خارج=${layout.outside}`);
  t(`صفحه در عرض ${width}px افقی بزرگ نمی‌شود`, layout.pageWidth <= layout.viewportWidth + 1,
    `page=${layout.pageWidth} viewport=${layout.viewportWidth}`);
}

/* روی دسکتاپِ دارای scrollbar، قفل پنل نباید عرض صفحه را دو بار جبران کند. */
await page.setViewport({ width: 1280, height: 800 });
await page.evaluate(() => {
  window.TaraPlayer.fullscreen.close();
  document.body.style.minHeight = '160vh';
  /* Headless Chromium نوارِ اسکرولِ overlay دارد؛ یک gutter دسکتاپی
     را فقط برای ورودیِ اندازه‌گیریِ پنل شبیه‌سازی می‌کنیم. */
  Object.defineProperty(document.documentElement, 'clientWidth', {
    configurable: true,
    value: window.innerWidth - 15
  });
  window.scrollTo(0, 160);
});
await new Promise((r) => setTimeout(r, 100));
const beforeLock = await page.evaluate(() => ({
  width: window.innerWidth,
  client: document.documentElement.clientWidth,
  scrollHeight: document.documentElement.scrollHeight,
  viewportHeight: window.innerHeight,
  gutter: window.innerWidth - document.documentElement.clientWidth,
  y: window.scrollY
}));
t('فیکسچرِ دسکتاپ سرریزِ عمودی و gutter ۱۵px دارد',
  beforeLock.scrollHeight > beforeLock.viewportHeight && beforeLock.gutter === 15,
  `${beforeLock.scrollHeight}/${beforeLock.viewportHeight}px · gutter=${beforeLock.gutter}px`);
await page.evaluate(() => window.TaraPlayer.fullscreen.open());
await new Promise((r) => setTimeout(r, 150));
const locked = await page.evaluate(() => ({
  panelInBody: document.querySelector('[data-tara-fs]').parentElement === document.body,
  htmlPadding: parseFloat(getComputedStyle(document.documentElement).paddingInlineEnd) || 0,
  bodyPadding: parseFloat(getComputedStyle(document.body).paddingInlineEnd) || 0,
  pageWidth: document.documentElement.scrollWidth,
  viewportWidth: window.innerWidth
}));
t('پنل از wrapper خارج است و viewport را می‌پوشاند', locked.panelInBody);
t('padding جبرانِ scrollbar فقط روی body و یک‌بار است', locked.htmlPadding === 0
  && Math.round(locked.bodyPadding) === Math.round(beforeLock.gutter)
  && locked.pageWidth <= locked.viewportWidth + 1,
  `html=${locked.htmlPadding}px body=${locked.bodyPadding}px gutter=${beforeLock.gutter}px page=${locked.pageWidth}/${locked.viewportWidth}`);
await page.evaluate(() => {
  window.TaraPlayer.fullscreen.close();
  delete document.documentElement.clientWidth;
  document.body.style.minHeight = '';
  window.scrollTo(0, 0);
});

/* ───────────────────────────────────────────────────────────────────
 * بخش ۹: تلفنِ افقی
 * ─────────────────────────────────────────────────────────────────── */
console.log('\n── افقی ────────────────────────────────────────────────────');

await page.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true });
await page.evaluate(() => window.TaraPlayer.fullscreen.open());
await new Promise((r) => setTimeout(r, 300));

const landscape = await page.evaluate(() => {
  var p = document.querySelector('[data-tara-fs]');
  var stage = p.querySelector('.ty-fs__stage');
  var art = p.querySelector('.ty-fs__art-wrap');
  var artR = art.getBoundingClientRect();
  var ctrl = p.querySelector('[data-tara-fs-toggle]').getBoundingClientRect();
  return {
    dir: getComputedStyle(stage).flexDirection,
    artRight: Math.round(artR.right),
    ctrlLeft: Math.round(ctrl.left),
    artW: Math.round(artR.width),
    ctrlVisible: ctrl.bottom <= window.innerHeight + 1 && ctrl.top >= -1
  };
});
t('چیدمان افقی شد', landscape.dir === 'row', landscape.dir);
t('کاور سمت راست (RTL)', landscape.artRight > 600, String(landscape.artRight));
t('کنترل‌ها سمت چپ', landscape.ctrlLeft < landscape.artRight, `ctrl=${landscape.ctrlLeft} art=${landscape.artRight}`);
t('کنترل‌ها در دید', landscape.ctrlVisible === true);

/* ───────────────────────────────────────────────────────────────────
 * بخش ۹.۵: فضای مرده — باگِ چیدمانیِ v4.1.0
 * ───────────────────────────────────────────────────────────────────
 * ۷۱۹ assert سبز بودند و پنل روی ۳۹۰×۸۴۴ شبیهِ یک جعبهٔ کوچک در
 * وسطِ صفحه بود: ۱۰۱px بالا + ۱۰۱px پایین فضای مرده. هیچ آزمونی
 * این را نمی‌سنجید، چون همه «عنصر هست؟» را می‌پرسیدند نه «کجا
 * هست؟».
 *
 * یک پنلِ تمام‌صفحه باید *تمامِ* صفحه را بگیرد. اگر نگرفت، یا
 * چیدمان غلط است یا ارتفاعِ اشتباهی clamp شده.
 * ─────────────────────────────────────────────────────────────────── */
console.log('\n── فضای مرده ───────────────────────────────────────────────');

for (const [w, h, label] of [[390, 844, 'گوشی'], [375, 667, 'گوشیِ کوچک'], [1280, 800, 'دسکتاپ']]) {
  await page.setViewport({ width: w, height: h });
  await new Promise((r) => setTimeout(r, 200));
  await page.evaluate(() => window.TaraPlayer.fullscreen.open());
  await new Promise((r) => setTimeout(r, 200));

  const box = await page.evaluate(() => {
    const stage = document.querySelector('.ty-fs__stage');
    const r = stage.getBoundingClientRect();
    return {
      vh: window.innerHeight,
      top: Math.round(r.top),
      bottom: Math.round(r.bottom),
      h: Math.round(r.height),
      scroll: stage.scrollHeight > stage.clientHeight + 1
    };
  });

  const dead = box.top + (box.vh - box.bottom);
  /* اگر محتوا اسکرول می‌خواهد، فضای مرده طبیعی است — مرحله
     کوچک‌تر از صفحه می‌شود تا اسکرول ممکن باشد. */
  t(`بدونِ فضای مرده — ${label} (${w}×${h})`, box.scroll || dead <= 60,
    `dead=${dead} top=${box.top} bottom=${box.bottom} scroll=${box.scroll}`);
}

/* در حالتِ افقی، چیدمان row است — پس «همپوشانی» را با top
   نسنجیم (باگِ آزمونِ خودم: مقایسهٔ top در چیدمانِ افقی بی‌معنا
   است و یک شکستِ کاذب ساخت). به‌جایش مطمئن شویم همه در دیدند. */
await page.setViewport({ width: 844, height: 390 });
await new Promise((r) => setTimeout(r, 200));
await page.evaluate(() => window.TaraPlayer.fullscreen.open());
await new Promise((r) => setTimeout(r, 200));

const landAll = await page.evaluate(() => {
  const stage = document.querySelector('.ty-fs__stage');
  const kids = [...stage.children].filter((k) => k.offsetHeight > 0);
  return kids.map((k) => {
    const r = k.getBoundingClientRect();
    return {
      cls: String(k.className || k.tagName).split(' ')[0],
      inView: r.top >= -1 && r.bottom <= window.innerHeight + 1 && r.left >= -1 && r.right <= window.innerWidth + 1
    };
  });
});
const outOfView = landAll.filter((k) => !k.inView).map((k) => k.cls);
t('افقی: همهٔ بخش‌ها در دید', outOfView.length === 0, outOfView.join(', '));

/* و هیچ دو بخشی نباید همپوشانی داشته باشد — در هر چیدمانی.
   این را با مستطیل‌ها می‌سنجیم، نه با top. */
const overlap = await page.evaluate(() => {
  const stage = document.querySelector('.ty-fs__stage');
  const rects = [...stage.children].filter((k) => k.offsetHeight > 0)
    .map((k) => ({ cls: String(k.className || k.tagName).split(' ')[0], r: k.getBoundingClientRect() }));
  const bad = [];
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i].r;
      const b = rects[j].r;
      const ow = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const oh = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ow > 4 && oh > 4) bad.push(rects[i].cls + '×' + rects[j].cls);
    }
  }
  return bad;
});
t('افقی: هیچ همپوشانیِ واقعی', overlap.length === 0, overlap.join(', '));

/* ───────────────────────────────────────────────────────────────────
 * بخش ۹.۷: کاورِ شکسته — باگِ دیگرِ اسکرین‌شات
 * ───────────────────────────────────────────────────────────────────
 * در تصویرِ «قبل» متنِ «کاورِ شبِ بلند» به‌اندازهٔ کلِ کاور روی یک
 * مستطیلِ خاکستری دیده می‌شد. علت: تصویر شکست خورده بود، مرورگر
 * متنِ alt را نشان می‌دهد، و alt یک جملهٔ کامل بود.
 *
 * این در دسترس‌پذیری هم بد است: صفحه‌خوان «کاورِ شبِ بلند» می‌گوید
 * ولی تصویری نیست. تصویرِ تزئینی باید alt خالی داشته باشد.
 * ─────────────────────────────────────────────────────────────────── */
console.log('\n── کاورِ شکسته ─────────────────────────────────────────────');

const brokenArt = await page.evaluate(async () => {
  const img = document.querySelector('[data-tara-fs-art]');
  const wrap = img ? img.parentNode : null;
  if (!img) return { missing: true };

  /* ⚠ نکتهٔ روش: `img.alt` را نمی‌سنجیم، **متنِ دیده‌شده** را
   * می‌سنجیم.
   *
   * نسخهٔ اولِ این assert `img.alt === ''` بود و بدونِ رفع هم سبز
   * می‌شد — چون `paintArt` دوباره صدا زده نمی‌شد و `alt` از قبل
   * رشتهٔ خالی داشت. یعنی assertی که نمی‌توانست شکست بخورد.
   *
   * چیزی که کاربر می‌بیند: متنِ alt در جعبهٔ تصویرِ شکسته. پس
   * یک تصویرِ سالم می‌گذاریم، بعد src را می‌شکنیم و می‌بینیم
   * آیا هنوز متن دیده می‌شود. */
  const card = document.querySelector('[data-tara-player]');
  const tracks = JSON.parse(card.getAttribute('data-tara-tracks'));
  window.TaraPlayer.load(tracks, 0, card, false, true);
  await new Promise((r) => setTimeout(r, 300));

  const before = { alt: img.alt, hidden: img.hidden, hasAlt: !!img.alt };
  img.setAttribute('src', '/__definitely-missing-cover__.png');
  await new Promise((r) => setTimeout(r, 400));

  /* متنِ نمایش‌داده‌شده جای تصویرِ شکسته = alt. اگر تصویر پنهان
     شده باشد، هیچ متنی نباید ببینیم. */
  const shownText = img.offsetParent === null ? '' : (img.alt || '');
  return {
    before,
    afterAlt: img.alt,
    afterHidden: img.hidden,
    shownText,
    wrapBroken: !!(wrap && wrap.classList.contains('is-broken')),
    complete: img.complete
  };
});
t('کاورِ سالم متنِ alt داشت (پیش‌شرط)', brokenArt.before.hasAlt === true,
  JSON.stringify(brokenArt.before));
t('خطای تصویر گرفت (تصویر شکسته)', brokenArt.complete === true);
t('تصویر پس از شکست پنهان می‌شود', brokenArt.afterHidden === true);
t('هیچ متنی جای تصویرِ شکسته دیده نمی‌شود', brokenArt.shownText === '',
  JSON.stringify(brokenArt.shownText));
t('لفاف کلاسِ is-broken دارد', brokenArt.wrapBroken === true);

/* برگرداندن به حالتِ سالم — بقیهٔ آزمون‌ها به کاور نیاز دارند. */
await page.evaluate(async () => {
  const img = document.querySelector('[data-tara-fs-art]');
  const card = document.querySelector('[data-tara-player]');
  const tracks = JSON.parse(card.getAttribute('data-tara-tracks'));
  window.TaraPlayer.load(tracks, 0, card, false, true);
  await new Promise((r) => setTimeout(r, 250));
});
const healed = await page.evaluate(() => {
  const img = document.querySelector('[data-tara-fs-art]');
  return {
    hidden: img.hidden,
    hasSrc: !!img.getAttribute('src'),
    wrapBroken: img.parentNode.classList.contains('is-broken')
  };
});
t('کاورِ سالم دوباره دیده می‌شود', healed.hidden === false && healed.hasSrc === true);
t('کلاسِ is-broken برداشته شد', healed.wrapBroken === false);

/* ───────────────────────────────────────────────────────────────────
 * بخش ۹.۸: پنلِ شعر باید کلِ صفحه را بپوشاند
 * ───────────────────────────────────────────────────────────────────
 * باگِ ششمِ اسکرین‌شات. پنل داخلِ `.ty-fs__stage` بود و `inset: 0`
 * نسبت به مرحلهٔ ۵۶۰px حساب می‌شد، نه به صفحه. در ۱۲۸۰px فقط
 * ستونِ وسط پوشیده می‌شد و کاور/موج/صدا از پشتِ متن دیده
 * می‌شدند.
 *
 * هیچ آزمونی نگرفته بود چون همه می‌پرسیدند «open است؟» — که بود.
 * سؤالِ درست: چند درصدِ viewport را می‌پوشاند.
 * ─────────────────────────────────────────────────────────────────── */
console.log('\n── پوششِ پنلِ شعر ──────────────────────────────────────────');

for (const [w, h, label] of [[1280, 800, 'دسکتاپ'], [390, 844, 'گوشی']]) {
  await page.setViewport({ width: w, height: h });
  await page.evaluate(() => window.TaraPlayer.fullscreen.open());
  await new Promise((r) => setTimeout(r, 250));
  await page.evaluate(() => {
    const btn = document.querySelector('[data-tara-fs-lyrics]');
    if (btn) btn.click();
  });
  await new Promise((r) => setTimeout(r, 350));

  const cov = await page.evaluate(() => {
    const lyr = document.querySelector('[data-tara-fs-lyrics-panel]');
    if (!lyr || lyr.hidden) return { missing: true };
    const r = lyr.getBoundingClientRect();
    const cls = (e) => (e ? String(e.className || e.tagName).split(' ')[0] : null);
    /* چیزی که در گوشهٔ چپ و راست دیده می‌شود باید خودِ پنل باشد،
       نه صحنهٔ پشتش. */
    return {
      missing: false,
      left: Math.round(r.left),
      right: Math.round(r.right),
      top: Math.round(r.top),
      bottom: Math.round(r.bottom),
      vw: window.innerWidth,
      vh: window.innerHeight,
      leftHit: cls(document.elementFromPoint(20, window.innerHeight / 2)),
      rightHit: cls(document.elementFromPoint(window.innerWidth - 20, window.innerHeight / 2)),
      areaPct: Math.round(((r.width * r.height) / (window.innerWidth * window.innerHeight)) * 100)
    };
  });

  if (cov.missing) {
    t(`پنلِ شعر باز شد — ${label}`, false);
    continue;
  }
  t(`پنلِ شعرِ ${label}: کلِ عرض`, cov.left <= 1 && cov.right >= cov.vw - 1,
    `${cov.left}..${cov.right} از ${cov.vw}`);
  t(`پنلِ شعرِ ${label}: کلِ ارتفاع`, cov.top <= 1 && cov.bottom >= cov.vh - 1,
    `${cov.top}..${cov.bottom} از ${cov.vh}`);
  t(`پنلِ شعرِ ${label}: چپ و راست خودِ پنل است`,
    /lyrics/.test(String(cov.leftHit)) && /lyrics/.test(String(cov.rightHit)),
    `left=${cov.leftHit} right=${cov.rightHit}`);
  t(`پنلِ شعرِ ${label}: ≥۹۹٪ مساحت`, cov.areaPct >= 99, `${cov.areaPct}%`);

  await page.evaluate(() => {
    const b = document.querySelector('[data-tara-fs-lyrics-close]');
    if (b) b.click();
  });
  await new Promise((r) => setTimeout(r, 200));
}

/* ───────────────────────────────────────────────────────────────────
 * بخش ۱۰: خطاهای صفحه
 * ─────────────────────────────────────────────────────────────────── */
console.log('\n── خطاها ───────────────────────────────────────────────────');
/* ⚠ 404ِ عمدی: بخشِ ۹.۷ یک تصویرِ ناموجود می‌سازد تا مسیرِ
 * شکست را بسنجد. آن ۴۰۴ خطای *صفحه* است، نه خطای JS — و
 * انتظارش داریم. فیلتر باید هر دو را بشناسد. */
const realErrors = pageErrors.filter((e) =>
  !/favicon|net::ERR|__definitely-missing-cover__|404 \(Not Found\)/.test(e));
t('هیچ خطای JS', realErrors.length === 0, realErrors.slice(0, 3).join(' | '));

/* ─────────────────────────────────────────────────────────────────── */
console.log('\n' + '═'.repeat(66));
console.log(`RESULT pass=${pass} fail=${fail}`);
if (fail) {
  console.log('\nشکست‌ها:');
  failures.forEach((f) => console.log('  • ' + f));
}
await browser.close();
server.close();
process.exit(fail === 0 ? 0 : 1);
