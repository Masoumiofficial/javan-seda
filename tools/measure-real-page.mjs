/**
 * tools/measure-real-page.mjs — سنجشِ عملکرد با فایل‌های **جدا**
 * =================================================================
 * چرا این ابزار لازم است؟
 *   هارنسِ فعلی (`build-harness.mjs`) همهٔ CSS و JS را **inline** می‌گذارد.
 *   نتیجه: در سنجشِ شبکه ۰KB CSS و ۰KB JS گزارش می‌شود — که با سایتِ
 *   واقعی هیچ شباهتی ندارد و هر «بهبود» بر مبنای آن بی‌معناست.
 *
 * این ابزار همان مارک‌آپِ هارنس را می‌گیرد، ولی CSS و JS را مثلِ
 * WordPress با تگ <link> و <script src> **جدا** سرو می‌کند. بعد
 * اندازه می‌گیرد چه چیزی واقعاً دانلود می‌شود.
 *
 * محدودیت‌های صادقانه:
 *   • WordPress نیست — هیچ کوئری، هیچ hook، هیچ افزونه‌ای.
 *     پس TTFB و زمانِ PHP این‌جا **بی‌معنا** است.
 *   • WP Rocket نیست. اثرِ Minify/Combine/Remove-Unused-CSS سنجیده نمی‌شود.
 *   • فقط منابعی سنجیده می‌شوند که قالب enqueue می‌کند — همان‌ها که
 *     در سایتِ واقعی هم بار می‌شوند.
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';

const ROOT = process.cwd();
const TPL = path.join(ROOT, 'taranehyar');
const CHROME = process.env.CHROME_PATH || path.join(ROOT, '.cache-chromium', 'chromium');
const LIB = process.env.CHROME_LIB || path.join(ROOT, '.cache-chromium', 'lib');
const PORT = Number(process.env.TARA_PORT || 8710);
const BASE = `http://127.0.0.1:${PORT}`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── فهرستِ دارایی‌ها: همان چیزی که functions.php enqueue می‌کند ──
   ترتیب مهم است: base → ui → صفحه‌محور. */
const ASSETS = {
  css: [
    '/css/style.min.css',       // پایه (همیشه)
    '/css/tara-ui.min.css',     // لایهٔ رابط (همیشه)
    '/css/ab-ui.min.css',       // کامپوننت‌های مشترک
    '/css/icofont.min.css',     // آیکون‌ها
  ],
  js: [
    '/js/tara-player.js',       // پلیر
    '/js/scripts.js',           // عمومی
  ],
};

/* ── ساختِ صفحهٔ آزمون ── */
function buildPage() {
  const harness = path.join(ROOT, 'tests/fixtures/browser/index.html');
  if (!fs.existsSync(harness)) {
    throw new Error('هارنس نیست — اول: node tests/browser/build-harness.mjs');
  }
  let html = fs.readFileSync(harness, 'utf8');

  /* <style>های inline را بیرون بکش و به فایل جدا ببر */
  let inlineCss = '';
  html = html.replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (_, css) => {
    inlineCss += css;
    return '';
  });

  /* <script>های inline که پلیر را راه می‌اندازند را نگه دار — آن‌ها
     منطقِ صفحه‌اند، نه فایلِ دارایی. فقط src‌دارها را جدا کن. */
  const links = ASSETS.css
    .map((f) => `<link rel="stylesheet" href="${f}">`)
    .join('\n');
  const scripts = ASSETS.js
    .map((f) => `<script src="${f}" defer></script>`)
    .join('\n');

  /* CSS درون‌خطیِ خودِ هارنس (مارک‌آپ را قابلِ دیدن می‌کند) می‌ماند،
     ولی به شکلِ فایل جدا تا حجمش سنجیده شود. */
  fs.writeFileSync(path.join(ROOT, '.measure-inline.css'), inlineCss);
  const inlineLink = '<link rel="stylesheet" href="/__harness.css">';

  html = html.replace('</head>', `${links}\n${inlineLink}\n</head>`);
  html = html.replace('</body>', `${scripts}\n</body>`);
  return html;
}

/* ── سرور ── */
const MIME = { '.css': 'text/css', '.js': 'text/javascript', '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.png': 'image/png' };
let pageHtml = '';

const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, BASE).pathname);

  if (p === '/' || p === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(pageHtml);
  }
  if (p === '/__harness.css') {
    res.writeHead(200, { 'Content-Type': 'text/css' });
    return res.end(fs.readFileSync(path.join(ROOT, '.measure-inline.css')));
  }
  if (p.startsWith('/media/')) {
    const f = path.join(ROOT, 'tests/browser/media', path.basename(p));
    if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
    res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': fs.statSync(f).size });
    return fs.createReadStream(f).pipe(res);
  }
  if (p === '/poster.jpg') {
    const f = path.join(ROOT, 'tests/browser/media/poster.jpg');
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': fs.statSync(f).size });
    return fs.createReadStream(f).pipe(res);
  }

  /* فایل‌های قالب */
  const f = path.join(TPL, p);
  if (fs.existsSync(f) && fs.statSync(f).isFile()) {
    const ext = path.extname(f);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    return fs.createReadStream(f).pipe(res);
  }
  res.writeHead(404); res.end('not found');
});

/* ── سنجش ── */
const VIEWPORTS = [
  { id: 'mobile', width: 390, height: 844, dpr: 3, mobile: true },
  { id: 'desktop', width: 1440, height: 900, dpr: 1, mobile: false },
];

async function measure(browser, vp) {
  const tab = await browser.newPage();
  await tab.setViewport({ width: vp.width, height: vp.height, deviceScaleFactor: vp.dpr, isMobile: vp.mobile });

  const net = { count: 0, bytes: 0, byType: {}, reqs: [] };
  const cdp = await tab.createCDPSession();
  await cdp.send('Network.enable');
  cdp.on('Network.responseReceived', (e) => {
    net.count++;
    const t = e.type || 'Other';
    net.byType[t] = net.byType[t] || { count: 0, bytes: 0 };
    net.byType[t].count++;
    net.reqs.push({ url: e.response.url.replace(BASE, ''), type: t, status: e.response.status });
  });
  cdp.on('Network.loadingFinished', (e) => { net.bytes += e.encodedDataLength || 0; });

  await tab.evaluateOnNewDocument(() => {
    window.__perf = { lcp: 0, cls: 0, fcp: 0, tbt: 0, longTasks: 0, shifts: [] };
    try {
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perf.lcp = e.startTime; })
        .observe({ type: 'largest-contentful-paint', buffered: true });
    } catch {}
    try {
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) {
          if (!e.hadRecentInput) {
            window.__perf.cls += e.value;
            if (e.value > 0.001) window.__perf.shifts.push({ v: +e.value.toFixed(4), t: Math.round(e.startTime),
              nodes: (e.sources || []).map((s) => ({ tag: s.node && s.node.tagName, cls: s.node && String(s.node.className).slice(0, 40), y: s.previousRect ? Math.round(s.previousRect.y) : null, y2: s.currentRect ? Math.round(s.currentRect.y) : null })) });
          }
        }
      }).observe({ type: 'layout-shift', buffered: true });
    } catch {}
    try {
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') window.__perf.fcp = e.startTime; })
        .observe({ type: 'paint', buffered: true });
    } catch {}
    try {
      new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__perf.longTasks++; if (e.duration > 50) window.__perf.tbt += e.duration - 50; } })
        .observe({ type: 'longtask', buffered: true });
    } catch {}
  });

  await tab.goto(BASE + '/', { waitUntil: 'networkidle2', timeout: 60000 });
  /* فونت‌ها صریحاً منتظر می‌مانیم؛ وگرنه فونتِ دیرآمده یک shift
     مصنوعی می‌سازد که به صفحه ربطی ندارد. */
  await tab.evaluate(() => document.fonts.ready.then(() => true)).catch(() => {});
  await sleep(1500);

  const perf = await tab.evaluate(() => window.__perf);
  if (process.env.DEBUG_CLS && perf.shifts.length) {
    console.log('\n  shifts:', JSON.stringify(perf.shifts, null, 1));
  }
  const nav = await tab.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0] || {};
    return {
      dcl: Math.round(n.domContentLoadedEventEnd || 0),
      load: Math.round(n.loadEventEnd || 0),
      ttfb: Math.round(n.responseStart || 0),
      htmlBytes: n.transferSize || 0,
      domNodes: document.getElementsByTagName('*').length,
      sheets: document.styleSheets.length,
    };
  });

  await tab.close();
  return { viewport: vp.id, lcp: Math.round(perf.lcp), cls: Math.round(perf.cls * 1000) / 1000,
    fcp: Math.round(perf.fcp), tbt: Math.round(perf.tbt), longTasks: perf.longTasks,
    ...nav, requests: net.count, transferKB: Math.round(net.bytes / 1024),
    byType: Object.fromEntries(Object.entries(net.byType).map(([k, v]) => [k, { count: v.count, kb: Math.round(v.bytes / 1024) }])),
    reqs: net.reqs };
}

/* ── اجرا ── */
pageHtml = buildPage();
await new Promise((r) => server.listen(PORT, '0.0.0.0', r));

let browser;
try {
  browser = await puppeteer.launch({
    executablePath: CHROME, headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    env: { ...process.env, LD_LIBRARY_PATH: LIB },
  });

  const results = [];
  for (const vp of VIEWPORTS) {
    process.stdout.write(`  ${vp.id} … `);
    const r = await measure(browser, vp);
    results.push(r);
    console.log(`LCP ${r.lcp}ms · CLS ${r.cls} · ${r.requests} درخواست · ${r.transferKB}KB`);
  }

  console.log('\n' + '═'.repeat(76));
  console.log('سنجشِ منابعِ واقعی (فایل‌های جدا، مثلِ سایت)');
  console.log('═'.repeat(76));
  console.log('عرض       LCP     FCP    CLS   TBT   درخواست   حجم');
  console.log('─'.repeat(76));
  for (const r of results) {
    console.log(`${r.viewport.padEnd(8)} ${String(r.lcp).padStart(5)}ms ${String(r.fcp).padStart(5)}ms ${String(r.cls).padStart(6)} ${String(r.tbt).padStart(4)}ms ${String(r.requests).padStart(7)} ${String(r.transferKB).padStart(7)}KB`);
  }

  console.log('\n─── تفکیک بر اساس نوع ───');
  const types = {};
  for (const r of results) for (const [k, v] of Object.entries(r.byType)) {
    types[k] = types[k] || { count: 0, kb: 0 };
    types[k].count += v.count; types[k].kb += v.kb;
  }
  for (const [k, v] of Object.entries(types).sort((a, b) => b[1].kb - a[1].kb)) {
    console.log(`  ${k.padEnd(12)} ${String(Math.round(v.count / 2)).padStart(3)} درخواست · ${String(Math.round(v.kb / 2)).padStart(6)}KB`);
  }

  console.log('\n─── فایل‌هایی که بار می‌شوند (دسکتاپ) ───');
  for (const r of results.filter((x) => x.viewport === 'desktop')) {
    for (const q of r.reqs) {
      const t = q.url.includes('/media/') ? ' (مدیا — عمداً)' : '';
      console.log(`  ${String(q.status).padStart(3)} ${q.type.padEnd(10)} ${q.url}${t}`);
    }
  }

  const clsShifts = results.flatMap((r) => (r.viewport === 'desktop' ? [] : []));
  const idx = process.argv.indexOf('--json');
  if (idx > -1 && process.argv[idx + 1]) {
    fs.writeFileSync(process.argv[idx + 1], JSON.stringify(results, null, 2));
    console.log(`\n✓ ${process.argv[idx + 1]}`);
  }

  console.log('\n─── در برابرِ هدف ───');
  for (const r of results) {
    const bad = [];
    if (r.lcp > 2500) bad.push(`LCP ${r.lcp}ms`);
    if (r.cls > 0.1) bad.push(`CLS ${r.cls}`);
    if (r.tbt > 200) bad.push(`TBT ${r.tbt}ms`);
    console.log(`  ${r.viewport}: ${bad.length ? '✗ ' + bad.join(' · ') : '✓ در محدوده'}`);
  }
} finally {
  if (browser) await browser.close();
  server.close();
  const tmp = path.join(ROOT, '.measure-inline.css');
  if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
}
