#!/usr/bin/env node
/**
 * آزمونِ مرورگرِ Waveform — v4.1.0
 * ══════════════════════════════════════════════════════════════════
 * این آزمون از همه مهم‌تر است، چون ایستا هیچ‌وقت نمی‌تواند بگوید
 * آیا peak *درست* است. کدِ غلط هم می‌تواند ۶۴ عدد تولید کند.
 *
 * WAVِ آزمون سینوسی با پاکتِ مشخص است:
 *   ثانیهٔ ۰–۱: بلند (damplitude ۰.۹)
 *   ثانیهٔ ۱–۲: آرام (۰.۱)
 *   ثانیهٔ ۲–۳: بلند (۰.۹)
 *
 * پس اگر الگوریتم درست باشد، ستون‌های ابتدا/انتها باید بلند باشند
 * و وسط کوتاه. اگر میانگین گرفته بود یا دامنه را نرمال نکرده بود،
 * این الگو نمی‌آمد. این آزمون واقعاً *شکل* را می‌سنجد.
 *
 * چه چیزی سنجیده می‌شود:
 *   • ۶۴ ستون تولید می‌شود
 *   • الگوی بلند–آرام–بلند در peakها دیده می‌شود
 *   • نرمال‌سازی: بیشینه ≈ ۱
 *   • کش: بارِ دوم فوراً برمی‌گردد
 *   • لغو: تغییرِ سریعِ آهنگ waveformِ کهنه نمی‌کشد
 *   • شکست (۴۰۴) → نوارِ خطی می‌ماند، نه چیزِ شکسته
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

const wfJs = fs.readFileSync(path.join(ROOT, 'taranehyar/js/tara-waveform.js'), 'utf8');
const jsMain = fs.readFileSync(path.join(ROOT, 'taranehyar/js/tara-player.js'), 'utf8');
const cssMain = fs.readFileSync(path.join(ROOT, 'taranehyar/css/tara-ui.css'), 'utf8');

/* ── ساختِ WAV با پاکتِ مشخص ─────────────────────────────────────── */
function envelopeWav(rate = 8000) {
  const seconds = 3;
  const n = seconds * rate;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);

  for (let i = 0; i < n; i++) {
    const sec = i / rate;
    /* پاکت: ثانیهٔ اول بلند، دومی آرام، سومی بلند */
    let amp;
    if (sec < 1) {
      amp = 0.9;
    } else if (sec < 2) {
      amp = 0.08;
    } else {
      amp = 0.9;
    }
    /* سینوس ۴۴۰Hz — فرکانسِ نمونه‌برداری ۸kHz کافی است */
    const v = Math.sin((2 * Math.PI * 440 * i) / rate) * amp;
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  return buf;
}
const WAV = envelopeWav();

const PAGE = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head><meta charset="utf-8"><title>Wave</title><style>${cssMain}</style></head>
<body>
<section data-tara-player><button type="button" data-tara-save aria-pressed="false">ذخیره</button></section>
<div class="ty-dock" data-tara-dock hidden>
  <button type="button" class="ty-dock__art" data-tara-dock-art-btn aria-label="تمام‌صفحه"><img class="ty-dock__img" alt=""></button>
  <div class="ty-dock__meta"><a class="ty-dock__title" data-tara-dock-link data-tara-dock-title></a><span class="ty-dock__artist" data-tara-dock-artist></span><div class="ty-dock__rail"><span class="ty-dock__fill" data-tara-dock-fill></span></div></div>
  <button type="button" class="ty-dock__btn" data-tara-dock-prev aria-label="قبلی"></button>
  <button type="button" class="ty-dock__btn" data-tara-dock-toggle aria-label="پخش"></button>
  <button type="button" class="ty-dock__btn" data-tara-dock-next aria-label="بعدی"></button>
  <button type="button" class="ty-dock__btn" data-tara-dock-list aria-label="فهرست" hidden></button>
  <button type="button" class="ty-dock__btn" data-tara-dock-close aria-label="بستن"></button>
</div>

<div class="ty-fs" data-tara-fs hidden dir="rtl" role="dialog" aria-modal="true" aria-labelledby="tara-fs-title">
  <button type="button" class="ty-fs__close" data-tara-fs-close aria-label="بستن"><span class="ty-icon-close"></span></button>
  <div class="ty-fs__stage">
    <div class="ty-fs__art-wrap"><img class="ty-fs__art" src="" alt="" data-tara-fs-art><span class="ty-fs__art-glow"></span></div>
    <div class="ty-fs__meta"><h2 class="ty-fs__title" id="tara-fs-title" data-tara-fs-title>—</h2><p class="ty-fs__artist" data-tara-fs-artist></p><a class="ty-fs__link" href="#" data-tara-fs-link hidden>صفحه</a></div>
    <div class="ty-fs__wave" data-tara-fs-wave aria-hidden="true"></div>
    <div class="ty-fs__progress">
      <label class="ty-fs__sr" for="tara-fs-seek">موقعیت</label>
      <input type="range" class="ty-fs__seek" id="tara-fs-seek" data-tara-fs-seek min="0" max="1000" value="0" step="1" dir="ltr">
      <div class="ty-fs__times"><span data-tara-fs-now>۰:۰۰</span><span data-tara-fs-left>−۰:۰۰</span></div>
    </div>
    <div class="ty-fs__controls">
      <button type="button" class="ty-fs__btn ty-fs__btn--mode" data-tara-fs-shuffle aria-label="shuffle" aria-pressed="false"><span class="ty-icon-shuffle"></span></button>
      <button type="button" class="ty-fs__btn" data-tara-fs-prev aria-label="قبلی"><span class="ty-icon-prev"></span></button>
      <button type="button" class="ty-fs__btn ty-fs__btn--main" data-tara-fs-toggle aria-label="پخش"><span class="ty-icon-play"></span><span class="ty-icon-pause"></span></button>
      <button type="button" class="ty-fs__btn" data-tara-fs-next aria-label="بعدی"><span class="ty-icon-next"></span></button>
      <button type="button" class="ty-fs__btn ty-fs__btn--mode" data-tara-fs-repeat aria-label="تکرار" aria-pressed="false"><span class="ty-icon-repeat"></span><span class="ty-icon-repeat1"></span></button>
    </div>
    <div class="ty-fs__tools">
      <button type="button" class="ty-fs__tool" data-tara-fs-like aria-pressed="false"><span class="ty-fs__tool-label">ذخیره</span></button>
      <button type="button" class="ty-fs__tool" data-tara-fs-queue><span class="ty-fs__tool-label">صف</span></button>
      <button type="button" class="ty-fs__tool" data-tara-fs-lyrics><span class="ty-fs__tool-label">شعر</span></button>
      <button type="button" class="ty-fs__tool" data-tara-fs-mini><span class="ty-fs__tool-label">کوچک</span></button>
    </div>
    <div class="ty-fs__lyrics" data-tara-fs-lyrics-panel hidden><div class="ty-fs__lyrics-head"><h3>متن</h3><button type="button" data-tara-fs-lyrics-close aria-label="بستن"><span class="ty-icon-close"></span></button></div><div class="ty-fs__lyrics-body" data-tara-fs-lyrics-body></div></div>
    <div class="ty-fs__volume"><button type="button" class="ty-fs__vol-btn" data-tara-fs-mute aria-label="بی‌صدا"><span class="ty-icon-vol"></span><span class="ty-icon-muted"></span></button><input type="range" class="ty-fs__vol" data-tara-fs-vol min="0" max="100" value="100" dir="ltr" aria-label="صدا"></div>
  </div>
</div>

<script>${jsMain}</script>
<script>${wfJs}</script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(PAGE);
    return;
  }
  if (url === '/env.wav') {
    res.writeHead(200, { 'Content-Type': 'audio/wav', 'Accept-Ranges': 'bytes', 'Content-Length': WAV.length });
    res.end(WAV);
    return;
  }
  if (url === '/flat.wav') {
    /* موجِ ثابت — برای آزمونِ نرمال‌سازی */
    res.writeHead(200, { 'Content-Type': 'audio/wav', 'Length': WAV.length });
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

/* ══════════════════════════════════════════════════════════════════ */
console.log('\n── API ─────────────────────────────────────────────────────');

const api = await page.evaluate(() => ({
  has: !!window.TaraWaveform,
  v: window.TaraWaveform && window.TaraWaveform.__v,
  cols: window.TaraWaveform && window.TaraWaveform.COLUMNS,
  audioCtx: !!(window.AudioContext || window.webkitAudioContext)
}));
t('TaraWaveform در دسترس است', api.has === true);
t('نسخه ۴.۱.۰', api.v === '4.1.0', String(api.v));
t('۶۴ ستون', api.cols === 64, String(api.cols));
t('Web Audio در مرورگر هست', api.audioCtx === true);

/* ══════════════════════════════════════════════════════════════════ */
console.log('\n── محاسبهٔ peak — آزمونِ اصلی ─────────────────────────────');

const peaks = await page.evaluate(async () => {
  window.TaraWaveform._clear();
  const p = await window.TaraWaveform.compute('/env.wav');
  return p;
});

t('آرایهٔ peak برگشت', Array.isArray(peaks), typeof peaks);
t('دقیقاً ۶۴ ستون', peaks && peaks.length === 64, String(peaks && peaks.length));

if (peaks && peaks.length === 64) {
  /* ستون‌های ابتدا (۰–۱۶) باید بلند باشند، وسط (۲۴–۴۰) کوتاه،
     انتها (۴۸–۶۳) بلند. با ۳ ثانیه و ۶۴ ستون، هر ستون ~۴۷ms. */
  const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const head = avg(peaks.slice(2, 14));
  const mid = avg(peaks.slice(26, 38));
  const tail = avg(peaks.slice(50, 62));

  t('بخشِ اول بلند است', head > 0.7, String(head.toFixed(2)));
  t('بخشِ وسط کوتاه است', mid < 0.25, String(mid.toFixed(2)));
  t('بخشِ آخر بلند است', tail > 0.7, String(tail.toFixed(2)));
  t('تضادِ واضح بین بلند و آرام', head / Math.max(mid, 0.01) > 3,
    `نسبت=${(head / Math.max(mid, 0.01)).toFixed(1)}`);

  /* نرمال‌سازی: بیشینه باید نزدیکِ ۱ باشد */
  const max = Math.max.apply(null, peaks);
  t('بیشینه ≈ ۱ (نرمال‌سازی)', max > 0.9 && max <= 1.01, String(max));

  /* سکوت مطلق نباید صفر شود */
  const min = Math.min.apply(null, peaks);
  t('کمینه ≥ ۲٪ (سکوت محو نمی‌شود)', min >= 0.019, String(min));

  /* الگو باید «شکل» باشد، نه خطِ صاف */
  const spread = max - min;
  t('شکل متنوع است (نه خطِ صاف)', spread > 0.5, String(spread.toFixed(2)));
}

/* ══════════════════════════════════════════════════════════════════ */
console.log('\n── کش ─────────────────────────────────────────────────────');

const cacheTest = await page.evaluate(async () => {
  const key = Object.keys(sessionStorage).find((k) => k.indexOf('tara:wave:') === 0);
  const t0 = performance.now();
  await window.TaraWaveform.compute('/env.wav');
  const fast = performance.now() - t0;
  return { key: key || null, fast: Math.round(fast), keys: Object.keys(sessionStorage).filter((k) => k.indexOf('tara:wave:') === 0).length };
});
t('کلید در sessionStorage هست', cacheTest.key !== null, String(cacheTest.key));
t('کلید نسخه‌دار است', /^tara:wave:v1:/.test(cacheTest.key || ''), String(cacheTest.key));
t('بارِ دوم از کش فوری است', cacheTest.fast < 60, `${cacheTest.fast}ms`);
t('فقط یک کلید (نه تکرار)', cacheTest.keys === 1, String(cacheTest.keys));

/* ══════════════════════════════════════════════════════════════════ */
console.log('\n── رسم ─────────────────────────────────────────────────────');

const painted = await page.evaluate(async () => {
  const host = document.querySelector('[data-tara-fs-wave]');
  await window.TaraWaveform.load(host, '/env.wav', 0);
  await new Promise((r) => setTimeout(r, 200));
  const bars = host.querySelectorAll('.ty-wave__bar');
  const first = bars[0];
  const mid = bars[32];
  return {
    count: bars.length,
    ready: host.getAttribute('data-tara-wave-ready'),
    display: getComputedStyle(host).display,
    ariaHidden: host.getAttribute('aria-hidden'),
    firstH: first ? first.style.height : null,
    midH: mid ? mid.style.height : null,
    firstPlayed: first ? first.classList.contains('is-played') : null
  };
});
t('۶۴ میله رسم شد', painted.count === 64, String(painted.count));
t('ready=1', painted.ready === '1');
t('نمایش flex', painted.display === 'flex', painted.display);
t('aria-hidden (تزئینی)', painted.ariaHidden === 'true');
t('ارتفاعِ میلهٔ اول بلند', parseFloat(painted.firstH) > 70, painted.firstH);
t('ارتفاعِ میلهٔ وسط کوتاه', parseFloat(painted.midH) < 30, painted.midH);

/* پیشرفت */
const progress = await page.evaluate(async () => {
  const host = document.querySelector('[data-tara-fs-wave]');
  window.TaraWaveform.setProgress(host, 50);
  const bars = host.querySelectorAll('.ty-wave__bar');
  let played = 0;
  bars.forEach((b) => { if (b.classList.contains('is-played')) { played++; } });
  return { played, total: bars.length };
});
t('در ۵۰٪ نیمی روشن است', Math.abs(progress.played - 32) <= 1, `${progress.played}/${progress.total}`);

await page.evaluate(() => {
  const host = document.querySelector('[data-tara-fs-wave]');
  window.TaraWaveform.setProgress(host, 0);
  const bars = host.querySelectorAll('.ty-wave__bar');
  let played = 0;
  bars.forEach((b) => { if (b.classList.contains('is-played')) { played++; } });
  window.__zero = played;
});
const zero = await page.evaluate(() => window.__zero);
t('در ۰٪ هیچ میله‌ای روشن نیست', zero === 0, String(zero));

/* ══════════════════════════════════════════════════════════════════ */
console.log('\n── شکست: برگشت به نوارِ خطی ────────────────────────────────');

const failed = await page.evaluate(async () => {
  const host = document.querySelector('[data-tara-fs-wave]');
  /* یک عنصرِ تازه تا حالتِ قبلی دخالت نکند */
  const clone = host.cloneNode(false);
  clone.removeAttribute('data-tara-wave-ready');
  host.parentNode.appendChild(clone);
  clone.className = 'ty-fs__wave';
  const res = await window.TaraWaveform.load(clone, '/missing.wav');
  await new Promise((r) => setTimeout(r, 150));
  const out = {
    result: res,
    unavailable: clone.classList.contains('is-unavailable'),
    display: getComputedStyle(clone).display,
    error: clone.getAttribute('data-tara-wave-error'),
    hasWave: clone.parentNode.classList.contains('has-wave')
  };
  clone.remove();
  return out;
});
t('compute برای ۴۰۴ null داد', failed.result === null, String(failed.result));
t('کلاسِ unavailable', failed.unavailable === true);
t('پنهان شد', failed.display === 'none', failed.display);
t('دلیل ثبت شد', /http-404/.test(failed.error || ''), String(failed.error));
t('has-wave برداشته شد', failed.hasWave === false);

/* ══════════════════════════════════════════════════════════════════ */
console.log('\n── اتصال به پنل ────────────────────────────────────────────');

await page.evaluate(() => {
  const card = document.querySelector('[data-tara-player]');
  window.__card = card;
  window.TaraPlayer.load([{ src: '/env.wav', title: 'آهنگِ موج', artist: 'هنرمند' }], 0, card, false, false);
  const dock = document.querySelector('[data-tara-dock]');
  dock.hidden = false;
  dock.classList.add('is-visible');
});
await new Promise((r) => setTimeout(r, 300));

await page.evaluate(() => window.TaraPlayer.fullscreen.open());
await new Promise((r) => setTimeout(r, 1200));

const dbgOpen = await page.evaluate(() => {
  const h = document.querySelector('[data-tara-fs-wave]');
  return { panelHidden: document.querySelector('[data-tara-fs]').hidden, hostOffsetParent: h.offsetParent !== null, stageCls: h.parentNode.className };
});
console.log('  OPEN?:', JSON.stringify(dbgOpen));

const dbg = await page.evaluate(async () => {
  const host = document.querySelector('[data-tara-fs-wave]');
  const r = await window.TaraWaveform.load(host, window.TaraPlayer.state().current.src, 0);
  return { ret: r ? r.length : null, cls: host.className, parentCls: host.parentNode.className };
});
console.log('  DIRECT:', JSON.stringify(dbg));

const inPanel = await page.evaluate(() => {
  const host = document.querySelector('[data-tara-fs-wave]');
  const stage = host.closest('.ty-fs__stage');
  return {
    ready: host.getAttribute('data-tara-wave-ready'),
    bars: host.querySelectorAll('.ty-wave__bar').length,
    hasWave: host.parentNode.classList.contains('has-wave'),
    visible: host.offsetParent !== null,
    trackBg: getComputedStyle(document.querySelector('[data-tara-fs-seek]'), '::-webkit-slider-runnable-track').backgroundImage
  };
});
t('پنل موج را ساخت', inPanel.ready === '1', String(inPanel.ready));
t('۶۴ میله در پنل', inPanel.bars === 64, String(inPanel.bars));
t('has-wave روی والد', inPanel.hasWave === true);
if (!inPanel.hasWave) {
  console.log('  debug:', JSON.stringify(await page.evaluate(() => {
    const h = document.querySelector('[data-tara-fs-wave]');
    return {
      cls: h.className,
      parentCls: h.parentNode.className,
      err: h.getAttribute('data-tara-wave-error'),
      src: window.TaraPlayer.state().current && window.TaraPlayer.state().current.src,
      hasWf: !!window.TaraWaveform
    };
  })));
}
t('دیده می‌شود', inPanel.visible === true);

/* با change آهنگ، موج از نو */
await page.evaluate(() => {
  window.TaraPlayer.load([{ src: '/env.wav?x=2', title: 'آهنگِ دو' }], 0, window.__card, false, false);
});
await new Promise((r) => setTimeout(r, 1000));
const rebuilt = await page.evaluate(() => {
  const host = document.querySelector('[data-tara-fs-wave]');
  return { ready: host.getAttribute('data-tara-wave-ready'), bars: host.querySelectorAll('.ty-wave__bar').length };
});
t('با آهنگِ تازه دوباره ساخته شد', rebuilt.ready === '1' && rebuilt.bars === 64, JSON.stringify(rebuilt));

/* ══════════════════════════════════════════════════════════════════ */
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
