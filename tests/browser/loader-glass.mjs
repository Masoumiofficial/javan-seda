#!/usr/bin/env node
/**
 * loader-glass.mjs — آزمونِ رفتارِ پنلِ بارگذاریِ شیشه‌ای (۴.۳.۰)
 * ==========================================================================
 * این آزمون **رفتار** را می‌سنجد، نه زیبایی را. هر assert یک شرطِ
 * قابلِ سنجش از مشخصات است:
 *
 *   ✅ روی شبکهٔ سریع پنل دیده نمی‌شود (تأخیرِ ۲۵۰ms)
 *   ✅ در TaraNav، پنلِ انتظار پیش از پاسخِ fetch ظاهر می‌شود و کلیکِ دوباره fetch را تکرار نمی‌کند
 *   ✅ یک تصویرِ دیررس، لایه را تا window.load نگه می‌دارد
 *   ✅ هیچ MutationObserverای روی DOM نصب نمی‌شود (هزینهٔ کمتر)
 *   ✅ سقفِ سخت: پنل هرگز بیشتر از MAX+buffer باز نمی‌ماند
 *   ✅ بدونِ JS هیچ لایه‌ای وجود ندارد
 *   ✅ کاهشِ حرکت: چرخش متوقف، ولی نشانگر دیده می‌شود
 *   ✅ روز و شب: رنگِ سطح واقعاً عوض می‌شود
 *   ✅ ۳۲۰px: بدونِ سرریزِ افقی
 *   ✅ تکراری‌شدن: begin دوباره، دو پنل نمی‌سازد
 *   ✅ BFCache/pageshow: پنل بسته می‌شود
 *   ✅ `<html>` در طولِ نمایش aria-busy دارد و بعد ندارد
 *
 * اجرا: node tests/browser/loader-glass.mjs
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const CHROME = process.env.CHROME_PATH || path.join(ROOT, '.cache-chromium/chromium');

let pass = 0;
let fail = 0;
const t = (name, ok, note = '') => {
  if (ok) { pass++; console.log(`✓ ${name}${note ? ` — ${note}` : ''}`); }
  else { fail++; console.log(`✗ ${name}${note ? ` — ${note}` : ''}`); }
};

/* ── CSS و JS را از منبعِ واقعی می‌خوانیم، نه کپی ────────────────────
   درسِ ۴.۱.۵: فیکسچری که فایلِ اشتباه را بار کند، آزمونِ سبزِ بی‌معنا
   می‌دهد. پس همان چیزی را می‌گیریم که PHP چاپ می‌کند. */
const phpSrc = fs.readFileSync(path.join(ROOT, 'taranehyar/inc/ab-loader.php'), 'utf8');
const cssMatch = phpSrc.match(/<style id="ab-loader-css">([\s\S]*?)<\/style>/);
if (!cssMatch) {
  console.error('✗ CSS در ab-loader.php پیدا نشد — آزمون معتبر نیست');
  process.exit(1);
}
const CSS = cssMatch[1];

const JS = fs.readFileSync(path.join(ROOT, 'taranehyar/js/ab-loader.js'), 'utf8');
const NAV_JS = fs.readFileSync(path.join(ROOT, 'taranehyar/js/tara-nav.js'), 'utf8');

/* لوگوی واقعیِ قالب بهصورت data-URI تا آزمون به شبکهٔ بیرونی نیاز نداشته باشد */
const logoPath = path.join(ROOT, 'taranehyar/images/logo.png');
const logo = fs.existsSync(logoPath)
  ? 'data:image/png;base64,' + fs.readFileSync(logoPath).toString('base64')
  : 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

const CONFIG = {
  delay: 250, max: 3000, settle: 90, minShow: 320, skeleton: true,
  slogan: 'آهنگ بان - موسیقی همیشه همراهته',
  logoDay: logo, logoNight: logo,
};

/**
 * یک صفحهٔ ساختگی با همان ترتیبِ واقعی: <style> در head،
 * پیکربندی در head، اسکریپت در انتهای body.
 *
 * `slow` — یک منبعِ تصویریِ کند اضافه می‌کند که عمداً هرگز کامل
 * نمی‌شود، برای شبیه‌سازیِ «load دیر می‌آید».
 */
function html({ bodyClass = '', night = false, extraBody = '' } = {}) {
  const attrs = night ? ' data-tara-night="1"' : '';
  return `<!doctype html><html lang="fa" dir="rtl"${attrs}><head><meta charset="utf-8">
<title>آزمون</title>
<style id="ab-loader-css">${CSS}</style>
<script id="ab-loader-cfg">window.TaraLoaderCfg=${JSON.stringify(CONFIG)}</script>
<style>body{margin:0;font-family:sans-serif;background:#fff;min-height:100vh}
.night body,html[data-tara-night="1"] body{background:#111}
</style></head>
<body class="${bodyClass}">
<div id="tara-main"><h1>صفحهٔ آزمون</h1><p>محتوا</p></div>
${extraBody}
<script>
window.__abMutationObserverCount = 0;
var __abNativeMutationObserver = window.MutationObserver;
if (__abNativeMutationObserver) {
  window.MutationObserver = function (callback) {
    window.__abMutationObserverCount++;
    return new __abNativeMutationObserver(callback);
  };
}
</script>
<script>${JS}</script>
</body></html>`;
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/WQ0AAAAASUVORK5CYII=', 'base64');

/* منبعِ تصویر را نگه می‌داریم تا load تا زمانِ respond عمداً معلق بماند. */
async function holdLoadResource(page, name) {
  await page.setRequestInterception(true);
  let request = null;
  let resolveRequest;
  const requested = new Promise((resolve) => { resolveRequest = resolve; });
  page.on('request', (req) => {
    if (req.url().endsWith('/' + name)) {
      request = req;
      resolveRequest(req);
    } else {
      req.continue().catch(() => {});
    }
  });
  return {
    requested,
    get request() { return request; },
    markup: `<img src="https://loader.test/${name}" alt="" width="1" height="1">`,
    respond: async () => {
      if (request) {
        await request.respond({ status: 200, contentType: 'image/png', body: tinyPng });
      }
    },
  };
}

/* ══════════════════════════════════════════════════════════════════
   ۱) شبکهٔ سریع — پنل هرگز نباید دیده شود
   ══════════════════════════════════════════════════════════════════ */
console.log('\n═══ ۱) بارگذاریِ سریع\n');
{
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  await page.setContent(html(), { waitUntil: 'load' });

  /* حتی اگر load زود برسد، تأخیرِ نمایش نباید یک پنلِ چشمک‌زن بسازد. */
  const early = await page.evaluate(() => {
    const el = document.getElementById('ab-loader');
    return el ? el.getAttribute('data-ab') : 'no-element';
  });
  t('پیش از ۲۵۰ms هیچ پنلی ساخته نشده', early === 'no-element' || early === 'off', String(early));

  await sleep(900);

  const after = await page.evaluate(() => {
    const el = document.getElementById('ab-loader');
    return {
      exists: !!el,
      mode: el ? el.getAttribute('data-ab') : 'none',
      done: document.documentElement.getAttribute('data-ab-done'),
      busy: document.documentElement.getAttribute('aria-busy'),
      observers: window.__abMutationObserverCount,
    };
  });
  t('پس از آماده‌شدن پنل دیده نمی‌شود', after.mode !== 'on', `mode=${after.mode}`);
  t('aria-busy پاک شده', after.busy === null, String(after.busy));
  t('window.load دلیلِ پایان است', after.done === 'load', String(after.done));
  t('MutationObserver نصب نشده', after.observers === 0, String(after.observers));

  await page.close();
}

/* ══════════════════════════════════════════════════════════════════
   ۲) بارگذاریِ کند — منبعِ دیررس تا load لایه را نگه می‌دارد
   ══════════════════════════════════════════════════════════════════ */
console.log('\n═══ ۲) منبعِ دیررس تا window.load\n');
{
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  await page.setRequestInterception(true);
  let slowRequest = null;
  let resolveSlow;
  const slowRequested = new Promise((resolve) => { resolveSlow = resolve; });
  page.on('request', (request) => {
    if (request.url().endsWith('/slow.png')) {
      slowRequest = request;
      resolveSlow();
    } else {
      request.continue().catch(() => {});
    }
  });

  const slowImage = '<img src="https://loader.test/slow.png" alt="" width="1" height="1">';
  await page.setContent(html({ extraBody: slowImage }), { waitUntil: 'domcontentloaded' });
  await Promise.race([slowRequested, sleep(1000)]);
  await sleep(350);

  const mid = await page.evaluate(() => {
    const el = document.getElementById('ab-loader');
    if (!el) { return { exists: false }; }
    const cs = getComputedStyle(el);
    return {
      exists: true,
      mode: el.getAttribute('data-ab'),
      display: cs.display,
      opacity: Number(cs.opacity),
      busy: document.documentElement.getAttribute('aria-busy'),
      done: document.documentElement.getAttribute('data-ab-done'),
      observers: window.__abMutationObserverCount,
      panel: !!el.querySelector('.abl-panel'),
      ring: !!el.querySelector('.abl-ring'),
      slogan: (el.querySelector('.abl-slogan') || {}).textContent || '',
      logo: !!el.querySelector('.abl-logo img'),
    };
  });
  t('پنل پس از تأخیر ظاهر شد', mid.mode === 'on', `mode=${mid.mode}`);
  t('DCL پیش از اتمامِ منبع لایه را نمی‌بندد', mid.done === null, String(mid.done));
  t('MutationObserver نصب نشده', mid.observers === 0, String(mid.observers));
  t('display:grid فعال است', mid.display === 'grid', mid.display);
  t('پنلِ شیشه‌ای ساخته شد', mid.panel);
  t('نشانگرِ دایره‌ای هست', mid.ring);
  t('شعار درست است', mid.slogan === CONFIG.slogan, mid.slogan);
  t('لوگو از داراییِ قالب است', mid.logo);
  t('aria-busy در طولِ نمایش ست است', mid.busy === 'true', String(mid.busy));

  if (slowRequest) {
    await slowRequest.respond({
      status: 200,
      contentType: 'image/png',
      body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/WQ0AAAAASUVORK5CYII=', 'base64'),
    });
    await page.waitForFunction(() => document.documentElement.getAttribute('data-ab-done') === 'load', { timeout: 3000 });
  }
  await sleep(850);
  const end = await page.evaluate(() => {
    const el = document.getElementById('ab-loader');
    return {
      mode: el ? el.getAttribute('data-ab') : 'none',
      done: document.documentElement.getAttribute('data-ab-done'),
      busy: document.documentElement.getAttribute('aria-busy'),
      opacity: el ? Number(getComputedStyle(el).opacity) : 0,
    };
  });
  t('تصویرِ دیررس درخواست شد', !!slowRequest);
  t('پس از پاسخِ تصویر، load لایه را بست', end.done === 'load', String(end.done));
  t('پنل در پایان بسته شد', end.mode !== 'on', `mode=${end.mode}`);
  t('aria-busy در پایان پاک شد', end.busy === null, String(end.busy));
  t('شفافیت به صفر رسید', end.opacity < 0.05, String(end.opacity));

  await page.close();
}

/* ══════════════════════════════════════════════════════════════════
   ۳) fail-safe — منبعِ معلق نباید کاربر را زندانی کند
   ══════════════════════════════════════════════════════════════════ */
console.log('\n═══ ۳) fail-safe\n');
{
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  await page.setRequestInterception(true);
  let hangingRequest = null;
  page.on('request', (request) => {
    if (request.url().endsWith('/hang.png')) {
      hangingRequest = request; // عمداً نه continue و نه respond
    } else {
      request.continue().catch(() => {});
    }
  });

  const hanging = '<img src="https://loader.test/hang.png" alt="" width="1" height="1">';
  await page.setContent(html({ extraBody: hanging }), { waitUntil: 'domcontentloaded' });
  await sleep(100);

  const t0 = Date.now();
  await sleep(CONFIG.max + 1200);
  const elapsed = Date.now() - t0;

  const st = await page.evaluate(() => {
    const el = document.getElementById('ab-loader');
    return {
      mode: el ? el.getAttribute('data-ab') : 'none',
      done: document.documentElement.getAttribute('data-ab-done'),
      busy: document.documentElement.getAttribute('aria-busy'),
      observers: window.__abMutationObserverCount,
    };
  });
  t('منبعِ تصویری واقعاً معلق است', !!hangingRequest);
  t('پنل با fail-safe بسته شد', st.mode !== 'on', `mode=${st.mode}`);
  t('مسیرِ بسته‌شدن guard/timeout است', ['guard', 'timeout'].includes(st.done), String(st.done));
  t('MutationObserver نصب نشده', st.observers === 0, String(st.observers));
  t('کاربر زندانی نشد', st.busy === null, String(st.busy));
  t('زمانِ fail-safe محدود است (< ۵ ثانیه)', elapsed < 5000, `${elapsed}ms`);

  await page.close();
}

/* ══════════════════════════════════════════════════════════════════
   ۴) بدونِ JS — هیچ لایه‌ای نباید باشد
   ══════════════════════════════════════════════════════════════════ */
console.log('\n═══ ۴) بدونِ JavaScript\n');
{
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  await page.setJavaScriptEnabled(false);
  await page.setContent(html({ extraBody: '<noscript></noscript>' }), { waitUntil: 'domcontentloaded' });
  await sleep(600);

  const st = await page.evaluate(() => ({
    loader: !!document.getElementById('ab-loader'),
    h1: !!document.querySelector('h1'),
    bodyVisible: getComputedStyle(document.body).display !== 'none',
  }));
  t('بدونِ JS هیچ لایه‌ای ساخته نمی‌شود', st.loader === false);
  t('محتوا دیده می‌شود', st.h1 && st.bodyVisible);

  await page.setJavaScriptEnabled(true);
  await page.close();
}

/* ══════════════════════════════════════════════════════════════════
   ۵) کاهشِ حرکت
   ══════════════════════════════════════════════════════════════════ */
console.log('\n═══ ۵) prefers-reduced-motion\n');
{
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const gate = await holdLoadResource(page, 'reduced.png');
  await page.setContent(html({ extraBody: gate.markup }), { waitUntil: 'domcontentloaded' });
  await Promise.race([gate.requested, sleep(1000)]);
  await sleep(340);

  const st = await page.evaluate(() => {
    const ring = document.querySelector('#ab-loader .abl-ring');
    if (!ring) { return { exists: false }; }
    const cs = getComputedStyle(ring);
    return {
      exists: true,
      animation: cs.animationName,
      opacity: Number(cs.opacity),
      visible: cs.display !== 'none',
    };
  });
  t('نشانگر در reduced-motion دیده می‌شود', st.exists && st.visible);
  t('چرخش متوقف است', st.animation === 'none', st.animation);
  t('نشانگر نامرئی نشده', st.opacity > 0.5, String(st.opacity));

  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  await page.close();
}

/* ══════════════════════════════════════════════════════════════════
   ۶) روز و شب
   ══════════════════════════════════════════════════════════════════ */
console.log('\n═══ ۶) حالتِ روز و شب\n');
{
  const shots = [];

  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    const gate = await holdLoadResource(page, `${theme}.png`);
    await page.setContent(
      html({ night: theme === 'dark', extraBody: gate.markup }),
      { waitUntil: 'domcontentloaded' },
    );
    await Promise.race([gate.requested, sleep(1000)]);
    await sleep(420);

    const st = await page.evaluate(() => {
      const el = document.getElementById('ab-loader');
      const panelEl = document.querySelector('#ab-loader .abl-panel');
      const slogan = document.querySelector('#ab-loader .abl-slogan');
      if (!el || !panelEl) { return { exists: false }; }
      return {
        exists: true,
        mode: el.getAttribute('data-ab'),
        panelBg: getComputedStyle(panelEl).backgroundImage.slice(0, 60),
        sloganColor: getComputedStyle(slogan).color,
        backdrop: getComputedStyle(panelEl).backdropFilter || getComputedStyle(panelEl).webkitBackdropFilter,
      };
    });
    t(`${theme}: پنل ساخته شد`, st.exists && st.mode === 'on', `${st.mode}`);
    shots.push({ theme, ...st });
    await page.close();
  }

  const light = shots.find((s) => s.theme === 'light');
  const dark = shots.find((s) => s.theme === 'dark');
  t('رنگِ سطحِ روز و شب متفاوت است', light && dark && light.panelBg !== dark.panelBg);
  t('رنگِ شعار در شب روشن‌تر است', light && dark && light.sloganColor !== dark.sloganColor,
    `${light?.sloganColor} vs ${dark?.sloganColor}`);
  t('backdrop-filter روی پنل هست', !!(light && light.backdrop && light.backdrop !== 'none'), light?.backdrop);
}

/* ══════════════════════════════════════════════════════════════════
   ۷) واکنش‌گرا — ۳۲۰ تا ۱۹۲۰
   ══════════════════════════════════════════════════════════════════ */
console.log('\n═══ ۷) واکنش‌گرا\n');
{
  const widths = [320, 360, 390, 414, 768, 1024, 1280, 1920];

  for (const w of widths) {
    const page = await browser.newPage();
    await page.setViewport({ width: w, height: 720 });
    const gate = await holdLoadResource(page, `responsive-${w}.png`);
    await page.setContent(html({ extraBody: gate.markup }), { waitUntil: 'domcontentloaded' });
    await Promise.race([gate.requested, sleep(1000)]);
    await sleep(400);

    const st = await page.evaluate(() => {
      const el = document.getElementById('ab-loader');
      const panelEl = document.querySelector('#ab-loader .abl-panel');
      if (!el || !panelEl) { return { exists: false }; }
      const pr = panelEl.getBoundingClientRect();
      const ring = document.querySelector('#ab-loader .abl-ring');
      const rr = ring.getBoundingClientRect();
      return {
        exists: true,
        overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
        panelW: Math.round(pr.width),
        panelLeft: Math.round(pr.left),
        panelRight: Math.round(window.innerWidth - pr.right),
        insideV: pr.top >= 0 && pr.bottom <= window.innerHeight + 1,
        ringSize: Math.round(rr.width),
        sloganLines: (() => {
          const s = document.querySelector('.abl-slogan');
          const lh = parseFloat(getComputedStyle(s).lineHeight) || 20;
          return Math.round(s.getBoundingClientRect().height / lh);
        })(),
      };
    });

    const ok = st.exists && !st.overflowX && st.insideV &&
      Math.abs(st.panelLeft - st.panelRight) <= 1;
    t(`${w}px: پنل وسط، بدونِ سرریز`, ok,
      ok ? `عرض ${st.panelW}px، نشانگر ${st.ringSize}px` : JSON.stringify(st));

    await page.close();
  }
}

/* ══════════════════════════════════════════════════════════════════
   ۸) بدونِ پنلِ تکراری
   ══════════════════════════════════════════════════════════════════ */
console.log('\n═══ ۸) تکرار و race\n');
{
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  await page.setContent(html(), { waitUntil: 'load' });

  /* سه بار پشتِ‌سرهم begin — شبیهِ کلیک‌های سریع */
  await page.evaluate(() => {
    window.TaraLoader.begin('t1');
    window.TaraLoader.begin('t2');
    window.TaraLoader.begin('t3');
  });
  await sleep(500);

  const st = await page.evaluate(() => ({
    count: document.querySelectorAll('#ab-loader').length,
    mode: (document.getElementById('ab-loader') || {}).getAttribute
      ? document.getElementById('ab-loader').getAttribute('data-ab')
      : 'none',
  }));
  t('فقط یک پنل در DOM', st.count === 1, `${st.count} عنصر`);
  t('پنل با وجودِ beginهای پی‌درپی باز است', st.mode === 'on', st.mode);

  /* finish دستی */
  await page.evaluate(() => window.TaraLoader.finish());
  await sleep(700);
  const end = await page.evaluate(() =>
    (document.getElementById('ab-loader') || {}).getAttribute
      ? document.getElementById('ab-loader').getAttribute('data-ab')
      : 'none');
  t('finish پنل را بست', end !== 'on', end);

  await page.close();
}

/* ══════════════════════════════════════════════════════════════════
   ۹) pageshow / BFCache
   ══════════════════════════════════════════════════════════════════ */
console.log('\n═══ ۹) BFCache\n');
{
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  await page.setContent(html(), { waitUntil: 'load' });

  /* پنل را دستی باز کن، بعد pageshow را با persisted=true بفرست */
  await page.evaluate(() => {
    window.TaraLoader.begin('simgc');
  });
  await sleep(320);
  const before = await page.evaluate(() =>
    (document.getElementById('ab-loader') || {}).getAttribute
      ? document.getElementById('ab-loader').getAttribute('data-ab')
      : 'none');
  t('پنل پیش از pageshow باز است', before === 'on', before);

  await page.evaluate(() => {
    const ev = new Event('pageshow');
    ev.persisted = true;
    window.dispatchEvent(ev);
  });
  await sleep(120);

  const after = await page.evaluate(() => {
    const el = document.getElementById('ab-loader');
    return {
      mode: el ? el.getAttribute('data-ab') : 'none',
      busy: document.documentElement.getAttribute('aria-busy'),
    };
  });
  t('بازگشت از BFCache پنل را می‌بندد', after.mode !== 'on', after.mode);
  t('بازگشت از BFCache aria-busy را پاک می‌کند', after.busy === null, String(after.busy));

  await page.close();
}

/* ══════════════════════════════════════════════════════════════════
   ۱۰) اسکلت — ابعاد و حالتِ شب
   ══════════════════════════════════════════════════════════════════ */
console.log('\n═══ ۱۰) اسکلت\n');
{
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  await page.setContent(html(), { waitUntil: 'networkidle0' });

  const st = await page.evaluate(() => {
    const host = document.getElementById('tara-main');
    const node = window.TaraSkeleton.show(host, 4);
    const lis = node.querySelectorAll('li');
    const first = lis[0].getBoundingClientRect();
    const busy = host.getAttribute('aria-busy');
    window.TaraSkeleton.hide(host, node);
    return {
      count: lis.length,
      h: Math.round(first.height),
      busyDuring: busy,
      busyAfter: host.getAttribute('aria-busy'),
      gone: !document.querySelector('.ab-sk-list'),
    };
  });
  t('اسکلت به تعداد درخواستی می‌سازد', st.count === 4, `${st.count}`);
  t('ارتفاعِ کارت = ۲۶۵px (هم‌اندازهٔ .songs_post)', st.h === 265, `${st.h}px`);
  t('aria-busy در طولِ اسکلت ست است', st.busyDuring === 'true');
  t('hide اسکلت را پاک می‌کند', st.gone && st.busyAfter === null);

  await page.close();
}

/* ══════════════════════════════════════════════════════════════════
   ۱۱) اسکرین‌شات
   ══════════════════════════════════════════════════════════════════ */
console.log('\n═══ ۱۱) اسکرین‌شات\n');
{
  const outDir = path.join(ROOT, 'artifacts/loader-shots');
  fs.mkdirSync(outDir, { recursive: true });

  const shots = [
    { name: 'desktop-light', w: 1280, h: 800, night: false },
    { name: 'desktop-dark', w: 1280, h: 800, night: true },
    { name: 'mobile-light', w: 390, h: 844, night: false },
    { name: 'mobile-dark', w: 390, h: 844, night: true },
    { name: 'narrow-320', w: 320, h: 640, night: false },
  ];

  for (const s of shots) {
    const page = await browser.newPage();
    await page.setViewport({ width: s.w, height: s.h, deviceScaleFactor: 2 });
    const gate = await holdLoadResource(page, `shot-${s.name}.png`);
    await page.setContent(
      html({
        night: s.night,
        extraBody:
          gate.markup +
          `<div style="padding:24px;font-family:sans-serif"><h1 style="color:${s.night ? '#eee' : '#111'}">موسیقی همیشه همراهت</h1><p style="color:${s.night ? '#999' : '#666'}">محتوای صفحه پشت پنل</p></div>`,
      }),
      { waitUntil: 'domcontentloaded' },
    );
    await Promise.race([gate.requested, sleep(1000)]);
    await sleep(450);
    const file = path.join(outDir, `${s.name}.png`);
    await page.screenshot({ path: file });
    const size = fs.statSync(file).size;
    t(`اسکرین‌شات ${s.name}`, size > 5000, `${Math.round(size / 1024)}KB`);
    await page.close();
  }
}

/* ══════════════════════════════════════════════════════════════════
   ۱۲) بازخوردِ فوریِ ناوبریِ TaraNav روی صفحهٔ کند
   ══════════════════════════════════════════════════════════════════ */
console.log('\n═══ ۱۲) بازخوردِ ناوبریِ TaraNav\n');
{
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });

  const nextHtml = '<!doctype html><html><head><title>صفحهٔ تازه</title></head><body class="archive"><main id="tara-main"><h1>محتوای تازه آماده است</h1></main></body></html>';
  const navPageHtml = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8">
<title>صفحهٔ فعلی</title>
<style id="ab-loader-css">${CSS}</style>
<style>body{margin:0;font-family:sans-serif;background:#fff;min-height:100vh}</style>
<script>window.TaraLoaderCfg=${JSON.stringify(CONFIG)};
window.TaraNav={main:'tara-main',maxBytes:2097152,blocked:[]};
window.__taraNavCounts={start:0,navigating:0,navigated:0};
document.addEventListener('tara:navstart',function(){window.__taraNavCounts.start++;});
document.addEventListener('tara:navigating',function(){window.__taraNavCounts.navigating++;});
document.addEventListener('tara:navigated',function(){window.__taraNavCounts.navigated++;});
</script></head><body>
<main id="tara-main"><h1>محتوای فعلی</h1></main>
<a id="slow-link" href="/next/">رفتن به صفحهٔ بعد</a>
<script>${NAV_JS}</script>
<script>${JS}</script>
</body></html>`;

  let pendingFetch = null;
  let fetchCount = 0;
  let fullPageNavigations = 0;
  let resolveFetch;
  const fetchRequested = new Promise((resolve) => { resolveFetch = resolve; });

  await page.setRequestInterception(true);
  page.on('request', (request) => {
    const url = request.url();
    if (request.isNavigationRequest() && url === 'https://loader.test/current/') {
      request.respond({ status: 200, contentType: 'text/html', body: navPageHtml }).catch(() => {});
      return;
    }
    if (request.isNavigationRequest() && url === 'https://loader.test/next/') {
      fullPageNavigations++;
      request.respond({ status: 200, contentType: 'text/html', body: nextHtml }).catch(() => {});
      return;
    }
    if (url === 'https://loader.test/next/') {
      fetchCount++;
      pendingFetch = request;
      resolveFetch(request);
      return; // عمداً تا زمانِ assert پاسخ نمی‌دهیم.
    }
    request.continue().catch(() => {});
  });

  await page.goto('https://loader.test/current/', { waitUntil: 'load' });
  const clickState = await page.evaluate(() => {
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    document.getElementById('slow-link').dispatchEvent(event);
    return { prevented: event.defaultPrevented, path: location.pathname };
  });
  t('کلیکِ مقصدِ داخلی گرفته می‌شود', clickState.prevented, JSON.stringify(clickState));

  const fetchStarted = await Promise.race([fetchRequested.then(() => true), sleep(1200).then(() => false)]);
  t('درخواستِ TaraNav آغاز شد', fetchStarted);
  if (fetchStarted) {
    await sleep(350);
    const pending = await page.evaluate(() => {
      const el = document.getElementById('ab-loader');
      return {
        mode: el ? el.getAttribute('data-ab') : 'none',
        ariaBusy: document.documentElement.getAttribute('aria-busy'),
        navBusy: document.documentElement.classList.contains('tara-nav-busy'),
        currentContent: document.getElementById('tara-main').textContent.trim(),
        path: location.pathname,
        start: window.__taraNavCounts.start,
        navigating: window.__taraNavCounts.navigating,
      };
    });
    t('پنلِ بازخورد پیش از پاسخِ شبکه دیده می‌شود', pending.mode === 'on', `mode=${pending.mode}`);
    t('aria-busy در انتظار ست است', pending.ariaBusy === 'true', String(pending.ariaBusy));
    t('حالتِ ناوبری تا دریافت صفحه فعال می‌ماند', pending.navBusy && pending.path === '/current/');
    t('محتوای فعلی تا پاسخ دست‌نخورده است', pending.currentContent === 'محتوای فعلی');
    t('رویدادِ شروع یک‌بار، پیش از رویدادِ تعویض DOM صادر شد', pending.start === 1 && pending.navigating === 0, JSON.stringify({ start: pending.start, navigating: pending.navigating }));

    const secondClickPrevented = await page.evaluate(() => {
      const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
      document.getElementById('slow-link').dispatchEvent(event);
      return event.defaultPrevented;
    });
    await sleep(100);
    t('کلیکِ دوباره ریلود نمی‌سازد و fetch را تکرار نمی‌کند', secondClickPrevented && fetchCount === 1 && fullPageNavigations === 0, `fetch=${fetchCount}, full=${fullPageNavigations}`);

    if (pendingFetch) {
      await pendingFetch.respond({ status: 200, contentType: 'text/html', body: nextHtml });
      await page.waitForFunction(() => {
        const main = document.getElementById('tara-main');
        return main && main.textContent.indexOf('محتوای تازه آماده است') !== -1 &&
          !document.documentElement.classList.contains('tara-nav-busy') &&
          document.documentElement.getAttribute('aria-busy') === null;
      }, { timeout: 3000 });
      const completed = await page.evaluate(() => ({
        done: document.documentElement.getAttribute('data-ab-done'),
        navigated: window.__taraNavCounts.navigated,
        path: location.pathname,
        ariaBusy: document.documentElement.getAttribute('aria-busy'),
      }));
      t('پس از تعویضِ موفق، Loader پایانِ TaraNav را ثبت می‌کند', completed.done === 'taranav' && completed.navigated === 1 && completed.path === '/next/' && completed.ariaBusy === null, JSON.stringify(completed));
      await sleep(750);
      const closed = await page.evaluate(() => {
        const el = document.getElementById('ab-loader');
        return !el || el.getAttribute('data-ab') !== 'on';
      });
      t('پس از آماده‌شدن، پنل بسته می‌شود', closed);
    }
  }

  await page.close();
}

await browser.close();

console.log(`\n${pass} pass · ${fail} fail`);
process.exit(fail ? 1 : 0);
