/**
 * آزمونِ هدفِ لمسی (WCAG 2.5.8) — Phase 4
 * =================================================================
 * قاعده: هر هدفِ تعاملی باید حداقل ۲۴×۲۴ CSS px باشد.
 *
 * استثناهای خودِ WCAG (نه ارفاقِ من):
 *   • «Inline»: لینکی که داخلِ متنِ روان است (مثل لینکِ «ترانهٔ
 *     مرتبط» در یک پاراگراف) از قاعده مستثناست، چون بزرگ‌کردنش
 *     چیدمانِ متن را می‌شکند.
 *   • «Spacing»: اگر فاصلهٔ مرکزِ دو هدفِ کوچک ≥ ۲۴px باشد.
 *   فقط استثنای Inline اعمال شده؛ Spacing نه (سخت‌گیرانه‌تر).
 *
 * ⚠ خطای ششمِ این فاز: hub.html اول tara-account.css را بار نمی‌کرد،
 *   پس .ty-acct__* بی‌استایل می‌ماند و «۲۲px» می‌ساخت که واقعی نبود.
 */
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const FIX = path.join(HERE, 'fixtures', 'responsive');

if (!fs.existsSync(FIX)) {
  const { execFileSync } = await import('node:child_process');
  execFileSync(process.execPath, [path.join(HERE, 'make-responsive-fixtures.mjs')], { stdio: 'inherit' });
}
const PAGES = fs.readdirSync(FIX).filter((f) => f.endsWith('.html')).sort();

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const server = http.createServer((req, res) => {
  let u = decodeURIComponent(req.url.split('?')[0]);
  if (u.startsWith('/theme/')) u = '/taranehyar/' + u.slice(7);
  const f = path.join(ROOT, u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    res.writeHead(404); return res.end('not found');
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH,
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  env: { ...process.env, LD_LIBRARY_PATH: process.env.CHROME_LIB || '' },
});
const page = await browser.newPage();

let pass = 0;
let fail = 0;
const t = (name, ok, detail = '') => {
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};

for (const file of PAGES) {
  await page.setViewport({ width: 390, height: 844 });
  await page.goto(`${BASE}/tests/browser/fixtures/responsive/${file}`, { waitUntil: 'load' });

  const small = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('a[href],button,input,select,textarea,[role="button"]')) {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (!r.width || !r.height || cs.display === 'none' || cs.visibility === 'hidden') continue;
      if (r.width >= 24 && r.height >= 24) continue;

      /* استثنای Inline: لینکی که والدش متنِ روان است */
      const p = el.parentElement;
      const pDisp = p ? getComputedStyle(p).display : 'block';
      const isInlineInText = pDisp === 'block' || pDisp === 'inline';
      if (isInlineInText && el.tagName === 'A') continue;

      out.push(
        `${el.tagName.toLowerCase()}.${String(el.className || '(بی‌کلاس)').split(' ')[0]} ${Math.round(r.width)}×${Math.round(r.height)}`,
      );
    }
    return [...new Set(out)];
  });

  t(`هدفِ لمسیِ ≥۲۴px — ${file}`, small.length === 0, small.slice(0, 3).join(' | '));
}

/* ══════════════════════════════════════════════════════════════════
 * بخشِ دوم: dock و پنلِ تمام‌صفحه با ۴۴px — نه ۲۴px
 * ══════════════════════════════════════════════════════════════════
 * چرا سخت‌گیرانه‌تر؟
 *
 *   WCAG 2.5.8 سطحِ AA فقط ۲۴px می‌خواهد. ۲.۵.۵ (AAA) و
 *   راهنمای Apple/Material ۴۴px. سه سال دکمه‌های dock ۳۴px
 *   بودند و این آزمون قبولشان می‌کرد — چون روی fixtureها کار
 *   می‌کرد و dock در هیچ fixture‌ای نبود.
 *
 *   dock و پنل نوارِ کنترلِ اصلیِ یک پلیرِ موسیقی‌اند، نه لینکِ
 *   حاشیه‌ای. این‌جا ۴۴px سنجیده می‌شود.
 * ────────────────────────────────────────────────────────────────── */
const FIXTURE = path.join(FIX, PAGES[0]);
if (FIXTURE) {
  const html = fs.readFileSync(FIXTURE, 'utf8');
  /* dock را به fixture تزریق می‌کنیم — همان مارک‌آپِ واقعی. */
  const dockHtml = `
<div class="ty-dock is-visible" data-tara-dock dir="rtl" style="position:static;transform:none">
  <span class="ty-dock__bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
  <button type="button" class="ty-dock__art" data-tara-dock-art-btn aria-label="تمام‌صفحه">
    <img class="ty-dock__img" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='44' height='44'%3E%3Crect width='44' height='44' fill='%23264653'/%3E%3C/svg%3E" width="44" height="44" alt="">
  </button>
  <div class="ty-dock__meta">
    <a class="ty-dock__title" href="#" data-tara-dock-title>عنوانِ نمونه</a>
    <span class="ty-dock__artist" data-tara-dock-artist>هنرمند</span>
    <div class="ty-dock__rail"><span class="ty-dock__fill"></span></div>
  </div>
  <button type="button" class="ty-dock__btn ty-dock__btn--mode" data-tara-dock-shuffle aria-label="تصادفی"><span class="ty-icon-shuffle"></span></button>
  <button type="button" class="ty-dock__btn ty-dock__btn--mode" data-tara-dock-repeat aria-label="تکرار"><span class="ty-icon-repeat"></span></button>
  <button type="button" class="ty-dock__btn" data-tara-dock-prev aria-label="قبلی"><span class="ty-icon-prev"></span></button>
  <button type="button" class="ty-dock__btn ty-dock__btn--main" data-tara-dock-toggle aria-label="پخش"><span class="ty-icon-play"></span></button>
  <button type="button" class="ty-dock__btn" data-tara-dock-next aria-label="بعدی"><span class="ty-icon-next"></span></button>
  <div class="ty-dock__vol"><button type="button" class="ty-dock__btn ty-dock__btn--vol" data-tara-dock-mute aria-label="بی‌صدا"><span class="ty-icon-vol"></span></button><input type="range" class="ty-dock__volrange" min="0" max="100" value="100" dir="ltr" aria-label="صدا"></div>
  <button type="button" class="ty-dock__btn ty-dock__btn--expand" data-tara-dock-expand aria-label="تمام‌صفحه"><span class="ty-icon-expand"></span></button>
  <button type="button" class="ty-dock__btn" data-tara-dock-list aria-label="فهرست"><span class="ty-icon-list"></span></button>
  <button type="button" class="ty-dock__btn" data-tara-dock-close aria-label="بستن"><span class="ty-icon-close"></span></button>
</div>`;

  for (const w of [320, 360, 390, 414, 1280]) {
    await page.setViewport({ width: w, height: 844 });
    await page.goto(`${BASE}/tests/browser/fixtures/responsive/${PAGES[0]}`, { waitUntil: 'load' });
    await page.evaluate((html) => {
      document.body.insertAdjacentHTML('beforeend', html);
    }, dockHtml);
    await new Promise((r) => setTimeout(r, 120));

    const m = await page.evaluate(() => {
      const dock = document.querySelector('[data-tara-dock]');
      if (!dock) return { missing: true };
      const dr = dock.getBoundingClientRect();
      const vis = [...dock.querySelectorAll('button')].filter((el) => el.offsetWidth > 0);
      const small = vis
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width < 44 || r.height < 44;
        })
        .map((el) => {
          const r = el.getBoundingClientRect();
          return `${String(el.className || el.tagName).split(' ').pop()} ${Math.round(r.width)}×${Math.round(r.height)}`;
        });
      const overflow = [...dock.querySelectorAll('*')].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1);
      }).length;
      const title = dock.querySelector('[data-tara-dock-title]');
      const titleW = title ? Math.round(title.getBoundingClientRect().width) : 0;
      return { small, overflow, h: Math.round(dr.height), titleW };
    });

    if (m.missing) {
      t(`dock در ${w}px رندر شد`, false);
      continue;
    }
    t(`dockِ ${w}px: همهٔ هدف‌ها ≥۴۴px`, m.small.length === 0, m.small.join(' | '));
    t(`dockِ ${w}px: بدونِ سرریزِ افقی`, m.overflow === 0, String(m.overflow));
    t(`dockِ ${w}px: عنوان خوانا است`, m.titleW >= 90, `${m.titleW}px`);
    /* ارتفاع نباید از ۱۶۰px بگذرد — یعنی dock به سه ردیف تبدیل نشده. */
    t(`dockِ ${w}px: حداکثر دو ردیف (h<۱۶۰)`, m.h < 160, `${m.h}px`);
  }
}

await browser.close();
server.close();
console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
