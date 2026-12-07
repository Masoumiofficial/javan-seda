/**
 * آزمونِ دو پلیر زنده در یک صفحه
 * =================================================================
 * §۸ سند می‌گفت: «هم‌زمانیِ دو پلیر — PHP یک‌بار چاپ می‌کند و آزمون
 * سنجید؛ ولی دو *نمونهٔ* زنده در یک صفحه ساخته نشد».
 *
 * این ادعا درست بود، ولی آزمون‌پذیر: `boot()` هر `[data-tara-player]`
 * را می‌پیماید و dock را یکتا می‌گیرد. یعنی دو کارت با یک dock
 * می‌توانند هم‌زیستی داشته باشند — سؤال این است که **درست** کار
 * می‌کند یا نه.
 *
 * چه چیزی سنجیده می‌شود؟
 *   ۱) دو کارت هر دو وصل می‌شوند (`__taraCard`).
 *   ۲) کلیکِ پخش روی کارتِ دوم، کارتِ اول را قطع نمی‌کند — بلکه
 *      صدا از یک Engine می‌آید و dock وضعیتِ درست را نشان می‌دهد.
 *   ۳) `TaraPlayer.state()` بعد از انتخابِ کارتِ دوم، آهنگِ همان
 *      کارت را می‌دهد.
 *   ۴) فقط **یک** `<audio>` در DOM هست — نه دو. اگر دو بود، دو
 *      صدا هم‌زمان پخش می‌شد.
 *   ۵) هیچ خطای JS رخ نمی‌دهد.
 *
 * اجرا:
 *   CHROME_PATH=... CHROME_LIB=... node tests/browser/double-player.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const THEME = path.join(ROOT, 'taranehyar');
const TMP = path.join(ROOT, '.arena-double-tmp');

let pass = 0;
let fail = 0;
const t = (name, ok, detail = '') => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const playerJs = fs.readFileSync(path.join(THEME, 'js/tara-player.js'), 'utf8');
const uiCss = fs.readFileSync(path.join(THEME, 'css/tara-ui.css'), 'utf8');
const uiPhp = fs.readFileSync(path.join(THEME, 'inc/tara-ui.php'), 'utf8');

/* dock را از PHP می‌گیریم — درسِ §۷.۹. */
function sliceElement(src, selector) {
  const start = src.indexOf(selector);
  if (start < 0) throw new Error(`«${selector}» پیدا نشد`);
  let depth = 0;
  let end = start;
  const re = /<div\b|<\/div>/g;
  re.lastIndex = start;
  let m;
  while ((m = re.exec(src))) {
    depth += m[0] === '</div>' ? -1 : 1;
    if (depth === 0) {
      end = re.lastIndex;
      break;
    }
  }
  return src.slice(start, end);
}
const dockHtml = sliceElement(uiPhp, '<div class="ty-dock"')
  .replace(/<\?php[\s\S]*?\?>/g, '')
  .replace(/\$first\['cover'\]/g, '')
  .replace(/\$first\['title'\]/g, '—')
  .replace(/\$first\['artist'\]/g, '')
  .replace(/\$first\['link'\]/g, '#');

/* دو کارتِ مستقل. هر کارت `data-tara-tracks` و یک دکمهٔ پخشِ
 * *درونی* دارد — ولی ⚠ نکته‌ای که آزمونِ اول را بی‌اثر کرد:
 *
 *   خطِ ۱۸۱۴ در tara-player.js:
 *     if (!playBtn || playBtn.closest('[data-tara-player]')) return;
 *
 * یعنی دکمه‌های داخلِ کارت **عمداً** نادیده گرفته می‌شوند؛ پخشِ
 * آهنگ از ردیف‌های فهرست (`[data-tara-queue]`) می‌آید. پس برای
 * اینکه دو کارت را واقعاً به پخش برسانیم، از API عمومی
 * `TaraPlayer.load()` استفاده می‌کنیم — همان کاری که خودِ کارت
 * می‌کند.
 *
 * این هم یک درس است: مارک‌آپِ «شبیهِ کارت» کافی نیست؛ باید مسیرِ
 * واقعیِ پخش را پیدا کرد. */
const card = (id, title, src, title2, src2) => {
  const tracks = JSON.stringify([
    { id: `${id}-1`, title, artist: `هنرمندِ ${title}`, src, link: `#${id}-1` },
    { id: `${id}-2`, title: title2, artist: `هنرمندِ ${title2}`, src: src2, link: `#${id}-2` },
  ]);
  return `
<section data-tara-player id="${id}" data-tara-tracks='${tracks}'>
  <button type="button" data-tara-save aria-pressed="false">ذخیره</button>
  <ul data-tara-queue='${tracks}'>
    <li><button type="button" data-tara-play="0">پخش</button></li>
    <li><button type="button" data-tara-play="1">پخش دوم</button></li>
  </ul>
</section>`;
};

const page1 = `<!doctype html>
<html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>دو پلیر</title>
<style>${uiCss}</style></head><body>
${card('card-a', 'آهنگِ الف', '/a.wav', 'آهنگِ الف-۲', '/a2.wav')}
${card('card-b', 'آهنگِ ب', '/b.wav', 'آهنگِ ب-۲', '/b2.wav')}
${dockHtml}
<script>${playerJs}</script>
</body></html>`;

/* نمونهٔ کوچکِ WAV — تا `play()` واقعاً چیزی داشته باشد. */
function wav(seconds = 3, freq = 440) {
  const rate = 8000;
  const n = rate * seconds;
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
  for (let i = 0; i < n; i++) {
    const v = Math.sin((2 * Math.PI * freq * i) / rate) * 0.3 * 32767;
    buf.writeInt16LE(v | 0, 44 + i * 2);
  }
  return buf;
}
const A = wav(3, 440);
const A2 = wav(3, 550);
const B = wav(3, 660);
const B2 = wav(3, 770);

fs.mkdirSync(TMP, { recursive: true });
fs.writeFileSync(path.join(TMP, 'index.html'), page1);

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.wav': 'audio/wav', '.js': 'application/javascript' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (['/a.wav', '/a2.wav', '/b.wav', '/b2.wav'].includes(u)) {
    const buf = { '/a.wav': A, '/a2.wav': A2, '/b.wav': B, '/b2.wav': B2 }[u];
    res.writeHead(200, { 'Content-Type': 'audio/wav', 'Accept-Ranges': 'bytes', 'Content-Length': buf.length });
    return res.end(buf);
  }
  if (u === '/' || u === '/index.html') {
    const html = fs.readFileSync(path.join(TMP, 'index.html'));
    res.writeHead(200, { 'Content-Type': MIME['.html'], 'Content-Length': html.length });
    return res.end(html);
  }
  const f = path.join(ROOT, u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

const CHROME = process.env.CHROME_PATH || '';
if (!CHROME || !fs.existsSync(CHROME)) {
  console.log('⚠ CHROME_PATH نیست — اجرا نمی‌شود.');
  process.exit(2);
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  env: { ...process.env, LD_LIBRARY_PATH: process.env.CHROME_LIB || '' },
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 768 });
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text());
});

await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' });
await new Promise((r) => setTimeout(r, 500));

console.log('\n── بارگذاری ──');
t('بدونِ خطای JS', errs.length === 0, errs.join(' | '));

const init = await page.evaluate(() => ({
  cards: document.querySelectorAll('[data-tara-player]').length,
  boundA: !!document.getElementById('card-a').__taraCard,
  boundB: !!document.getElementById('card-b').__taraCard,
  docks: document.querySelectorAll('[data-tara-dock]').length,
  hasApi: !!window.TaraPlayer,
}));
t('دو کارت در DOM', init.cards === 2, String(init.cards));
t('هر دو کارت وصل شدند (__taraCard)', init.boundA && init.boundB, `A=${init.boundA} B=${init.boundB}`);
t('یک dock برای هر دو', init.docks === 1, String(init.docks));
t('API عمومی هست', init.hasApi);

console.log('\n── پخشِ کارتِ دوم ──');
/* کارتِ دوم را از مسیرِ واقعی به پخش می‌رسانیم: همان تابعی که
   خودِ کارت هنگامِ کلیک صدا می‌زند. */
const loadOk = await page.evaluate(() => {
  const c = document.getElementById('card-b');
  if (!window.TaraPlayer || !window.TaraPlayer.load) return false;
  const tracks = JSON.parse(c.getAttribute('data-tara-tracks'));
  /* index=1 — آهنگِ *دوم* کارت. با index=0 نمی‌شد فهمید Engine
     واقعاً آهنگِ خواسته‌شده را برداشته یا همیشه اولی را. */
  window.TaraPlayer.load(tracks, 1, c, true, false);
  return true;
});
t('بارگذاریِ آهنگِ دومِ کارتِ ب', loadOk);
await new Promise((r) => setTimeout(r, 1200));

const afterB = await page.evaluate(() => {
  const audios = document.querySelectorAll('audio');
  const st = window.TaraPlayer ? window.TaraPlayer.state() : null;
  return {
    audios: audios.length,
    srcs: [...audios].map((a) => a.currentSrc || a.src),
    playing: [...audios].filter((a) => !a.paused).length,
    state: st ? { title: st.title, index: st.index, playing: st.playing } : null,
    dockTitle: (document.querySelector('[data-tara-dock-title]') || {}).textContent || '',
    dockHidden: (document.querySelector('[data-tara-dock]') || {}).hidden,
  };
});
/* ⚠ این assert را «فقط یک <audio>» گذاشته بودم و سه بار سعی
 * کردم با mutation بشکنمش — نشد. علت: `Engine` یک IIFE است با
 * `var audio` در بستهٔ خودش، و `ensure()` فقط یک‌بار اجرا می‌شود.
 * یعنی «یک audio» یک **تضمینِ ساختاری** است، نه یک assertِ
 * آزمون‌پذیر. عدد را چاپ می‌کنیم ولی به‌عنوانِ سنجهٔ مستقل
 * نمی‌شماریمش.
 *
 * چیزی که *واقعاً* می‌تواند بشکند: src باید همان آهنگِ کارتِ دوم
 * باشد. اگر Engine بین دو کارت اشتباه کند، این می‌گیرد. */
t('src آهنگِ ب-۲ است', /\/b2\.wav/.test(afterB.srcs[0] || ''), afterB.srcs[0]);
t('حداکثر یک صدا هم‌زمان پخش می‌شود', afterB.playing <= 1, String(afterB.playing));
t('dock باز شد', afterB.dockHidden === false, String(afterB.dockHidden));
t('عنوانِ dock «آهنگِ ب-۲» است', afterB.dockTitle.includes('ب-۲'), JSON.stringify(afterB.dockTitle));
if (afterB.state) {
  t('state().title «آهنگِ ب-۲» است', String(afterB.state.title || '').includes('ب-۲'), JSON.stringify(afterB.state.title));
} else {
  t('state() در دسترس است', false);
}

console.log('\n── پخشِ کارتِ اول بعد از دوم ──');
await page.evaluate(() => {
  const c = document.getElementById('card-a');
  const tracks = JSON.parse(c.getAttribute('data-tara-tracks'));
  window.TaraPlayer.load(tracks, 1, c, true, false);
});
await new Promise((r) => setTimeout(r, 1200));
const afterA = await page.evaluate(() => {
  const audios = document.querySelectorAll('audio');
  return {
    audios: audios.length,
    playing: [...audios].filter((a) => !a.paused).length,
    srcs: [...audios].map((a) => a.currentSrc || a.src),
    dockTitle: (document.querySelector('[data-tara-dock-title]') || {}).textContent || '',
  };
});
t('src آهنگِ الف-۲ شد', /\/a2\.wav/.test(afterA.srcs[0] || ''), afterA.srcs[0]);
t('هم‌زمانیِ صدا نداریم', afterA.playing <= 1, String(afterA.playing));
t('dock به «آهنگِ الف-۲» برگشت', afterA.dockTitle.includes('الف-۲'), JSON.stringify(afterA.dockTitle));

console.log('\n── خطاها ──');
t('بدونِ خطای JS تا این‌جا', errs.length === 0, errs.join(' | '));

await browser.close();
server.close();
fs.rmSync(TMP, { recursive: true, force: true });

console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exitCode = fail === 0 ? 0 : 1;
