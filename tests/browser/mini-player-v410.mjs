#!/usr/bin/env node
/**
 * آزمونِ مرورگرِ Mini Player — v4.1.0
 * ══════════════════════════════════════════════════════════════════
 * این آزمون با ماوسِ واقعی می‌کشد، صفحه را بار می‌کند، و می‌بیند
 * آیا نوار همان‌جاست. چیزی که نمی‌شود ایستا سنجید:
 *   • آیا کشیدن با ماوس کار می‌کند، یا فقط با لمس؟
 *   • آیا نوار بیرونِ صفحه می‌رود؟
 *   • آیا بعد از reload سرِ جایش است؟
 *   • آیا کلیک روی دکمه‌ها به‌جای کشیدن اجرا می‌شود؟
 * ══════════════════════════════════════════════════════════════════
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

let pass = 0;
let fail = 0;
const failures = [];
function t(name, ok, detail) {
  if (ok) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; failures.push(name + (detail ? ' — ' + detail : '')); console.log(`  ✗ ${name}${detail ? ' — ' + detail : ''}`); }
}

const CHROME = process.env.CHROME_PATH || '';
const LIB = process.env.CHROME_LIB || '';
if (!CHROME || !fs.existsSync(CHROME)) {
  console.error('CHROME_PATH تنظیم نشده');
  process.exit(2);
}
if (LIB) {
  process.env.LD_LIBRARY_PATH = LIB + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
}
const puppeteer = (await import('puppeteer-core')).default;

const cssMain = fs.readFileSync(path.join(ROOT, 'taranehyar/css/tara-ui.css'), 'utf8');
const jsMain = fs.readFileSync(path.join(ROOT, 'taranehyar/js/tara-player.js'), 'utf8');
const fsPhp = fs.readFileSync(path.join(ROOT, 'taranehyar/inc/tara-fullscreen.php'), 'utf8');

function extractMarkup(src) {
  const start = src.indexOf('?>', src.indexOf('ob_start();'));
  const end = src.indexOf('<?php', start);
  return src.slice(start + 2, end).replace(/<\?php[\s\S]*?\?>/g, '');
}
const panelHtml = extractMarkup(fsPhp);

function silentWav(seconds = 3, rate = 8000) {
  const n = seconds * rate;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  return buf;
}
const WAV = silentWav(3);

const DOCK = `
<div class="ty-dock" data-tara-dock hidden dir="rtl">
  <button type="button" class="ty-dock__restore" data-tara-dock-restore aria-label="بازگرداندنِ پلیر به پایین" title="چسباندن به پایین">
    <span class="ty-icon-close" aria-hidden="true"></span>
  </button>
  <span class="ty-dock__bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
  <button type="button" class="ty-dock__art" data-tara-dock-art-btn aria-label="بازکردنِ پنلِ تمام‌صفحه">
    <img class="ty-dock__img" src="/cover.svg" width="44" height="44" alt="" data-tara-dock-art>
  </button>
  <div class="ty-dock__meta">
    <a class="ty-dock__title" href="#" data-tara-dock-link data-tara-dock-title>—</a>
    <span class="ty-dock__artist" data-tara-dock-artist></span>
    <div class="ty-dock__rail"><span class="ty-dock__fill" data-tara-dock-fill></span></div>
  </div>
  <button type="button" class="ty-dock__btn ty-dock__btn--mode" data-tara-dock-shuffle aria-label="پخش تصادفی" aria-pressed="false"><span class="ty-icon-shuffle"></span></button>
  <button type="button" class="ty-dock__btn ty-dock__btn--mode" data-tara-dock-repeat aria-label="تکرار" aria-pressed="false"><span class="ty-icon-repeat"></span><span class="ty-icon-repeat1"></span></button>
  <button type="button" class="ty-dock__btn" data-tara-dock-prev aria-label="قبلی"><span class="ty-icon-prev"></span></button>
  <button type="button" class="ty-dock__btn ty-dock__btn--main" data-tara-dock-toggle aria-label="پخش"><span class="ty-icon-play"></span><span class="ty-icon-pause"></span></button>
  <button type="button" class="ty-dock__btn" data-tara-dock-next aria-label="بعدی"><span class="ty-icon-next"></span></button>
  <div class="ty-dock__vol" data-tara-dock-volbox>
    <button type="button" class="ty-dock__btn ty-dock__btn--vol" data-tara-dock-mute aria-label="بی‌صدا"><span class="ty-icon-vol"></span><span class="ty-icon-muted"></span></button>
    <input type="range" class="ty-dock__volrange" data-tara-dock-vol min="0" max="100" value="100" dir="ltr" aria-label="صدا">
  </div>
  <button type="button" class="ty-dock__btn ty-dock__btn--expand" data-tara-dock-expand aria-label="پخش تمام‌صفحه"><span class="ty-icon-expand"></span></button>
  <button type="button" class="ty-dock__btn ty-dock__btn--list" data-tara-dock-list aria-label="فهرست"><span class="ty-icon-list"></span></button>
  <button type="button" class="ty-dock__btn ty-dock__btn--close" data-tara-dock-close aria-label="بستن"><span class="ty-icon-close"></span></button>
</div>`;

const PAGE = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mini</title>
<style>${cssMain}</style>
</head>
<body>
<div style="height:1200px">محتوای بلند — برای آزمونِ اسکرول</div>
<section data-tara-player data-tara-tracks='${JSON.stringify([
  { src: '/a.wav', title: 'آهنگِ آزمون', artist: 'هنرمندِ آزمون', cover: '/cover.svg', url: '/s/1' }
])}'></section>
${DOCK}
${panelHtml}
<div class="ty-modal" data-tara-modal hidden><div class="ty-modal__panel"><div class="ty-modal__head"><h2 class="ty-modal__title">صف</h2><button type="button" class="ty-modal__close" data-tara-modal-close aria-label="بستن"><span class="ty-icon-close"></span></button></div><div class="ty-modal__body"><div class="ty-modal__list" data-tara-modal-list></div></div></div></div>
<script>${jsMain}</script>
</body>
</html>`;

const COVER = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640"><rect width="640" height="640" fill="#2f4858"/><circle cx="320" cy="320" r="150" fill="#86bbd8"/></svg>`;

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
  if (url === '/a.wav') {
    res.writeHead(200, { 'Content-Type': 'audio/wav', 'Accept-Ranges': 'bytes', 'Content-Length': WAV.length });
    res.end(WAV);
    return;
  }
  res.writeHead(404);
  res.end('no');
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--mute-audio']
});
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 768 });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));

await page.goto(BASE + '/', { waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 300));

/* ── آماده‌سازی: آهنگ + آشکارسازیِ dock ── */
await page.evaluate(() => {
  const card = document.querySelector('[data-tara-player]');
  const tracks = JSON.parse(card.getAttribute('data-tara-tracks'));
  window.TaraPlayer.load(tracks, 0, card, false, false);
  const dock = document.querySelector('[data-tara-dock]');
  dock.hidden = false;
  dock.classList.add('is-visible');
});
await new Promise((r) => setTimeout(r, 300));

/* ══════════════════════════════════════════════════════════════════
 * ۱) پایه
 * ══════════════════════════════════════════════════════════════════ */
console.log('\n── پایه ────────────────────────────────────────────────────');

const base = await page.evaluate(() => {
  const d = document.querySelector('[data-tara-dock]');
  const r = d.getBoundingClientRect();
  return {
    floating: window.TaraPlayer.mini.isFloating(),
    bottom: Math.round(r.bottom),
    width: Math.round(r.width),
    hasRestore: !!d.querySelector('[data-tara-dock-restore]'),
    restoreVisible: d.querySelector('[data-tara-dock-restore]').offsetParent !== null,
    hasArt: !!d.querySelector('[data-tara-dock-art-btn]')
  };
});
t('در ابتدا شناور نیست', base.floating === false);
t('به پایین چسبیده', base.bottom >= 760, String(base.bottom));
t('تمامِ عرض', base.width === 1024, String(base.width));
t('دکمهٔ بازگشت پنهان است', base.restoreVisible === false);
t('دکمهٔ کاور هست', base.hasArt === true);

/* ══════════════════════════════════════════════════════════════════
 * ۲) شناور کردن
 * ══════════════════════════════════════════════════════════════════ */
console.log('\n── شناور کردن ──────────────────────────────────────────────');

await page.evaluate(() => window.TaraPlayer.mini.toggle());
await new Promise((r) => setTimeout(r, 250));

const float = await page.evaluate(() => {
  const d = document.querySelector('[data-tara-dock]');
  const r = d.getBoundingClientRect();
  const restore = d.querySelector('[data-tara-dock-restore]');
  const rr = restore.getBoundingClientRect();
  return {
    floating: window.TaraPlayer.mini.isFloating(),
    w: Math.round(r.width),
    h: Math.round(r.height),
    left: Math.round(r.left),
    top: Math.round(r.top),
    inViewport: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight,
    restoreVisible: restore.offsetParent !== null,
    restoreHit: rr.width >= 20 && rr.height >= 20,
    position: getComputedStyle(d).position,
    pos: window.TaraPlayer.mini.position(),
    stored: localStorage.getItem('tara:mini:v1'),
    railVisible: d.querySelector('.ty-dock__rail').getBoundingClientRect().width > 10
  };
});
t('شناور شد', float.floating === true);
t('عرض فشرده', float.w <= 330, String(float.w));
t('کامل در صفحه', float.inViewport === true, `left=${float.left} top=${float.top}`);
t('position:fixed', float.position === 'fixed');
t('دکمهٔ بازگشت دیده می‌شود', float.restoreVisible === true);
t('دکمهٔ بازگشت قابلِ کلیک', float.restoreHit === true);
t('موقعیت ذخیره شد', float.stored !== null, String(float.stored));
t('نوارِ پیشرفت دیده می‌شود', float.railVisible === true);

const stored = JSON.parse(float.stored || '{}');
t('x در محدوده', stored.x >= 8 && stored.x <= 92, String(stored.x));
t('y در محدوده', stored.y >= 6 && stored.y <= 94, String(stored.y));

/* ══════════════════════════════════════════════════════════════════
 * ۳) کشیدن با ماوس
 * ══════════════════════════════════════════════════════════════════ */
console.log('\n── کشیدن ───────────────────────────────────────────────────');

/* ⚠ v4.1.0 — نقطهٔ گرفتنِ نوار مهم است.
 *
 * نسخهٔ اول مرکزِ هندسیِ dock را می‌گرفت. تا وقتی dock ۶۵px بود،
 * آن نقطه داخلِ ناحیهٔ متن می‌افتاد و drag شروع می‌شد. بعد دکمه‌ها
 * را به ۴۴px رساندم (هدفِ لمسی)، dock شد ۷۵px، و مرکزِ هندسی
 * دیگر روی دکمهٔ «بعدی» افتاد — که درست است که drag را شروع
 * نکند. آزمون شکست، ولی کد سالم بود.
 *
 * حالا نقطه را از روی ناحیهٔ واقعاً خالیِ dock پیدا می‌کنیم. */
const before = await page.evaluate(() => {
  const dock = document.querySelector('[data-tara-dock]');
  const dr = dock.getBoundingClientRect();
  /* ⚠ v4.1.0 — نقطهٔ گرفتن را *پیدا* کن، فرض نکن.
   *
   * dock از هر <button>، <input> و <a> صرف‌نظر می‌کند (وگرنه
   * دکمه‌ها کار نمی‌کنند). نسخهٔ اول آزمون مرکزِ هندسی را
   * می‌گرفت؛ تا وقتی dock ۶۵px بود آن نقطه در فضای خالی بود.
   * با ۴۴px شدنِ دکمه‌ها، مرکز روی دکمه افتاد و drag هرگز شروع
   * نشد. کد سالم بود، آزمون فرضِ غلط داشت.
   *
   * حالا از `elementFromPoint` می‌پرسیم. اگر هیچ نقطهٔ خالی‌ای
   * نبود، خودِ آن یک باگ است: کاربر نمی‌تواند نوار را بگیرد. */
  const isFree = (x, y) => {
    const el = document.elementFromPoint(x, y);
    if (!el) return false;
    if (!dock.contains(el)) return false;
    return !(el.closest && el.closest('button, input, a, [role="button"]'));
  };
  let spot = null;
  /* شبکه‌ای بگرد — از وسط شروع کن. */
  const cx = dr.left + dr.width / 2;
  const cy = dr.top + dr.height / 2;
  for (let dy = 0; dy <= dr.height / 2 && !spot; dy += 4) {
    for (const sy of [cy + dy, cy - dy]) {
      for (let dx = 0; dx <= dr.width / 2; dx += 6) {
        for (const sx of [cx + dx, cx - dx]) {
          if (sy > dr.top + 2 && sy < dr.bottom - 2 && sx > dr.left + 2 && sx < dr.right - 2 && isFree(sx, sy)) {
            spot = { x: sx, y: sy };
            break;
          }
        }
        if (spot) break;
      }
      if (spot) break;
    }
  }
  /* نقطهٔ امنِ ذخیره‌شده، و اندازهٔ dock — که آزمون بداند dock
     بلندتر شده و تلورانسِ عمودی باید همان‌قدر باز شود. */
  return {
    x: spot ? Math.round(spot.x) : Math.round(cx),
    y: spot ? Math.round(spot.y) : Math.round(cy),
    found: !!spot,
    dockH: Math.round(dr.height),
    metaW: Math.round(dr.width)
  };
});
t('نقطهٔ خالی برای گرفتنِ نوار پیدا شد', before.found === true,
  before.found ? '' : 'کاربر نمی‌تواند نوار را بکشد');

/* کشیدن به مرکزِ صفحه */
await page.mouse.move(before.x, before.y);
await page.mouse.down();
await page.mouse.move(500, 400, { steps: 12 });
await page.mouse.up();
await new Promise((r) => setTimeout(r, 200));

const dragged = await page.evaluate(() => {
  const d = document.querySelector('[data-tara-dock]');
  const r = d.getBoundingClientRect();
  return {
    cx: Math.round(r.left + r.width / 2),
    cy: Math.round(r.top + r.height / 2),
    pos: window.TaraPlayer.mini.position(),
    stored: JSON.parse(localStorage.getItem('tara:mini:v1') || '{}'),
    dragging: d.classList.contains('is-dragging')
  };
});
t('نوار به مرکز آمد', Math.abs(dragged.cx - 500) < 40, `cx=${dragged.cx}`);
/* dock حالا بلندتر است (۴۴px هدف‌ها)، و نصفِ ارتفاعش بالاتر از
   نقطهٔ کشیده‌شده می‌نشیند. تلورانس را به نصفِ ارتفاع اضافه می‌کنیم. */
t('نوار عمودی هم آمد', Math.abs(dragged.cy - 400) < 40 + before.dockH / 2,
  `cy=${dragged.cy} dockH=${before.dockH}`);
t('کلاسِ dragging پاک شد', dragged.dragging === false);
t('موقعیتِ تازه ذخیره شد', Math.abs(dragged.stored.x - dragged.pos.x) < 0.5, JSON.stringify(dragged.stored));

/* ══════════════════════════════════════════════════════════════════
 * ۴) ماندگاری بعد از reload
 * ══════════════════════════════════════════════════════════════════ */
console.log('\n── ماندگاری ────────────────────────────────────────────────');

const savedPos = dragged.pos;
await page.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 400));

const afterReload = await page.evaluate(() => {
  const d = document.querySelector('[data-tara-dock]');
  const r = d.getBoundingClientRect();
  return {
    floating: window.TaraPlayer.mini.isFloating(),
    pos: window.TaraPlayer.mini.position(),
    cx: Math.round(r.left + r.width / 2),
    cy: Math.round(r.top + r.height / 2)
  };
});
t('بعد از reload شناور است', afterReload.floating === true);
t('موقعیت حفظ شد', Math.abs(afterReload.pos.x - savedPos.x) < 1 && Math.abs(afterReload.pos.y - savedPos.y) < 1,
  `${JSON.stringify(afterReload.pos)} vs ${JSON.stringify(savedPos)}`);
t('نوار همان‌جاست', Math.abs(afterReload.cx - 500) < 40, `cx=${afterReload.cx}`);

/* ══════════════════════════════════════════════════════════════════
 * ۵) کلیک روی دکمه‌ها، نه کشیدن
 * ══════════════════════════════════════════════════════════════════ */
console.log('\n── دکمه‌ها ──────────────────────────────────────────────────');

/* دوباره آهنگ را بار کن (reload شد) */
await page.evaluate(() => {
  const card = document.querySelector('[data-tara-player]');
  const tracks = JSON.parse(card.getAttribute('data-tara-tracks'));
  window.TaraPlayer.load(tracks, 0, card, false, false);
});
await new Promise((r) => setTimeout(r, 250));

const posBefore = await page.evaluate(() => window.TaraPlayer.mini.position());
await page.click('[data-tara-dock-next]');
await new Promise((r) => setTimeout(r, 200));
const posAfter = await page.evaluate(() => window.TaraPlayer.mini.position());
t('کلیک روی «بعدی» نوار را جابه‌جا نمی‌کند',
  Math.abs(posAfter.x - posBefore.x) < 0.5 && Math.abs(posAfter.y - posBefore.y) < 0.5,
  `${JSON.stringify(posBefore)} → ${JSON.stringify(posAfter)}`);

/* دکمهٔ پخش کار می‌کند */
await page.click('[data-tara-dock-toggle]');
await new Promise((r) => setTimeout(r, 350));
const playing = await page.evaluate(() => window.TaraPlayer.state().playing);
t('کلیک روی پخش کار می‌کند', playing === true);

/* کاور پنلِ تمام‌صفحه را باز می‌کند */
await page.click('[data-tara-dock-art-btn]');
await new Promise((r) => setTimeout(r, 350));
const fsOpen = await page.evaluate(() => window.TaraPlayer.fullscreen.isOpen());
t('کلیک روی کاور پنل را باز می‌کند', fsOpen === true);

/* دکمهٔ کوچک در پنل: پنل ببند، شناور بمان */
await page.evaluate(() => { document.querySelector('[data-tara-fs-mini]').click(); });
await new Promise((r) => setTimeout(r, 350));
const miniFromFs = await page.evaluate(() => ({
  fs: window.TaraPlayer.fullscreen.isOpen(),
  floating: window.TaraPlayer.mini.isFloating()
}));
t('«کوچک» پنل را بست', miniFromFs.fs === false);
t('«کوچک» نوار را شناور کرد', miniFromFs.floating === true);

/* ══════════════════════════════════════════════════════════════════
 * ۶) بازگشت
 * ══════════════════════════════════════════════════════════════════ */
console.log('\n── بازگشت ──────────────────────────────────────────────────');

await page.click('[data-tara-dock-restore]');
await new Promise((r) => setTimeout(r, 250));

const restored = await page.evaluate(() => {
  const d = document.querySelector('[data-tara-dock]');
  const r = d.getBoundingClientRect();
  return {
    floating: window.TaraPlayer.mini.isFloating(),
    bottom: Math.round(r.bottom),
    w: Math.round(r.width),
    stored: localStorage.getItem('tara:mini:v1')
  };
});
t('شناور نیست', restored.floating === false);
t('دوباره به پایین چسبید', restored.bottom >= 760, String(restored.bottom));
t('تمامِ عرض شد', restored.w === 1024, String(restored.w));
t('موقعیت از حافظه پاک شد', restored.stored === null, String(restored.stored));

/* ══════════════════════════════════════════════════════════════════
 * ۷) محدوده: کشیدن به بیرونِ صفحه
 * ══════════════════════════════════════════════════════════════════ */
console.log('\n── محدوده ──────────────────────────────────────────────────');

await page.evaluate(() => window.TaraPlayer.mini.toggle());
await new Promise((r) => setTimeout(r, 250));

const p2 = await page.evaluate(() => {
  const r = document.querySelector('[data-tara-dock]').getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
});

/* کشیدن خیلی بیرون (منفی) */
await page.mouse.move(p2.x, p2.y);
await page.mouse.down();
await page.mouse.move(-400, -300, { steps: 10 });
await page.mouse.up();
await new Promise((r) => setTimeout(r, 200));

const corner = await page.evaluate(() => {
  const r = document.querySelector('[data-tara-dock]').getBoundingClientRect();
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, vw: window.innerWidth, vh: window.innerHeight };
});
t('نوار از لبهٔ چپ بیرون نمی‌رود', corner.left >= -1, String(corner.left));
t('نوار از لبهٔ بالا بیرون نمی‌رود', corner.top >= -1, String(corner.top));
t('نوار از لبهٔ راست بیرون نمی‌رود', corner.right <= corner.vw + 1, `${corner.right} > ${corner.vw}`);
t('نوار از لبهٔ پایین بیرون نمی‌رود', corner.bottom <= corner.vh + 1, `${corner.bottom} > ${corner.vh}`);

/* ══════════════════════════════════════════════════════════════════
 * ۸) موبایل
 * ══════════════════════════════════════════════════════════════════ */
console.log('\n── موبایل ──────────────────────────────────────────────────');

await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await new Promise((r) => setTimeout(r, 300));

/* ریست و شناور */
await page.evaluate(() => { window.TaraPlayer.mini.restore(); window.TaraPlayer.mini.toggle(); });
await new Promise((r) => setTimeout(r, 300));

const mobile = await page.evaluate(() => {
  const d = document.querySelector('[data-tara-dock]');
  const r = d.getBoundingClientRect();
  return {
    w: Math.round(r.width),
    left: Math.round(r.left),
    right: Math.round(r.right),
    vw: window.innerWidth,
    inViewport: r.left >= -1 && r.right <= window.innerWidth + 1,
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    restoreVisible: d.querySelector('[data-tara-dock-restore]').offsetParent !== null
  };
});
t('عرض در موبایل ≤ ۳۰۰', mobile.w <= 302, String(mobile.w));
t('در دیدِ موبایل', mobile.inViewport === true,
  `w=${mobile.w} left=${mobile.left} right=${mobile.right} vw=${mobile.vw}`);
t('سرریزِ افقی ندارد', mobile.overflowX === false);
t('دکمهٔ بازگشت در موبایل دیده می‌شود', mobile.restoreVisible === true);

/* چرخش: موقعیت نباید نوار را بیرون بیندازد */
await page.evaluate(() => window.TaraPlayer.mini.restore());
await page.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true });
await new Promise((r) => setTimeout(r, 250));
await page.evaluate(() => window.TaraPlayer.mini.toggle());
await new Promise((r) => setTimeout(r, 250));

const rotated = await page.evaluate(() => {
  const r = document.querySelector('[data-tara-dock]').getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, vh: window.innerHeight, w: Math.round(r.width) };
});
t('بعد از چرخش در دید است', rotated.top >= -1 && rotated.bottom <= rotated.vh + 1,
  `top=${rotated.top} bottom=${rotated.bottom} vh=${rotated.vh}`);

/* ══════════════════════════════════════════════════════════════════
 * ۹) بازسازیِ dock (ناوبری)
 * ══════════════════════════════════════════════════════════════════
 * dock در ناوبریِ Ajax معمولاً می‌ماند (PHP یک‌بار چاپش می‌کند).
 * ولی اگر قالب یا افزونه‌ای آن را از DOM بردارد و دوباره بسازد،
 * اشاره‌گرِ ما به یک عنصرِ یتیم می‌افتاد و Mini بی‌صدا از کار
 * می‌افتاد — بدونِ هیچ خطایی.
 *
 * این آزمون همان سناریو را می‌سازد: dock را حذف و با HTMLِ تازه
 * دوباره تزریق می‌کند، بعد rebind را صدا می‌زند. */
console.log('\n── بازسازیِ dock ───────────────────────────────────────────');

const rebuild = await page.evaluate(() => {
  const old = document.querySelector('[data-tara-dock]');
  const html = old.outerHTML;
  /* عنصرِ تازه با همان مارک‌آپ، ولی بدونِ شنونده‌ها */
  old.remove();
  const holder = document.createElement('div');
  holder.innerHTML = html;
  const fresh = holder.firstElementChild;
  /* حالتِ دکمه‌ها را دست نزن — آزمون می‌خواهد ببیند bind از نو
     می‌شود، نه اینکه چیدمان به ارث می‌رسد. */
  fresh.hidden = false;
  fresh.classList.add('is-visible');
  document.body.appendChild(fresh);

  /* ناوبری را شبیه‌سازی کن */
  window.TaraPlayerReload();

  return {
    freshExists: !!document.querySelector('[data-tara-dock]'),
    isSame: document.querySelector('[data-tara-dock]') === fresh
  };
});
t('dockِ تازه ساخته شد', rebuild.freshExists === true);
t('عنصرِ تازه است (نه کهنه)', rebuild.isSame === true);

/* حالا Mini باید روی عنصرِ تازه کار کند */
await page.evaluate(() => window.TaraPlayer.mini.float());
await new Promise((r) => setTimeout(r, 300));

const afterRebuild = await page.evaluate(() => {
  const d = document.querySelector('[data-tara-dock]');
  const r = d.getBoundingClientRect();
  return {
    floating: window.TaraPlayer.mini.isFloating(),
    cls: d.classList.contains('is-floating'),
    inViewport: r.left >= -1 && r.right <= window.innerWidth + 1 && r.top >= -1 && r.bottom <= window.innerHeight + 1,
    hasRestore: !!d.querySelector('[data-tara-dock-restore]'),
    restoreHandler: d.querySelector('[data-tara-dock-restore]') !== null
  };
});
t('Mini روی dockِ تازه شناور شد', afterRebuild.floating === true);
t('کلاسِ is-floating روی عنصرِ تازه', afterRebuild.cls === true);
t('در دید است', afterRebuild.inViewport === true);
t('دکمهٔ بازگشت هست', afterRebuild.hasRestore === true);

/* دکمهٔ بازگشت روی عنصرِ تازه هم کار می‌کند */
await page.click('[data-tara-dock-restore]');
await new Promise((r) => setTimeout(r, 250));
const restoredFresh = await page.evaluate(() => {
  const d = document.querySelector('[data-tara-dock]');
  return { floating: window.TaraPlayer.mini.isFloating(), cls: d.classList.contains('is-floating') };
});
t('دکمهٔ بازگشت روی dockِ تازه کار کرد', restoredFresh.floating === false && restoredFresh.cls === false,
  JSON.stringify(restoredFresh));

/* پنلِ تمام‌صفحه هم باید روی dockِ تازه کار کند (دکمهٔ کاور) */
await page.evaluate(() => {
  const card = document.querySelector('[data-tara-player]');
  window.TaraPlayer.load(JSON.parse(card.getAttribute('data-tara-tracks')), 0, card, false, false);
});
await new Promise((r) => setTimeout(r, 250));
await page.click('[data-tara-dock-art-btn]');
await new Promise((r) => setTimeout(r, 350));
const fsAfter = await page.evaluate(() => window.TaraPlayer.fullscreen.isOpen());
t('دکمهٔ کاور روی dockِ تازه پنل را باز کرد', fsAfter === true);
await page.evaluate(() => window.TaraPlayer.fullscreen.close());

console.log('\n── خطاها ───────────────────────────────────────────────────');
const realErrors = pageErrors.filter((e) => !/favicon|net::ERR/.test(e));
t('هیچ خطای JS', realErrors.length === 0, realErrors.slice(0, 3).join(' | '));

console.log('\n' + '═'.repeat(66));
console.log(`RESULT pass=${pass} fail=${fail}`);
if (fail) {
  console.log('\nشکست‌ها:');
  failures.forEach((f) => console.log('  • ' + f));
}
await browser.close();
server.close();
process.exit(fail === 0 ? 0 : 1);
