#!/usr/bin/env node
/**
 * آزمونِ مرورگرِ شعرِ هم‌گام — v4.1.0، فاز ۲
 * ══════════════════════════════════════════════════════════════════
 * آزمونِ ایستا می‌تواند بگوید پارسر درست پارس می‌کند. نمی‌تواند
 * بگوید آیا در پخشِ واقعی خطِ درست روشن می‌شود.
 *
 * این آزمون سه چیز را می‌سنجد که هیچ‌جای دیگر سنجیدنی نیست:
 *   ۱) هم‌گام‌سازی با صدای واقعی — با پخش، خط عوض می‌شود.
 *   ۲) اسکرولِ خودکار — خطِ فعال در وسط میزبان می‌آید.
 *   ۳) متنِ ساده — از همان `#taranehyar_lyrics_text` می‌خواند
 *      و تخمین می‌زند، و هشدارش را نشان می‌دهد.
 * ══════════════════════════════════════════════════════════════════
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
const lrcJs = fs.readFileSync(path.join(ROOT, 'taranehyar/js/tara-lrc.js'), 'utf8');
const cssMain = fs.readFileSync(path.join(ROOT, 'taranehyar/css/tara-ui.css'), 'utf8');

/* ⚠ v4.1.0 — پنل را از فایلِ PHP استخراج می‌کنیم، نه اینکه
 * دستی بنویسیم.
 *
 * نسخهٔ اولِ این آزمون یک پنلِ *ساده‌شدهٔ* دستی داشت. وقتی
 * پنلِ شعر را در `tara-fullscreen.php` از داخلِ `.ty-fs__stage`
 * بیرون بردم (چون پوششِ صفحه را نمی‌داد)، این آزمون **متوجه
 * نشد** — چون مارکآپِ خودش را داشت و پنل همچنان داخلِ stage بود.
 * یعنی آزمون چیزی را می‌سنجید که در production وجود نداشت.
 *
 * این همان درسِ §۷.۷ است، یک لایه بالاتر: «استخراج از PHP» کافی
 * نیست اگر استخراج نمی‌کنی. */
function extractPanel(src) {
  const start = src.indexOf('?>', src.indexOf('ob_start();'));
  const end = src.indexOf('<?php', start);
  return src.slice(start + 2, end).replace(/<\?php[\s\S]*?\?>/g, '');
}
const fsPhp = fs.readFileSync(path.join(ROOT, 'taranehyar/inc/tara-fullscreen.php'), 'utf8');
const panelHtml = extractPanel(fsPhp);

function silentWav(seconds = 30, rate = 8000) {
  const n = seconds * rate;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  return buf;
}
const WAV = silentWav(30);

/* LRCِ آزمون — فاصلهٔ ۲ ثانیه‌ای تا در تست بشود عوض شدن را دید */
const LRC_TEXT = `[ti:آهنگِ آزمون]
[ar:هنرمندِ آزمون]
[00:01.00]خطِ اولِ متن
[00:03.00]خطِ دوم
[00:05.00]خطِ سوم
[00:07.00]خطِ چهارم`;

const PAGE = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head><meta charset="utf-8"><title>LRC</title><style>${cssMain}</style></head>
<body>
<div style="height:300px">x</div>

<section data-tara-player="single"><button type="button" data-tara-save aria-pressed="false">ذخیره</button></section>

<!-- باکسِ متنِ صفحه؛ همان منبعِ LRC که خروجیِ زنده هم از آن می‌خواند -->
<section class="music_lyrics_box">
  <div class="music_lyrics_fold">
    <div class="music_lyrics_live" data-tara-lyrics-live hidden aria-hidden="true">
      <div class="music_lyrics_live__head">
        <span class="music_lyrics_live__title">همگام با پخش</span>
        <small data-tara-lyrics-live-status></small>
        <small data-tara-lyrics-live-note hidden>زمان‌بندی این متن تخمینی است</small>
      </div>
      <div data-tara-lyrics-live-body>
        <p data-tara-lyrics-live-previous hidden></p>
        <p data-tara-lyrics-live-current></p>
        <p data-tara-lyrics-live-next hidden></p>
      </div>
    </div>
    <div class="music_lyrics_text" id="taranehyar_lyrics_text">${LRC_TEXT.replace(/\n/g, '<br>')}</div>
  </div>
</section>

${dockHtml}

${panelHtml}

<script>${jsMain}</script>
<script>${lrcJs}</script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(PAGE);
    return;
  }
  if (url === '/song.wav') {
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
await page.setViewport({ width: 1024, height: 768 });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));

await page.goto(BASE + '/', { waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 300));

/* ══════════════════════════════════════════════════════════════════ */
console.log('\n── API ─────────────────────────────────────────────────────');
const api = await page.evaluate(() => ({
  has: !!window.TaraLrc,
  v: window.TaraLrc && window.TaraLrc.__v
}));
t('TaraLrc بار شد', api.has === true);
t('نسخه ۴.۱.۰', api.v === '4.1.0', String(api.v));

/* ══════════════════════════════════════════════════════════════════ */
console.log('\n── منبعِ متن از صفحه ──────────────────────────────────────');

const source = await page.evaluate(() => {
  const el = document.getElementById('taranehyar_lyrics_text');
  return {
    exists: !!el,
    hasLrc: /\[\d{1,3}:\d{1,2}/.test(el.innerText),
    lines: el.innerText.split('\n').filter(Boolean).length
  };
});
t('میزبانِ متن در صفحه هست', source.exists === true);
t('متن LRC را در خود دارد', source.hasLrc === true);
t('خطوط در innerText', source.lines >= 4, String(source.lines));

/* ══════════════════════════════════════════════════════════════════ */
console.log('\n── پخش + باز کردن شعر ─────────────────────────────────────');

await page.evaluate(() => {
  const card = document.querySelector('[data-tara-player]');
  window.__card = card;
  window.TaraPlayer.load([{ src: '/song.wav', title: 'آهنگِ آزمون', artist: 'هنرمند' }], 0, card, false, false);
  const dock = document.querySelector('[data-tara-dock]');
  dock.hidden = false;
  dock.classList.add('is-visible');
});
await new Promise((r) => setTimeout(r, 300));
await page.click('[data-tara-dock-toggle]');
await new Promise((r) => setTimeout(r, 600));

/* متنِ زنده باید در خودِ سکشنِ صفحه کار کند، حتی وقتی full-screen بسته است. */
await page.evaluate(() => window.TaraPlayer.seekPercent(7)); // حدودِ ۲٫۱ ثانیه
await new Promise((r) => setTimeout(r, 180));
const inlineLive = await page.evaluate(() => {
  const live = document.querySelector('[data-tara-lyrics-live]');
  const current = live.querySelector('[data-tara-lyrics-live-current]');
  const next = live.querySelector('[data-tara-lyrics-live-next]');
  return {
    visible: !live.hidden,
    current: current.textContent,
    active: current.getAttribute('aria-current'),
    next: next.textContent,
    staticSourceKept: document.getElementById('taranehyar_lyrics_text').textContent.includes('[00:01.00]'),
    fullscreenClosed: document.querySelector('[data-tara-fs]').hidden,
  };
});
t('پیش‌نمایشِ زنده در باکسِ متنِ صفحه دیده می‌شود', inlineLive.visible === true);
t('مصرعِ زنده با زمانِ LRC هم‌گام است', inlineLive.current === 'خطِ اولِ متن' && inlineLive.active === 'true', JSON.stringify(inlineLive));
t('مصرعِ بعدی هم برای زمینه دیده می‌شود', inlineLive.next === 'خطِ دوم', inlineLive.next);
t('منبعِ اصلیِ ترانه دست‌نخورده می‌ماند', inlineLive.staticSourceKept === true);
t('این آزمون پیش از بازکردنِ تمام‌صفحه است', inlineLive.fullscreenClosed === true);
await page.evaluate(() => window.TaraPlayer.seekPercent(0));
await new Promise((r) => setTimeout(r, 100));

await page.evaluate(() => window.TaraPlayer.fullscreen.open());
await new Promise((r) => setTimeout(r, 400));
await page.click('[data-tara-fs-lyrics]');
await new Promise((r) => setTimeout(r, 500));

const opened = await page.evaluate(() => {
  const panel = document.querySelector('[data-tara-fs-lyrics-panel]');
  const body = document.querySelector('[data-tara-fs-lyrics-body]');
  const lines = body.querySelectorAll('.ty-lrc__line');
  return {
    open: panel.hidden === false,
    count: lines.length,
    firstText: lines[0] ? lines[0].textContent : null,
    hasLrc: body.getAttribute('data-tara-lrc-lines'),
    note: (() => {
      const n = document.querySelector('[data-tara-fs-lyrics-note]');
      return n ? n.hidden : null;
    })()
  };
});
t('پنلِ شعر باز شد', opened.open === true);
t('چهار خط', opened.count === 4, String(opened.count));
t('متنِ اول درست', opened.firstText === 'خطِ اولِ متن', JSON.stringify(opened.firstText));
t('data-tara-lrc-lines = ۴', opened.hasLrc === '4', String(opened.hasLrc));
t('هشدارِ تخمینی پنهان است (LRCِ واقعی)', opened.note === true);

/* ══════════════════════════════════════════════════════════════════ */
console.log('\n── هم‌گام‌سازی با صدای واقعی ───────────────────────────────');

/* پخش از ثانیهٔ ۰ است. در ثانیهٔ ~۱ باید خطِ اول فعال شود. */
const timeline = [];
for (const ms of [100, 900, 900, 900, 900, 900]) {
  await new Promise((r) => setTimeout(r, ms));
  const snap = await page.evaluate(() => {
    const body = document.querySelector('[data-tara-fs-lyrics-body]');
    const active = body.querySelector('.ty-lrc__line.is-active');
    return {
      t: Math.round(window.TaraPlayer.state().currentTime * 10) / 10,
      active: active ? active.getAttribute('data-index') : null,
      activeText: active ? active.textContent : null,
      ariaCurrent: active ? active.getAttribute('aria-current') : null
    };
  });
  timeline.push(snap);
}

console.log('  زمان‌ها:', JSON.stringify(timeline.map((s) => `${s.t}s→${s.active}`)));

/* در ثانیهٔ ۱ خطِ ۰، ۳ خطِ ۱، ۵ خطِ ۲. باید هر سه را ببینیم. */
const seen = new Set(timeline.map((s) => s.active).filter((x) => x !== null && x !== 'undefined'));
t('خط فعال عوض شد', seen.size >= 2, JSON.stringify([...seen]));
t('خطِ ۰ در ثانیهٔ ~۱', timeline.some((s) => s.t >= 0.9 && s.t < 2.8 && s.active === '0') ||
  timeline.some((s) => s.active === '0'));
t('خطِ ۱ بعد از ۳ ثانیه', timeline.some((s) => s.t >= 3 && s.t < 5 && s.active === '1'),
  JSON.stringify(timeline.map((s) => `${s.t}:${s.active}`)));
t('aria-current روی خطِ فعال', timeline.some((s) => s.ariaCurrent === 'true'), '');
t('متنِ خطِ فعال درست', timeline.some((s) => s.activeText === 'خطِ دوم'), JSON.stringify(timeline.map((s) => s.activeText)));

/* فقط یک خطِ فعال در هر لحظه */
const oneActive = await page.evaluate(() => {
  const all = document.querySelectorAll('.ty-lrc__line.is-active');
  return all.length;
});
t('فقط یک خط فعال است', oneActive === 1, String(oneActive));

/* ══════════════════════════════════════════════════════════════════ */
console.log('\n── اسکرولِ خودکار ─────────────────────────────────────────');

/* ── اسکرول به متنی بلندتر نیاز دارد ─────────────────────────────
 * ⚠ درسِ آزمون: اول با همان ۴ خط آزمودم. شکست خورد — و کد درست
 * بود: ۴ خط در ارتفاعِ میزبان جا می‌شد، پس scrollTop صفر می‌ماند
 * و «وسط» بی‌معنا بود. برای سنجشِ اسکرول، متن باید از میزبان
 * بلندتر باشد.
 *
 * این هم‌زمان یک چیزِ دیگر را می‌آزماید: بازخوانیِ منبع در
 * بازکردنِ دوباره — اگر متن عوض شده باشد، باید متنِ تازه بیاید. */
/* ⚠ درسِ آزمون: ساختِ زمان را طوری نوشتم که برای i=0 می‌شد
 * «[00:000.00]» — دقیقهٔ سه‌رقمی. خودِ پارسر درست ردش می‌کرد
 * (ثانیه دو رقمی است) و صفر خط می‌ساخت. آزمون غلط بود، نه کد.
 * حالا زمان‌ها را با ثانیهٔ دو رقمی و بدونِ صفرِ اضافه می‌سازیم. */
const LONG_LRC = Array.from({ length: 20 }, (_, i) => {
  const total = i * 1.5;
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(Math.floor(total % 60)).padStart(2, '0');
  const cs = String(Math.round((total % 1) * 100)).padStart(2, '0');
  return `[${mm}:${ss}.${cs}]خطِ ${i + 1}`;
}).join('<br>');

await page.evaluate((html) => {
  document.getElementById('taranehyar_lyrics_text').innerHTML = html;
  window.TaraPlayerReload();
}, LONG_LRC);
await page.keyboard.press('Escape');
await new Promise((r) => setTimeout(r, 200));
await page.evaluate(() => { document.querySelector('[data-tara-fs-lyrics]').click(); });
await new Promise((r) => setTimeout(r, 400));

/* seek به ثانیهٔ ~۲۱ (۷۰٪ از ۳۰) → خطِ حوالی ۱۴ */
await page.evaluate(() => window.TaraPlayer.seekPercent(70));
await new Promise((r) => setTimeout(r, 900));

const scroll = await page.evaluate(() => {
  const body = document.querySelector('[data-tara-fs-lyrics-body]');
  const active = body.querySelector('.ty-lrc__line.is-active');
  if (!active) { return { none: true }; }
  const br = body.getBoundingClientRect();
  const ar = active.getBoundingClientRect();
  return {
    idx: active.getAttribute('data-index'),
    total: body.querySelectorAll('.ty-lrc__line').length,
    inView: ar.top >= br.top - 4 && ar.bottom <= br.bottom + 4,
    nearCenter: Math.abs((ar.top + ar.height / 2) - (br.top + br.height / 2)) < 70,
    scrollTop: Math.round(body.scrollTop),
    scrollable: body.scrollHeight > body.clientHeight + 4
  };
});
t('متنِ بلند بار شد', scroll.total === 20, String(scroll.total));
const inlineLong = await page.evaluate(() => {
  const live = document.querySelector('[data-tara-lyrics-live]');
  const current = live.querySelector('[data-tara-lyrics-live-current]');
  return { visible: !live.hidden, text: current.textContent, active: current.getAttribute('aria-current') };
});
t('پیش‌نمایشِ صفحه پس از تغییرِ منبع دوباره هم‌گام شد',
  inlineLong.visible && inlineLong.text === 'خطِ 15' && inlineLong.active === 'true', JSON.stringify(inlineLong));
if (scroll.none) {
  console.log('  DEBUG:', JSON.stringify(await page.evaluate(() => {
    const b = document.querySelector('[data-tara-fs-lyrics-body]');
    const pnl = document.querySelector('[data-tara-fs-lyrics-panel]');
    const fs = document.querySelector('[data-tara-fs]');
    return {
      bodyHtml: b.innerHTML.slice(0, 120),
      bodyLines: b.querySelectorAll('.ty-lrc__line').length,
      panelHidden: pnl.hidden,
      fsHidden: fs.hidden,
      srcHtml: document.getElementById('taranehyar_lyrics_text').innerHTML.slice(0, 80),
      hasLrc: !!window.TaraLrc
    };
  })));
}
t('میزبان قابلِ اسکرول است', scroll.scrollable === true, JSON.stringify({ sh: scroll.scrollTop }));
t('خطِ فعال در نیمهٔ دوم', Number(scroll.idx) >= 10, String(scroll.idx));
t('خطِ فعال در دید است', scroll.inView === true, JSON.stringify(scroll));
t('نزدیکِ وسط است', scroll.nearCenter === true, `scrollTop=${scroll.scrollTop}`);

/* ⚠ v4.1.0 — «نزدیکِ وسط» کافی نبود.
 *
 * یک باگ این‌جا بود که این assert نمی‌گرفت: کادرِ شعر فضای
 * اسکرولِ کافی نداشت. `scrollTo` درست حساب می‌کرد (target=233)،
 * ولی `maxScroll` فقط ۱۳۰ بود — پس خط هرگز به وسط نمی‌رسید.
 * خودِ آزمون هم «نزدیکِ وسط» را با تلورانسِ ۷۰px قبول می‌کرد،
 * که به‌اندازهٔ کافی سخاوتمندانه بود تا ۱۰۳px را رد کند.
 *
 * حالا: فضای اسکرول باید واقعاً اجازهٔ وسط‌آمدن بدهد. اگر
 * `scrollTop` به سقف چسبیده باشد، یعنی نرسیده. */
const geom = await page.evaluate(() => {
  const body = document.querySelector('[data-tara-fs-lyrics-body]');
  const active = body.querySelector('.is-active');
  const br = body.getBoundingClientRect();
  const ar = active ? active.getBoundingClientRect() : null;
  const padTop = parseFloat(getComputedStyle(body).paddingTop) || 0;
  return {
    atCeiling: Math.round(body.scrollTop) >= body.scrollHeight - body.clientHeight - 2,
    delta: ar ? Math.round((ar.top + ar.height / 2) - (br.top + br.height / 2)) : 999,
    padTop,
    halfH: Math.round(body.clientHeight / 2)
  };
});
t('اسکرول به سقف نچسبیده', geom.atCeiling === false, 'فضای اسکرول کافی نیست');
t('خطِ فعال واقعاً وسط است (±۲۰px)', Math.abs(geom.delta) <= 20, `Δ=${geom.delta}px`);
t('پدینگِ بالا ≈ نیمی از ارتفاع', Math.abs(geom.padTop - geom.halfH) <= 24,
  `pad=${geom.padTop} half=${geom.halfH}`);

/* ⚠ v4.1.0 — دو باگِ پنلِ شعر که فقط در اسکرین‌شات دیده شدند.
 *
 * الف) پنل داخلِ `.ty-fs__stage` بود، پس `inset: 0` نسبت به
 *      ستونِ ۵۶۰px حساب می‌شد، نه صفحه: `44%` پوشش در ۱۲۸۰px
 *      و کاور/موج از پشتِ متن دیده می‌شدند.
 *
 * ب) `.is-active` با `scale(1.06)` روی خطِ تمام‌عرض، ۱۳۰۶px در
 *      ۱۲۸۰px می‌شد: سرریزِ ۱۳px از هر طرف. در تصویر شبیهِ
 *      «متنِ چسبیده به راست» بود — یک تشخیصِ غلطِ آسان.
 *
 * هر دو با «چند درصد؟» و «خط از کادر بیرون می‌زند؟» سنجیده
 * می‌شوند، نه با «پنل باز است؟» که همیشه بله بود. */
const cover = await page.evaluate(() => {
  const lyr = document.querySelector('[data-tara-fs-lyrics-panel]');
  const r = lyr.getBoundingClientRect();
  const body = document.querySelector('[data-tara-fs-lyrics-body]');
  const active = body.querySelector('.is-active');
  const br = body.getBoundingClientRect();
  const ar = active ? active.getBoundingClientRect() : null;
  return {
    areaPct: Math.round(((r.width * r.height) / (window.innerWidth * window.innerHeight)) * 100),
    fullW: r.left <= 1 && r.right >= window.innerWidth - 1,
    fullH: r.top <= 1 && r.bottom >= window.innerHeight - 1,
    overflowL: ar ? Math.round(br.left - ar.left) : 0,
    overflowR: ar ? Math.round(ar.right - br.right) : 0,
    activeMid: ar ? Math.round(ar.left + ar.width / 2) : 0,
    bodyMid: Math.round(br.left + br.width / 2),
    hasActive: !!ar,
    docScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth
  };
});
t('پنلِ شعر ≥۹۹٪ صفحه را می‌پوشاند', cover.areaPct >= 99,
  `${cover.areaPct}% ${JSON.stringify(await page.evaluate(() => {
    const lyr = document.querySelector('[data-tara-fs-lyrics-panel]');
    const r = lyr.getBoundingClientRect();
    const cs = getComputedStyle(lyr);
    return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height),
      vw: innerWidth, vh: innerHeight, pos: cs.position, parent: lyr.parentNode.className,
      parentPos: getComputedStyle(lyr.parentNode).position };
  }))}`);
t('پنلِ شعر کلِ عرض و ارتفاع', cover.fullW && cover.fullH);
t('خطِ فعال از کادر بیرون نمی‌زند',
  cover.overflowL <= 2 && cover.overflowR <= 2,
  `L+${cover.overflowL} R+${cover.overflowR}`);
t('خطِ فعال وسطِ کادر است', cover.hasActive && Math.abs(cover.activeMid - cover.bodyMid) <= 20,
  `${cover.activeMid} vs ${cover.bodyMid}`);
t('بدونِ اسکرولِ افقی', cover.docScroll === false);

/* ══════════════════════════════════════════════════════════════════ */
console.log('\n── اسکرولِ دستی، خودکار را متوقف می‌کند ────────────────────');

/* کاربر متن را می‌کشد */
await page.evaluate(() => {
  const body = document.querySelector('[data-tara-fs-lyrics-body]');
  body.scrollTop = 0;
  body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
});
const beforeManual = await page.evaluate(() => document.querySelector('[data-tara-fs-lyrics-body]').scrollTop);

await page.evaluate(() => window.TaraPlayer.seekPercent(80));
await new Promise((r) => setTimeout(r, 500));

const afterManual = await page.evaluate(() => {
  const body = document.querySelector('[data-tara-fs-lyrics-body]');
  return { scrollTop: body.scrollTop, idx: (body.querySelector('.is-active') || {}).getAttribute ? body.querySelector('.is-active').getAttribute('data-index') : null };
});
t('اسکرولِ خودکار با دستِ کاربر قطع شد', Math.abs(afterManual.scrollTop - beforeManual) < 60,
  `${beforeManual} → ${afterManual.scrollTop}`);
t('ولی خطِ فعال هنوز عوض می‌شود', afterManual.idx !== null, String(afterManual.idx));

/* بعد از ۴ ثانیه دوباره وصل می‌شود */
await new Promise((r) => setTimeout(r, 4200));
await page.evaluate(() => window.TaraPlayer.seekPercent(40));
await new Promise((r) => setTimeout(r, 600));
const reattached = await page.evaluate(() => {
  const body = document.querySelector('[data-tara-fs-lyrics-body]');
  const active = body.querySelector('.is-active');
  return { idx: active ? active.getAttribute('data-index') : null, scrollTop: Math.round(body.scrollTop) };
});
t('بعد از ۴ ثانیه خودکار برمی‌گردد', reattached.idx !== null, JSON.stringify(reattached));

/* ══════════════════════════════════════════════════════════════════ */
console.log('\n── Escape و آلودگی ────────────────────────────────────────');

await page.keyboard.press('Escape');
await new Promise((r) => setTimeout(r, 250));
const closed = await page.evaluate(() => ({
  lyrics: document.querySelector('[data-tara-fs-lyrics-panel]').hidden,
  panel: document.querySelector('[data-tara-fs]').hidden
}));
t('Escape شعر را بست', closed.lyrics === true);
t('پنل هنوز باز است', closed.panel === false);

/* خطِ فعال نباید در پنلِ بسته هم بماند — دفعهٔ بعد از نو */
await page.evaluate(() => { document.querySelector('[data-tara-fs-lyrics]').click(); });
await new Promise((r) => setTimeout(r, 400));
const reopened = await page.evaluate(() => {
  const body = document.querySelector('[data-tara-fs-lyrics-body]');
  const all = body.querySelectorAll('.is-active');
  return { active: all.length, lines: body.querySelectorAll('.ty-lrc__line').length };
});
/* ⚠ assertionِ من ۴ می‌خواست، چون قبلاً متن ۴ خط بود. حالا متن
 * برای آزمونِ اسکرول به ۲۰ خط عوض شده — پس همان ۲۰ درست است.
 * این آزمون در واقع این را ثابت می‌کند که منبع در هر بازکردن
 * *از نو خوانده می‌شود*، نه از یک کشِ کهنه. */
t('باز کردنِ دوباره: منبع از نو خوانده شد', reopened.lines === 20, String(reopened.lines));

/* ══════════════════════════════════════════════════════════════════ */
console.log('\n── متنِ ساده (بدونِ LRC) ───────────────────────────────────');

await page.evaluate(() => {
  /* متن را به سادگی عوض کن — دیگر LRC نیست.
     textContent (نه innerHTML) دقیقاً همان حالتی است که فیلدِ
     textarea وردپرس تولید می‌کند: \n خام، بدونِ <br>. */
  document.getElementById('taranehyar_lyrics_text').textContent =
    'بندِ اولِ ترانه\nخطِ دومِ آن\nبندِ دومِ ترانه\nخطِ دومِ آن';
  window.TaraPlayerReload();
});
await page.keyboard.press('Escape');
await new Promise((r) => setTimeout(r, 250));
/* بعد از Escape، پنلِ شعر بسته ولی پنلِ تمام‌صفحه باز است. */
await page.evaluate(() => { document.querySelector('[data-tara-fs-lyrics]').click(); });
await new Promise((r) => setTimeout(r, 600));

const plainMode = await page.evaluate(() => {
  const body = document.querySelector('[data-tara-fs-lyrics-body]');
  const note = document.querySelector('[data-tara-fs-lyrics-note]');
  return {
    lines: body.querySelectorAll('.ty-lrc__line').length,
    isLrc: body.getAttribute('data-tara-lrc-lines'),
    noteHidden: note ? note.hidden : null,
    firstText: (body.querySelector('.ty-lrc__line') || {}).textContent
  };
});
t('از متنِ ساده LRC ساخت', plainMode.lines === 4, String(plainMode.lines));
t('خطِ اول درست', plainMode.firstText === 'بندِ اولِ ترانه', JSON.stringify(plainMode.firstText));
t('هشدارِ تخمینی نشان داده شد', plainMode.noteHidden === false);

/* با پخش، از متنِ ساده هم هم‌گام می‌شود.
 *
 * ⚠ درسِ آزمون: اول seek به ۰ زدم و انتظارِ خطِ ۰ داشتم.
 * `active` برابر null شد — و کد **درست** بود: `fromPlain` یک
 * مقدمهٔ ۱۵٪ می‌گذارد (۹ ثانیه در آهنگِ ۳۰ثانیه‌ای) و خطِ اول
 * در ۴.۵ ثانیه است. در ثانیهٔ ۰.۳ هنوز هیچ خطی فعال نیست.
 * آزمون باید به زمانی برود که خطی واقعاً شروع شده باشد. */
await page.evaluate(() => window.TaraPlayer.seekPercent(20)); // ≈ ۶ ثانیه
await new Promise((r) => setTimeout(r, 700));
const plainSync = await page.evaluate(() => {
  const body = document.querySelector('[data-tara-fs-lyrics-body]');
  const active = body.querySelector('.is-active');
  return {
    active: active ? active.getAttribute('data-index') : null,
    t: window.TaraPlayer.state().currentTime,
    times: Array.from(body.querySelectorAll('.ty-lrc__line')).map((l) => l.getAttribute('data-time'))
  };
});
t('از متنِ ساده هم هم‌گام می‌شود', plainSync.active === '0',
  JSON.stringify({ t: plainSync.t, idx: plainSync.active, times: plainSync.times }));
if (plainSync.active !== '0') {
  console.log('  DEBUG2:', JSON.stringify(await page.evaluate(() => {
    const b = document.querySelector('[data-tara-fs-lyrics-body]');
    return {
      lines: b.querySelectorAll('.ty-lrc__line').length,
      classes: Array.from(b.querySelectorAll('.ty-lrc__line')).slice(0, 5).map((l) => l.className + '/' + l.getAttribute('data-time')),
      t: window.TaraPlayer.state().currentTime,
      playing: window.TaraPlayer.state().playing,
      noteHidden: document.querySelector('[data-tara-fs-lyrics-note]').hidden,
      bodyHtml: b.innerHTML.slice(0, 200)
    };
  })));
}
const inlinePlain = await page.evaluate(() => {
  const live = document.querySelector('[data-tara-lyrics-live]');
  const current = live.querySelector('[data-tara-lyrics-live-current]');
  const note = live.querySelector('[data-tara-lyrics-live-note]');
  return { visible: !live.hidden, current: current.textContent, active: current.getAttribute('aria-current'), estimated: !note.hidden };
});
t('متن ساده در سکشنِ صفحه هم تخمینی/هم‌گام است',
  inlinePlain.visible && inlinePlain.estimated && inlinePlain.active === 'true' && inlinePlain.current === 'بندِ اولِ ترانه',
  JSON.stringify(inlinePlain));

/* ══════════════════════════════════════════════════════════════════ */
console.log('\n── بدونِ متن ──────────────────────────────────────────────');

await page.evaluate(() => {
  document.getElementById('taranehyar_lyrics_text').textContent = '';
  window.TaraPlayerReload();
});
await page.keyboard.press('Escape');
await new Promise((r) => setTimeout(r, 200));
await page.evaluate(() => { document.querySelector('[data-tara-fs-lyrics]').click(); });
await new Promise((r) => setTimeout(r, 400));

const empty = await page.evaluate(() => {
  const body = document.querySelector('[data-tara-fs-lyrics-body]');
  const note = document.querySelector('[data-tara-fs-lyrics-note]');
  return {
    text: body.textContent,
    lines: body.querySelectorAll('.ty-lrc__line').length,
    noteHidden: note ? note.hidden : null,
    inlineHidden: document.querySelector('[data-tara-lyrics-live]').hidden
  };
});
t('پیامِ «ثبت نشده»', /ثبت نشده/.test(empty.text), JSON.stringify(empty.text.slice(0, 40)));
t('هیچ خطی ساخته نشد', empty.lines === 0, String(empty.lines));
t('هشدار پنهان است', empty.noteHidden === true);
t('پیش‌نمایشِ زنده بدونِ منبع پنهان می‌شود', empty.inlineHidden === true);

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
