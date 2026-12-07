#!/usr/bin/env node
/**
 * اسکرین‌شاتِ پنل — v4.1.0
 * ══════════════════════════════════════════════════════════════════
 * چرا این فایل وجود دارد؟
 *
 *   دو سشن است که ویژگی‌های DOM را می‌سنجم: aria-hidden،
 *   focus trap، شمارشِ دکمه‌ها، پیکسل‌های waveform. همه سبز.
 *   ولی **هنوز یک تصویر از این پنل ندیده‌ام.** اگر چیدمان در هم
 *   ریخته باشد — متن روی هم، دکمهٔ بیرون از کادر، کاورِ صفر-
 *   اندازه — همهٔ آن assertها سبز می‌مانند. DOM درست است،
 *   *ظاهر* نه.
 *
 *   این ابزار تصویر می‌گیرد تا آدم بتواند قضاوت کند. آزمون نیست،
 *   ولی چیزی را می‌بیند که آزمون نمی‌بیند.
 * ══════════════════════════════════════════════════════════════════
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SHOTS = path.join(ROOT, process.env.OUT_DIR || 'docs/shots');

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

const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

/* می‌توان CSS/JS را از مسیرِ دیگری داد — برای مقایسهٔ «قبل/بعد»:
 *
 *   git show <old-commit>:taranehyar/css/tara-ui.css > /tmp/old.css
 *   CSS_FILE=/tmp/old.css OUT_DIR=docs/shots-before node tools/shots-panel.mjs
 */
const cssMain = process.env.CSS_FILE ? fs.readFileSync(process.env.CSS_FILE, 'utf8') : read('taranehyar/css/tara-ui.css');
const jsMain = process.env.JS_FILE ? fs.readFileSync(process.env.JS_FILE, 'utf8') : read('taranehyar/js/tara-player.js');
const lrcJs = read('taranehyar/js/tara-lrc.js');
const wfJs = read('taranehyar/js/tara-waveform.js');

/* ── مارک‌آپ ───────────────────────────────────────────────────── */
function extractMarkup(src) {
  const start = src.indexOf('?>', src.indexOf('ob_start();'));
  const end = src.indexOf('<?php', start);
  return src.slice(start + 2, end).replace(/<\?php[\s\S]*?\?>/g, '');
}
const panelHtml = extractMarkup(read('taranehyar/inc/tara-fullscreen.php'));

const TRACKS = [
  { title: 'شبِ بلند', artist: 'هنرمندِ نمونه', src: '/a.wav', cover: '/c.svg', link: '#', duration: 8 },
  { title: 'جادهٔ بارانی', artist: 'هنرمندِ دوم', src: '/a.wav', cover: '/c.svg', link: '#', duration: 8 },
  { title: 'سکوت', artist: 'هنرمندِ سوم', src: '/a.wav', cover: '/c.svg', link: '#', duration: 8 }
];

const LRC = `[00:00.20]شبِ بلند، صدایِ باران
[00:01.40]و چراغی که می‌لرزد
[00:02.80]در دلم حرفیست
[00:04.20]که نمی‌گویم
[00:05.60]شاید امشب
[00:07.00]باید بگویم`;

const PAGE = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>پنل</title><style>${cssMain}
/* ——— فقط برای این تصویر: زمینهٔ تیره تا تنِ پنل دیده شود ——— */
html,body{background:#0e1116;color:#e8ecf1;margin:0}
#page{max-width:900px;margin:0 auto;padding:24px}
</style></head>
<body>
<div id="page">
  <header><h1 style="font-size:20px">صفحهٔ نمونه</h1></header>

  <section data-tara-player="card" id="card-a" data-tara-tracks='${JSON.stringify(TRACKS)}'>
    <button type="button" data-tara-save aria-pressed="false">ذخیره</button>
  </section>

  <section class="music_lyrics_box">
    <div class="music_lyrics_text" id="taranehyar_lyrics_text">${LRC.replace(/\n/g, '<br>')}</div>
  </section>

  <div class="ty-dock" data-tara-dock hidden dir="rtl">
    <button type="button" class="ty-dock__restore" data-tara-dock-restore aria-label="بازگرداندن" title="چسباندن">
      <span class="ty-icon-close" aria-hidden="true"></span>
    </button>
    <span class="ty-dock__bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
    <button type="button" class="ty-dock__art" data-tara-dock-art-btn aria-label="پخش تمام‌صفحه">
      <img class="ty-dock__img" src="/c.svg" width="44" height="44" alt="" data-tara-dock-art>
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
    <button type="button" class="ty-dock__btn ty-dock__btn--expand" data-tara-dock-expand aria-label="تمام‌صفحه"><span class="ty-icon-expand"></span></button>
    <button type="button" class="ty-dock__btn ty-dock__btn--list" data-tara-dock-list aria-label="فهرست"><span class="ty-icon-list"></span></button>
    <button type="button" class="ty-dock__btn ty-dock__btn--close" data-tara-dock-close aria-label="بستن"><span class="ty-icon-close"></span></button>
  </div>

  ${panelHtml}

  <!-- ⚠ این مارک‌آپ از inc/tara-ui.php کپی شده — نه ساختهٔ من.
       نسخهٔ اول یک ty-modal__body ساختگی داشت که در CSS وجود
       ندارد، پس پنلِ صف بی‌استایل و شفاف رندر می‌شد و من فکر
       کردم کدِ قالب باگِ کنتراست دارد. باگ در ابزار بود. -->
  <div class="ty-modal" id="tara-playlist-modal" data-tara-modal hidden>
    <div class="ty-modal__backdrop" data-tara-modal-close></div>
    <div class="ty-modal__panel" role="dialog" aria-modal="true" aria-labelledby="tara-modal-title">
      <header class="ty-modal__head">
        <div class="ty-modal__heading">
          <span class="ty-modal__eyebrow">در حال پخش از</span>
          <h2 class="ty-modal__title" id="tara-modal-title" data-tara-modal-title>فهرست پخش</h2>
          <span class="ty-modal__count" data-tara-modal-count></span>
        </div>
        <button type="button" class="ty-modal__close" data-tara-modal-close aria-label="بستن">
          <span class="ty-icon-close"></span>
        </button>
      </header>
      <ol class="ty-modal__list" data-tara-modal-list></ol>
    </div>
  </div>
</div>
<script>${jsMain}</script>
<script>${lrcJs}</script>
<script>${wfJs}</script>
</body>
</html>`;

const COVER = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#264653"/><stop offset="1" stop-color="#2a9d8f"/></linearGradient></defs><rect width="640" height="640" fill="url(#g)"/><circle cx="320" cy="300" r="140" fill="#e9c46a" opacity=".85"/></svg>`;

function toneWav(seconds = 8, sampleRate = 8000) {
  const n = seconds * sampleRate;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const amp = 0.22 + 0.18 * Math.sin(t * 1.7);
    const v = Math.sin(2 * Math.PI * 220 * t) * amp
      + Math.sin(2 * Math.PI * 330 * t) * amp * 0.4;
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * 32767))), 44 + i * 2);
  }
  return buf;
}
const WAV = toneWav();

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/' || url === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(PAGE);
    return;
  }
  if (url === '/c.svg') {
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
  res.end('');
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--mute-audio']
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(SHOTS, { recursive: true });

async function shot(page, name, opts = {}) {
  const file = path.join(SHOTS, name + '.png');
  await page.screenshot({ path: file, ...opts });
  const kb = (fs.statSync(file).size / 1024).toFixed(0);
  console.log(`  ✓ ${name}.png (${kb}KB)`);
  return file;
}

const results = [];

/* ── ۱) دسکتاپ: dock ───────────────────────────────────────────── */
{
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await wait(300);
  await page.evaluate(() => window.TaraPlayer.load(window.__tracks || [], 0));
  /* با کلیکِ واقعی، نه evaluate — پخش از evaluate رد می‌شود. */
  await page.click('#card-a button[data-tara-save]').catch(() => {});
  await page.evaluate(async () => {
    const card = document.getElementById('card-a');
    const tracks = JSON.parse(card.getAttribute('data-tara-tracks'));
    window.TaraPlayer.load(tracks, 0, card, false);
    await new Promise((r) => setTimeout(r, 80));
    window.TaraPlayer.play();
  });
  await wait(900);
  await shot(page, '01-dock-desktop');

  /* ── ۲) تمام‌صفحه ────────────────────────────────────────────── */
  await page.evaluate(() => window.TaraPlayer.fullscreen.open());
  await wait(1000);
  await shot(page, '02-fullscreen-desktop');

  /* ── ۳) پنلِ شعر ──────────────────────────────────────────────── */
  await page.evaluate(() => {
    window.TaraPlayer.seekPercent(45);
    const btn = document.querySelector('[data-tara-fs-lyrics]');
    if (btn) btn.click();
  });
  await wait(900);
  await shot(page, '03-lyrics-desktop');
  results.push({ name: 'fullscreen', page });

  /* ── ۴) صف ───────────────────────────────────────────────────── */
  await page.evaluate(() => {
    const b = document.querySelector('[data-tara-fs-close]');
    if (b) b.click();
  });
  await wait(300);
  await page.evaluate(() => {
    const b = document.querySelector('[data-tara-dock-list]');
    if (b) b.click();
  });
  await wait(500);
  await shot(page, '04-queue-desktop');
}

/* ── ۵) موبایل ─────────────────────────────────────────────────── */
{
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await wait(300);
  await page.evaluate(async () => {
    const card = document.getElementById('card-a');
    const tracks = JSON.parse(card.getAttribute('data-tara-tracks'));
    window.TaraPlayer.load(tracks, 0, card, false, true);
    await new Promise((r) => setTimeout(r, 80));
    window.TaraPlayer.play();
  });
  await wait(900);
  await shot(page, '05-dock-mobile');

  await page.evaluate(() => window.TaraPlayer.fullscreen.open());
  await wait(1000);
  await shot(page, '06-fullscreen-mobile');
}

/* ── ۶.۵) dockِ شناور — دکمهٔ «بازگرداندن» فقط این‌جا دیده می‌شود ──
 * چرا صحنهٔ جدا؟ چون `ty-dock__restore` با `display: none` شروع
 * می‌شود و تنها در `is-floating` ظاهر می‌شود. تا این صحنه اضافه
 * نشده بود، هیچ تصویری از آن نداشتم — و همان دکمه ۲۴×۲۴ بود. */
{
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await wait(400);
  await page.evaluate(async () => {
    const card = document.getElementById('card-a');
    const tracks = JSON.parse(card.getAttribute('data-tara-tracks'));
    window.TaraPlayer.load(tracks, 0, card, false, true);
    await new Promise((r) => setTimeout(r, 80));
    window.TaraPlayer.play();
  });
  await wait(900);
  await page.evaluate(() => {
    const d = document.querySelector('[data-tara-dock]');
    if (d) d.classList.add('is-floating');
  });
  await wait(400);
  await shot(page, '08-dock-floating');
  await page.close();
}

/* ── ۷) صفحهٔ باریک — آیا چیزی سرریز می‌کند؟ ───────────────────── */
{
  const page = await browser.newPage();
  await page.setViewport({ width: 320, height: 640, deviceScaleFactor: 2 });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await wait(300);
  await page.evaluate(async () => {
    const card = document.getElementById('card-a');
    const tracks = JSON.parse(card.getAttribute('data-tara-tracks'));
    window.TaraPlayer.load(tracks, 0, card, false, true);
    await new Promise((r) => setTimeout(r, 80));
    window.TaraPlayer.fullscreen.open();
  });
  await wait(1000);
  await shot(page, '07-fullscreen-320');

  const overflow = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('[data-tara-fs] *').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      if (r.right > window.innerWidth + 1 || r.left < -1) {
        out.push(`${el.className || el.tagName} → ${Math.round(r.left)}..${Math.round(r.right)} (vw=${window.innerWidth})`);
      }
    });
    return out.slice(0, 10);
  });
  console.log(`\n  سرریزِ افقی در ۳۲۰px: ${overflow.length === 0 ? 'هیچ' : overflow.length + ' مورد'}`);
  overflow.forEach((o) => console.log('    • ' + o));
}

await browser.close();
server.close();
console.log(`\nتصاویر در ${path.relative(ROOT, SHOTS)}/`);
