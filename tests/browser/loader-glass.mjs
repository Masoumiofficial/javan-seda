#!/usr/bin/env node
/**
 * loader-glass.mjs — آزمونِ مرورگریِ چرخهٔ loader برای v4.5.5
 *
 * این سوئیت رفتار را با Chromium واقعی می‌سنجد: DCL در برابر منابعِ
 * معلق/ناموفق، اجرای دیرهنگام، fail-safe، TaraNav، history/BFCache،
 * reduced-motion و چیدمان. اسکرین‌شات‌ها فقط در حافظه ساخته می‌شوند.
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const CHROME = process.env.CHROME_PATH || path.join(ROOT, '.cache-chromium/chromium');
const CSS_SOURCE = fs.readFileSync(path.join(ROOT, 'taranehyar/inc/ab-loader.php'), 'utf8');
const CSS_MATCH = CSS_SOURCE.match(/<style id="ab-loader-css">([\s\S]*?)<\/style>/);
if (!CSS_MATCH) {
  console.error('✗ CSS در ab-loader.php پیدا نشد — آزمون معتبر نیست');
  process.exit(1);
}
const CSS = CSS_MATCH[1];
const JS = fs.readFileSync(path.join(ROOT, 'taranehyar/js/ab-loader.js'), 'utf8');
const NAV_JS = fs.readFileSync(path.join(ROOT, 'taranehyar/js/tara-nav.js'), 'utf8');

const logoPath = path.join(ROOT, 'taranehyar/images/logo.png');
const logo = fs.existsSync(logoPath)
  ? 'data:image/png;base64,' + fs.readFileSync(logoPath).toString('base64')
  : 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

const CONFIG = {
  delay: 250,
  max: 3000,
  settle: 90,
  minShow: 0,
  skeleton: true,
  slogan: 'آهنگ بان - موسیقی همیشه همراهته',
  logoDay: logo,
  logoNight: logo,
};

let pass = 0;
let fail = 0;
const t = (name, ok, note = '') => {
  if (ok) {
    pass++;
    console.log(`✓ ${name}${note ? ` — ${note}` : ''}`);
  } else {
    fail++;
    console.log(`✗ ${name}${note ? ` — ${note}` : ''}`);
  }
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const raceTimeout = async (promise, ms = 1500) =>
  Promise.race([promise, sleep(ms).then(() => null)]);

function html({
  bodyClass = '',
  night = false,
  extraHead = '',
  extraBody = '',
  beforeLoader = '',
  config = {},
  includeLoader = true,
  domReadyTracking = true,
  suppressLoaderDcl = false,
} = {}) {
  const attrs = night ? ' data-tara-night="1"' : '';
  const cfg = { ...CONFIG, ...config };
  const tracking = domReadyTracking
    ? `window.TaraLoaderCfg.domReady = document.readyState !== 'loading';
if (!window.TaraLoaderCfg.domReady && document.addEventListener) {
  document.addEventListener('DOMContentLoaded', function () {
    window.TaraLoaderCfg.domReady = true;
  }, { once: true });
}`
    : 'window.TaraLoaderCfg.domReady = false;';
  const suppress = suppressLoaderDcl
    ? `<script>
const __abNativeAdd = document.addEventListener.bind(document);
document.addEventListener = function (name, listener, options) {
  if (name === 'DOMContentLoaded') {
    window.__abSuppressedDclListener = true;
    return;
  }
  return __abNativeAdd(name, listener, options);
};
</script>`
    : '';

  return `<!doctype html><html lang="fa" dir="rtl"${attrs}><head><meta charset="utf-8">
<title>آزمونِ loader</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style id="ab-loader-css">${CSS}</style>
<script id="ab-loader-cfg">
window.TaraLoaderCfg = ${JSON.stringify(cfg)};
${tracking}
window.__windowLoaded = false;
window.addEventListener('load', function () { window.__windowLoaded = true; }, { once: true });
window.__abDclAt = null;
window.__abDoneEvents = [];
document.addEventListener('DOMContentLoaded', function () {
  window.__abDclAt = performance.now();
}, { once: true });
const __abRootSet = document.documentElement.setAttribute.bind(document.documentElement);
document.documentElement.setAttribute = function (name, value) {
  if (name === 'data-ab-done') {
    window.__abDoneEvents.push({ reason: String(value), at: performance.now() });
  }
  return __abRootSet(name, value);
};
window.__abMutationObserverCount = 0;
const __abNativeMutationObserver = window.MutationObserver;
if (__abNativeMutationObserver) {
  window.MutationObserver = function (callback) {
    window.__abMutationObserverCount++;
    return new __abNativeMutationObserver(callback);
  };
}
</script>
<style>body{margin:0;font-family:sans-serif;background:#fff;min-height:100vh}
.night body,html[data-tara-night="1"] body{background:#111}</style>
${extraHead}
</head><body class="${bodyClass}">
<div id="tara-main"><h1>صفحهٔ آزمون</h1><p>محتوای پایه</p></div>
${extraBody}
${beforeLoader}
${suppress}
${includeLoader ? `<script>${JS}</script>` : ''}
</body></html>`;
}

function interceptResources(page, holdNames = [], failNames = []) {
  const requests = new Map();
  const waiters = new Map();
  const failed = new Set();
  for (const name of [...holdNames, ...failNames]) {
    waiters.set(name, []);
  }
  const seen = (name, request) => {
    requests.set(name, request);
    for (const resolve of waiters.get(name) || []) resolve(request);
    waiters.set(name, []);
  };
  page.on('request', (request) => {
    let name = '';
    try { name = new URL(request.url()).pathname.split('/').pop(); } catch {}
    if (holdNames.includes(name)) {
      seen(name, request); // عمداً تا پایانِ assertion پاسخ نمی‌دهیم.
      return;
    }
    if (failNames.includes(name)) {
      failed.add(name);
      seen(name, request);
      request.respond({ status: 404, contentType: 'image/png', body: '' }).catch(() => {});
      return;
    }
    request.continue().catch(() => {});
  });
  return {
    request(name) { return requests.get(name) || null; },
    failed(name) { return failed.has(name); },
    waitFor(name, ms = 1500) {
      if (requests.has(name)) return Promise.resolve(requests.get(name));
      return raceTimeout(new Promise((resolve) => {
        const list = waiters.get(name) || [];
        list.push(resolve);
        waiters.set(name, list);
      }), ms);
    },
  };
}

async function snapshot(page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    const el = document.getElementById('ab-loader');
    return {
      mode: el ? el.getAttribute('data-ab') : 'none',
      done: root.getAttribute('data-ab-done'),
      ready: root.getAttribute('data-ab-ready'),
      busy: root.getAttribute('aria-busy'),
      loaded: window.__windowLoaded,
      observers: window.__abMutationObserverCount,
      dclAt: window.__abDclAt,
      doneEvents: window.__abDoneEvents || [],
      loader: window.TaraLoader ? window.TaraLoader._state() : null,
    };
  });
}

function navHtml(label = 'current', scaleFetchTimeout = true) {
  const text = String(label).replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${text}</title><style id="ab-loader-css">${CSS}</style>
<script>
window.TaraLoaderCfg = ${JSON.stringify(CONFIG)};
window.TaraLoaderCfg.domReady = document.readyState !== 'loading';
if (!window.TaraLoaderCfg.domReady) document.addEventListener('DOMContentLoaded', function () {
  window.TaraLoaderCfg.domReady = true;
}, { once: true });
window.TaraNav = { main: 'tara-main', maxBytes: 2097152, blocked: [] };
window.__navEvents = { start: 0, navigating: 0, navigated: 0, failed: 0 };
window.__navFailureSnapshots = [];
['tara:navstart','tara:navigating','tara:navigated','tara:navfailed'].forEach(function (name) {
  document.addEventListener(name, function () {
    var key = name.slice(5);
    if (name === 'tara:navstart') key = 'start';
    if (name === 'tara:navigating') key = 'navigating';
    if (name === 'tara:navigated') key = 'navigated';
    if (name === 'tara:navfailed') key = 'failed';
    window.__navEvents[key]++;
  });
});
${scaleFetchTimeout ? `const __realSetTimeout = window.setTimeout.bind(window);
window.setTimeout = function (callback, delay) {
  return __realSetTimeout(callback, delay === 12000 ? 80 : delay);
};` : ''}
</script></head><body>
<main id="tara-main"><h1>${text}</h1><p>محتوای صفحه</p></main>
<a id="slow-link" href="/next/">صفحهٔ بعد</a>
<a id="fail-link" href="/fail/">صفحهٔ ناموفق</a>
<a id="timeout-link" href="/timeout/">صفحهٔ timeout</a>
<a id="full-link" data-tara-nav="off" href="/full/">بارگذاریِ کامل</a>
<script>${NAV_JS}</script><script>${JS}</script>
<script>document.addEventListener('tara:navfailed', function () {
  var state = {
    done: document.documentElement.getAttribute('data-ab-done'),
    ready: document.documentElement.getAttribute('data-ab-ready'),
    busy: document.documentElement.getAttribute('aria-busy')
  };
  window.__navFailureSnapshots.push(state);
  if (window.__captureNavFailure) window.__captureNavFailure(state);
});</script>
</body></html>`;
}

async function clickLink(page, id) {
  return page.evaluate((linkId) => {
    const link = document.getElementById(linkId);
    if (!link) return false;
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    link.dispatchEvent(event);
    return event.defaultPrevented;
  }, id);
}

const browserEnv = { ...process.env };
if (process.env.CHROME_LIB) {
  browserEnv.LD_LIBRARY_PATH = process.env.CHROME_LIB;
}
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  env: browserEnv,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
});

try {
  /* ۱) بارگذاریِ سریع و دسترسیِ مستقیم */
  console.log('\n═══ ۱) بارگذاریِ سریع / دسترسیِ مستقیم\n');
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    await page.setContent(html(), { waitUntil: 'load' });
    const early = await snapshot(page);
    t('صفحهٔ سریع با DCL آماده می‌شود', early.done === 'domcontentloaded', String(early.done));
    t('نشانهٔ آمادگی از timeout جداست', early.ready === 'true' && early.loader?.ready === true);
    t('مسیرِ سریع پنل را اصلاً نمی‌سازد', early.mode === 'none' && early.loader?.hasPanel === false, early.mode);
    t('aria-busy پس از DCL پاک است', early.busy === null, String(early.busy));
    await page.close();
  }

  /* ۲) تصویر/فونت/اسکریپتِ کند و یک تصویرِ ناموفق */
  console.log('\n═══ ۲) منابعِ مستقلِ معلق یا ناموفق\n');
  {
    const page = await browser.newPage();
    await page.setRequestInterception(true);
    const gate = interceptResources(
      page,
      ['hang.png', 'slow.woff2', 'third-party.js'],
      ['fail.png'],
    );
    const extraHead = `<style>
@font-face{font-family:LoaderPending;src:url('https://loader.test/slow.woff2') format('woff2')}
body{font-family:LoaderPending,sans-serif}
</style><script async src="https://loader.test/third-party.js"></script>`;
    const extraBody = '<img src="https://loader.test/hang.png" width="1" height="1" alt="">' +
      '<img id="failed-resource" src="https://loader.test/fail.png" width="1" height="1" alt="">';
    await page.setContent(html({ extraHead, extraBody }), { waitUntil: 'domcontentloaded' });
    const resourceSeen = await Promise.all([
      gate.waitFor('hang.png'), gate.waitFor('slow.woff2'),
      gate.waitFor('third-party.js'), gate.waitFor('fail.png'),
    ]);
    const state = await snapshot(page);
    const dclToDone = state.doneEvents.length && state.dclAt !== null
      ? state.doneEvents.find((event) => event.reason === 'domcontentloaded')?.at - state.dclAt
      : NaN;
    t('DCL هنگامِ معلق‌بودنِ تصویر/فونت/اسکریپت پایان می‌دهد',
      state.done === 'domcontentloaded' && state.ready === 'true', String(state.done));
    t('سه درخواستِ کند هنوز پاسخ نگرفته‌اند',
      resourceSeen.slice(0, 3).every(Boolean) && !state.loaded,
      `pending=${resourceSeen.slice(0, 3).filter(Boolean).length}, load=${state.loaded}`);
    t('شکستِ تصویر مانعِ آمادگی نیست',
      gate.failed('fail.png') && state.done === 'domcontentloaded');
    t('loader روی DOM، MutationObserver نصب نمی‌کند', state.observers === 0, String(state.observers));
    t('فاصلهٔ اندازه‌گیری‌شدهٔ DCL تا ثبتِ پایان زیر 100ms است',
      Number.isFinite(dclToDone) && dclToDone >= 0 && dclToDone < 100,
      `${dclToDone.toFixed(2)}ms`);
    t('لودر در این صفحهٔ سریع ساخته نشده است', state.mode === 'none');
    await page.close();
  }

  /* ۳) جاوااسکریپتِ loader پس از DCL و پیش از window.load */
  console.log('\n═══ ۳) اجرایِ دیرهنگامِ JavaScript\n');
  {
    const page = await browser.newPage();
    await page.setRequestInterception(true);
    const gate = interceptResources(page, ['late-hang.png']);
    await page.setContent(html({
      extraBody: '<img src="https://loader.test/late-hang.png" width="1" height="1" alt="">',
      includeLoader: false,
    }), { waitUntil: 'domcontentloaded' });
    const request = await gate.waitFor('late-hang.png');
    await page.evaluate(JS);
    await page.waitForFunction(() =>
      document.documentElement.getAttribute('data-ab-done') === 'domcontentloaded',
    { timeout: 1000 });
    const state = await snapshot(page);
    t('نشانگرِ head ثابت می‌کند DCL پیش‌تر رخ داده',
      request && state.dclAt !== null && state.loaded === false);
    t('اسکریپتِ دیررس فوراً آماده را می‌بیند',
      state.done === 'domcontentloaded' && state.ready === 'true' && state.mode === 'none');
    t('اجرایِ دیررس به window.load وابسته نیست', !state.loaded, String(state.loaded));
    await page.close();
  }

  /* ۴) سقفِ اضطراری بدونِ جعلِ آمادگی */
  console.log('\n═══ ۴) fail-safe مستقل از آمادگی\n');
  {
    const page = await browser.newPage();
    await page.setContent(html({
      config: { delay: 25, max: 500, settle: 35 },
      domReadyTracking: false,
      suppressLoaderDcl: true,
    }), { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__abSuppressedDclListener === true, { timeout: 1000 });
    await page.waitForFunction(() =>
      document.documentElement.getAttribute('data-ab-done') === 'timeout',
    { timeout: 1500 });
    await sleep(300);
    const state = await snapshot(page);
    t('guard پس از حدود 500ms اجرا شد', state.done === 'timeout', String(state.done));
    t('timeout آمادگی را false نگه می‌دارد',
      state.ready === 'false' && state.loader?.ready === false);
    t('پنل بسته و aria-busy پاک است', state.mode !== 'on' && state.busy === null,
      `mode=${state.mode}, busy=${state.busy}`);
    await page.close();
  }

  /* ۵) بی‌جاوااسکریپت و خطایِ نامرتبطِ JS */
  console.log('\n═══ ۵) بدونِ JS و خطایِ JavaScript\n');
  {
    const page = await browser.newPage();
    await page.setJavaScriptEnabled(false);
    await page.setContent(html(), { waitUntil: 'domcontentloaded' });
    const noJs = await page.evaluate(() => ({
      loader: !!document.getElementById('ab-loader'),
      content: !!document.querySelector('#tara-main h1'),
    }));
    t('بدونِ JS لایه ساخته نمی‌شود و محتوا می‌ماند', !noJs.loader && noJs.content);
    await page.close();

    const errorPage = await browser.newPage();
    const errors = [];
    errorPage.on('pageerror', (error) => errors.push(error.message));
    await errorPage.setContent(html({
      beforeLoader: '<script>throw new Error("unrelated fixture error");</script>',
    }), { waitUntil: 'domcontentloaded' });
    const errorState = await snapshot(errorPage);
    t('خطایِ یک اسکریپتِ دیگر، loader را از کار نمی‌اندازد',
      errors.some((message) => message.includes('unrelated fixture error')) &&
      errorState.done === 'domcontentloaded' && errorState.ready === 'true',
      errors[0] || 'no pageerror');
    await errorPage.close();
  }

  /* ۶) reduced motion */
  console.log('\n═══ ۶) prefers-reduced-motion\n');
  {
    const page = await browser.newPage();
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.setContent(html({ config: { delay: 20 } }), { waitUntil: 'load' });
    await page.evaluate(() => window.TaraLoader.begin('reduced-motion'));
    await page.waitForFunction(() => {
      const el = document.getElementById('ab-loader');
      return el && el.getAttribute('data-ab') === 'on';
    }, { timeout: 1000 });
    const motion = await page.evaluate(() => {
      const ring = document.querySelector('#ab-loader .abl-ring');
      const panel = document.querySelector('#ab-loader .abl-panel');
      return {
        animation: getComputedStyle(ring).animationName,
        opacity: Number(getComputedStyle(ring).opacity),
        transition: getComputedStyle(panel).transitionDuration,
      };
    });
    t('نشانگر در reduced-motion دیده می‌شود', motion.opacity > 0.5, String(motion.opacity));
    t('چرخش و transition غیرفعال‌اند', motion.animation === 'none' && motion.transition === '0s',
      `${motion.animation}/${motion.transition}`);
    await page.close();
  }

  /* ۷) هویتِ روز/شب و مقادیرِ CSS */
  console.log('\n═══ ۷) روز/شب و CSS شیشه‌ای\n');
  {
    const appearance = {};
    for (const mode of ['light', 'dark']) {
      const page = await browser.newPage();
      await page.setViewport({ width: 1280, height: 800 });
      await page.setContent(html({ night: mode === 'dark', config: { delay: 15 } }), { waitUntil: 'load' });
      await page.evaluate(() => window.TaraLoader.begin('appearance'));
      await page.waitForFunction(() => {
        const el = document.getElementById('ab-loader');
        return el && el.getAttribute('data-ab') === 'on';
      }, { timeout: 1000 });
      appearance[mode] = await page.evaluate(() => ({
        panel: getComputedStyle(document.querySelector('#ab-loader .abl-panel')).backgroundImage,
        slogan: getComputedStyle(document.querySelector('#ab-loader .abl-slogan')).color,
        overlayBlur: getComputedStyle(document.getElementById('ab-loader')).backdropFilter,
        panelBlur: getComputedStyle(document.querySelector('#ab-loader .abl-panel')).backdropFilter,
        shadow: getComputedStyle(document.querySelector('#ab-loader .abl-panel')).boxShadow,
      }));
      await page.close();
    }
    t('روز و شب سطح و شعارِ متفاوت دارند',
      appearance.light.panel !== appearance.dark.panel && appearance.light.slogan !== appearance.dark.slogan);
    t('بلورِ overlay و پنل به مقادیرِ محدود کاهش یافته',
      appearance.light.overlayBlur.includes('blur(3px)') && appearance.light.panelBlur.includes('blur(12px)'),
      `${appearance.light.overlayBlur}; ${appearance.light.panelBlur}`);
    t('سایهٔ روز و شب کوتاه و ثابت است',
      (appearance.light.shadow.match(/rgba\(/g) || []).length === 2 &&
      (appearance.dark.shadow.match(/rgba\(/g) || []).length === 2);
  }

  /* ۸) عرض‌هایِ باریک و موبایل */
  console.log('\n═══ ۸) واکنش‌گرایی و موبایل\n');
  {
    for (const width of [320, 360, 390, 414, 768, 1024, 1280, 1920]) {
      const page = await browser.newPage();
      await page.setViewport({
        width,
        height: 720,
        isMobile: width <= 414,
        hasTouch: width <= 414,
        deviceScaleFactor: width <= 414 ? 2 : 1,
      });
      await page.setContent(html({ config: { delay: 10 } }), { waitUntil: 'load' });
      await page.evaluate(() => window.TaraLoader.begin('responsive'));
      await page.waitForFunction(() => {
        const el = document.getElementById('ab-loader');
        return el && el.getAttribute('data-ab') === 'on';
      }, { timeout: 1000 });
      const layout = await page.evaluate(() => {
        const panel = document.querySelector('#ab-loader .abl-panel').getBoundingClientRect();
        return {
          width: innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          left: panel.left,
          right: innerWidth - panel.right,
          inside: panel.top >= 0 && panel.bottom <= innerHeight + 1,
        };
      });
      t(`${width}px: پنل وسط و بدونِ سرریز`,
        layout.scrollWidth <= width + 1 && Math.abs(layout.left - layout.right) <= 1 && layout.inside,
        `margin=${layout.left.toFixed(1)}/${layout.right.toFixed(1)}`);
      await page.close();
    }
  }

  /* ۹) شروع‌هایِ پیاپی و لغوِ تایمرِ قدیمی */
  console.log('\n═══ ۹) ناوبریِ سریع و race\n');
  {
    const page = await browser.newPage();
    await page.setContent(html({ config: { delay: 25, max: 1200, settle: 20 } }), { waitUntil: 'load' });
    await page.evaluate(() => {
      window.TaraLoader.begin('rapid-1');
      window.TaraLoader.begin('rapid-2');
      window.TaraLoader.begin('rapid-3');
    });
    await sleep(80);
    const active = await snapshot(page);
    t('سه begin فقط یک پنل می‌سازند', active.loader?.hasPanel === true && active.mode === 'on');
    t('دورهٔ تازه آماده تلقی نمی‌شود', active.ready === 'false' && active.loader?.ready === false);
    await page.evaluate(() => window.TaraLoader.finish());
    await sleep(320);
    const closed = await snapshot(page);
    t('finish دستی پنل را می‌بندد و پایان را ثبت می‌کند',
      closed.done === 'manual' && closed.ready === 'true' && closed.mode !== 'on');
    await page.close();
  }

  /* ۱۰) Back/Forward و بازگشتِ BFCache */
  console.log('\n═══ ۱۰) history و BFCache\n');
  {
    const page = await browser.newPage();
    await page.setRequestInterception(true);
    let fullLoads = 0;
    page.on('request', (request) => {
      let pathname = '';
      try { pathname = new URL(request.url()).pathname; } catch {}
      if (request.isNavigationRequest() && pathname === '/bfcache-a/') {
        fullLoads++;
        request.respond({ status: 200, contentType: 'text/html', body: html({ config: { delay: 10, max: 1000 } }) }).catch(() => {});
      } else if (request.isNavigationRequest() && pathname === '/bfcache-b/') {
        fullLoads++;
        request.respond({ status: 200, contentType: 'text/html', body: '<!doctype html><html><head><title>دوم</title></head><body>صفحهٔ دوم</body></html>' }).catch(() => {});
      } else {
        request.continue().catch(() => {});
      }
    });
    await page.goto('https://loader.test/bfcache-a/', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => window.TaraLoader.begin('before-bfcache'));
    await page.waitForFunction(() => {
      const el = document.getElementById('ab-loader');
      return el && el.getAttribute('data-ab') === 'on';
    }, { timeout: 1000 });
    await page.goto('https://loader.test/bfcache-b/', { waitUntil: 'domcontentloaded' });
    await page.goBack({ waitUntil: 'domcontentloaded', timeout: 5000 });
    await page.waitForFunction(() => location.pathname === '/bfcache-a/', { timeout: 3000 });
    let restored = await snapshot(page);
    const restoredPath = await page.evaluate(() => location.pathname);
    const realPersisted = restored.done === 'bfcache';
    t('بازگشتِ واقعی، مسیر را بازیابی می‌کند و لایه را باز نمی‌گذارد',
      restoredPath === '/bfcache-a/' && restored.mode !== 'on', restoredPath);
    if (!realPersisted) {
      /* اگر Chromiumِ میزبان BFCache را خاموش کرده باشد، شاخهٔ persisted
         با PageTransitionEvent واقعی از همان صفحه به‌صورت قطعی سنجیده می‌شود. */
      await page.evaluate(() => {
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
      });
      restored = await snapshot(page);
    }
    t('مسیرِ pageshow(persisted) تایمرها را پاک و ready را درست ثبت می‌کند',
      restored.done === 'bfcache' && restored.ready === 'true' && restored.mode !== 'on',
      realPersisted ? 'رویدادِ مرورگر persisted بود' : 'شاخه با PageTransitionEvent سنجیده شد');
    t('navigationهایِ کاملِ رفت/برگشت انجام شدند', fullLoads >= 2, String(fullLoads));
    await page.close();
  }

  /* ۱۱) اسکلت و قاب‌هایِ دیداری (بدونِ نوشتنِ فایلِ اسکرین‌شات) */
  console.log('\n═══ ۱۱) اسکلت و نمایِ دیداری\n');
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await page.setContent(html({ config: { delay: 10 } }), { waitUntil: 'load' });
    const skeleton = await page.evaluate(() => {
      const host = document.getElementById('tara-main');
      const node = window.TaraSkeleton.show(host, 4);
      const cards = [...node.querySelectorAll('li')];
      const height = Math.round(cards[0].getBoundingClientRect().height);
      const busyDuring = host.getAttribute('aria-busy');
      window.TaraSkeleton.hide(host, node);
      return {
        count: cards.length,
        height,
        busyDuring,
        busyAfter: host.getAttribute('aria-busy'),
        gone: !document.querySelector('.ab-sk-list'),
      };
    });
    t('اسکلت اندازه و aria-busy را حفظ می‌کند',
      skeleton.count === 4 && skeleton.height === 265 && skeleton.busyDuring === 'true' &&
      skeleton.busyAfter === null && skeleton.gone,
      `${skeleton.count} cards · ${skeleton.height}px`);

    const visual = [];
    for (const scene of [
      { width: 1280, height: 800, night: false },
      { width: 390, height: 844, night: true },
      { width: 320, height: 640, night: false },
    ]) {
      await page.setViewport({ width: scene.width, height: scene.height, deviceScaleFactor: 1 });
      await page.setContent(html({ night: scene.night, config: { delay: 10 } }), { waitUntil: 'load' });
      await page.evaluate(() => window.TaraLoader.begin('in-memory-screenshot'));
      await page.waitForFunction(() => {
        const el = document.getElementById('ab-loader');
        return el && el.getAttribute('data-ab') === 'on';
      }, { timeout: 1000 });
      const png = await page.screenshot({ type: 'png' });
      visual.push(png.length);
    }
    t('سه قابِ روز/شب/موبایل در حافظه رندر شدند', visual.every((bytes) => bytes > 5000),
      visual.map((bytes) => `${Math.round(bytes / 1024)}KB`).join(' · '));
    await page.close();
  }

  /* ۱۲) TaraNav: موفقیت، کلیکِ تکراری، history و failure/timeout */
  console.log('\n═══ ۱۲) چرخهٔ واقعیِ TaraNav\n');
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await page.setRequestInterception(true);

    const nextHtml = '<!doctype html><html><head><title>صفحهٔ بعد</title></head><body class="archive"><main id="tara-main"><h1>محتوای تازه آماده است</h1></main></body></html>';
    const failedFallback = navHtml('fallback after AJAX failure', true);
    const timeoutFallback = navHtml('fallback after AJAX timeout', true);
    let nextFetchCount = 0;
    let currentFetchCount = 0;
    let failFetchCount = 0;
    let timeoutFetchCount = 0;
    let failFullRequest = null;
    let timeoutFullRequest = null;
    let resolveNext;
    let resolveFailFull;
    let resolveTimeoutFetch;
    let resolveTimeoutFull;
    const nextRequested = new Promise((resolve) => { resolveNext = resolve; });
    const failFullRequested = new Promise((resolve) => { resolveFailFull = resolve; });
    const timeoutRequested = new Promise((resolve) => { resolveTimeoutFetch = resolve; });
    const timeoutFullRequested = new Promise((resolve) => { resolveTimeoutFull = resolve; });
    const failureSnapshots = [];
    await page.exposeFunction('__captureNavFailure', (state) => failureSnapshots.push(state));
    const waitForFailureSnapshot = async (index, ms = 1500) => {
      const deadline = Date.now() + ms;
      while (failureSnapshots.length <= index && Date.now() < deadline) await sleep(10);
      return failureSnapshots[index] || null;
    };

    page.on('request', (request) => {
      let pathname = '';
      try { pathname = new URL(request.url()).pathname; } catch {}
      const navigation = request.isNavigationRequest();
      if (navigation) {
        if (pathname === '/current/') {
          request.respond({ status: 200, contentType: 'text/html', body: navHtml('محتوای فعلی', false) }).catch(() => {});
          return;
        }
        if (pathname === '/next/') {
          request.respond({ status: 200, contentType: 'text/html', body: nextHtml }).catch(() => {});
          return;
        }
        if (pathname === '/fail/') {
          failFullRequest = request;
          resolveFailFull(request);
          return;
        }
        if (pathname === '/timeout/') {
          timeoutFullRequest = request;
          resolveTimeoutFull(request);
          return;
        }
      } else {
        if (pathname === '/next/') {
          nextFetchCount++;
          resolveNext(request);
          return; // پاسخ پس از بررسیِ loader داده می‌شود.
        }
        if (pathname === '/current/') {
          currentFetchCount++;
          request.respond({ status: 200, contentType: 'text/html', body: navHtml('محتوای فعلی', false) }).catch(() => {});
          return;
        }
        if (pathname === '/fail/') {
          failFetchCount++;
          request.respond({ status: 503, contentType: 'text/html', body: 'fixture failure' }).catch(() => {});
          return;
        }
        if (pathname === '/timeout/') {
          timeoutFetchCount++;
          resolveTimeoutFetch(request);
          return; // timerِ 12s در فیکسچر به 80ms مقیاس شده است.
        }
      }
      request.continue().catch(() => {});
    });

    await page.goto('https://loader.test/current/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() =>
      document.documentElement.getAttribute('data-ab-done') === 'domcontentloaded',
    { timeout: 1500 });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() =>
      document.documentElement.getAttribute('data-ab-ready') === 'true',
    { timeout: 1500 });
    const refreshed = await page.evaluate(() => ({
      path: location.pathname,
      done: document.documentElement.getAttribute('data-ab-done'),
      nav: !!window.TaraNav,
      events: window.__navEvents || null,
    }));
    t('دسترسیِ مستقیم و refresh با DCL آماده می‌شوند',
      refreshed.path === '/current/' && refreshed.done === 'domcontentloaded' &&
      refreshed.nav && refreshed.events !== null, JSON.stringify(refreshed));

    const firstClick = await clickLink(page, 'slow-link');
    const nextRequest = await raceTimeout(nextRequested, 1500);
    t('کلیکِ داخلی آغاز و پیش از fetch علامت‌گذاری می‌شود', firstClick && !!nextRequest);
    if (nextRequest) {
      await sleep(330);
      const pending = await page.evaluate(() => ({
        mode: document.getElementById('ab-loader')?.getAttribute('data-ab') || 'none',
        busy: document.documentElement.getAttribute('aria-busy'),
        navBusy: document.documentElement.classList.contains('tara-nav-busy'),
        content: document.querySelector('#tara-main h1')?.textContent || '',
        path: location.pathname,
        starts: window.__navEvents ? window.__navEvents.start : null,
      }));
      t('درخواستِ کند پیش از پاسخ، پنل و aria-busy را نشان می‌دهد',
        pending.mode === 'on' && pending.busy === 'true' && pending.navBusy &&
        pending.content === 'محتوای فعلی' && pending.path === '/current/' && pending.starts === 1,
        JSON.stringify(pending));
      const secondClick = await clickLink(page, 'slow-link');
      await sleep(80);
      t('کلیکِ سریعِ دوم fetch یا ناوبری را تکرار نمی‌کند',
        secondClick && nextFetchCount === 1, `fetch=${nextFetchCount}`);
      await nextRequest.respond({ status: 200, contentType: 'text/html', body: nextHtml });
      await page.waitForFunction(() => location.pathname === '/next/' &&
        document.querySelector('#tara-main h1')?.textContent === 'محتوای تازه آماده است' &&
        document.documentElement.getAttribute('data-ab-done') === 'taranav',
      { timeout: 2000 });
      const success = await snapshot(page);
      t('tara:navigated با موفقیت و آمادهٔ واقعی پایان می‌دهد',
        success.ready === 'true' && success.busy === null && success.loader?.ready === true,
        `${success.done}/${success.ready}`);

      await page.evaluate(() => history.back());
      await page.waitForFunction(() => location.pathname === '/current/' &&
        document.querySelector('#tara-main h1')?.textContent === 'محتوای فعلی' &&
        document.documentElement.getAttribute('data-ab-done') === 'taranav',
      { timeout: 2000 });
      t('Back از مسیرِ TaraNav محتوایِ قبلی را بازیابی می‌کند',
        await page.evaluate(() => window.__navEvents?.navigated === 2) && currentFetchCount === 1,
        `current fetch=${currentFetchCount}`);

      await page.evaluate(() => history.forward());
      await page.waitForFunction(() => location.pathname === '/next/' &&
        document.querySelector('#tara-main h1')?.textContent === 'محتوای تازه آماده است' &&
        document.documentElement.getAttribute('data-ab-done') === 'taranav',
      { timeout: 2000 });
      t('Forward از cacheِ TaraNav باز می‌گردد',
        await page.evaluate(() => window.__navEvents?.navigated === 3) && nextFetchCount === 1,
        `next fetch=${nextFetchCount}`);

      await clickLink(page, 'fail-link');
      const failNavigation = await raceTimeout(failFullRequested, 2000);
      if (failNavigation) {
        const failureState = await waitForFailureSnapshot(0);
        t('شکستِ AJAX پیش از navigation، ready=false ثبت می‌کند',
          failureState?.done === 'navfailed' && failureState.ready === 'false' && failureState.busy === null,
          failureState ? `${failureState.done}/${failureState.ready}` : 'event snapshot missing');
        await failNavigation.respond({ status: 200, contentType: 'text/html', body: failedFallback });
        await page.waitForFunction(() => location.pathname === '/fail/' &&
          document.documentElement.getAttribute('data-ab-ready') === 'true',
        { timeout: 2000 });
        t('fallbackِ کامل پس از شکست با DCL آماده می‌شود',
          await page.evaluate(() => document.documentElement.getAttribute('data-ab-done') === 'domcontentloaded'));
      } else {
        t('درخواستِ کامل پس از شکستِ AJAX آغاز شد', false, `fetch failure=${failFetchCount}`);
      }

      const timeoutClick = await clickLink(page, 'timeout-link');
      const stalledFetch = await raceTimeout(timeoutRequested, 1500);
      const timeoutNavigation = await raceTimeout(timeoutFullRequested, 2000);
      if (stalledFetch && timeoutNavigation) {
        const timeoutState = await waitForFailureSnapshot(1);
        t('timeoutِ واقعیِ fetch به navfailed می‌رسد، نه ready جعلی',
          timeoutClick && timeoutFetchCount === 1 && timeoutState?.done === 'navfailed' &&
          timeoutState.ready === 'false', timeoutState ? `${timeoutState.done}/${timeoutState.ready}` : 'event snapshot missing');
        await timeoutNavigation.respond({ status: 200, contentType: 'text/html', body: timeoutFallback });
        await page.waitForFunction(() => location.pathname === '/timeout/' &&
          document.documentElement.getAttribute('data-ab-ready') === 'true',
        { timeout: 2000 });
        t('پس از timeout، بارگذاریِ کاملِ مقصد به DCL ختم می‌شود',
          await page.evaluate(() => document.documentElement.getAttribute('data-ab-done') === 'domcontentloaded'));
      } else {
        t('timeoutِ TaraNav به fallbackِ کامل می‌رسد', false,
          `click=${timeoutClick}, fetch=${!!stalledFetch}, full=${!!timeoutNavigation}`);
      }
    }
    await page.close();
  }
} finally {
  await browser.close();
}

console.log(`\n${pass} pass · ${fail} fail`);
process.exitCode = fail ? 1 : 0;
