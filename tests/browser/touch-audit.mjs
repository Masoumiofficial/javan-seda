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
  /* dock را از PHPِ واقعی استخراج می‌کنیم، نه اینکه دستی بسازیم.
   *
   * ⚠ v4.1.0 — نسخهٔ قبلی یک dockِ دستی داشت و کامنتش می‌گفت
   * «همان مارک‌آپِ واقعی». نبود: `ty-dock__restore` را نداشت و
   * `is-floating` را فعال نمی‌کرد — و دقیقاً همان دو چیز باگ
   * داشتند (۲۴×۲۴ و ۸۴×۲۲). آزمون سبز بود چون آن‌ها را
   * نمی‌دید. */
  const uiPhp = fs.readFileSync(path.join(ROOT, 'taranehyar/inc/tara-ui.php'), 'utf8');
  const dockHtml = (() => {
    const start = uiPhp.indexOf('<div class="ty-dock"');
    /* پایان: بستنِ تگِ ریشهٔ dock. از ابتدا عمق می‌شماریم تا
       `</div>`های داخلی گمراهمان نکنند. */
    let i = start, depth = 0;
    const re = /<div\b|<\/div>/g;
    re.lastIndex = start;
    let m;
    while ((m = re.exec(uiPhp))) {
      depth += m[0] === '</div>' ? -1 : 1;
      if (depth === 0) { i = re.lastIndex; break; }
    }
    return uiPhp.slice(start, i)
      .replace(/<\?php[\s\S]*?\?>/g, '')
      .replace(/\$first\['cover'\]/g, '')
      .replace(/\s+src=""/g, ' src="data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'44\' height=\'44\'%3E%3Crect width=\'44\' height=\'44\' fill=\'%23264653\'/%3E%3C/svg%3E"');
  })();
  for (const w of [320, 360, 390, 414, 1280]) {
   /* ⚠ هر عرض دو بار سنجیده می‌شود: چسبیده و شناور.
    *
    * چرا؟ `ty-dock__restore` فقط در حالتِ شناور دیده می‌شود
    * (`display: none` → `is-floating`). نسخهٔ قبلی هیچ‌وقت
    * شناور را فعال نمی‌کرد، پس دکمه‌ای که ۲۴×۲۴ بود هرگز
    * سنجیده نشد. */
   for (const floating of [false, true]) {
    await page.setViewport({ width: w, height: 844 });
    await page.goto(`${BASE}/tests/browser/fixtures/responsive/${PAGES[0]}`, { waitUntil: 'load' });
    await page.evaluate((html, float) => {
      document.body.insertAdjacentHTML('beforeend', html);
      const d = document.querySelector('[data-tara-dock]');
      if (d) {
        d.hidden = false;
        d.classList.add('is-visible');
        if (float) d.classList.add('is-floating');
      }
    }, dockHtml, floating);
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
      /* اسلایدرِ صدا `input` است، نه `button` — حلقهٔ بالا آن را
         نمی‌گیرد. ارتفاعش ۲۲px بود و هیچ آزمونی نمی‌دید. */
      const vol = dock.querySelector('.ty-dock__volrange');
      const volH = vol ? Math.round(vol.getBoundingClientRect().height) : 0;
      const title = dock.querySelector('[data-tara-dock-title]');
      const titleW = title ? Math.round(title.getBoundingClientRect().width) : 0;
      return { small, overflow, h: Math.round(dr.height), titleW, volH };
    });

    if (m.missing) {
      t(`dock در ${w}px رندر شد`, false);
      continue;
    }
    const mode = floating ? 'شناور' : 'چسبیده';
    t(`dockِ ${w}px ${mode}: همهٔ هدف‌ها ≥۴۴px`, m.small.length === 0, m.small.join(' | '));
    t(`dockِ ${w}px ${mode}: بدونِ سرریزِ افقی`, m.overflow === 0, String(m.overflow));
    /* ۰ یعنی volbox در این عرض پنهان است (درست) — فقط وقتی
       دیده می‌شود ارتفاعش اهمیت دارد. */
    if (m.volH > 0) {
      t(`dockِ ${w}px ${mode}: اسلایدرِ صدا ≥۴۴px`, m.volH >= 44, `${m.volH}px`);
    }
    t(`dockِ ${w}px ${mode}: عنوان خوانا است`, m.titleW >= 90, `${m.titleW}px`);
    /* ارتفاع نباید از ۱۶۰px بگذرد — یعنی dock به سه ردیف تبدیل نشده. */
    t(`dockِ ${w}px ${mode}: حداکثر دو ردیف (h<۱۶۰)`, m.h < 160, `${m.h}px`);
   }
  }
}

await browser.close();
server.close();
console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
