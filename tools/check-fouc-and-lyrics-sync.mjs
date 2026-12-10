#!/usr/bin/env node
/**
 * آزمونِ FOUC + فول‌اسکرین + ست‌کردنِ ترانه — v4.1.5
 * =================================================================
 * سه باگِ گزارش‌شده در یک پیام:
 *
 *   ۱) «صفحهٔ آرشیوِ هنرمند/دسته بار اول ساده و به‌هم‌ریخته می‌آید،
 *       بعد از رفرش درست می‌شود.»  → FOUC
 *   ۲) «دکمهٔ بیشتر/کمتر بخوانید هم همین مشکل را دارد.»  → FOUC
 *   ۳) «آیکون‌های پلیر وقتی تمام‌صفحه می‌شود به‌هم‌ریخته‌اند.»
 *   ۴) «یک قسمت برای ست‌کردن آهنگ با متن ترانه بگذار.»
 *
 * چرا ایستا کافی نیست
 *   باگِ ۱ و ۳ هر دو **چیدمانی** هستند. تستِ «کلاس وجود دارد» چیزی
 *   نمی‌گوید. پس این‌جا هم قاعده‌ها خوانده می‌شوند و هم توابعِ خالصِ
 *   PHP با ۸.۴ واقعی اجرا می‌شوند.
 *
 * درسی که در ۴.۱.۴ گران تمام شد: هر چیز را در **جای درست** بسنج.
 * این‌جا هم صفحهٔ آرشیو سنجیده می‌شود، هم صفحهٔ ترانه — چون قاعدهٔ
 * مشترک در `tara-critical.php` (که در wp_head چاپ می‌شود) است، نه
 * در فایلِ CSSِ صفحه.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PhpNode } = require('php-wasm/PhpNode');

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
const read = (p) => fs.readFileSync(path.join(THEME, p), 'utf8');

const crit = read('inc/tara-critical.php');
const ui = read('css/tara-ui.css');
const style = read('style.css');
const lsync = read('inc/tara-lyrics-sync.php');

/* ═══════════ ۱) ضدِ FOUC: قاعده‌ها در wp_head ═══════════ */

t('فایلِ بحرانی در wp_head چاپ می‌شود', /add_action\(\s*'wp_head',\s*'tara_critical_css'/.test(crit));

/* ⚠ v4.1.6 — تصحیحِ مهم.
 *
 * در ۴.۱.۵ این‌جا سه assert گذاشتم که می‌گفتند چیپ/نوار/شبکه باید در
 * CSS بحرانی قاعده داشته باشند. **هر سه غلط بودند.** تشخیصِ من این
 * بود که مشکل FOUC است؛ نبود. قاعده‌ام `display:grid` را به کلاسی
 * داد که در `style.css` هرگز grid نبود و خودش چیدمان را خراب‌تر کرد.
 *
 * قاعده‌ها حذف شدند. حالا این‌جا فقط **یک** چیز سنجیده می‌شود که
 * واقعاً لازم است: قاعدهٔ متنِ ترانه. دلیلش هنوز معتبر است —
 * اگر `max-height` تا رسیدنِ `style.css` نباشد، اسکریپت
 * «متن کوتاه است» نتیجه می‌گیرد و دکمهٔ «بیشتر بخوانید» هرگز نمی‌آید.
 *
 * چیدمانِ فهرستِ هنرمندان جای دیگری سنجیده می‌شود:
 * `check-artist-grid.mjs` و `tests/browser/artist-grid.mjs`.
 */
const critFold = /\.music_lyrics_text\.is-folded\s*\{[^}]*max-height:\s*calc\(4em\s*\*\s*2\.15\s*\+\s*18px\)/s.test(crit);
const mainFold = /\.music_lyrics_text\.is-folded\{max-height:\s*calc\(4em \* 2\.15 \+ 18px\)/s.test(style);
t('بحرانی: متنِ ترانه از اول بسته است', critFold);
t('style.css همان مقدار را دارد (ناهم‌خوانی نباشد)', mainFold);
t('CSS بحرانی قاعدهٔ چیدمانِ هنرمندان ندارد', !/ab-artists__/.test(crit));

/* ═══════════ ۲) فول‌اسکرین: دکمه‌ها فشرده نمی‌شوند ═══════════ */

/* ⚠ نسخهٔ اولم `/\.ty-fs__btn\s*\{[^}]*flex: 0 0 auto/s` بود.
   `[^}]*` از `}` نمی‌گذرد، ولی کامنتِ داخلِ همین قاعده `}` ندارد —
   پس چرا گرفت؟ چون `flex: 0 0 auto` **۲۶ بار** در فایل هست؛ اگر
   یکی از آن‌ها جایی بعد از `.ty-fs__btn` بیاید، regex به آن می‌رسد.
   نتیجه: حذفِ قاعده، آزمون را سبز نگه می‌داشت.
   حالا خودِ بلوک استخراج و فقط داخلش جست‌وجو می‌شود. */
/* ⚠ نسخهٔ دومم `ui.indexOf('\n}', i)` بود. آن **اولین** بستنِ
   آکولاد بعد از شروع را می‌گیرد — که بستنِ قاعدهٔ *قبلی* بود، نه
   قاعدهٔ .ty-fs__btn. بلوکِ ۵۹۲ بایتی در واقع قاعدهٔ دیگر را هم در
   خود داشت، پس حذفِ flex هنوز سبز می‌ماند.
   حالا آکولادها شمرده می‌شوند. */
const btnBlock = (() => {
  const i = ui.indexOf('.ty-fs__btn {');
  if (i < 0) return '';
  let depth = 0;
  for (let k = ui.indexOf('{', i); k < ui.length; k++) {
    if (ui[k] === '{') depth++;
    else if (ui[k] === '}') {
      depth--;
      if (depth === 0) return ui.slice(i, k + 1);
    }
  }
  return '';
})();
/* ⚠ سومین تلاش، و درسِ اصلیِ این دور:
   با استخراجِ درستِ بلوک، حذفِ `flex: 0 0 auto` باز هم آزمون را
   سبز نگه داشت — چون **کامنتِ خودم** جملهٔ «`flex: 0 0 auto`
   اجباری است» را دارد. regex به Komment پاسخ می‌داد، نه به کد.
   حالا کامنت‌ها حذف می‌شوند و بعد سنجیده می‌شود. */
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const btnCode = stripComments(btnBlock);
t(
  'دکمهٔ فول‌اسکرین flex-shrink صفر دارد',
  /(^|[;{\s])flex:\s*0 0 auto/.test(btnCode),
  `${btnCode.replace(/\s+/g, ' ').trim().length} بایتِ کد (بدونِ کامنت)`,
);

/* در چیدمانِ افقی، والدها نباید `flex: 1 1 0` بگیرند. */
const landscape = ui.slice(ui.indexOf('@media (orientation: landscape) and (max-height: 520px)'));
const landBlock = landscape.slice(0, landscape.indexOf('\n}\n') + 3);
t(
  'کنترل‌ها در حالتِ افقی کشسان نیستند',
  /\.ty-fs__controls,\s*\n\s*\.ty-fs__tools\s*\{\s*\n\s*flex:\s*0 0 auto/.test(landBlock),
);
t(
  'قاعدهٔ کهنهٔ flex:1 1 0 روی کنترل‌ها نمانده',
  !/\.ty-fs__controls,\s*\n\s*\.ty-fs__tools,\s*\n\s*\.ty-fs__volume\s*\{\s*\n\s*flex:\s*1 1 0/.test(landBlock),
);

/* ═══════════ ۳) ست‌کردنِ ترانه: ساختار ═══════════ */

t('متاباکس ثبت می‌شود', /add_meta_box\(\s*'tara_lyrics_sync'/.test(lsync));
t('nonce دارد', /wp_nonce_field\(\s*'tara_lyrics_sync_save'/.test(lsync));
/* ⚠ الگوی اولم `wp_verify_nonce\([^)]*…` بود و به پرانتزِ بستهٔ
   `sanitize_text_field(...)` می‌خورد. همان درسِ ۴.۱.۴ در سطحِ regex:
   الگو باید شرطِ **کامل** را بسنجد، نه اولین پرانتزِ بسته را. */
t(
  'بررسیِ nonce واقعاً انجام می‌شود',
  /if \(\s*!\s*wp_verify_nonce\([\s\S]{0,200}?'tara_lyrics_sync_save'[\s\S]{0,120}?\)\s*\)\s*\{\s*\n\s*return;/.test(lsync),
);
t('مجوزِ ویرایش سنجیده می‌شود', /current_user_can\(\s*'edit_post'/.test(lsync));
t(
  'مقدارِ خالی متن را پاک نمی‌کند',
  /if \( '' === \$value \) \{\s*\n\s*return;/.test(lsync),
);
t(
  'فقط خطوطِ زمان‌دار نوشته می‌شوند',
  /preg_match\(\s*'\/\^\\\[\\d\{1,3\}:\\d\{2\}/.test(lsync),
);
t('در همان music_text ذخیره می‌شود', /update_post_meta\( \$post_id, 'music_text'/.test(lsync));
t('پخش‌کنندهٔ آهنگ در جعبه هست', /id="tara-lsync-audio"/.test(lsync));
t('دکمهٔ زمان‌گذاری روی هر خط', /data-lsync-stamp/.test(lsync));
t('دکمهٔ توزیعِ خودکار', /data-lsync="auto"/.test(lsync));

/* ═══════════ ۴) توابعِ خالص با PHP ۸.۴ ═══════════ */

const php = new PhpNode();
let out = '';
php.onoutput = (x) => { out += x && x.detail !== undefined ? x.detail : String(x); };
php.onerror = (x) => { out += x && x.detail !== undefined ? x.detail : String(x); };

const grab = (src, name) => {
  const start = src.indexOf(`function ${name}(`);
  if (start < 0) return '';
  let depth = 0;
  let i = src.indexOf('{', start);
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  return src.slice(start, i);
};

const pure = [
  'tara_lyrics_strip_time',
  'tara_lyrics_has_time',
  'tara_lyrics_format_ms',
  'tara_lyrics_distribute',
].map((n) => grab(lsync, n)).join('\n');

t('چهار تابعِ خالص استخراج شد', pure.length > 500, `${pure.length} بایت`);

let booted = false;
const run = async (code) => {
  out = '';
  await php.run(`<?php ${booted ? '' : pure} ${code}`);
  booted = true;
  return out.trim();
};

const cases = [
  ['has_time: LRC هست', `echo tara_lyrics_has_time("[00:12.34] سلام") ? 'Y':'N';`, 'Y'],
  ['has_time: متنِ ساده نه', `echo tara_lyrics_has_time("سلام دنیا") ? 'Y':'N';`, 'N'],
  ['has_time: [00:12] بی‌کسری', `echo tara_lyrics_has_time("[00:12] x") ? 'Y':'N';`, 'Y'],
  [
    'strip: تگ‌ها حذف، متن می‌ماند',
    `echo tara_lyrics_strip_time("[00:01.00] خطِ یک\\n[00:05.50][00:09.00] خطِ دو");`,
    'خطِ یک\nخطِ دو',
  ],
  ['strip: متنِ بدونِ تگ دست‌نخورده', `echo tara_lyrics_strip_time("یک\\nدو");`, 'یک\nدو'],
  ['format: ۰ ⇒ [00:00.00]', `echo tara_lyrics_format_ms(0);`, '[00:00.00]'],
  ['format: ۷۲۳۴۵ms', `echo tara_lyrics_format_ms(72345);`, '[01:12.34]'],
  ['format: منفی ⇒ صفر', `echo tara_lyrics_format_ms(-500);`, '[00:00.00]'],
  [
    'distribute: هر خط زمان دارد',
    `$o=tara_lyrics_distribute("یک\\nدو\\nسه", 30000); echo substr_count($o,"[")===3?'Y':'N';`,
    'Y',
  ],
  [
    'distribute: خطِ اول از صفر',
    `$o=tara_lyrics_distribute("یک\\nدو", 20000); echo strpos($o,'[00:00')===0?'Y':'N';`,
    'Y',
  ],
  [
    'distribute: خطِ بلندتر دیرتر',
    `$o=tara_lyrics_distribute("کوتاه\\nیک خطِ خیلی خیلی بلندتر", 20000);
     preg_match_all('/\\[(\\d+):(\\d+)\\.(\\d+)\\]/',$o,$m,PREG_SET_ORDER);
     echo $m[1][1]>=$m[0][1]?'Y':'N';`,
    'Y',
  ],
  [
    'distribute: متنِ خالی ⇒ رشتهٔ خالی',
    `echo '['.tara_lyrics_distribute("", 10000).']';`,
    '[]',
  ],
  [
    'distribute: مدتِ صفر کرش نمی‌کند',
    `$o=tara_lyrics_distribute("x", 0); echo is_string($o)&&$o!==''?'Y':'N';`,
    'Y',
  ],
];

for (const [name, code, expected] of cases) {
  const got = await run(code);
  t(name, got === expected, `«${got.replace(/\n/g, '⏎')}»${got === expected ? '' : ` ≠ «${expected.replace(/\n/g, '⏎')}»`}`);
}

console.log(`\n${pass} pass · ${fail} fail`);
process.exit(fail ? 1 : 0);
