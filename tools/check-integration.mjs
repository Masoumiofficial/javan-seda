#!/usr/bin/env node
/**
 * آزمونِ ایستای یکپارچگی — v4.1.0
 * ══════════════════════════════════════════════════════════════════
 * چیزهایی که در کد باید قابلِ اتکا باشند و آزمونِ تک‌ماژولی
 * نمی‌بیند:
 *
 *   ۱) setInert نباید aria-hiddenِ قالب را نابود کند.
 *   ۲) setInert نباید لفافی را inert کند که پنل داخلش است.
 *   ۳) هر مقدارِ دست‌کاری‌شده باید نشانه داشته باشد تا برگشت‌پذیر
 *      باشد.
 *   ۴) ترتیبِ بستن: inert قبل از focus.
 * ══════════════════════════════════════════════════════════════════
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const js = read('taranehyar/js/tara-player.js');

let pass = 0;
let fail = 0;
function t(name, ok, detail) {
  if (ok) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name}${detail ? ' — ' + detail : ''}`); }
}

/* بدنهٔ setInert را استخراج کن */
const start = js.indexOf('var inerted = [];');
const end = js.indexOf('function lockScroll(on)');
const block = js.slice(start, end);
t('setInert پیدا شد', start > 0 && end > start && block.length > 200, String(block.length));

console.log('\n── بازگردانیِ دقیق ────────────────────────────────────────');

t('فهرستِ عناصرِ دست‌کاری‌شده', /var inerted = \[\]/.test(block));
t('نشانهٔ data-tara-inerted', /data-tara-inerted/.test(block));
t('مقدارِ قبلیِ aria ذخیره می‌شود', /data-tara-aria/.test(block));
t('null از رشتهٔ خالی جدا می‌شود', /'\\u0000'|\\u0000/.test(block));

/* این مهم‌ترین است: removeAttribute کورکورانه نباید باشد */
const blind = /if \(el\.getAttributeI?\(?\s*'data-tara-inerted'\) === '1'\) \{[\s\S]{0,200}?el\.removeAttribute\('aria-hidden'\);([\s\S]{0,80}?)el\.removeAttribute\('data-tara-inerted'\);\s*\}/.test(block);
t('aria-hidden کورکورانه حذف نمی‌شود', !blind,
  'این همان باگِ آیکونِ تزئینیِ قالب است');

t('مقدارِ قبلی بازگردانده می‌شود', /setAttribute\('aria-hidden', prevAria\)/.test(block));
t('اگر از قبل نبود، حذف می‌شود', /if \(prevAria === null \|\| prevAria ===/.test(block));

console.log('\n── محافظِ لفاف ────────────────────────────────────────────');

/* اگر پنل داخلِ لفاف باشد، inert کردنِ لفاف پنل را هم می‌کشد */
t('لفافِ پنل کنار گذاشته می‌شود', /if \(el\.contains && el\.contains\(panel\)\)/.test(block));
t('دلیلش مستند است', /inert کنیم، خودِ\s*\*\s*پنل هم inert/.test(block) || /پنل هم inert می‌شود/.test(block));
t('inert قبلیِ صفحه دست نمی‌خورد', /if \(el\.hasAttribute\('inert'\)\)/.test(block));

console.log('\n── ترتیب ──────────────────────────────────────────────────');

/* بستن: اول inert، بعد فوکوس.
 *
 * ⚠ درس: `js.indexOf('function close()')` اولین تطابق را می‌گیرد که
 * `Modal.close` است، نه `FS.close`. باید از محلِ FS شروع کرد. */
const fsStart = js.indexOf('var FS = (function');
const closeStart = js.lastIndexOf('function close()', js.indexOf('function toggle()', fsStart));
const closeBlock = js.slice(closeStart, js.indexOf('function toggle()', fsStart));
const inertPos = closeBlock.indexOf('setInert(false)');
const focusPos = closeBlock.indexOf('lastFocus.focus');
t('در close، setInert(false) هست', inertPos > 0);
t('inert قبل از focus', inertPos > 0 && focusPos > inertPos,
  `inert@${inertPos} focus@${focusPos}`);
t('ترتیب مستند است', /ترتیب مهم است/.test(closeBlock));

console.log('\n── بازسازی ────────────────────────────────────────────────');

t('Mini عنوانِ dockِ کهنه را تشخیص می‌دهد', /if \(dock && fresh !== dock\)/.test(js));
t('FS پنلِ کهنه را تشخیص می‌دهد', /if \(panel && fresh && fresh !== panel\)/.test(js));
t('rebind هر دو را init می‌کند', /Mini\.init\(\);\s*\n\s*FS\.init\(\);/.test(js));
t('قفلِ اسکرول در بازسازی آزاد می‌شود', /isOpen = false;[\s\S]{0,80}?lockScroll\(false\)/.test(js));

console.log('\n── ownership چندکارتی ─────────────────────────────────────');

t('state.owner همان کارت است', /owner: owner,/.test(js));
t('load مالک را می‌گیرد', /function load\(list, startIndex, ownerEl|owner = /.test(js));

console.log('\n── آزمون‌های یکپارچه ثبت شده‌اند ───────────────────────────');
const runner = read('tests/browser/run-browser-tests.mjs');
t('integration در رانرِ مرورگر', /integration-v410/.test(runner));

const all = read('tools/run-all-tests.mjs');
t('check-integration در رانرِ ایستا', /check-integration/.test(all));

console.log('\n' + '═'.repeat(66));
console.log(`RESULT pass=${pass} fail=${fail}`);
process.exit(fail === 0 ? 0 : 1);
