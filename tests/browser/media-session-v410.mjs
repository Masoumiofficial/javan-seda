#!/usr/bin/env node
/**
 * آزمونِ مرورگرِ Media Session — v4.1.0
 * ══════════════════════════════════════════════════════════════════
 * چرا mock؟
 *   Chromiumِ headless، MediaMetadata را نمی‌سازد (به پلتفرم
 *   وابسته است). ولی می‌توانیم `navigator.mediaSession` و
 *   `window.MediaMetadata` را پیش از بارگذاریِ اسکریپتِ پلیر
 *   جایگزین کنیم و ثبت کنیم پلیر چه می‌فرستد.
 *
 * چه چیزی *واقعاً* سنجیده می‌شود:
 *   • آیا metadata با عنوان/هنرمند/کاورِ درست پر می‌شود؟
 *   • آیا seekforward واقعاً صدا را جلو می‌برد؟
 *   • آیا nexttrack آهنگ را عوض می‌کند؟
 *   • آیا setPositionState در طولِ پخش صدا زده می‌شود؟
 *
 * چه چیزی سنجیده *نمی‌شود*:
 *   ظاهرِ کنترل روی صفحهٔ قفل iOS/Android. برای آن دستگاه لازم است.
 *   این در بخشِ NOT TESTED می‌ماند.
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

const jsMain = fs.readFileSync(path.join(ROOT, 'taranehyar/js/tara-player.js'), 'utf8');

function silentWav(seconds = 20, rate = 8000) {
  const n = seconds * rate;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  return buf;
}
const WAV = silentWav(20);

/* ── mock ──────────────────────────────────────────────────────────
 * پیش از اسکریپتِ پلیر تزریق می‌شود. هر چیزی را که پلیر می‌فرستد
 * در window.__ms ثبت می‌کند.
 * ────────────────────────────────────────────────────────────────── */
const MOCK = `
<script>
(function () {
  window.__ms = { metadata: [], handlers: {}, position: [], playback: [] };

  function MediaMetadata(init) {
    this.title = init.title || '';
    this.artist = init.artist || '';
    this.album = init.album || '';
    this.artwork = init.artwork || [];
  }
  window.MediaMetadata = MediaMetadata;

  var session = {
    metadata: null,
    playbackState: 'none',
    setActionHandler: function (name, fn) {
      window.__ms.handlers[name] = fn || null;
    },
    setPositionState: function (st) {
      window.__ms.position.push({ duration: st.duration, position: st.position, rate: st.playbackRate });
      session.positionState = st;
    }
  };

  /* metadata و playbackState را به捕捉‌کننده تبدیل کن */
  Object.defineProperty(session, 'metadata', {
    get: function () { return session._md || null; },
    set: function (v) {
      session._md = v;
      window.__ms.metadata.push({
        title: v && v.title, artist: v && v.artist, album: v && v.album,
        artwork: v && v.artwork
      });
    }
  });

  Object.defineProperty(session, 'playbackState', {
    get: function () { return session._ps || 'none'; },
    set: function (v) {
      session._ps = v;
      window.__ms.playback.push(v);
    }
  });

  try {
    Object.defineProperty(navigator, 'mediaSession', {
      get: function () { return session; },
      configurable: true
    });
  } catch (e) {
    navigator.mediaSession = session;
  }
})();
</script>`;

const PAGE = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head><meta charset="utf-8"><title>MS</title></head>
<body>
${MOCK}
<div style="height:400px">x</div>
<section data-tara-player data-tara-tracks='${JSON.stringify([
  { src: '/a.wav', title: 'آهنگِ یک', artist: 'هنرمندِ یک', cover: '/c.png', album: 'آلبومِ یک', url: '/s/1' },
  { src: '/b.wav', title: 'آهنگِ دو', artist: 'هنرمندِ دو', cover: '/c.svg', url: '/s/2' }
])}'></section>
<div class="ty-dock" data-tara-dock hidden>
  <button type="button" class="ty-dock__art" data-tara-dock-art-btn aria-label="تمام‌صفحه"><img class="ty-dock__img" alt=""></button>
  <div class="ty-dock__meta"><a class="ty-dock__title" data-tara-dock-link data-tara-dock-title></a><span class="ty-dock__artist" data-tara-dock-artist></span><div class="ty-dock__rail"><span class="ty-dock__fill" data-tara-dock-fill></span></div></div>
  <button type="button" class="ty-dock__btn" data-tara-dock-prev aria-label="قبلی"></button>
  <button type="button" class="ty-dock__btn" data-tara-dock-toggle aria-label="پخش"></button>
  <button type="button" class="ty-dock__btn" data-tara-dock-next aria-label="بعدی"></button>
  <button type="button" class="ty-dock__btn" data-tara-dock-list aria-label="فهرست" hidden></button>
  <button type="button" class="ty-dock__btn" data-tara-dock-close aria-label="بستن"></button>
</div>
<script>${jsMain}</script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(PAGE);
    return;
  }
  if (url === '/a.wav' || url === '/b.wav') {
    res.writeHead(200, { 'Content-Type': 'audio/wav', 'Accept-Ranges': 'bytes', 'Content-Length': WAV.length });
    res.end(WAV);
    return;
  }
  if (url === '/c.png' || url === '/c.svg') {
    res.writeHead(200, { 'Content-Type': url.endsWith('svg') ? 'image/svg+xml' : 'image/png' });
    res.end('x');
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
await page.setViewport({ width: 1024, height: 768 });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));

await page.goto(BASE + '/', { waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 300));

/* ══════════════════════════════════════════════════════════════════ */
console.log('\n── mock در دسترس ───────────────────────────────────────────');

const mockOk = await page.evaluate(() => ({
  session: !!navigator.mediaSession,
  metadata: typeof window.MediaMetadata === 'function'
}));
t('mediaSession موجود است', mockOk.session === true);
t('MediaMetadata موجود است', mockOk.metadata === true);

/* ══════════════════════════════════════════════════════════════════ */
console.log('\n── فراداده ─────────────────────────────────────────────────');

await page.evaluate(() => {
  const card = document.querySelector('[data-tara-player]');
  window.__card = card;
  window.TaraPlayer.load(JSON.parse(card.getAttribute('data-tara-tracks')), 0, card, false, false);
});
await new Promise((r) => setTimeout(r, 400));

const meta = await page.evaluate(() => {
  const m = window.__ms.metadata;
  return { count: m.length, last: m[m.length - 1] || null };
});
t('metadata تنظیم شد', meta.count > 0, String(meta.count));
t('عنوانِ درست', meta.last && meta.last.title === 'آهنگِ یک', JSON.stringify(meta.last && meta.last.title));
t('هنرمندِ درست', meta.last && meta.last.artist === 'هنرمندِ یک', JSON.stringify(meta.last && meta.last.artist));
t('آلبومِ درست', meta.last && meta.last.album === 'آلبومِ یک', JSON.stringify(meta.last && meta.last.album));

t('artwork سه اندازه', meta.last && meta.last.artwork.length === 3, String(meta.last && meta.last.artwork.length));
t('نوعِ PNG درست تشخیص داده شد', meta.last && meta.last.artwork[0].type === 'image/png',
  meta.last && meta.last.artwork[0].type);
t('همهٔ اندازه‌ها پر', meta.last && meta.last.artwork.every((a) => a.src && a.sizes && a.type));

/* ══════════════════════════════════════════════════════════════════ */
console.log('\n── کنش‌ها ثبت شده‌اند ──────────────────────────────────────');

const handlers = await page.evaluate(() => Object.keys(window.__ms.handlers));
const want = ['play', 'pause', 'stop', 'previoustrack', 'nexttrack', 'seekbackward', 'seekforward', 'seekto'];
for (const h of want) {
  t(`handlerِ ${h}`, handlers.includes(h));
}

/* ══════════════════════════════════════════════════════════════════ */
console.log('\n── پخش و وضعیت ────────────────────────────────────────────');

await page.evaluate(() => {
  const dock = document.querySelector('[data-tara-dock]');
  dock.hidden = false;
  dock.classList.add('is-visible');
});
await page.click('[data-tara-dock-toggle]');
await new Promise((r) => setTimeout(r, 900));

const playState = await page.evaluate(() => ({
  playing: window.TaraPlayer.state().playing,
  playback: window.__ms.playback,
  posCount: window.__ms.position.length,
  posLast: window.__ms.position[window.__ms.position.length - 1] || null
}));
t('پخش شروع شد', playState.playing === true);
t('playbackState = playing', playState.playback.includes('playing'), JSON.stringify(playState.playback));

/* ══════════════════════════════════════════════════════════════════ */
console.log('\n── نوارِ پیشرفت ────────────────────────────────────────────');

t('setPositionState صدا زده شد', playState.posCount > 0, String(playState.posCount));
t('جلو رفته', playState.posLast && playState.posLast.position > 0.2, String(playState.posLast && playState.posLast.position));
t('مدت درست', playState.posLast && Math.abs(playState.posLast.duration - 20) < 0.6,
  String(playState.posLast && playState.posLast.duration));
t('playbackRate دارد', playState.posLast && typeof playState.posLast.rate === 'number');

/* پرش به جلو */
const beforeSeek = await page.evaluate(() => window.TaraPlayer.state().currentTime);
await page.evaluate(() => window.__ms.handlers.seekforward({ seekOffset: 5 }));
await new Promise((r) => setTimeout(r, 250));
const afterSeek = await page.evaluate(() => window.TaraPlayer.state().currentTime);
t('seekforward صدا را جلو برد', afterSeek > beforeSeek + 3, `${beforeSeek} → ${afterSeek}`);

/* پرش به عقب */
await page.evaluate(() => window.__ms.handlers.seekbackward({}));
await new Promise((r) => setTimeout(r, 250));
const afterBack = await page.evaluate(() => window.TaraPlayer.state().currentTime);
t('seekbackward عقب برد (پیش‌فرض ۱۰)', afterBack < afterSeek - 5, `${afterSeek} → ${afterBack}`);

/* seekto دقیق */
await page.evaluate(() => window.__ms.handlers.seekto({ seekTime: 15 }));
await new Promise((r) => setTimeout(r, 250));
const afterSeekTo = await page.evaluate(() => window.TaraPlayer.state().currentTime);
t('seekto دقیق', Math.abs(afterSeekTo - 15) < 1.2, String(afterSeekTo));

/* ══════════════════════════════════════════════════════════════════ */
console.log('\n── عوض‌کردنِ آهنگ از کنترلِ سیستم ──────────────────────────');

await page.evaluate(() => window.__ms.handlers.nexttrack());
await new Promise((r) => setTimeout(r, 600));
const nextState = await page.evaluate(() => ({
  index: window.TaraPlayer.state().index,
  title: window.TaraPlayer.state().title,
  meta: window.__ms.metadata[window.__ms.metadata.length - 1]
}));
t('nexttrack به آهنگِ دو رفت', nextState.index === 1, String(nextState.index));
t('عنوانِ metadata عوض شد', nextState.meta && nextState.meta.title === 'آهنگِ دو', JSON.stringify(nextState.meta && nextState.meta.title));
t('نوعِ SVG تشخیص داده شد', nextState.meta && nextState.meta.artwork[0].type === 'image/svg+xml',
  nextState.meta && nextState.meta.artwork[0].type);

await page.evaluate(() => window.__ms.handlers.previoustrack());
await new Promise((r) => setTimeout(r, 600));
const prevState = await page.evaluate(() => window.TaraPlayer.state().index);
t('previoustrack برگشت', prevState === 0, String(prevState));

/* ══════════════════════════════════════════════════════════════════ */
console.log('\n── توقف ────────────────────────────────────────────────────');

await page.evaluate(() => window.__ms.handlers.pause());
await new Promise((r) => setTimeout(r, 300));
const paused = await page.evaluate(() => ({
  playing: window.TaraPlayer.state().playing,
  playback: window.__ms.playback[window.__ms.playback.length - 1]
}));
t('pause از سیستم کار کرد', paused.playing === false);
t('playbackState = paused', paused.playback === 'paused', JSON.stringify(paused.playback));

await page.evaluate(() => window.__ms.handlers.play());
await new Promise((r) => setTimeout(r, 500));
const resumed = await page.evaluate(() => window.TaraPlayer.state().playing);
t('play از سیستم کار کرد', resumed === true);

await page.evaluate(() => window.__ms.handlers.stop());
await new Promise((r) => setTimeout(r, 300));
const stopped = await page.evaluate(() => ({
  queue: window.TaraPlayer.state().queue.length,
  playback: window.__ms.playback[window.__ms.playback.length - 1]
}));
t('stop صف را خالی کرد', stopped.queue === 0, String(stopped.queue));
t('playbackState = none', stopped.playback === 'none', JSON.stringify(stopped.playback));

/* ══════════════════════════════════════════════════════════════════ */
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
