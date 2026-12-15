#!/usr/bin/env node
/**
 * آزمونِ FOUC آرشیو هنرمندان — ساختار فعلی قالب
 * =================================================================
 * نسخهٔ قدیمی marker حذف‌شدهٔ «ضد FOUC» را می‌جست و پیش از بازشدنِ
 * مرورگر شکست می‌خورد. این نسخه خودِ صفحهٔ fixture را با markup جاری
 * می‌سازد، CSSهای واقعی را عمداً کند می‌کند و می‌سنجد آیا اولین
 * رنگ‌آمیزیِ قابل‌مشاهده پیش از رسیدن CSS رخ می‌دهد یا نه.
 *
 * این آزمون به فرضِ وجود CSS بحرانیِ اختصاصیِ آرشیو متکی نیست:
 * stylesheetهای link‌شده در head باید render-blocking باشند؛ در FCP
 * فهرست باید از ابتدا grid باشد.
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const THEME = path.join(ROOT, 'taranehyar');
const FIXTURE = path.join(HERE, 'fixtures', 'responsive', 'artist-archive.html');
const CSS_DELAY_MS = 450;

/* fixtureها نادیده گرفته می‌شوند؛ هر بار از generator فعلی بساز تا نسخهٔ
   قدیمیِ باقی‌مانده در workspace نتیجهٔ کاذب ندهد. */
execFileSync(process.execPath, [path.join(HERE, 'make-responsive-fixtures.mjs')], {
  cwd: ROOT,
  stdio: 'ignore',
});
if (!fs.existsSync(FIXTURE)) {
  throw new Error('فیکسچر آرشیو هنرمندان ساخته نشد.');
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
};

const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (pathname === '/favicon.ico') {
    res.writeHead(204);
    return res.end();
  }

  let file;
  if (pathname === '/' || pathname === '/artist-archive.html') {
    file = FIXTURE;
  } else if (pathname.startsWith('/theme/')) {
    file = path.resolve(THEME, pathname.slice('/theme/'.length));
    if (file !== THEME && !file.startsWith(THEME + path.sep)) {
      res.writeHead(400);
      return res.end('bad path');
    }
  } else {
    res.writeHead(404);
    return res.end('not found');
  }

  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404);
    return res.end('not found');
  }

  const ext = path.extname(file).toLowerCase();
  const body = fs.readFileSync(file);
  const send = () => {
    if (res.destroyed) return;
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': body.length,
      'Cache-Control': 'no-store',
    });
    res.end(body);
  };
  if (ext === '.css') setTimeout(send, CSS_DELAY_MS);
  else send();
});

await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolve);
});
const BASE = `http://127.0.0.1:${server.address().port}`;

let pass = 0;
let fail = 0;
const t = (name, ok, detail = '') => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
};

let browser;
try {
  browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    env: { ...process.env, LD_LIBRARY_PATH: process.env.CHROME_LIB || process.env.LD_LIBRARY_PATH || '' },
  });

  const page = await browser.newPage();
  await page.setCacheEnabled(false);
  await page.setViewport({ width: 390, height: 844 });
  await page.evaluateOnNewDocument(() => {
    window.__foucPaint = null;
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.name !== 'first-contentful-paint' || window.__foucPaint) continue;
          const listEl = document.querySelector('.ab-artists__list');
          window.__foucPaint = {
            time: entry.startTime,
            display: listEl ? getComputedStyle(listEl).display : null,
          };
        }
      }).observe({ type: 'paint', buffered: true });
    } catch {}
  });

  await page.goto(`${BASE}/artist-archive.html`, { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(() => window.__foucPaint !== null, { timeout: 5000 }).catch(() => {});

  const m = await page.evaluate(() => {
    const fcpEntry = performance.getEntriesByType('paint')
      .find((entry) => entry.name === 'first-contentful-paint');
    const fcp = fcpEntry ? fcpEntry.startTime : null;
    const styles = [...document.querySelectorAll('link[rel="stylesheet"]')].map((link) => {
      const entry = performance.getEntriesByName(link.href)
        .find((item) => item.entryType === 'resource');
      return {
        path: new URL(link.href).pathname,
        responseEnd: entry ? entry.responseEnd : null,
      };
    });
    const list = document.querySelector('.ab-artists__list');
    const wrapper = document.querySelector('.song_boxs.singers_box_tarlanweb.ab-artists__grid');
    return {
      fcp,
      paintProbe: window.__foucPaint,
      styles,
      display: list ? getComputedStyle(list).display : null,
      currentMarkup: !!(wrapper && wrapper.querySelector('ul.ab-artists__list')),
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    };
  });

  const delayed = m.styles.length >= 2
    && m.styles.every((sheet) => Number.isFinite(sheet.responseEnd) && sheet.responseEnd >= CSS_DELAY_MS - 50);
  const allStylesBeforeFcp = m.fcp !== null
    && m.styles.length >= 2
    && m.styles.every((sheet) => Number.isFinite(sheet.responseEnd) && sheet.responseEnd <= m.fcp + 2);
  const gridAtFirstPaint = !!m.paintProbe && m.paintProbe.display === 'grid';

  t('فیکسچر از ظرف/لیستِ واقعیِ قالب استفاده می‌کند', m.currentMarkup);
  t(`CSS واقعی با تأخیرِ ${CSS_DELAY_MS}ms بار شد`, delayed,
    m.styles.map((s) => `${s.path} ${Math.round(s.responseEnd || 0)}ms`).join(' · '));
  t('تمام stylesheetها پیش از نخستین رنگ‌آمیزی رسیدند', allStylesBeforeFcp,
    `FCP=${m.fcp === null ? 'ناموجود' : Math.round(m.fcp) + 'ms'}`);
  t('فهرست در نخستین رنگ‌آمیزی از ابتدا grid است', gridAtFirstPaint,
    `FCP display=${m.paintProbe ? m.paintProbe.display : 'ناموجود'} · نهایی=${m.display}`);
  t('آرشیو در ۳۹۰px سرریز افقی ندارد', !m.overflowX);
} catch (error) {
  fail++;
  console.error(`✗ اجرای آزمون FOUC شکست خورد: ${error.message}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  await new Promise((resolve) => server.close(resolve));
}

console.log(`\n${pass} pass · ${fail} fail`);
process.exit(fail ? 1 : 0);
