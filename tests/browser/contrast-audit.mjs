/**
 * آزمونِ کنتراستِ رنگ (WCAG 2.1 AA) — Phase 4
 * =================================================================
 * چه چیزی سنجیده می‌شود؟
 *   نسبتِ کنتراستِ هر متن با پس‌زمینهٔ مؤثرش، در ۹ صفحه × ۲ حالت
 *   (روز/شب). حد: ۴٫۵:۱ برای متنِ معمولی، ۳:۱ برای متنِ بزرگ.
 *
 * چه چیزی سنجیده نمی‌شود؟
 *   متن روی تصویر و گرادیان — کنتراستشان قطعی محاسبه‌پذیر نیست و
 *   به‌عنوان «نامشخص» شمرده می‌شوند، نه «پاس».
 *
 * ⚠ چهار آزمونِ کاذب که در این فاز رفع شد (تا دوباره تکرار نشوند):
 *   ۱) CSS با `file://` بار نمی‌شد (۴۰۴) ⇒ همه‌چیز «پاک»
 *   ۲) ساختارِ هارنس با قالب نمی‌خواند (.ty-artist را در آرشیو
 *      گذاشتم، ولی آرشیو .ab-artist دارد) ⇒ «سفید روی سفید»
 *   ۳) حالت شب را با کلاسِ night روی body ساختم، در حالی که
 *      قالب `data-tara-night` روی <html> هم می‌گذارد
 *   ۴) بعد از افزودنِ کلاس شب **فوراً** رنگ را خواندم، در حالی که
 *      .songs_post دارای `transition: all .3s` است ⇒ مقدارِ وسطِ
 *      ترنزیشن (سفید) ⇒ «کنتراست ۱٫۶۹:۱» که واقعی نبود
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

const lum = (rgb) => {
  const [r, g, b] = rgb.map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const toRgb = (s) => {
  const m = s.match(/[\d.]+/g);
  return m ? m.slice(0, 3).map(Number) : [255, 255, 255];
};

let pass = 0;
let fail = 0;
let unknown = 0;
const t = (name, ok, detail = '') => {
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};

for (const file of PAGES) {
  for (const dark of [false, true]) {
    await page.setViewport({ width: 390, height: 844 });
    await page.goto(`${BASE}/tests/browser/fixtures/responsive/${file}`, { waitUntil: 'load' });

    if (dark) {
      await page.evaluate(() => {
        document.body.classList.add('night');
        document.documentElement.setAttribute('data-tara-night', '1');
      });
      /* ترنزیشنِ ۰.۳s باید تمام شود، وگرنه رنگِ وسطِ گذار خوانده می‌شود */
      await new Promise((r) => setTimeout(r, 400));
    }

    const items = await page.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll('p,span,h1,h2,h3,a,li,div,button,label')) {
        const txt = [...el.childNodes]
          .filter((n) => n.nodeType === 3)
          .map((n) => n.textContent.trim())
          .join('');
        if (!txt || txt.length < 3) continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;

        /* پس‌زمینهٔ مؤثر — با ترکیبِ آلفا.
           یک پس‌زمینهٔ نیمه‌شفاف (مثل rgba(255,255,255,.14)) روی یک
           والدِ مات می‌نشیند و رنگِ نهایی را می‌سازد. اگر فقط لایهٔ
           بالایی را بگیریم، «سفید روی سفیدِ ۱۴٪» می‌سازیم که کاذب
           است. پس از پایین به بالا جمع می‌زنیم.
           گرادیان قطعی نیست ⇒ نامشخص. */
        const stack = [];
        let unknown = false;
        for (let n = el; n; n = n.parentElement) {
          const s = getComputedStyle(n);
          if (s.backgroundImage && s.backgroundImage !== 'none') { unknown = true; break; }
          const c = s.backgroundColor;
          if (c && /^rgba?\(/.test(c)) {
            const p = c.match(/[\d.]+/g).map(Number);
            const a = p.length > 3 ? p[3] : 1;
            if (a > 0) stack.push([p[0], p[1], p[2], a]);
            if (a >= 1) break;
          }
        }
        let bg = null;
        if (!unknown && stack.length) {
          /* از پایین‌ترین (مات) به بالا ترکیب کن */
          let [r, g, b] = stack[stack.length - 1].slice(0, 3);
          for (let i = stack.length - 2; i >= 0; i--) {
            const [r2, g2, b2, a2] = stack[i];
            r = r2 * a2 + r * (1 - a2);
            g = g2 * a2 + g * (1 - a2);
            b = b2 * a2 + b * (1 - a2);
          }
          bg = `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
        }
        if (!bg) unknown = true;
        out.push({ txt: txt.slice(0, 24), color: cs.color, bg, unknown, fs: parseFloat(cs.fontSize), fw: cs.fontWeight });
      }
      return out;
    });

    const bad = [];
    for (const x of items) {
      if (x.unknown) { unknown++; continue; }
      const L1 = lum(toRgb(x.color));
      const L2 = lum(toRgb(x.bg));
      const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      const large = x.fs >= 24 || (x.fs >= 18.66 && Number(x.fw) >= 700);
      const need = large ? 3 : 4.5;
      if (ratio < need) bad.push(`${x.txt} ${ratio.toFixed(2)}:1 (نیاز ${need}) ${x.fs}px`);
    }

    const label = `${dark ? 'شب' : 'روز'} · ${file}`;
    t(`کنتراستِ WCAG AA — ${label}`, bad.length === 0, bad.slice(0, 3).join(' | '));
  }
}

console.log(`\nنامشخص (متن روی گرادیان/تصویر): ${unknown} — این‌ها پاس حساب نمی‌شوند`);

await browser.close();
server.close();

console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
