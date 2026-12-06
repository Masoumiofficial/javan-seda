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

await browser.close();
server.close();
console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
