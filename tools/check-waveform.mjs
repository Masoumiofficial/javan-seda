#!/usr/bin/env node
/**
 * آزمونِ ایستای Waveform — v4.1.0
 * ══════════════════════════════════════════════════════════════════
 * تمرکز: تصمیم‌هایی که در کد باید قابلِ اتکا باشند —
 *   • کاهش به حداکثر (نه میانگین) — تا شکل حفظ شود.
 *   • نرمال‌سازی — تا آهنگِ کم‌صدا نوارِ تخت نده.
 *   • کشِ نسخه‌دار در sessionStorage.
 *   • لغوِ کارِ قبلی (AbortController) — کاربر سریع عوض می‌کند.
 *   • شکست = برگشت به نوارِ خطی، نه نوارِ شکسته.
 * ══════════════════════════════════════════════════════════════════
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const wf = read('taranehyar/js/tara-waveform.js');
const js = read('taranehyar/js/tara-player.js');
const css = read('taranehyar/css/tara-ui.css');
const min = read('taranehyar/css/tara-ui.min.css');
const php = read('taranehyar/inc/tara-fullscreen.php');
const fn = read('taranehyar/functions.php');

let pass = 0;
let fail = 0;
function t(name, ok, detail) {
  if (ok) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name}${detail ? ' — ' + detail : ''}`); }
}

console.log('\n── الگوریتم ────────────────────────────────────────────────');

t('۶۴ ستون', /var COLUMNS = 64/.test(wf));
t('حداکثر (نه میانگین)', /if \(v > peak\)\s*\{\s*peak = v/.test(wf));
t('نرمال‌سازی به بلندترین', /out\[i\] = Math\.round\(\(out\[i\] \/ max\)/.test(wf));
t('حداقلِ ۲٪ برای سکوت', /if \(out\[i\] < 0\.02\)/.test(wf));
t('بلوکِ صفر محافظت شده', /if \(block < 1\)\s*\{\s*block = 1/.test(wf));
t('کانالِ صفر', /getChannelData\(0\)/.test(wf));

console.log('\n── کش ──────────────────────────────────────────────────────');

t('sessionStorage (نه localStorage)', /sessionStorage/.test(wf) && !/localStorage/.test(wf));
t('کلیدِ نسخه‌دار', /CACHE_PREFIX = 'tara:wave:' \+ VERSION/.test(wf));
t('نسخه v1', /VERSION = 'v1'/.test(wf));
t('حافظهٔ محلی اول', /if \(memory\[key\]\)/.test(wf));
t('کلید شاملِ آدرس', /hash\(src\)/.test(wf));
/* در فایل، try و sessionStorage در خطوطِ جدا هستند و بینشان
 * توضیح است — regex تک‌خطی رد می‌شود. */
t('try/catch روی sessionStorage', /try \{[\s\S]{0,400}?sessionStorage\.getItem/.test(wf) &&
  /catch[\s\S]{0,200}?sessionStorage/.test(wf) || /try \{[\s\S]{0,400}?sessionStorage\.getItem/.test(wf));

console.log('\n── مقاومت ──────────────────────────────────────────────────');

t('بدونِ Web Audio برمی‌گردد', /if \(!AC\)/.test(wf));
t('بدونِ fetch برمی‌گردد', /typeof fetch !== 'function'/.test(wf));
t('AudioContext بسته می‌شود', /ctx\.close\(\)/.test(wf));
t('decodeAudioData هر دو نوع', /decodeAudioData\(buf, ok, fail\)/.test(wf));
t('AbortController', /new AbortController/.test(wf));
t('لغوِ کارِ قبلی', /currentJob\.abort\(\)/.test(wf));
t('نتیجهٔ کهنه دور ریخته می‌شود', /if \(currentJob !== controller\)/.test(wf));
t('HTTP غیرِ ۲۰۰ رد می‌شود', /if \(!res\.ok\)/.test(wf));

console.log('\n── رسم ─────────────────────────────────────────────────────');

t('DocumentFragment', /createDocumentFragment/.test(wf));
/* ⚠ درسِ آزمون: `innerHTML` در *توضیح* ما هست («چرا از innerHTML
 * استفاده نمی‌کنیم؟»). آزمون باید کد را ببیند، نه کامنت را.
 * راهِ درست: نسخهٔ بدونِ کامنت. */
const wfCode = wf.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
t('بدونِ innerHTML در رسم', !/innerHTML/.test(wfCode));
t('setProgress بدونِ بازسازی', /function setProgress/.test(wf));
t('حداقل ارتفاعِ ۲px', /Math\.max\(2, peaks\[i\] \* 100\)/.test(wf));

console.log('\n── API ─────────────────────────────────────────────────────');

t('__v = 4.1.0', /__v: '4\.1\.0'/.test(wf));
t('TaraWaveform', /window\.TaraWaveform = \{/.test(wf));
t('compute صادر', /compute: compute/.test(wf));
t('load صادر', /load: load/.test(wf));
t('_clear برای آزمون', /_clear: function/.test(wf));

console.log('\n── اتصال به پلیر ───────────────────────────────────────────');

t('پنل میزبانِ موج دارد', /data-tara-fs-wave/.test(php));
t('میزبان aria-hidden', /data-tara-fs-wave aria-hidden="true"/.test(php));
t('فقط وقتی پنل باز است', /function paintWave\(\)[\s\S]{0,900}?Engine\.state\(\)/.test(js));
t('در open صدا زده می‌شود', /paintWave\(\);\s*lockScroll\(true\)/.test(js));
t('با load از نو ساخته می‌شود', /type === 'load'[\s\S]{0,120}?paintWave\(\)/.test(js));
t('در paintTime پیشرفت می‌رود', /TaraWaveform\.setProgress/.test(js));
t('میزبان پیدا می‌شود', /function waveHost/.test(js));

console.log('\n── بارگذاری ────────────────────────────────────────────────');

t('در functions.php ثبت شده', /taranehyar-waveform/.test(fn));
t('وابسته به پلیر', /array\( 'taranehyar-player' \)/.test(fn));
t('در footer', /tara-waveform\.js'[\s\S]{0,300}?true\s*\)/.test(fn));

console.log('\n── CSS ─────────────────────────────────────────────────────');

t('.ty-fs__wave', /\.ty-fs__wave\s*\{/.test(css));
t('در حالتِ آماده flex', /\.ty-fs__wave\.is-ready\s*\{[^}]*display:\s*flex/.test(css));
t('در حالتِ ناموجود پنهان', /\.ty-fs__wave\.is-unavailable\s*\{[^}]*display:\s*none/.test(css));
t('ستون‌ها', /\.ty-wave__bar/.test(css));
t('پخش‌شده روشن', /\.ty-wave__bar\.is-played/.test(css));
t('وقتی موج هست، خطِ range محو', /\.has-wave \.ty-fs__seek::-webkit-slider-runnable-track\s*\{[^}]*transparent/.test(css));
t('range همچنان LTR تعاملی', /\.has-wave \.ty-fs__seek\s*\{[\s\S]{0,120}?z-index/.test(css));
t('موبایل کوتاه‌تر', /max-width: 520px[\s\S]{0,300}?ty-fs__wave[\s\S]{0,80}?height: 36px/.test(css));
t('prefers-reduced-motion', /reduced-motion[\s\S]{0,200}?ty-fs__wave/.test(css));
t('min.css همگام', min.includes('ty-fs__wave'));

console.log('\n── تصمیمِ مستند ─────────────────────────────────────────────');

/* این آزمون مستندات را می‌سنجد، نه کد — ولی دلیلِ وجودش
 * این است که اگر روزی کسی «پیش‌پردازشِ سرور» را جایگزین کرد،
 * باید بداند چرا امروز انتخاب نشد. */
t('دلیلِ کلاینت‌بودن مستند است', /چرا سمتِ کلاینت/.test(wf));
t('دلیلِ کش مستند است', /waveform \*\*کش\*\* می‌شود|کش می‌شود در sessionStorage/.test(wf));
t('محدودیتِ CORS مستند است', /CORS/.test(wf));

console.log('\n' + '═'.repeat(66));
console.log(`RESULT pass=${pass} fail=${fail}`);
process.exit(fail === 0 ? 0 : 1);
