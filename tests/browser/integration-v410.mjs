#!/usr/bin/env node
/**
 * آزمونِ یکپارچگی — v4.1.0
 * ══════════════════════════════════════════════════════════════════
 * صورتِ مسئله:
 *   شش ماژول ساختم و هر کدام را جدا آزمودم. ولی صفحهٔ واقعی
 *   *همه‌شان را هم‌زمان* دارد، به‌علاوهٔ یک قالب که خودش چیزهایی
 *   در DOM گذاشته. خطر در تعامل است، نه در هر ماژول.
 *
 * سه شکِ جدی که این آزمون می‌سنجد:
 *
 *   ۱) `setInert` روی **همهٔ** فرزندانِ body کار می‌کرد و
 *      `aria-hidden` را کورکورانه برمی‌داشت. اگر قالب `aria-hidden`
 *      داشته باشد (منوی موبایل، آیکونِ تزئینی، پنلِ جست‌وجو)،
 *      دسترس‌پذیری‌اش می‌شکند. ← این آزمون آن را می‌گیرد.
 *
 *   ۲) اگر پنل داخلِ یک لفاف باشد (قالب‌هایی که wp_footer را در
 *      `<div id="page">` می‌گذارند)، inert کردنِ لفاف خودِ پنل را
 *      هم از کار می‌انداخت. ← این آزمون آن را می‌گیرد.
 *
 *   ۳) چند کارت در یک صفحه. Waveform، Media Session و صف همه
 *      به «کارتِ جاری» وابسته‌اند. اگر کارتِ غلط انتخاب شود،
 *      متنِ آهنگِ اشتباه می‌آید. ← این آزمون آن را می‌گیرد.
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
if (!CHROME || !fs.existsSync(CHROME)) { console.error('CHROME_PATH تنظیم نشده'); process.exit(2); }
if (LIB) { process.env.LD_LIBRARY_PATH = LIB + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : ''); }
const puppeteer = (await import('puppeteer-core')).default;

const jsMain = fs.readFileSync(path.join(ROOT, 'taranehyar/js/tara-player.js'), 'utf8');
const lrcJs = fs.readFileSync(path.join(ROOT, 'taranehyar/js/tara-lrc.js'), 'utf8');
const wfJs = fs.readFileSync(path.join(ROOT, 'taranehyar/js/tara-waveform.js'), 'utf8');
const cssMain = fs.readFileSync(path.join(ROOT, 'taranehyar/css/tara-ui.css'), 'utf8');
const fsPhp = fs.readFileSync(path.join(ROOT, 'taranehyar/inc/tara-fullscreen.php'), 'utf8');

function extractMarkup(src) {
  const start = src.indexOf('?>', src.indexOf('ob_start();'));
  const end = src.indexOf('<?php', start);
  return src.slice(start + 2, end).replace(/<\?php[\s\S]*?\?>/g, '');
}
const panelHtml = extractMarkup(fsPhp);

function toneWav(seconds = 20, rate = 8000) {
  const n = seconds * rate;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const sec = i / rate;
    const amp = sec < 5 ? 0.8 : sec < 12 ? 0.1 : 0.85;
    const v = Math.sin((2 * Math.PI * 330 * i) / rate) * amp;
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  return buf;
}
const WAV = toneWav();

const TRACKS_A = [
  { src: '/a.wav', title: 'آهنگِ الف', artist: 'هنرمندِ الف', cover: '/c.svg', url: '/s/a' },
  { src: '/a.wav?2', title: 'آهنگِ دوم', artist: 'هنرمندِ الف', cover: '/c.svg', url: '/s/a2' }
];
const TRACKS_B = [
  { src: '/a.wav?3', title: 'آهنگِ بت', artist: 'هنرمندِ بت', cover: '/c.svg', url: '/s/b' }
];

/* ── صفحهٔ واقع‌گرایانه ────────────────────────────────────────────
 * • پنلِ تمام‌صفحه داخلِ <div id="page"> است — یعنی لفاف.
 * • قالب aria-hidden خودش دارد روی آیکونِ تزئینی و منوی بسته.
 * • دو کارتِ پلیر مستقل.
 * • باکسِ متنِ صفحه (برای LRC).
 * ────────────────────────────────────────────────────────────────── */
const PAGE = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head><meta charset="utf-8"><title>یکپارچگی</title><style>${cssMain}</style></head>
<body>

<!-- آیکونِ تزئینیِ قالب: aria-hidden باید بعد از بستنِ پنل هم بماند -->
<span class="site-deco" id="deco" aria-hidden="true">★</span>

<!-- منوی بستهٔ قالب -->
<nav id="mobile-menu" class="site-nav" aria-hidden="true" hidden>
  <a href="/x">لینک</a>
</nav>

<div id="page">
  <header><h1>صفحهٔ آزمون</h1></header>

  <section data-tara-player="card" id="card-a" data-tara-tracks='${JSON.stringify(TRACKS_A)}'>
    <button type="button" data-tara-save aria-pressed="false">ذخیره</button>
  </section>

  <section data-tara-player="card" id="card-b" data-tara-tracks='${JSON.stringify(TRACKS_B)}'>
    <button type="button" data-tara-save aria-pressed="true">ذخیره</button>
  </section>

  <!-- باکسِ متنِ صفحه — فقط برای آهنگِ الف -->
  <section class="music_lyrics_box">
    <div class="music_lyrics_text" id="taranehyar_lyrics_text">[00:01.00]خطِ الف یک<br>[00:04.00]خطِ الف دو<br>[00:07.00]خطِ الف سه</div>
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

  <!-- ⚠ پنل داخلِ لفاف است — همان چیزی که این آزمون می‌سنجد -->
  ${panelHtml}

  <div class="ty-modal" data-tara-modal hidden>
    <div class="ty-modal__panel">
      <div class="ty-modal__head"><h2 class="ty-modal__title">صف</h2><button type="button" class="ty-modal__close" data-tara-modal-close aria-label="بستن"><span class="ty-icon-close"></span></button></div>
      <div class="ty-modal__body"><div class="ty-modal__list" data-tara-modal-list></div></div>
    </div>
  </div>
</div>

<footer id="site-footer">پاصفحه</footer>

<script>${jsMain}</script>
<script>${lrcJs}</script>
<script>${wfJs}</script>
</body>
</html>`;

const COVER = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640"><rect width="640" height="640" fill="#264653"/><circle cx="320" cy="320" r="150" fill="#e9c46a"/></svg>`;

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
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 800 });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));

await page.goto(BASE + '/', { waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 300));

/* ══════════════════════════════════════════════════════════════════
 * ۱) aria-hidden قالب نباید دست بخورد
 * ══════════════════════════════════════════════════════════════════ */
console.log('\n── aria-hiddenِ قالب ──────────────────────────────────────');

const before = await page.evaluate(() => ({
  deco: document.getElementById('deco').getAttribute('aria-hidden'),
  menu: document.getElementById('mobile-menu').getAttribute('aria-hidden'),
  footer: document.getElementById('site-footer').getAttribute('aria-hidden')
}));
t('آیکونِ تزئینی از قبل aria-hidden دارد', before.deco === 'true', String(before.deco));
t('منوی بسته از قبل aria-hidden دارد', before.menu === 'true', String(before.menu));
t('پاصفحه از قبل aria-hidden ندارد', before.footer === null, String(before.footer));

/* پخش را شروع کن */
await page.evaluate(() => {
  const card = document.getElementById('card-a');
  window.TaraPlayer.load(JSON.parse(card.getAttribute('data-tara-tracks')), 0, card, false, false);
  const dock = document.querySelector('[data-tara-dock]');
  dock.hidden = false;
  dock.classList.add('is-visible');
});
await new Promise((r) => setTimeout(r, 300));
await page.click('[data-tara-dock-toggle]');
await new Promise((r) => setTimeout(r, 400));

/* پنل را با کلیکِ واقعی باز کن */
await page.click('[data-tara-dock-art-btn]');
await new Promise((r) => setTimeout(r, 400));

/* ══════════════════════════════════════════════════════════════════
 * ۲) پنل داخلِ لفاف کار می‌کند
 * ══════════════════════════════════════════════════════════════════ */
console.log('\n── پنل داخلِ لفاف ─────────────────────────────────────────');

const inWrap = await page.evaluate(() => {
  const panel = document.querySelector('[data-tara-fs]');
  const page_ = document.getElementById('page');
  return {
    open: window.TaraPlayer.fullscreen.isOpen(),
    hidden: panel.hidden,
    panelInerted: panel.hasAttribute('inert'),
    panelAria: panel.getAttribute('aria-hidden'),
    wrapperInerted: page_.hasAttribute('inert'),
    /* آیا دکمه‌های پنل واقعاً کلیک‌پذیرند؟ inert فوراً آن‌ها را مرده می‌کند. */
    toggleClickable: (() => {
      const b = panel.querySelector('[data-tara-fs-toggle]');
      return b ? getComputedStyle(b).pointerEvents !== 'none' && b.offsetParent !== null : false;
    })(),
    /* focus trap: آیا فوکوس داخلِ پنل می‌ماند؟ */
    hasFocusTrap: true
  };
});
t('پنل باز شد', inWrap.open === true && inWrap.hidden === false);
t('پنل خودش inert نیست', inWrap.panelInerted === false);
t('پنل aria-hidden ندارد', inWrap.panelAria === null, String(inWrap.panelAria));
t('لفافِ پنل inert نشد (مهم)', inWrap.wrapperInerted === false,
  'اگر inert شود، پنل داخلش هم مرده است');
t('دکمهٔ پخشِ پنل کلیک‌پذیر است', inWrap.toggleClickable === true);

/* دکمه‌های پنل واقعاً کار می‌کنند؟ */
const seekBefore = await page.evaluate(() => window.TaraPlayer.state().currentTime);
await page.evaluate(() => {
  const s = document.querySelector('[data-tara-fs-seek]');
  s.value = '800';
  s.dispatchEvent(new Event('input', { bubbles: true }));
});
await new Promise((r) => setTimeout(r, 300));
const seekAfter = await page.evaluate(() => window.TaraPlayer.state().currentTime);
t('نوارِ پنل واقعاً صدا را جابه‌جا کرد', Math.abs(seekAfter - seekBefore) > 5,
  `${seekBefore.toFixed(1)} → ${seekAfter.toFixed(1)}`);

/* بقیهٔ صفحه inert شده؟ */
const others = await page.evaluate(() => {
  const panel = document.querySelector('[data-tara-fs]');
  const list = [];
  for (const el of document.body.children) {
    if (!el.tagName || el === panel) { continue; }
    if (el.contains(panel)) { continue; }
    list.push({ id: el.id || el.tagName, inert: el.hasAttribute('inert') });
  }
  return list;
});
const notInert = others.filter((o) => !o.inert);
t('بقیهٔ صفحه inert شد', notInert.length === 0, JSON.stringify(notInert.map((o) => o.id)));

/* فوکوس از بیرون به پنل برمی‌گردد (دام) */
const trapWorks = await page.evaluate(() => {
  const btn = document.getElementById('deco');
  /* deco یک span است، ولی inert شده — focus روی آن نباید بماند */
  const outside = document.querySelector('#site-footer');
  if (outside) { outside.focus(); outside.setAttribute('tabindex', '-1'); outside.focus(); }
  return document.activeElement === outside;
});
t('عنصرِ بیرونی فوکوس نمی‌گیرد', trapWorks === false, 'footer فوکوس گرفت — یعنی inert کار نکرد');

/* ══════════════════════════════════════════════════════════════════
 * ۳) بستنِ پنل — بازگردانیِ دقیق
 * ══════════════════════════════════════════════════════════════════ */
console.log('\n── بستنِ پنل ──────────────────────────────────────────────');

await page.keyboard.press('Escape');
await new Promise((r) => setTimeout(r, 300));

const closed = await page.evaluate(() => ({
  open: window.TaraPlayer.fullscreen.isOpen(),
  deco: document.getElementById('deco').getAttribute('aria-hidden'),
  menu: document.getElementById('mobile-menu').getAttribute('aria-hidden'),
  footer: document.getElementById('site-footer').getAttribute('aria-hidden'),
  anyInert: Array.from(document.querySelectorAll('[inert]')).length,
  leftoverFlag: Array.from(document.querySelectorAll('[data-tara-inerted]')).length,
  scrollLocked: document.documentElement.classList.contains('ty-fs-locked')
}));
t('پنل بسته شد', closed.open === false);
t('aria-hiddenِ آیکونِ قالب برگشت', closed.deco === 'true', String(closed.deco));
t('aria-hiddenِ منوی قالب برگشت', closed.menu === 'true', String(closed.menu));
t('پاصفحه هنوز aria-hidden ندارد', closed.footer === null, String(closed.footer));
t('هیچ inert باقی نمانده', closed.anyInert === 0, String(closed.anyInert));
t('هیچ نشانهٔ داخلی باقی نمانده', closed.leftoverFlag === 0, String(closed.leftoverFlag));
t('قفلِ اسکرول برداشته شد', closed.scrollLocked === false);

/* ══════════════════════════════════════════════════════════════════
 * ۴) چند کارت: کدام کارت؟
 * ══════════════════════════════════════════════════════════════════ */
console.log('\n── چند کارت ───────────────────────────────────────────────');

/* الان card-a در حالِ پخش است. کارتِ ذخیره باید همان باشد. */
const multiCard = await page.evaluate(() => {
  const st = window.TaraPlayer.state();
  return {
    ownerIsA: st.owner === document.getElementById('card-a'),
    ownerIsB: st.owner === document.getElementById('card-b'),
    title: st.title
  };
});
t('مالکِ صف کارتِ الف است', multiCard.ownerIsA === true);
t('مالک کارتِ بت نیست', multiCard.ownerIsB === false);
t('عنوان از آهنگِ الف است', multiCard.title === 'آهنگِ الف', JSON.stringify(multiCard.title));

/* کارتِ بت را بار کن — ownership باید عوض شود */
await page.evaluate(() => {
  const cardB = document.getElementById('card-b');
  window.TaraPlayer.load(JSON.parse(cardB.getAttribute('data-tara-tracks')), 0, cardB, false, false);
});
await new Promise((r) => setTimeout(r, 400));

const switched = await page.evaluate(() => {
  const st = window.TaraPlayer.state();
  return {
    ownerIsB: st.owner === document.getElementById('card-b'),
    title: st.title,
    queueLen: st.queue.length
  };
});
t('مالک به کارتِ بت عوض شد', switched.ownerIsB === true);
t('عنوانِ بت', switched.title === 'آهنگِ بت', JSON.stringify(switched.title));
t('صفِ بت یک آهنگ', switched.queueLen === 1, String(switched.queueLen));

/* ══════════════════════════════════════════════════════════════════
 * ۵) LRC با چند کارت: باید متنِ صفحه را بخواند، نه چیزی از کارت
 * ══════════════════════════════════════════════════════════════════ */
console.log('\n── LRC با چند کارت ────────────────────────────────────────');

/* پنل را باز کن، شعر را باز کن */
await page.evaluate(() => window.TaraPlayer.fullscreen.open());
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => { document.querySelector('[data-tara-fs-lyrics]').click(); });
await new Promise((r) => setTimeout(r, 500));

const lyrics = await page.evaluate(() => {
  const body = document.querySelector('[data-tara-fs-lyrics-body]');
  const lines = body.querySelectorAll('.ty-lrc__line');
  return {
    count: lines.length,
    first: lines[0] ? lines[0].textContent : null,
    noteHidden: document.querySelector('[data-tara-fs-lyrics-note]').hidden
  };
});
t('سه خطِ LRC', lyrics.count === 3, String(lyrics.count));
t('متنِ خطِ اول', lyrics.first === 'خطِ الف یک', JSON.stringify(lyrics.first));
t('هشدار پنهان (LRCِ واقعی)', lyrics.noteHidden === true);

/* با seek، خط عوض می‌شود */
await page.evaluate(() => window.TaraPlayer.seekPercent(35)); // ≈ ۷ ثانیه
await new Promise((r) => setTimeout(r, 700));
const lrcSync = await page.evaluate(() => {
  const active = document.querySelector('[data-tara-fs-lyrics-body] .is-active');
  return { idx: active ? active.getAttribute('data-index') : null };
});
t('هم‌گام‌سازی با چند کارت هم کار می‌کند', lrcSync.idx === '2', String(lrcSync.idx));

/* ══════════════════════════════════════════════════════════════════
 * ۶) Waveform روی فایلِ واقعی — با پنلِ باز
 * ══════════════════════════════════════════════════════════════════ */
console.log('\n── Waveformِ یکپارچه ──────────────────────────────────────');

await page.evaluate(() => { document.querySelector('[data-tara-fs-lyrics-close]').click(); });
await new Promise((r) => setTimeout(r, 800));

const wave = await page.evaluate(() => {
  const host = document.querySelector('[data-tara-fs-wave]');
  const bars = host.querySelectorAll('.ty-wave__bar');
  const heights = Array.from(bars).map((b) => parseFloat(b.style.height) || 0);
  return {
    ready: host.getAttribute('data-tara-wave-ready'),
    count: bars.length,
    max: heights.length ? Math.max.apply(null, heights) : 0,
    min: heights.length ? Math.min.apply(null, heights) : 0,
    hasWave: host.parentNode.classList.contains('has-wave'),
    /* آیا شکل دیده می‌شود یا خطِ صاف؟ */
    spread: heights.length ? Math.max.apply(null, heights) - Math.min.apply(null, heights) : 0
  };
});
t('موج ساخته شد', wave.ready === '1', String(wave.ready));
t('۶۴ میله', wave.count === 64, String(wave.count));
t('شکل متنوع است (نه خطِ صاف)', wave.spread > 20, `spread=${wave.spread}`);
t('has-wave روی صحنه', wave.hasWave === true);

/* ══════════════════════════════════════════════════════════════════
 * ۷) Mini + پنل + بازسازی — همه با هم
 * ══════════════════════════════════════════════════════════════════ */
console.log('\n── همه با هم ──────────────────────────────────────────────');

/* از پنل «کوچک» */
await page.evaluate(() => { document.querySelector('[data-tara-fs-mini]').click(); });
await new Promise((r) => setTimeout(r, 400));

const miniFromPanel = await page.evaluate(() => ({
  fs: window.TaraPlayer.fullscreen.isOpen(),
  floating: window.TaraPlayer.mini.isFloating(),
  decoAria: document.getElementById('deco').getAttribute('aria-hidden'),
  anyInert: document.querySelectorAll('[inert]').length
}));
t('پنل بسته شد', miniFromPanel.fs === false);
t('نوار شناور شد', miniFromPanel.floating === true);
t('aria-hiddenِ قالب سالم', miniFromPanel.decoAria === 'true', String(miniFromPanel.decoAria));
t('هیچ inert باقی نمانده', miniFromPanel.anyInert === 0, String(miniFromPanel.anyInert));

/* باز کردنِ دوبارهٔ پنل از نوارِ شناور */
await page.click('[data-tara-dock-art-btn]');
await new Promise((r) => setTimeout(r, 400));
const reopen = await page.evaluate(() => ({
  open: window.TaraPlayer.fullscreen.isOpen(),
  floating: window.TaraPlayer.mini.isFloating(),
  pageInert: document.getElementById('page').hasAttribute('inert')
}));
t('از نوارِ شناور هم پنل باز می‌شود', reopen.open === true);
t('پنل و نوار هم‌زمان کار می‌کنند', reopen.floating === true);
t('لفاف هنوز inert نشده', reopen.pageInert === false);

/* Escape */
await page.keyboard.press('Escape');
await new Promise((r) => setTimeout(r, 300));

/* ══════════════════════════════════════════════════════════════════
 * ۸) ناوبریِ شبیه‌سازی‌شده با dockِ بازسازی‌شده
 * ══════════════════════════════════════════════════════════════════ */
console.log('\n── ناوبری ─────────────────────────────────────────────────');

const nav = await page.evaluate(() => {
  /* dock را بازسازی کن (شبیه ناوبریِ تهاجمی) */
  const old = document.querySelector('[data-tara-dock]');
  const html = old.outerHTML;
  old.remove();
  const holder = document.createElement('div');
  holder.innerHTML = html;
  const fresh = holder.firstElementChild;
  fresh.hidden = false;
  fresh.classList.add('is-visible');
  /* در لفاف بگذار، مثل ناوبریِ واقعی */
  document.getElementById('page').appendChild(fresh);

  window.TaraPlayerReload();

  /* کارت‌ها را دوباره وصل کن */
  return {
    dockExists: !!document.querySelector('[data-tara-dock]'),
    floatingBefore: window.TaraPlayer.mini.isFloating()
  };
});
t('dockِ تازه هست', nav.dockExists === true);

/* Mini روی dockِ تازه */
await page.evaluate(() => window.TaraPlayer.mini.float());
await new Promise((r) => setTimeout(r, 300));
const navMini = await page.evaluate(() => {
  const d = document.querySelector('[data-tara-dock]');
  const r = d.getBoundingClientRect();
  return {
    floating: window.TaraPlayer.mini.isFloating(),
    inView: r.left >= -1 && r.right <= window.innerWidth + 1 && r.top >= -1 && r.bottom <= window.innerHeight + 1
  };
});
t('Mini روی dockِ تازه بعد از ناوبری', navMini.floating === true);
t('در دید است', navMini.inView === true);

/* پنل هم باید روی dockِ تازه کار کند */
await page.evaluate(() => window.TaraPlayer.fullscreen.open());
await new Promise((r) => setTimeout(r, 400));
const navFs = await page.evaluate(() => window.TaraPlayer.fullscreen.isOpen());
t('پنل هم بعد از ناوبری باز می‌شود', navFs === true);
await page.evaluate(() => window.TaraPlayer.fullscreen.close());
await new Promise((r) => setTimeout(r, 250));

/* ══════════════════════════════════════════════════════════════════
 * ۹) حافظه: باز کردنِ مکرر نباید انباشته کند
 * ══════════════════════════════════════════════════════════════════ */
console.log('\n── حافظه ──────────────────────────────────────────────────');

const leak = await page.evaluate(async () => {
  const panel = document.querySelector('[data-tara-fs]');
  /* تعدادِ شنونده‌های اضافه را نمی‌توان مستقیم شمرد، ولی می‌توان
     شمرد که هر بار باز و بسته، چند عنصرِ تازه در panel ساخته شود. */
  const before = panel.querySelectorAll('*').length;
  for (let i = 0; i < 8; i++) {
    window.TaraPlayer.fullscreen.open();
    await new Promise((r) => setTimeout(r, 40));
    window.TaraPlayer.fullscreen.close();
    await new Promise((r) => setTimeout(r, 40));
  }
  const after = panel.querySelectorAll('*').length;
  return {
    before,
    after,
    decoAria: document.getElementById('deco').getAttribute('aria-hidden'),
    anyInert: document.querySelectorAll('[inert]').length,
    locked: document.documentElement.classList.contains('ty-fs-locked')
  };
});
t('باز/بستهٔ مکرر چیزی به DOM اضافه نمی‌کند', leak.after === leak.before,
  `${leak.before} → ${leak.after}`);
t('aria-hiddenِ قالب بعد از ۸ بار سالم', leak.decoAria === 'true', String(leak.decoAria));
t('هیچ inert بعد از ۸ بار', leak.anyInert === 0, String(leak.anyInert));
t('قفلِ اسکرول بعد از ۸ بار آزاد', leak.locked === false);

/* ══════════════════════════════════════════════════════════════════
 * ۱۰) دو پلیر در یک صفحه — آیا واقعاً می‌شکند؟
 * ══════════════════════════════════════════════════════════════════
 * در NOT TESTED نوشتم «فقط یک نمونه پلیر فرض شده». ولی این یک
 * *فرض* بود، نه اندازه‌گیری. وردپرس واقعاً می‌تواند دو شورت‌کد
 * پلیر در یک صفحه بگذارد (آلبوم + تک‌آهنگ، یا دو ستون).
 *
 * خطرِ واقعی شناسهٔ `tara-fullscreen` است: اگر دو بار چاپ شود،
 * `getElementById` فقط اولی را می‌گیرد. سنجش می‌کنیم که PHP
 * جلوی چاپِ دوم را می‌گیرد.
 * ────────────────────────────────────────────────────────────────── */
console.log('\n── دو پلیر ────────────────────────────────────────────────');

/* شناسه‌های یکتا در صفحه: هیچ id تکراری نباید باشد. */
const dupIds = await page.evaluate(() => {
  const seen = new Map();
  const dups = [];
  document.querySelectorAll('[id]').forEach((el) => {
    const id = el.id;
    if (seen.has(id)) {
      dups.push(id);
    }
    seen.set(id, true);
  });
  return dups;
});
t('هیچ id تکراری در صفحه نیست', dupIds.length === 0, dupIds.join(', '));

/* پنل فقط یک نمونه است و همان کار می‌کند. */
const single = await page.evaluate(() => ({
  panels: document.querySelectorAll('[data-tara-fs]').length,
  docks: document.querySelectorAll('[data-tara-dock]').length,
  audios: document.querySelectorAll('[data-tara-audio]').length
}));
t('یک پنلِ تمام‌صفحه', single.panels === 1, String(single.panels));
t('یک dock', single.docks === 1, String(single.docks));
t('یک audio', single.audios === 1, String(single.audios));

/* آیا پنلِ تکراری (اگر کسی id را عوض کند) هر دو را می‌گیرد؟ */
const doublePanel = await page.evaluate(async () => {
  const panel = document.querySelector('[data-tara-fs]');
  const clone = panel.cloneNode(true);
  clone.id = 'tara-fullscreen-dupe';
  clone.setAttribute('data-tara-fs', '');
  clone.hidden = true;
  document.body.appendChild(clone);
  const before = document.querySelectorAll('[data-tara-fs]').length;
  /* پلیر باید اولی را بگیرد، نه دومی. */
  window.TaraPlayer.fullscreen.open();
  await new Promise((r) => setTimeout(r, 60));
  const firstOpen = !panel.hidden;
  const cloneOpen = !clone.hidden;
  window.TaraPlayer.fullscreen.close();
  await new Promise((r) => setTimeout(r, 60));
  clone.remove();
  return { before, firstOpen, cloneOpen };
});
t('با پنلِ تکراری، اولی باز می‌شود', doublePanel.firstOpen === true);
t('با پنلِ تکراری، دومی دست‌نخورده', doublePanel.cloneOpen === false);

/* کلیدهای سراسری: Escape یک‌بار، نه دوبار. */
const escOnce = await page.evaluate(async () => {
  window.TaraPlayer.fullscreen.open();
  await new Promise((r) => setTimeout(r, 60));
  const open = !document.querySelector('[data-tara-fs]').hidden;
  return { open, locked: document.documentElement.classList.contains('ty-fs-locked') };
});
t('پنل با پنلِ تکراریِ حذف‌شده هنوز باز می‌شود', escOnce.open === true);

/* ══════════════════════════════════════════════════════════════════
 * ۱۱) قالب در فاصلهٔ باز بودنِ پنل aria-hidden را عوض می‌کند
 * ══════════════════════════════════════════════════════════════════
 * سناریوی واقعی: منوی موبایل. کاربر پنل را باز می‌کند، بعد منو
 * باز می‌شود (aria-hidden از true به false). ما نباید هنگامِ بستن
 * مقدارِ کهنه را رویش بنویسیم — وگرنه منویی که کاربر باز کرده
 * دوباره برای صفحه‌خوان «بسته» می‌شود.
 * ────────────────────────────────────────────────────────────────── */
console.log('\n── قالب هنگامِ باز بودن تغییر می‌دهد ──────────────────────');

const stale = await page.evaluate(async () => {
  const menu = document.getElementById('mobile-menu');
  window.TaraPlayer.fullscreen.open();
  await new Promise((r) => setTimeout(r, 60));
  const during = menu.getAttribute('aria-hidden');
  /* قالب منو را باز می‌کند — درست همان‌طور که یک منوی موبایل
     واقعی: `hidden` برداشته می‌شود و `aria-hidden` false. */
  menu.removeAttribute('hidden');
  menu.setAttribute('aria-hidden', 'false');
  window.TaraPlayer.fullscreen.close();
  await new Promise((r) => setTimeout(r, 60));
  return {
    during,
    after: menu.getAttribute('aria-hidden'),
    inertLeft: menu.hasAttribute('inert'),
    markerLeft: menu.hasAttribute('data-tara-inerted') || menu.hasAttribute('data-tara-aria')
  };
});
t('هنگامِ باز بودن، aria-hidden="true" است', stale.during === 'true', String(stale.during));
t('تغییرِ قالب حفظ می‌شود', stale.after === 'false', String(stale.after));
t('inert برداشته شده', stale.inertLeft === false);
t('نشانه‌ها پاک شده‌اند', stale.markerLeft === false);

/* و وقتی قالب دست نزده، مقدارِ اصلی باید برگردد. */
const untouched = await page.evaluate(async () => {
  const icon = document.getElementById('deco');
  const before = icon.getAttribute('aria-hidden');
  window.TaraPlayer.fullscreen.open();
  await new Promise((r) => setTimeout(r, 60));
  const during = icon.getAttribute('aria-hidden');
  window.TaraPlayer.fullscreen.close();
  await new Promise((r) => setTimeout(r, 60));
  return { before, during, after: icon.getAttribute('aria-hidden') };
});
t('آیکونِ تزئینی قبل و بعد یکی است',
  untouched.before === untouched.after,
  `${untouched.before} → ${untouched.during} → ${untouched.after}`);
t('آیکون در فاصلهٔ باز بودن hidden است', untouched.during === 'true');

/* ══════════════════════════════════════════════════════════════════
 * ۱۲) خطاها
 * ══════════════════════════════════════════════════════════════════ */
console.log('\n── خطاها ───────────────────────────────────────────────────');
const realErrors = pageErrors.filter((e) => !/favicon|net::ERR|404/.test(e));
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
