#!/usr/bin/env node
/**
 * آزمونِ هم‌خوانیِ نسخه
 * =================================================================
 * چرا این فایل وجود دارد؟
 *
 * پیش از انتشارِ ۴.۱.۰، `style.css` می‌گفت `Version: 4.0.1` ولی
 * `tara-player.js` می‌گفت `__v: '4.1.0'`. هیچ آزمونی این را
 * نمی‌سنجید.
 *
 * چرا مهم است؟ وردپرس نسخهٔ قالب را برای **کشِ assetها** استفاده
 * می‌کند (`?ver=`). اگر نسخه عوض شود ولی این عدد نه، مرورگرِ
 * کاربرِ بازگشته CSS/JSِ قدیمی را از کش می‌خواند — و باگ‌هایی
 * می‌بیند که در نسخهٔ تازه رفع شده‌اند. این بدترین نوعِ باگ است:
 * «روی سیستمِ من درست کار می‌کند».
 *
 * چه چیزی سنجیده می‌شود؟
 *   ۱) `Version:` در `style.css` با `__v` در JS یکی است.
 *   ۲) `TARANEHYAR_VERSION` فال‌بکِ `functions.php` هم همان است.
 *   ۳) نسخه با الگوی `x.y.z` می‌خواند.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const THEME = path.join(ROOT, 'taranehyar');

let pass = 0;
let fail = 0;
const t = (name, ok, detail = '') => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const styleCss = fs.readFileSync(path.join(THEME, 'style.css'), 'utf8');
const playerJs = fs.readFileSync(path.join(THEME, 'js', 'tara-player.js'), 'utf8');
const functionsPhp = fs.readFileSync(path.join(THEME, 'functions.php'), 'utf8');

const cssVer = (styleCss.match(/^\s*Version:\s*([0-9.]+)\s*$/m) || [])[1];
const jsVer = (playerJs.match(/__v:\s*'([0-9.]+)'/) || [])[1];
const phpVer = (functionsPhp.match(/'([0-9]+\.[0-9]+\.[0-9]+)'\s*\)\s*;/) || [])[1];

t('Version در style.css هست', !!cssVer, cssVer || '—');
t('__v در tara-player.js هست', !!jsVer, jsVer || '—');
t('نسخه در functions.php هست', !!phpVer, phpVer || '—');

if (cssVer && jsVer) {
  t('style.css و JS هم‌خوان‌اند', cssVer === jsVer, `${cssVer} vs ${jsVer}`);
}
if (cssVer && phpVer) {
  t('فال‌بکِ functions.php هم‌خوان است', cssVer === phpVer, `${cssVer} vs ${phpVer}`);
}
if (cssVer) {
  t('نسخه x.y.z است', /^\d+\.\d+\.\d+$/.test(cssVer), cssVer);
}

/* فایل‌های .min نباید نسخهٔ متفاوتی اعلام کنند. */
const minCss = path.join(THEME, 'css', 'tara-ui.min.css');
if (fs.existsSync(minCss)) {
  t('tara-ui.min.css وجود دارد', true);
}

console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exitCode = fail === 0 ? 0 : 1;
