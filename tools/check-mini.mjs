#!/usr/bin/env node
/**
 * آزمونِ ایستای Mini Player — v4.1.0
 * ══════════════════════════════════════════════════════════════════
 * چرا Mini آزمونِ جدا دارد و نه بخشی از fullscreen؟
 *   چون مسئلهٔ متفاوتی حل می‌کند: ماندگاری بین صفحه‌ها. آزمونِ
 *   تمام‌صفحه هیچ‌وقت به localStorage نگاه نمی‌کند.
 * ══════════════════════════════════════════════════════════════════
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

let pass = 0;
let fail = 0;
function t(name, ok, detail) {
  if (ok) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name}${detail ? ' — ' + detail : ''}`); }
}

const js = read('taranehyar/js/tara-player.js');
const css = read('taranehyar/css/tara-ui.css');
const min = read('taranehyar/css/tara-ui.min.css');
const php = read('taranehyar/inc/tara-ui.php');
const fsPhp = read('taranehyar/inc/tara-fullscreen.php');
const mini = js.slice(js.indexOf('var Mini = (function'), js.indexOf('var FS = (function'));

console.log('\n── JavaScript ───────────────────────────────────────────────');

t('ماژولِ Mini', mini.length > 500);
t('کلیدِ نسخه‌دار', /tara:mini:v1/.test(mini));
t('localStorage فقط با try', (mini.match(/localStorage/g) || []).length >= 3 && /try\s*\{[\s\S]*?localStorage/.test(mini));
t('موقعیت درصدی (نه pixel)', /x:\s*clamp\(x/.test(mini) && /'%'/.test(mini));

/* چرا درصد؟ اگر pixel باشد، rotate گوشی نوار را بیرون می‌اندازد. */
t('ذخیره x و y', /JSON\.stringify\(o\)/.test(mini));
t('بازگردانی در init', /var saved = load\(\)/.test(mini));

t('pointerdown/move/up', /pointerdown/.test(mini) && /pointermove/.test(mini) && /pointerup/.test(mini));
t('setPointerCapture', /setPointerCapture/.test(mini));
t('آستانهٔ حرکت', /THRESHOLD/.test(mini));
t('clamp محدود می‌کند', /function clamp/.test(mini));
/* ⚠ این assertion یک بار عوض شد و باید توضیح داشته باشد: اول
 * کاور را از drag استثنا کردم تا «از کاور هم بشود کشید». نتیجه:
 * pointerdown شروع می‌کرد، آستانه رد می‌شد، و کلیکِ بعدی نادیده
 * می‌ماند — دکمهٔ کاور هرگز کار نمی‌کرد. آزمونِ مرورگر گرفت.
 * حالا هر button (کاور هم دکمه است) drag را شروع نمی‌کند. */
t('کلیک روی دکمه‌ها drag نمی‌شود', /closest\('button, input, a'\)/.test(mini));
t('کاور هم drag شروع نمی‌کند', /closest\('button, input, a'\)/.test(mini));
t('restore موقعیت را پاک می‌کند', /removeItem\(KEY\)/.test(mini));
t('emit mini برای بقیه', /Engine\.emit\('mini'/.test(mini));
t('blur کشیدن را رها می‌کند', /addEventListener\('blur'/.test(mini));

/* API */
t('API: TaraPlayer.mini', /mini:\s*\{/.test(js));
t('mini.toggle', /toggle:\s*function\s*\(\)\s*\{\s*Mini\.init\(\);/.test(js));
t('mini.isFloating', /isFloating:\s*function/.test(js));
t('mini.position', /position:\s*function/.test(js));
t('در بوت init می‌شود', /Mini\.init\(\);/.test(js));

console.log('\n── PHP ──────────────────────────────────────────────────────');

t('دکمهٔ کاور (نه لینکِ تزئینی)', /class="ty-dock__art" data-tara-dock-art-btn/.test(php));
t('کاور aria-label دارد', /data-tara-dock-art-btn aria-label="بازکردنِ پنلِ تمام‌صفحه"/.test(php));
t('کاور دیگر aria-hidden نیست', !/ty-dock__art" href[^>]*aria-hidden="true"/.test(php));
t('دکمهٔ بازگشت', /data-tara-dock-restore/.test(php));
t('بازگشت aria-label دارد', /data-tara-dock-restore aria-label="بازگرداندنِ پلیر به پایین"/.test(php));
/* ⚠ درسِ آزمون: دکمهٔ «کوچک» در tara-fullscreen.php است، نه
 * tara-ui.php. اول مسیرِ اشتباه را می‌خواندم. */
t('دکمهٔ کوچک در پنل', /data-tara-fs-mini/.test(fsPhp));
t('دکمهٔ کوچک برچسب دارد', /data-tara-fs-mini[\s\S]{0,200}?ty-fs__tool-label">کوچک/.test(fsPhp));

console.log('\n── CSS ─────────────────────────────────────────────────────');

t('.is-floating', /\.ty-dock\.is-floating\s*\{/.test(css));
t('عرض فشرده‌', /\.ty-dock\.is-floating\s*\{[\s\S]{0,400}?width:\s*min\(/.test(css));
t('موقعیت با --mini-x/y', /var\(--mini-x/.test(css) && /var\(--mini-y/.test(css));
t('transform بدون transition هنگام کشیدن', /\.ty-dock\.is-dragging\s*\{[^}]*transition:\s*none/.test(css));
t('touch-action:none', /touch-action:\s*none/.test(css));
t('گرید در حالت شناور', /\.ty-dock\.is-floating\s*\{[\s\S]{0,600}?grid-template-areas/.test(css));
t('نوار پیشرفت در حالت شناور', /\.ty-dock\.is-floating \.ty-dock__rail/.test(css));
t('دکمهٔ بازگشت فقط شناور', /\.ty-dock\.is-floating \.ty-dock__restore\s*\{[\s\S]{0,120}?display:\s*inline-flex/.test(css));
t('prefers-reduced-motion', /prefers-reduced-motion[\s\S]{0,200}?is-floating|is-floating[\s\S]{0,200}?prefers-reduced-motion/.test(css));
t('min.css همگام', min.includes('is-floating'));

console.log('\n── تعامل با بقیه ────────────────────────────────────────────');
t('پنل کامل Mini را می‌بندد و شناور می‌کند', /data-tara-fs-mini[\s\S]{0,300}?Mini\.toggle/.test(js));
t('دکمهٔ کاور پنل را باز می‌کند', /data-tara-dock-art-btn[\s\S]{0,400}?fullscreen\.open/.test(js));

console.log('\n' + '═'.repeat(66));
console.log(`RESULT pass=${pass} fail=${fail}`);
process.exit(fail === 0 ? 0 : 1);
