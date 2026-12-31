/**
 * اجراکنندهٔ آزمونِ مرورگرِ واقعی
 * =================================================================
 * سوئیت‌های موجود:
 *   real-player.mjs  — ۶۶ سنجشِ رفتاریِ پلیر ویدیو (۱۷ بخش)
 *   responsive.mjs   — چیدمان در ۳۶۰/۳۹۰/۷۶۸/۱۲۸۰/۱۴۴۰
 *   flicker.mjs      — پرشِ چیدمان هنگامِ جایگزینیِ کنترلِ بومی
 *
 * چرا Chromium جدا؟
 *   Puppeteer به‌طور پیش‌فرض Chromiumِ خودش را می‌خواهد، ولی دانلودِ
 *   آن از `cdn.playwright.dev` و storage.googleapis.com در این محیط
 *   بسته است. `@sparticuz/chromium` بستهٔ Chromium را از npm می‌دهد
 *   (که باز است) — ولی فایلِ کتابخانه‌های سیستم (al2023) را باید
 *   جدا باز کرد. کلِ این کار در `ensure-chromium.mjs` انجام می‌شود.
 *
 * پیش‌نیاز:
 *   npm install
 *   npm install puppeteer-core @sparticuz/chromium
 *   pip install imageio-ffmpeg brotli
 *   FFMPEG_PATH="$(python3 -c 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())')" node tests/browser/run-browser-tests.mjs
 *
 * اجرا:
 *   node tests/browser/run-browser-tests.mjs
 *   node tests/browser/run-browser-tests.mjs --only=real-player
 *   node tests/browser/run-browser-tests.mjs --keep-server
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const PORT = Number(process.env.TARA_PORT || 8500);
const MEDIA = path.join(HERE, 'media');
const FIXTURE = path.join(ROOT, 'tests', 'fixtures', 'browser');

const only = (process.argv.find((a) => a.startsWith('--only=')) || '').split('=')[1] || '';
const keepServer = process.argv.includes('--keep-server');

const hr = (t) => console.log('\n' + '═'.repeat(62) + '\n' + t + '\n' + '═'.repeat(62));

function fail(msg) {
  console.error('\n✗ ' + msg);
  process.exit(1);
}

/* ── ۱) پیش‌نیازها ── */
if (!fs.existsSync(path.join(ROOT, 'node_modules', 'puppeteer-core'))) {
  fail('puppeteer-core نصب نیست.\n  npm install puppeteer-core @sparticuz/chromium');
}

if (!fs.existsSync(MEDIA)) {
  hr('ساختِ مدیای آزمون');
  const r = spawnSync(process.execPath, [path.join(HERE, 'make-media.mjs')], {
    cwd: ROOT, stdio: 'inherit',
  });
  if (r.status !== 0) fail('ساختِ مدیا شکست خورد.');
}

/* ── ۲) هارنس از PHPِ واقعی ── */
hr('ساختِ هارنس از PHPِ واقعی');
{
  const r = spawnSync(process.execPath, [path.join(HERE, 'build-harness.mjs')], {
    cwd: ROOT,
    /* پورت باید همین‌جا داده شود، وگرنه هارنس با پورتِ پیش‌فرض ساخته
       می‌شود و همهٔ درخواست‌های مدیا به سرورِ دیگری می‌روند — همان
       چیزی که باعث شد کلِ بخشِ پخش «Format error» بدهد. */
    env: { ...process.env, TARA_PORT: String(PORT) },
    stdio: 'inherit',
  });
  if (r.status !== 0) fail('ساختِ هارنس شکست خورد.');
}

if (!fs.existsSync(path.join(FIXTURE, 'index.html'))) {
  fail('هارنس ساخته نشد: ' + path.join(FIXTURE, 'index.html'));
}

/* ── ۳) Chromium ──
   اگر CHROME_PATH از بیرون داده شده و معتبر است، همان استفاده می‌شود
   (مثلاً Chromiumِ سیستمی). وگرنه نسخهٔ خودِ مخزن ساخته می‌شود. */
hr('آماده‌سازیِ Chromium');
const localChromium = path.join(ROOT, '.cache-chromium', 'chromium');
const localLib      = path.join(ROOT, '.cache-chromium', 'lib');

const externalOk = process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH);

if (!externalOk && !fs.existsSync(localChromium)) {
  const r = spawnSync(process.execPath, [path.join(HERE, 'ensure-chromium.mjs')], {
    cwd: ROOT, stdio: 'inherit',
  });
  if (r.status !== 0) fail('آماده‌سازیِ Chromium شکست خورد.');
}

if (!externalOk) {
  process.env.CHROME_PATH = localChromium;
  process.env.CHROME_LIB = process.env.CHROME_LIB || localLib;
}

/* ── ۴) سرور ── */
hr('سرورِ فیکسچر');
const server = spawn(process.execPath, [path.join(HERE, 'fixture-server.mjs')], {
  cwd: ROOT,
  env: { ...process.env, TARA_PORT: String(PORT) },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let serverLog = '';
server.stdout.on('data', (d) => { serverLog += d; });
server.stderr.on('data', (d) => { serverLog += d; process.stderr.write(d); });

const waitForServer = async (ms = 15000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/`, { method: 'HEAD' });
      if (r.ok || r.status === 404) return true;
    } catch { /* هنوز بالا نیامده */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
};

if (!(await waitForServer())) {
  server.kill('SIGKILL');
  fail('سرور بالا نیامد.\n' + serverLog);
}
console.log(`سرور روی :${PORT} آماده است`);

/* ── ۵) سوئیت‌ها ── */
const SUITES = [
  { name: 'real-player', file: 'real-player.mjs', label: 'رفتارِ پلیر (۶۶ سنجش)' },
  { name: 'responsive', file: 'responsive.mjs', label: 'چیدمان در ۵ عرض' },
  { name: 'flicker', file: 'flicker.mjs', label: 'پرشِ چیدمان (CLS)' },
  { name: 'playlist-add-v410', file: 'playlist-add-v410.mjs', label: 'افزودن به پلی‌لیست (۴.۱.۰)' },
  { name: 'player-modes-v410', file: 'player-modes-v410.mjs', label: 'Shuffle · Repeat · صف (۴.۱.۰)' },
  { name: 'fullscreen-v410', file: 'fullscreen-v410.mjs', label: 'پنلِ تمام‌صفحه (۴.۱.۰)' },
  { name: 'mini-player-v410', file: 'mini-player-v410.mjs', label: 'Mini Playerِ شناور (۴.۱.۰)' },
  { name: 'media-session-v410', file: 'media-session-v410.mjs', label: 'Media Session (۴.۱.۰)' },
  { name: 'waveform-v410', file: 'waveform-v410.mjs', label: 'Waveform (۴.۱.۰)' },
  { name: 'codec-audio', file: 'codec-audio.mjs', label: 'کدکِ صدا (WAV/MP3/M4A)' },
  { name: 'double-player', file: 'double-player.mjs', label: 'دو پلیر در یک صفحه' },
  { name: 'lyrics-v410', file: 'lyrics-v410.mjs', label: 'شعرِ هم‌گام LRC (۴.۱.۰)' },
  { name: 'integration-v410', file: 'integration-v410.mjs', label: 'یکپارچگیِ همه با هم (۴.۱.۰)' },
  { name: 'responsive-audit', file: 'responsive-audit.mjs', label: 'سرریزِ افقی در ۹ صفحه' },
  { name: 'contrast-audit', file: 'contrast-audit.mjs', label: 'کنتراستِ WCAG AA (روز/شب)' },
  { name: 'touch-audit', file: 'touch-audit.mjs', label: 'هدفِ لمسیِ WCAG 2.5.8' },
  { name: 'night-toggle', file: 'night-toggle.mjs', label: 'مود شب بدونِ رفرش' },
  { name: 'lyrics-more', file: 'lyrics-more.mjs', label: '«بیشتر بخوانید» در بارگذاریِ اول' },
  { name: 'fouc-v415', file: 'fouc-v415.mjs', label: 'FOUC — CSS تأخیری و نخستین رنگ‌آمیزیِ آرشیو هنرمندان' },
  { name: 'artist-grid', file: 'artist-grid.mjs', label: 'فهرستِ هنرمندان: کارت‌ها کنارِ هم (۴.۱.۶)' },
  { name: 'player-size', file: 'player-size-audit.mjs', label: 'سایزِ پلیر و آیکون در ۱۰ دستگاه (۴.۱.۶)' },
  { name: 'loader-glass', file: 'loader-glass.mjs', label: 'loader — DCL، منابعِ مستقل، fail-safe، history/BFCache، TaraNav' },
  { name: 'verified-badge', file: 'verified-badge.mjs', label: 'تیک آبی — رنگ، اندازه، همهٔ صفحات (۴.۳.۱)' },
];

const results = [];
for (const suite of SUITES) {
  if (only && only !== suite.name) continue;
  hr(`سوئیت: ${suite.label}`);
  const r = spawnSync(process.execPath, [path.join(HERE, suite.file)], {
    cwd: ROOT,
    env: {
      ...process.env,
      TARA_URL: `http://127.0.0.1:${PORT}/`,
      /* Some suites launch Puppeteer directly rather than through a helper.
         The bundled Chromium still needs its extracted al2023 libraries. */
      LD_LIBRARY_PATH: process.env.CHROME_LIB || process.env.LD_LIBRARY_PATH || '',
    },
    stdio: 'inherit',
  });
  results.push({ name: suite.name, ok: r.status === 0, code: r.status });
}

if (!keepServer) {
  server.kill('SIGTERM');
  await new Promise((r) => setTimeout(r, 300));
}

/* ── ۶) خلاصه ── */
hr('خلاصه');
let failed = 0;
for (const r of results) {
  console.log(`  ${r.ok ? '✓' : '✗'} ${r.name}${r.ok ? '' : ` (کدِ خروج ${r.code})`}`);
  if (!r.ok) failed++;
}

if (failed) {
  console.log(`\n${failed} سوئیت شکست خورد.`);
  process.exit(1);
}
console.log('\nهمهٔ سوئیت‌های مرورگر پاس شدند.');
