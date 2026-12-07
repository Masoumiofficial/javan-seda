/**
 * پیدا کردنِ CSSِ مرده با سنجشِ واقعی در مرورگر — Phase 3
 * =================================================================
 * چرا شمارشِ متنی کافی نیست؟
 *   من سه بار تلاش کردم قواعدِ تکراری را با regex بشمارم. هر بار
 *   نتیجه غلط بود، چون:
 *     • زمینهٔ @media را باید دقیق دنبال کرد
 *     • وراثت و specificity را متن نمی‌فهمد
 *     • یک قاعده ممکن است در ۷۶۷px بازنویسی شود ولی در ۷۶۸ نه
 *
 *   مرورگر همهٔ این‌ها را می‌داند. پس از خودش می‌پرسیم.
 *
 * روش:
 *   CSSStyleSheet.cssRules را می‌خوانیم و برای هر قاعده بررسی می‌کنیم:
 *     آیا در **هیچ‌یک** از عرض‌های آزمون، عنصری در صفحه با این
 *     انتخابگر پیدا می‌شود؟
 *   اگر نه ⇒ قاعده مرده است (هیچ عنصری در هیچ صفحه‌ای نمادش نیست).
 *
 * محدودیتِ صادقانه:
 *   «مرده» یعنی «در این ۸ صفحهٔ آزمون هیچ عنصری نداشت». ممکن است در
 *   صفحه‌ای که هارنس ندارد (۴۰۴، جستجو، تک‌آهنگ) استفاده شود. پس
 *   نتیجه «قابلِ حذف» نیست — «کاندیدِ بررسی» است.
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.TARA_BASE || 'http://127.0.0.1:8799';
const FIX = path.resolve('tests/browser/fixtures/responsive');
const PAGES = fs.readdirSync(FIX).filter((f) => f.endsWith('.html')).sort();
const WIDTHS = [390, 768, 1440];

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH,
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  env: { ...process.env, LD_LIBRARY_PATH: process.env.CHROME_LIB || '' },
});
const page = await browser.newPage();

/* هر انتخابگر را در هر عرض/صفحه امتحان کن و ببین کدام‌ها هیچ‌جا نیستند */
const seen = new Map();
const allSelectors = new Set();

for (const file of PAGES) {
  for (const w of WIDTHS) {
    await page.setViewport({ width: w, height: 900 });
    await page.goto(`${BASE}/tests/browser/fixtures/responsive/${file}`, { waitUntil: 'load' });

    const sel = await page.evaluate(() => {
      const out = [];
      for (const sheet of document.styleSheets) {
        let rules;
        try { rules = sheet.cssRules; } catch { continue; }
        const walk = (list) => {
          for (const r of list) {
            if (r.type === CSSRule.MEDIA_RULE) { walk(r.cssRules); continue; }
            if (r.type !== CSSRule.STYLE_RULE) continue;
            out.push(r.selectorText);
          }
        };
        walk(rules);
      }
      return out;
    });
    sel.forEach((s) => allSelectors.add(s));
  }
}

/* حالا کدام انتخابگر در هیچ صفحه/عرضی عنصر ندارد؟ */
const matched = new Set();
for (const file of PAGES) {
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`${BASE}/tests/browser/fixtures/responsive/${file}`, { waitUntil: 'load' });
  const hit = await page.evaluate((selectors) => {
    const found = [];
    for (const s of selectors) {
      /* انتخابگرهای شبه‌کلاس/شبه‌عنصر را با حذفِ زائدشان امتحان کن */
      let probe = s;
      try {
        if (document.querySelector(probe)) { found.push(s); continue; }
      } catch { /* انتخابگرِ نامعتبر */ }
      probe = s.replace(/::?(hover|focus|focus-within|focus-visible|active|visited|before|after|placeholder|selection|first-line|first-letter|marker|file-selector-button)\b/g, '');
      probe = probe.replace(/\s*,\s*/g, ', ');
      try { if (probe.trim() && document.querySelector(probe)) found.push(s); } catch { }
    }
    return found;
  }, [...allSelectors]);
  hit.forEach((s) => matched.add(s));
}

const dead = [...allSelectors].filter((s) => !matched.has(s));

await browser.close();

console.log(`انتخابگرهای یکتا: ${allSelectors.size}`);
console.log(`بدونِ عنصر در هیچ صفحه: ${dead.length}`);
console.log(`\n── نمونه (۵۰ مورد اول) ──`);
dead.slice(0, 50).forEach((s) => console.log('  ' + s));

fs.writeFileSync('tests/browser/dead-selectors.json', JSON.stringify(dead, null, 2));

console.log(`\n⚠ این لیست «کاندیدِ بررسی» است، نه «قابلِ حذف».
   صفحه‌های هارنس ۸ نوع‌اند؛ انتخابگری که فقط در ۴۰۴/جستجو
   استفاده می‌شود این‌جا «مرده» دیده می‌شود.`);
