#!/usr/bin/env node
/**
 * آزمونِ FOUC با مرورگرِ واقعی — v4.1.5
 * =================================================================
 * مشکلِ گزارش‌شده: «صفحهٔ آرشیوِ هنرمند در بارگذاریِ اول ساده و
 * به‌هم‌ریخته می‌آید، با رفرش درست می‌شود.»
 *
 * چه چیزی می‌سنجد؟
 *   چیدمانِ صفحه را **پیش از رسیدنِ CSSها** با چیدمانِ نهایی مقایسه
 *   می‌کند. اگر جهشِ معنی‌دار باشد، یعنی FOUC.
 *
 * چرا این آزمون لازم است؟
 *   FOUC در هیچ آزمونِ ایستایی دیده نمی‌شود: کلاس‌ها سرِ جایشان‌اند،
 *   فایل‌ها موجودند، قاعده‌ها درست‌اند. مشکل فقط «ترتیبِ رسیدن» است
 *   و آن را فقط با یک مرورگر و یک شبکهٔ کند می‌شود دید.
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const THEME = path.join(ROOT, 'taranehyar');
const FIX = path.join(ROOT, 'tests/browser/fixtures/responsive');

/* CSS بحرانی را از همان فایلی می‌خوانیم که در wp_head چاپ می‌شود —
   نه یک کپیِ جدا. اگر کسی قاعده را از قالب بردارد، آزمون قرمز می‌شود. */
const critSrc = fs.readFileSync(path.join(THEME, 'inc/tara-critical.php'), 'utf8');
const i = critSrc.indexOf('/* ---------- ضدِ FOUC');
const j = critSrc.indexOf('/* ---------- شناسنامه آهنگ', i);
if (i < 0 || j < 0) {
  console.error('✗ بلوکِ ضدِ FOUC در tara-critical.php پیدا نشد');
  process.exit(1);
}
const CRIT = critSrc.slice(i, j).replace(/\/\*[\s\S]*?\*\//g, '');

const TOL = 8; /* px — یک عددِ گردکردن این‌قدر فرق می‌کند، بیشتر نه. */

const b = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH,
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  env: { ...process.env, LD_LIBRARY_PATH: process.env.CHROME_LIB },
});

async function measure(withCritical) {
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 844 });
  await p.setRequestInterception(true);
  p.on('request', async (req) => {
    const u = req.url();
    if (u.includes('/theme/')) {
      try {
        const f = path.join(THEME, u.split('/theme/')[1]);
        if (u.endsWith('.css')) await new Promise((r) => setTimeout(r, 450)); /* شبکهٔ کند */
        return req.respond({
          status: 200,
          contentType: f.endsWith('.css') ? 'text/css' : 'application/javascript',
          body: fs.readFileSync(f),
        });
      } catch (e) {
        return req.respond({ status: 404, body: '' });
      }
    }
    if (u.startsWith('file://')) {
      try {
        let html = fs.readFileSync(path.join(FIX, path.basename(u)), 'utf8');
        if (withCritical) html = html.replace('</head>', `<style id="tara-critical-css">${CRIT}</style></head>`);
        return req.respond({ status: 200, contentType: 'text/html', body: html });
      } catch (e) {
        return req.respond({ status: 404, body: '' });
      }
    }
    req.continue().catch(() => {});
  });
  await p.goto('file://' + FIX + '/artist-archive.html', { waitUntil: 'domcontentloaded' });
  const snap = () =>
    p.evaluate(() => {
      const chip = document.querySelector('.ab-artists__chip');
      const grid = document.querySelector('.ab-artists__grid');
      if (!chip || !grid) return null;
      const c = chip.getBoundingClientRect();
      const g = grid.getBoundingClientRect();
      return {
        chipW: Math.round(c.width),
        chipH: Math.round(c.height),
        gridH: Math.round(g.height),
        display: getComputedStyle(grid).display,
      };
    });
  const early = await snap();
  await p.waitForNetworkIdle({ idleTime: 300 });
  await new Promise((r) => setTimeout(r, 300));
  const late = await snap();
  await p.close();
  return { early, late };
}

let pass = 0;
let fail = 0;
const t = (name, ok, detail = '') => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const without = await measure(false);
const withCrit = await measure(true);

console.log('\n═══ بدونِ CSS بحرانی (باید جهش داشته باشد)');
console.log('  پیش:', JSON.stringify(without.early));
console.log('  پس :', JSON.stringify(without.late));

console.log('\n═══ با CSS بحرانی (باید جهش نداشته باشد)');
console.log('  پیش:', JSON.stringify(withCrit.early));
console.log('  پس :', JSON.stringify(withCrit.late));

t(
  'بازتولیدِ باگ بدونِ CSS بحرانی',
  Math.abs(without.late.chipW - without.early.chipW) > 10,
  `chip ${without.early.chipW}→${without.late.chipW}`,
);

t(
  'چیپ از اولین رنگ‌آمیزی اندازهٔ درست دارد',
  withCrit.early && Math.abs(withCrit.late.chipW - withCrit.early.chipW) <= TOL,
  `${withCrit.early.chipW}→${withCrit.late.chipW} (تلورانس ${TOL}px)`,
);

t(
  'ارتفاعِ چیپ جهش نمی‌کند',
  withCrit.early && Math.abs(withCrit.late.chipH - withCrit.early.chipH) <= TOL,
  `${withCrit.early.chipH}→${withCrit.late.chipH}`,
);

t(
  'شبکه از ابتدا grid است (نه بلوکِ ساده)',
  withCrit.early && withCrit.early.display === 'grid',
  withCrit.early ? withCrit.early.display : 'نبود',
);

t(
  'ارتفاعِ شبکهٔ هنرمندان جهش نمی‌کند',
  withCrit.early && Math.abs(withCrit.late.gridH - withCrit.early.gridH) <= withCrit.early.gridH * 0.05,
  `${withCrit.early.gridH}→${withCrit.late.gridH}`,
);

await b.close();
console.log(`\n${pass} pass · ${fail} fail`);
process.exit(fail ? 1 : 0);
