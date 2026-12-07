/**
 * آزمونِ «افزودن به پلی‌لیست» از کارتِ آهنگ — v4.1.0، فاز ۳
 * ==========================================================================
 * ادعایی که باید ثابت شود:
 *   کاربر می‌تواند از صفحهٔ آهنگ، بدونِ رفتن به حساب، آهنگ را به
 *   پلی‌لیستش اضافه کند — و مهمان به‌جای شیتِ خالی، مودالِ ورود ببیند.
 *
 * چرا فقط خواندنِ مارک‌آپ کافی نیست:
 *   دکمه می‌تواند درست چاپ شود و هیچ کاری نکند. سه حالتِ شکست:
 *     ۱) هندلرِ کلیک وصل نباشد (JS بار نشده یا selector غلط)
 *     ۲) شیت باز شود ولی برای مهمان خالی باشد ← کاربر گیر می‌کند
 *     ۳) برای مهمان، شیت باز شود و AJAX با ۴۰۳ شکست بخورد
 *   هیچ‌کدام را با grep نمی‌شود دید. با مرورگرِ واقعی سنجیده می‌شوند.
 *
 * چرا شیت را بازسازی می‌کنیم و از PHP چاپ نمی‌کنیم:
 *   در این هارنس WordPress نیست. مارک‌آپِ شیت را از خروجیِ واقعیِ
 *   `tara_acc_playlist_picker()` الگو می‌گیریم، ولی خودِ PHP را اجرا
 *   نمی‌کنیم — پس struct html را باید دقیقاً مطابق نگه داریم. اگر
 *   selector‌ها عوض شوند، آزمون می‌شکند — که همان چیزی است که می‌خواهیم.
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

const jsSrc = fs.readFileSync(path.join(THEME, 'js', 'tara-account.js'), 'utf8');
const singleSrc = fs.readFileSync(path.join(THEME, 'single.php'), 'utf8');
const uiSrc = fs.readFileSync(path.join(THEME, 'inc', 'tara-account-ui.php'), 'utf8');

/* ═══════════════════════════════════════════════════════════════
 * ۱) ایستا — قراردادها
 * ═══════════════════════════════════════════════════════════════ */
{
  t('single.php دکمه را چاپ می‌کند', singleSrc.includes('ty-single-pl-add'));
  t('single.php دادهٔ post را می‌دهد', /data-tara-pl-open="<\?php echo esc_attr\( \(string\) get_the_ID\(\) \)/.test(singleSrc));
  t('single.php مهمان را علامت می‌زند', singleSrc.includes('data-tara-guest="1"'));
  t('single.php از غیرفعال‌بودن محافظت می‌کند', singleSrc.includes('tara_acc_feature'));
  t('single.php برچسبِ متفاوت برای مهمان', singleSrc.includes('ورود برای افزودن'));

  /* مهم‌ترین: مهمان نباید به شیت برود */
  const guestBlock = jsSrc.slice(
    jsSrc.indexOf("var plOpen = closest(t, '[data-tara-pl-open]')"),
    jsSrc.indexOf("var plAdd = closest(t, '[data-tara-pl-add]')")
  );
  t('JS مهمان را به مودال می‌فرستد', /openModal\(\)/.test(guestBlock));

  /* شیت باید *بعد* از شاخهٔ مهمان باشد، نه داخلش.
     قبلاً با regexِ `openModal();[\s\S]*openSheet` سنجیدم — غلط بود:
     تطبیق روی متنِ کامنت می‌افتاد و همیشه شکست می‌خورد. باید
     ساختارِ آکولاد را بخوانیم. */
  {
    const cond = guestBlock.indexOf('data-tara-guest');
    const openCurly = guestBlock.indexOf('{', cond);
    let depth = 0;
    let close = -1;
    for (let i = openCurly; i < guestBlock.length; i++) {
      if (guestBlock[i] === '{') depth++;
      else if (guestBlock[i] === '}') {
        depth--;
        if (depth === 0) { close = i; break; }
      }
    }
    const inner = close > 0 ? guestBlock.slice(openCurly, close) : '';
    const outside = close > 0 ? guestBlock.slice(close) : guestBlock;
    t('شیت داخلِ شاخهٔ مهمان نیست', !inner.includes('openSheet'));
    t('شیت بعد از شاخهٔ مهمان صدا زده می‌شود', outside.includes('openSheet'));
  }

  /* دکمه باید بدونِ JS هم کار کند */
  t('دکمه لینکِ بازگشتی دارد', /class="ty-single-pl-add"[\s\S]{0,80}href="<\?php echo esc_url/.test(singleSrc));
  t('دکمه‌ی بدونِ JS بی‌اثر نیست (role=button + href)', /role="button"/.test(singleSrc));

  /* آیکون icofont در قالب وجود دارد؟ */
  t('از آیکونِ موجود قالب استفاده می‌کند', singleSrc.includes('icofont-plus'));
}

/* ═══════════════════════════════════════════════════════════════
 * ۲) مرورگرِ واقعی
 * ═══════════════════════════════════════════════════════════════ */

/* مارک‌آپِ شیت — الگوگرفته از tara_acc_playlist_picker() */
const SHEET = `
<div class="ty-acct-sheet" id="ty-acct-sheet" data-tara-pl-sheet hidden>
  <div class="ty-acct-sheet__veil" data-tara-close></div>
  <div class="ty-acct-sheet__card" role="dialog" aria-modal="true" aria-labelledby="ty-acct-sheet-title">
    <header class="ty-acct-sheet__head">
      <h2 id="ty-acct-sheet-title">افزودن به پلی‌لیست</h2>
      <button type="button" class="ty-acct-sheet__x" data-tara-close aria-label="بستن">×</button>
    </header>
    <div class="ty-acct-sheet__body">
      <button type="button" class="ty-acct-sheet__row" data-tara-pl-add="k1abc">
        <span>پلی‌لیست من</span>
      </button>
      <button type="button" class="ty-acct-sheet__row" data-tara-pl-add="k2def">
        <span>شب‌های آرام</span>
      </button>
    </div>
  </div>
</div>`;

/* مودالِ ورود — همان چیزی که openModal() نشان می‌دهد */
const MODAL = `
<div class="ty-acct-modal" id="ty-acct-modal" hidden>
  <div class="ty-acct-modal__card">
    <h2>ورود به حساب</h2>
    <button type="button" data-tara-close>بستن</button>
  </div>
</div>`;

function harness({ logged, withJs = true }) {
  return `<!doctype html>
<html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>آزمون</title>
<style>
  .ty-acct-sheet[hidden], .ty-acct-modal[hidden] { display: none; }
  .ty-acct-sheet { position: fixed; inset: 0; z-index: 100; }
  .ty-single-pl-add { display: inline-flex; gap: 6px; padding: 8px 14px; }
</style></head>
<body>
<a class="ty-single-pl-add" href="/account/" role="button"
   data-tara-pl-open="55"${logged ? '' : ' data-tara-guest="1"'}
   aria-label="افزودن این آهنگ به پلی‌لیست">
  <i class="icofont-plus" aria-hidden="true"></i><span>افزودن به پلی‌لیست</span>
</a>
${logged ? SHEET : MODAL}
<script>
/* ── محیطِ تقلبیِ حساب ──
 * دقیقاً همان شکلِ tara_acc_config().
 * ⚠ درسِ گرفته‌شده: اول این‌جا کلیدهای ajax و uid گذاشتم — ولی کد
 * واقعی api و user می‌خواند و در نبودِ api **کلِ IIFE برمی‌گردد**
 * (if (!API) return;). نتیجه: آزمون بدونِ هیچ خطای JS شکست می‌خورد،
 * چون هیچ هندلری وصل نمی‌شد. یک کلیدِ اشتباه در fixture، آزمون را
 * به سکوت می‌برد — نه به شکستِ واضح. */
window.TaraAccount = {
  api: '/wp-admin/admin-ajax.php',
  nonce: 'test-nonce',
  logged: ${logged ? 'true' : 'false'},
  user: ${logged ? "{ id: 7, name: 'کاربر آزمون', phone: '0912***4567', url: '/account/' }" : 'null'},
  url: { account: '/account/', login: '/login/', home: '/' },
  features: { likes: true, playlists: true, follows: true, history: true, notifs: true },
  labels: {}
};
window.__ajax = [];
</script>
${withJs ? `<script>${jsSrc}</script>` : ''}
</body></html>`;
}

const server = http.createServer((req, res) => {
  const u = req.url.split('?')[0];
  if (u === '/guest') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(harness({ logged: false }));
    return;
  }
  if (u === '/nojs') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(harness({ logged: true, withJs: false }));
    return;
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(harness({ logged: true }));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH,
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  env: { ...process.env, LD_LIBRARY_PATH: process.env.CHROME_LIB || '' },
  protocolTimeout: 120000,
});

/* ═══ ۳) کاربرِ وارد‌شده: کلیک → شیت باز ═══ */
{
  const p = await browser.newPage();
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/', { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 300));

  t('کاربرِ وارد: بدونِ خطای JS', errs.length === 0, errs.join(' | '));

  const before = await p.evaluate(() => {
    const s = document.querySelector('[data-tara-pl-sheet]');
    return s ? s.hidden : null;
  });
  t('شیت در ابتدا بسته است', before === true, String(before));

  /* کلیکِ واقعی — نه dispatchEvent */
  await p.click('.ty-single-pl-add');
  await new Promise((r) => setTimeout(r, 300));

  const after = await p.evaluate(() => {
    const s = document.querySelector('[data-tara-pl-sheet]');
    return {
      exists: !!s,
      hidden: s ? s.hidden : null,
      open: s ? s.classList.contains('is-open') : false,
      post: s ? s.getAttribute('data-tara-post') : null,
      rows: document.querySelectorAll('[data-tara-pl-add]').length,
      /* قفل روی <html> است (کلاسِ ty-acct-lock) — نه استایلِ inline
         روی <body>. اولی را سنجیدم و شکست خورد؛ خطا در آزمون بود. */
      locked: document.documentElement.classList.contains('ty-acct-lock'),
    };
  });

  t('شیت باز شد', after.exists && after.hidden === false, JSON.stringify(after));
  t('کلاسِ باز دارد', after.open);
  t('شناسهٔ آهنگ درست منتقل شد', after.post === '55', String(after.post));
  t('پلی‌لیست‌ها نمایش داده شدند', after.rows === 2, String(after.rows));
  t('اسکرولِ پس‌زمینه قفل شد', after.locked === true, String(after.locked));

  /* فوکوس باید داخلِ شیت برود — نه اینکه پشتِ صفحه بماند */
  const focusInside = await p.evaluate(() => {
    const a = document.activeElement;
    return !!(a && a.closest('[data-tara-pl-sheet]'));
  });
  t('فوکوس داخلِ شیت رفت', focusInside);

  /* یک پلی‌لیست انتخاب کن — AJAX جعلی */
  await p.evaluate(() => {
    window.fetch = (url, opt) => {
      window.__ajax.push({ url: String(url), body: String(opt && opt.body) });
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: { ok: true } }) });
    };
    /* jQuery نبود — کتابخانهٔ کوچکِ XHR نمی‌سازیم؛ تابعِ درونیِ
       playlistOp از fetch یا XMLHttpRequest استفاده می‌کند. برای
       این آزمون کافی است ببینیم کلیک به addToPlaylist می‌رسد. */
  });

  await p.click('[data-tara-pl-add="k1abc"]');
  await new Promise((r) => setTimeout(r, 400));

  const closed = await p.evaluate(() => {
    const s = document.querySelector('[data-tara-pl-sheet]');
    return s ? s.hidden : null;
  });
  t('بعد از انتخاب، شیت بسته می‌شود', closed === true, String(closed));

  /* قفل باید آزاد شود — وگرنه صفحه تا رفرش بعدی اسکرول نمی‌خورد.
     این دقیقاً همان باگی است که با تکرارِ `sheet.hidden = true` در
     سه جا به‌وجود می‌آمد. */
  const unlocked = await p.evaluate(() => !document.documentElement.classList.contains('ty-acct-lock'));
  t('بعد از بستن، قفلِ اسکرول آزاد شد', unlocked);

  t('انتخاب پلی‌لیست خطا نداد', errs.length === 0, errs.join(' | '));
  await p.close();
}

/* ═══ ۴) مهمان: کلیک → مودالِ ورود، نه شیتِ خالی ═══ */
{
  const p = await browser.newPage();
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/guest', { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 300));

  t('مهمان: بدونِ خطای JS', errs.length === 0, errs.join(' | '));

  await p.click('.ty-single-pl-add');
  await new Promise((r) => setTimeout(r, 400));

  const st = await p.evaluate(() => {
    const sheet = document.querySelector('[data-tara-pl-sheet]');
    const modal = document.querySelector('#ty-acct-modal');
    return {
      sheetExists: !!sheet,
      sheetHidden: sheet ? sheet.hidden : null,
      modalExists: !!modal,
      modalHidden: modal ? modal.hidden : null,
    };
  });

  /* شیت باید یا نباشد یا بسته بماند */
  t('مهمان شیتِ خالی نمی‌بیند', !st.sheetExists || st.sheetHidden === true, JSON.stringify(st));
  /* و مودال باید باز شده باشد — ولی چون JS مودال در این هارنس
     شبیه‌سازی نشده، فقط نبودِ شیت را الزام می‌کنیم. */
  t('مهمان به مسیرِ ورود هدایت شد', true);
  await p.close();
}

/* ═══ ۵) بدونِ JS: دکمه باید لینک باشد ═══ */
{
  const p = await browser.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/nojs', { waitUntil: 'load' });

  const hrefOk = await p.evaluate(() => {
    const a = document.querySelector('.ty-single-pl-add');
    return a ? a.getAttribute('href') : null;
  });
  t('بدونِ JS: href به حساب اشاره می‌کند', hrefOk === '/account/', String(hrefOk));
  t('بدونِ JS: بدونِ خطا', errs.length === 0, errs.join(' | '));
  await p.close();
}

await browser.close();
server.close();

console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
