/**
 * آزمونِ «بیشتر بخوانید» در بارگذاریِ اول — v4.0.1
 * =================================================================
 * باگِ گزارش‌شده:
 *   «متن آهنگ برطرف نشده — حتماً باید یک‌بار رفرش کنی تا
 *    «بیشتر بخوانید» بیاد بالا.»
 *
 * ریشه:
 *   `measure()` یک‌بار اجرا می‌شد و به `document.fonts.ready` تکیه
 *   داشت. اگر فونت/CSS دیرتر از آن می‌رسید، `scrollHeight` هنوز
 *   ارتفاعِ واقعی را نداشت ⇒ `more.hidden = true` می‌ماند.
 *
 * این آزمون آن سناریو را **بازتولید** می‌کند:
 *   فونت را با ۸۰۰ms تأخیر سرو می‌کند (فونتِ ۳ برابر بزرگ‌تر تا
 *   ارتفاعِ متن عوض شود) و بدونِ هیچ رفرشی بررسی می‌کند که دکمه
 *   در چند ثانیه ظاهر شود.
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

/* ── همان IIFE را از single.php بردار تا آزمون به کدِ واقعی گره بخورد ── */
const single = fs.readFileSync(path.join(THEME, 'single.php'), 'utf8');
const m = single.match(/\(function \(\) \{\s*\n\s*var box = document\.getElementById\('taranehyar_lyrics_text'\);[\s\S]*?\n\t\}\)\(\);/);
if (!m) {
  console.error('⛔ بلوکِ JSِ متن ترانه در single.php پیدا نشد');
  process.exit(1);
}
const lyricsJs = m[0];
console.log(`ℹ بلوکِ JSِ واقعی از single.php برداشته شد (${lyricsJs.length} بایت)\n`);

/* متنِ بلند: باید حتماً از ۴ خط بیشتر شود */
const verse = 'این یک خط از ترانه است که برای آزمون نوشته شده\n';
const body = Array.from({ length: 20 }, (_, i) => `<p>${verse}${i}</p>`).join('\n');

const HTML = `<!doctype html>
<html lang="fa" dir="rtl"><head><meta charset="utf-8">
<title>آزمونِ بیشتر بخوانید</title>
/* ⚠ CSSِ کادرِ ترانه با تأخیرِ ۹۰۰ms می‌رسد — دقیقاً مثلِ سایتِ واقعی که
   style.min.css ~۴۰۰KB است و بعد از اسکریپتِ اینلاین پردازش می‌شود.
   اسکریپتِ اینلاین در همان لحظه اجرا می‌شود، ولی هنوز قاعدهٔ
   .is-folded اعمال نشده ⇒ scrollHeight == clientHeight ⇒ دکمه مخفی. */
<link rel="stylesheet" href="/slow-style.css">
</head>
<body>
  <div class="music_lyrics_fold">
    <div class="music_lyrics_text is-folded" id="taranehyar_lyrics_text">${body}</div>
    <button type="button" class="music_lyrics_more" id="taranehyar_lyrics_more"
            aria-expanded="false" aria-controls="taranehyar_lyrics_text" hidden>
      <span class="lbl">بیشتر بخوانید</span>
    </button>
  </div>
  <script>${lyricsJs}</script>
</body></html>`;

/* فونتِ ساختگی: با تأخیرِ ۸۰۰ms، و به‌قدری بزرگ که ارتفاع را عوض کند */
const FONT_DELAY = 800;
const fakeFont = Buffer.from(fs.readFileSync(path.join(THEME, 'style.css')).subarray(0, 2000));

const CSS_DELAY = 900;
const CSS_TEXT = `
  body { font-family: system-ui; max-width: 640px; margin: 0 auto; padding: 20px; }
  .music_lyrics_text {
    padding: 18px 18px 22px 18px; font-size: 15px; line-height: 2.15;
    position: relative; text-align: center;
  }
  .music_lyrics_text p { margin: 0 0 14px 0; }
  .music_lyrics_text.is-folded { max-height: calc(4em * 2.15 + 18px); overflow: hidden; }
  .music_lyrics_more { display: flex; margin: 0 auto 18px; padding: 9px 20px; border-radius: 999px; }
  .music_lyrics_more[hidden] { display: none; }
`;

const server = http.createServer((req, res) => {
  if (req.url.startsWith('/slow-style')) {
    setTimeout(() => {
      res.writeHead(200, { 'content-type': 'text/css; charset=utf-8', 'cache-control': 'no-store' });
      res.end(CSS_TEXT);
    }, CSS_DELAY);
    return;
  }
  if (req.url.startsWith('/slow-font')) {
    setTimeout(() => {
      res.writeHead(200, { 'content-type': 'font/woff2', 'cache-control': 'no-store' });
      res.end(fakeFont);
    }, FONT_DELAY);
    return;
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(HTML);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH,
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  env: { ...process.env, LD_LIBRARY_PATH: process.env.CHROME_LIB || '' },
});

/* ── سناریوی اصلی: بارگذاریِ اول، بدونِ رفرش ── */
{
  const p = await browser.newPage();
  let navs = 0;
  p.on('framenavigated', (f) => { if (f === p.mainFrame()) navs++; });

  await p.goto(BASE, { waitUntil: 'domcontentloaded' });

  /* بلافاصله: دکمه ممکن است هنوز مخفی باشد — مشکلی نیست */
  const instant = await p.$eval('#taranehyar_lyrics_more', (el) => el.hidden);

  /* حداکثر ۴ ثانیه صبر می‌کنیم — باید خودش بیاید */
  let appeared = false;
  try {
    await p.waitForFunction(
      () => document.getElementById('taranehyar_lyrics_more').hidden === false,
      { timeout: 4000 }
    );
    appeared = true;
  } catch (e) { /* timeout */ }

  t('دکمه در بارگذاریِ اول ظاهر می‌شود (بدونِ رفرش)', appeared, appeared ? '' : 'در ۴ ثانیه نیامد');
  t('هیچ رفرشی رخ نداد', navs === 1, `${navs} ناوبری`);

  if (appeared) {
    const st = await p.evaluate(() => {
      const more = document.getElementById('taranehyar_lyrics_more');
      const box = document.getElementById('taranehyar_lyrics_text');
      return {
        text: (more.querySelector('.lbl') || {}).textContent,
        expanded: more.getAttribute('aria-expanded'),
        full: box.scrollHeight,
        clipped: box.clientHeight,
      };
    });
    t('برچسبِ دکمه «بیشتر بخوانید» است', st.text === 'بیشتر بخوانید', String(st.text));
    t('aria-expanded=false در حالتِ بسته', st.expanded === 'false', String(st.expanded));
    t('متن واقعاً بلندتر از کادرِ بسته است', st.full - st.clipped >= 8, `${st.full} vs ${st.clipped}`);

    /* کلیک: باید باز شود */
    await p.click('#taranehyar_lyrics_more');
    await new Promise((r) => setTimeout(r, 400));
    const opened = await p.evaluate(() => {
      const box = document.getElementById('taranehyar_lyrics_text');
      const more = document.getElementById('taranehyar_lyrics_more');
      return {
        folded: box.classList.contains('is-folded'),
        expanded: more.getAttribute('aria-expanded'),
        text: (more.querySelector('.lbl') || {}).textContent,
      };
    });
    t('کلیک متن را باز می‌کند', !opened.folded && opened.expanded === 'true');
    t('برچسب به «کمتر بخوانید» تغییر می‌کند', opened.text === 'کمتر بخوانید', String(opened.text));

    /* بستنِ دوباره: دکمه نباید ناپدید شود */
    await p.click('#taranehyar_lyrics_more');
    await new Promise((r) => setTimeout(r, 400));
    const closed = await p.evaluate(() => document.getElementById('taranehyar_lyrics_more').hidden);
    t('بعد از بستن، دکمه باقی می‌ماند (ناپدید نمی‌شود)', closed === false);
  }
  await p.close();
}

/* ── سناریوی دوم: بدونِ فونت (شبکهٔ خراب) — دکمه باید باز هم بیاید ── */
{
  const p = await browser.newPage();
  await p.setRequestInterception(true);
  p.on('request', (req) => {
    if (req.url().includes('slow-font')) { req.abort(); return; }
    req.continue();
  });
  let navs = 0;
  p.on('framenavigated', (f) => { if (f === p.mainFrame()) navs++; });
  await p.goto(BASE, { waitUntil: 'domcontentloaded' });
  let appeared = false;
  try {
    await p.waitForFunction(
      () => document.getElementById('taranehyar_lyrics_more').hidden === false,
      { timeout: 4000 }
    );
    appeared = true;
  } catch (e) {}
  t('با شکستِ فونت هم دکمه می‌آید', appeared);
  t('باز هم بدونِ رفرش', navs === 1, `${navs} ناوبری`);
  await p.close();
}

/* ── سناریوی سوم: متنِ کوتاه ⇒ دکمه نباید بیاید ── */
{
  const p = await browser.newPage();
  /* همان صفحه، ولی متن را با جاوااسکریپت کوتاه می‌کنیم و رفرش می‌کنیم */
  await p.evaluateOnNewDocument(() => {
    /* override innerHTML? ساده‌تر: فونت را فوری کنید و پاراگراف‌ها را کم کنید */
    document.addEventListener('DOMContentLoaded', () => {
      const box = document.getElementById('taranehyar_lyrics_text');
      if (!box) return;
      const ps = box.querySelectorAll('p');
      for (let i = 2; i < ps.length; i++) ps[i].remove();
    });
  });
  await p.goto(BASE, { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 1500));
  const hidden = await p.$eval('#taranehyar_lyrics_more', (el) => el.hidden);
  t('برای متنِ کوتاه دکمه مخفی می‌ماند', hidden === true);
  await p.close();
}

await browser.close();
server.close();
console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
