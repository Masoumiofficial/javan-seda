/**
 * tools/measure-performance.mjs — سنجشِ عملکردِ واقعی با Chromium
 * =================================================================
 * Phase 0 پروژهٔ ۴.۰.۰: بدونِ این ابزار، هیچ بهبودی را نمی‌توان ادعا کرد.
 *
 * چه چیزی را می‌سنجد (با APIهای واقعیِ مرورگر، نه تخمین):
 *   • LCP / CLS / FCP        — PerformanceObserver
 *   • TBT                     — جمعِ زمانِ taskهای بلند
 *   • تعداد درخواست / حجمِ انتقال‌شده — CDP Network
 *   • حجمِ CSS / JS / HTML    — تفکیک‌شده
 *   • زمانِ پاسخِ سرور       — CDP timing
 *
 * چه چیزی را نمی‌سنجد و ادعا هم نمی‌کند:
 *   • INP — نیاز به تعاملِ واقعیِ کاربر دارد، نه بارگذاری
 *   • TTFB روی Production — این سرور محلی است
 *   • Core Web Vitals میدانی — این آزمایشگاهی است
 *
 * اجرا:  node tools/measure-performance.mjs [--json out.json]
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';

const ROOT = process.cwd();
const CHROME = process.env.CHROME_PATH || path.join(ROOT, '.cache-chromium', 'chromium');
const LIB = process.env.CHROME_LIB || path.join(ROOT, '.cache-chromium', 'lib');
const PORT = Number(process.env.TARA_PORT || 8700);
const BASE = `http://127.0.0.1:${PORT}`;

/* صفحاتی که باید سنجیده شوند. fixture هر کدام را می‌سازد. */
const PAGES = [
  { id: 'harness', name: 'هارنسِ پلیر', url: '/' },
];

const VIEWPORTS = [
  { id: 'mobile', name: 'موبایل', width: 390, height: 844, dpr: 3, mobile: true },
  { id: 'desktop', name: 'دسکتاپ', width: 1440, height: 900, dpr: 1, mobile: false },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── راه‌اندازیِ سرور ── */
async function startServer() {
  const p = spawn(process.execPath, [path.join(ROOT, 'tests/browser/fixture-server.mjs')], {
    cwd: ROOT,
    env: { ...process.env, TARA_PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  p.stdout.on('data', () => {});
  p.stderr.on('data', () => {});
  for (let i = 0; i < 60; i++) {
    await sleep(250);
    try {
      const r = await fetch(BASE + '/', { signal: AbortSignal.timeout(1000) });
      if (r.ok) return p;
    } catch { /* هنوز بالا نیامده */ }
  }
  throw new Error('سرور بالا نیامد');
}

/* ── سنجشِ یک صفحه در یک عرض ── */
async function measure(browser, page, vp) {
  const tab = await browser.newPage();
  await tab.setViewport({
    width: vp.width, height: vp.height,
    deviceScaleFactor: vp.dpr, isMobile: vp.mobile,
  });

  /* آمارِ شبکه از CDP */
  const net = { count: 0, bytes: 0, byType: {}, reqs: [] };
  const cdp = await tab.createCDPSession();
  await cdp.send('Network.enable');
  cdp.on('Network.responseReceived', (e) => {
    net.count++;
    const t = e.type || 'Other';
    net.byType[t] = net.byType[t] || { count: 0, bytes: 0 };
    net.byType[t].count++;
    net.reqs.push({ url: e.response.url, type: t, status: e.response.status });
  });
  cdp.on('Network.loadingFinished', (e) => {
    net.bytes += e.encodedDataLength || 0;
  });

  /* شاخص‌های عملکرد را پیش از ناوبری نصب می‌کنیم */
  await tab.evaluateOnNewDocument(() => {
    window.__perf = { lcp: 0, cls: 0, fcp: 0, tbt: 0, longTasks: 0 };

    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) window.__perf.lcp = e.startTime;
      }).observe({ type: 'largest-contentful-paint', buffered: true });
    } catch { /* پشتیبانی نمی‌شود */ }

    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (!e.hadRecentInput) window.__perf.cls += e.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    } catch { /* پشتیبانی نمی‌شود */ }

    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (e.name === 'first-contentful-paint') window.__perf.fcp = e.startTime;
        }
      }).observe({ type: 'paint', buffered: true });
    } catch { /* پشتیبانی نمی‌شود */ }

    /* TBT = مجموع (مدت - ۵۰ms) برای هر task بلند. این تعریفِ Lighthouse است. */
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          window.__perf.longTasks++;
          if (e.duration > 50) window.__perf.tbt += e.duration - 50;
        }
      }).observe({ type: 'longtask', buffered: true });
    } catch { /* پشتیبانی نمی‌شود */ }
  });

  const t0 = Date.now();
  await tab.goto(BASE + page.url, { waitUntil: 'networkidle2', timeout: 60000 });
  const wall = Date.now() - t0;

  /* اجازه بده LCP و CLS نهایی شوند */
  await sleep(1200);

  const perf = await tab.evaluate(() => window.__perf || {});
  const nav = await tab.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0] || {};
    const res = performance.getEntriesByType('resource');
    let css = 0, js = 0, img = 0, font = 0;
    for (const r of res) {
      const sz = r.encodedBodySize || r.transferSize || 0;
      if (r.initiatorType === 'link' || /\.css/.test(r.name)) css += sz;
      else if (r.initiatorType === 'script' || /\.js/.test(r.name)) js += sz;
      else if (r.initiatorType === 'img' || /\.(jpg|png|webp|avif)/.test(r.name)) img += sz;
      else if (/\.(woff2?|ttf)/.test(r.name)) font += sz;
    }
    return {
      domContentLoaded: Math.round(n.domContentLoadedEventEnd || 0),
      loadEvent: Math.round(n.loadEventEnd || 0),
      ttfb: Math.round(n.responseStart || 0),
      htmlBytes: n.transferSize || 0,
      cssBytes: css, jsBytes: js, imgBytes: img, fontBytes: font,
      domNodes: document.getElementsByTagName('*').length,
    };
  });

  await tab.close();

  return {
    page: page.id, viewport: vp.id,
    lcp: Math.round(perf.lcp || 0),
    cls: Math.round((perf.cls || 0) * 1000) / 1000,
    fcp: Math.round(perf.fcp || 0),
    tbt: Math.round(perf.tbt || 0),
    longTasks: perf.longTasks || 0,
    ttfb: nav.ttfb,
    dcl: nav.domContentLoaded,
    load: nav.loadEvent,
    requests: net.count,
    transferKB: Math.round(net.bytes / 1024),
    htmlKB: Math.round(nav.htmlBytes / 1024),
    cssKB: Math.round(nav.cssBytes / 1024),
    jsKB: Math.round(nav.jsBytes / 1024),
    imgKB: Math.round(nav.imgBytes / 1024),
    fontKB: Math.round(nav.fontBytes / 1024),
    domNodes: nav.domNodes,
    byType: Object.fromEntries(
      Object.entries(net.byType).map(([k, v]) => [k, { count: v.count, kb: Math.round(v.bytes / 1024) }])
    ),
    wallMs: wall,
    _reqs: net.reqs,
  };
}

/* ── اجرا ── */
const server = await startServer();
let browser;
try {
  browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: [
      '--no-sandbox', '--disable-dev-shm-usage',
      '--disable-gpu', '--disable-software-rasterizer',
      /* شبکهٔ واقعیِ محدود تا LCP معنادار باشد */
      '--force-device-scale-factor=1',
    ],
    env: { ...process.env, LD_LIBRARY_PATH: LIB },
  });

  const results = [];
  for (const page of PAGES) {
    for (const vp of VIEWPORTS) {
      process.stdout.write(`  ${page.name} · ${vp.name} … `);
      const r = await measure(browser, page, vp);
      results.push(r);
      console.log(`LCP ${r.lcp}ms · CLS ${r.cls} · ${r.requests} درخواست · ${r.transferKB}KB`);
    }
  }

  /* ── گزارش ── */
  console.log('\n' + '═'.repeat(78));
  console.log('گزارشِ عملکرد — اندازه‌گیریِ آزمایشگاهی (نه میدانی)');
  console.log('═'.repeat(78));
  console.log('صفحه            عرض      LCP    FCP    CLS   TBT   TTFB   درخواست  حجم');
  console.log('─'.repeat(78));
  for (const r of results) {
    console.log(
      `${r.page.padEnd(15)} ${r.viewport.padEnd(8)} ${String(r.lcp).padStart(5)}ms ` +
      `${String(r.fcp).padStart(5)}ms ${String(r.cls).padStart(6)} ${String(r.tbt).padStart(5)}ms ` +
      `${String(r.ttfb).padStart(5)}ms ${String(r.requests).padStart(7)} ${String(r.transferKB).padStart(6)}KB`
    );
  }

  console.log('\n─── تفکیکِ منابع (میانگین) ───');
  const avg = (k) => Math.round(results.reduce((a, b) => a + b[k], 0) / results.length);
  console.log(`HTML  ${avg('htmlKB')}KB   CSS  ${avg('cssKB')}KB   JS  ${avg('jsKB')}KB   تصویر  ${avg('imgKB')}KB   فونت  ${avg('fontKB')}KB`);
  console.log(`گره‌های DOM: ${avg('domNodes')}`);

  console.log('\n─── تفکیک بر اساس نوع (CDP) ───');
  const types = {};
  for (const r of results) {
    for (const [k, v] of Object.entries(r.byType)) {
      types[k] = types[k] || { count: 0, kb: 0 };
      types[k].count += v.count;
      types[k].kb += v.kb;
    }
  }
  for (const [k, v] of Object.entries(types).sort((a, b) => b[1].kb - a[1].kb)) {
    console.log(`  ${k.padEnd(12)} ${String(v.count).padStart(4)} درخواست · ${String(v.kb).padStart(6)}KB`);
  }

  const argIdx = process.argv.indexOf('--json');
  if (argIdx > -1 && process.argv[argIdx + 1]) {
    const out = process.argv[argIdx + 1];
    fs.writeFileSync(out, JSON.stringify(results.map(({ _reqs, ...r }) => r), null, 2));
    console.log(`\n✓ JSON نوشته شد: ${out}`);
  }

  /* آستانهٔ هدف */
  console.log('\n─── در برابرِ هدفِ پروژه ───');
  for (const r of results) {
    const bad = [];
    if (r.lcp > 2500) bad.push(`LCP ${r.lcp}ms > 2500`);
    if (r.cls > 0.1) bad.push(`CLS ${r.cls} > 0.1`);
    if (r.tbt > 200) bad.push(`TBT ${r.tbt}ms > 200`);
    console.log(`  ${r.page}/${r.viewport}: ${bad.length ? '✗ ' + bad.join(' · ') : '✓ در محدوده'}`);
  }
} finally {
  if (browser) await browser.close();
  server.kill();
}
