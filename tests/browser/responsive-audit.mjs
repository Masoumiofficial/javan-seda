/**
 * آزمونِ Responsive — Phase 3
 * =================================================================
 * چه چیزی سنجیده می‌شود؟
 *   سرریزِ افقی: آیا عرضِ محتوا از عرضِ دید بیشتر است؟ این تنها
 *   شکستِ رِسپانسیوی است که کاربر **می‌بیند** و آزارش می‌دهد (اسکرولِ
 *   افقی، متنِ بریده، دکمهٔ خارج از کادر).
 *
 * چه چیزی سنجیده نمی‌شود؟
 *   زیبایی · خوانایی · برشِ عمودی · هم‌پوشانی.
 *
 * ⚠ درسِ گرانِ این فایل:
 *   نسخهٔ اول با `file://` باز می‌کرد. CSSها با `/theme/...` لینک
 *   بودند و ۴۰۴ می‌دادند، پس **هیچ استایلی بار نمی‌شد** و آزمون
 *   «۳۸۴/۳۸۴ پاک» گفت — نتیجه‌ای کاملاً بی‌معنا.
 *   حالا:
 *     ۱) صفحه‌ها روی HTTP سرو می‌شوند
 *     ۲) تعدادِ قواعدِ بارگذاری‌شده بررسی می‌شود و اگر کم بود، FAIL
 *     ۳) هر صفحهٔ بدونِ CSS عمداً شکست می‌خورد
 */
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const FIX = path.join(HERE, 'fixtures', 'responsive');

/* ── ساختِ صفحه‌ها اگر نبودند ── */
if (!fs.existsSync(FIX) || fs.readdirSync(FIX).filter((f) => f.endsWith('.html')).length < 9) {
  const { execFileSync } = await import('node:child_process');
  execFileSync(process.execPath, [path.join(HERE, 'make-responsive-fixtures.mjs')], { stdio: 'inherit' });
}

const PAGES = fs.readdirSync(FIX).filter((f) => f.endsWith('.html')).sort();

const WIDTHS = [
  { w: 390, h: 844, name: 'موبایل' },
  { w: 768, h: 1024, name: 'تبلت' },
  { w: 1440, h: 900, name: 'دسکتاپ' },
];

/* ── سرورِ کوچک: /theme/* → taranehyar/* و /tests/* → همان مسیر ── */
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
const PORT = server.address().port;
const BASE = `http://127.0.0.1:${PORT}`;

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

/* ── ۰) پیش‌شرط: CSS واقعاً بار می‌شود؟ ── */
await page.setViewport({ width: 390, height: 844 });
await page.goto(`${BASE}/tests/browser/fixtures/responsive/home.html`, { waitUntil: 'load' });
const ruleCount = await page.evaluate(() => {
  let n = 0;
  for (const s of document.styleSheets) {
    try { n += s.cssRules.length; } catch { /* CORS */ }
  }
  return n;
});
t('CSS واقعاً بارگذاری شده (≥۱۰۰۰ قاعده)', ruleCount >= 1000, `${ruleCount} قاعده`);
if (ruleCount < 1000) {
  console.log('\n⛔ بدونِ CSS، آزمونِ چیدمان بی‌معناست. متوقف می‌شوم.');
  await browser.close(); server.close(); process.exit(1);
}

/* ── ۱) سرریزِ افقی در سه عرض ── */
const report = [];
for (const file of PAGES) {
  for (const { w, h, name } of WIDTHS) {
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.goto(`${BASE}/tests/browser/fixtures/responsive/${file}`, { waitUntil: 'load' });
    await new Promise((r) => setTimeout(r, 120));

    const m = await page.evaluate(() => {
      const doc = document.documentElement;
      const vw = doc.clientWidth;
      const overflow = doc.scrollWidth - vw;
      const culprits = [];
      if (overflow > 1) {
        for (const el of document.querySelectorAll('body *')) {
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          const cs = getComputedStyle(el);
          if (cs.position === 'fixed' || cs.display === 'none') continue;
          if (r.left < -1 || r.left + r.width > vw + 1) {
            culprits.push(
              `${el.tagName.toLowerCase()}.${String(el.className || '').split(/\s+/).filter(Boolean).slice(0, 2).join('.')} [${Math.round(r.left)}..${Math.round(r.left + r.width)}]`,
            );
          }
        }
      }
      return { vw, overflow, culprits: culprits.slice(0, 3) };
    });

    const ok = m.overflow <= 1;
    t(`بدونِ سرریز — ${name} ${w}px · ${file}`, ok, ok ? `${m.vw}px` : `+${m.overflow}px → ${m.culprits.join(' | ')}`);
    report.push({ file, width: w, overflow: m.overflow });
  }
}

/* ── ۲) عناصرِ سرگردان در باریک‌ترین عرض ── */
await page.setViewport({ width: 390, height: 844 });
let stray = 0;
for (const file of PAGES) {
  await page.goto(`${BASE}/tests/browser/fixtures/responsive/${file}`, { waitUntil: 'load' });
  stray += await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    /* اگر یکی از والدین می‌برد، بیرون‌زدگی دیده نمی‌شود:
       پس‌زمینهٔ تزئینی با inset:-30% عمداً بزرگ‌تر از کادر است. */
    const clipped = (el) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (/hidden|clip|auto|scroll/.test(cs.overflowX + cs.overflowY)) return true;
      }
      return false;
    };
    let bad = 0;
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (getComputedStyle(el).position === 'fixed') continue;
      if ((r.left < -2 || r.left + r.width > vw + 2) && !clipped(el)) bad++;
    }
    return bad;
  });
}
t('هیچ عنصرِ سرگردانی در ۳۹۰px نیست', stray === 0, stray ? `${stray} عنصر` : '');

/* ── ۳) تعدادِ صفحه‌ها ── */
t('۹ نوع صفحه آزمون می‌شود', PAGES.length === 9, `${PAGES.length} صفحه`);

await browser.close();
server.close();

fs.writeFileSync(path.join(HERE, 'responsive-results.json'), JSON.stringify(report, null, 2));
console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
