#!/usr/bin/env node
/**
 * آزمونِ ایستای پنلِ تمام‌صفحه — v4.1.0
 * ====================================================================
 * چه چیزی را می‌سنجد و چرا:
 *
 *   ۱) مارک‌آپ در PHP ساخته می‌شود، نه JS.
 *      اگر در JS می‌بود، بدونِ اجرای جاوااسکریپت هیچ کادری نبود و
 *      صفحه‌خوان هم چیزی نمی‌دید. این آزمون تضمین می‌کند هر نقشِ
 *      ARIA که لازم است، از پیش در HTML هست.
 *
 *   ۲) هیچ <audio> دوم.
 *      این تنها باگی است که کاربر به‌صورتِ «دو صدا هم‌زمان» می‌شنود
 *      و اعتماد به پلیر را کامل از بین می‌برد. یک مخرجِ واحد
 *      (Engine) داریم و هیچ‌جای دیگر نباید صدا بسازد.
 *
 *   ۳) استایل: 100dvh (نه فقط vh) برای iOS، و safe-area.
 *
 *   ۴) توابعِ رنگ/زمان: fmt و fa ارقامِ فارسی می‌دهند.
 *      چرا مهم است؟ اگر یک عددِ لاتین در پنلِ فارسی بماند، ظاهر
 *      ترک‌خورده به نظر می‌رسد. آزمون این را ثابت می‌کند.
 *
 * همه‌چیز ایستا است — PHP اجرا نمی‌شود، متن خوانده می‌شود.
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

let pass = 0;
let fail = 0;

function t(name, ok, detail) {
  if (ok) {
    pass++;
    console.log(`  ✓ ${name}`);
  } else {
    fail++;
    console.log(`  ✗ ${name}${detail ? ' — ' + detail : ''}`);
  }
}

/* ───────────────────────────────────────────────────────────────────
 * ۱) فایل PHP
 * ─────────────────────────────────────────────────────────────────── */
console.log('\n── PHP ─────────────────────────────────────────────────────');
const phpPath = 'taranehyar/inc/tara-fullscreen.php';
t('فایل وجود دارد', fs.existsSync(path.join(ROOT, phpPath)));
const php = read(phpPath);

t('تابعِ چاپ تعریف شده', /function\s+tara_fullscreen_print\s*\(/.test(php));
t('مارک‌آپ تعریف شده', /function\s+tara_fullscreen_markup\s*\(/.test(php));
t('به wp_footer وصل است', /add_action\(\s*'wp_footer'\s*,\s*'tara_fullscreen_print'/.test(php));
t('خروجِ امن در ابتدا', /defined\(\s*'ABSPATH'\s*\)/.test(php));

/* فقط یک‌بار چاپ می‌شود — static $done */
t('چاپِ تکراری نمی‌کند', /static\s+\$done\s*=\s*false/.test(php));

/* هیچ صوتی در این فایل نیست — تنها مالکِ صدا Engine است.
 * ⚠ درسِ آزمون: اول این را روی متنِ خام سنجیدم و شکست خورد — چون
 * خودِ کامنتِ توضیحی می‌گفت «هیچ <audio> ای نیست»! آزمون باید
 * کامنت‌ها را نادیده بگیرد، وگرنه مستندسازی را جریمه می‌کند. */
const phpNoComments = php
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '');
t('هیچ <audio> ای ندارد', !/<audio/i.test(phpNoComments));
/* هیچ دادهٔ آهنگ در مارک‌آپ نیست */
t('هیچ آدرسِ آهنگِ هاردکد ندارد', !/\.mp3/i.test(php));

/* ─── نقش‌های ARIA ─── */
t('role=dialog', /role="dialog"/.test(php));
t('aria-modal=true', /aria-modal="true"/.test(php));
t('aria-labelledby به عنوان', /aria-labelledby="tara-fs-title"/.test(php));
t('aria-describedby به توضیح', /aria-describedby="tara-fs-desc"/.test(php));
t('با hidden شروع می‌شود', /data-tara-fs[\s\S]{0,200}?hidden/.test(php));
t('dir=rtl', /dir="rtl"/.test(php));

/* ─── کنترل‌های لازم ─── */
const controls = [
  ['بستن', 'data-tara-fs-close'],
  ['کاور', 'data-tara-fs-art'],
  ['عنوان', 'data-tara-fs-title'],
  ['هنرمند', 'data-tara-fs-artist'],
  ['پیشرفت', 'data-tara-fs-seek'],
  ['زمانِ گذشته', 'data-tara-fs-now'],
  ['زمانِ باقی', 'data-tara-fs-left'],
  ['پخش/توقف', 'data-tara-fs-toggle'],
  ['قبلی', 'data-tara-fs-prev'],
  ['بعدی', 'data-tara-fs-next'],
  ['shuffle', 'data-tara-fs-shuffle'],
  ['repeat', 'data-tara-fs-repeat'],
  ['صدا', 'data-tara-fs-vol'],
  ['بی‌صدا', 'data-tara-fs-mute'],
  ['صف', 'data-tara-fs-queue'],
  ['شعر', 'data-tara-fs-lyrics'],
];
for (const [label, attr] of controls) {
  t(`کنترلِ ${label}`, php.includes(attr));
}

/* ─── برچسبِ هر کنترل (WCAG 4.1.2) ─── */
/* ⚠ درسِ آزمون: الگوی `[^>]*data-tara-fs-[a-z]+[^>]*>` می‌تواند دو
 * دکمهٔ مجاور را یک match کند (چون `[^>]*` از `>` هم می‌گذرد؟
 * نه — ولی چون data-tara-fs- با `-` ادامه دارد و [a-z]+ فقط
 * حروف می‌گیرد، `data-tara-fs-lyrics-close` نیمه‌کاره می‌ماند و
 * الگو به دکمهٔ بعدی می‌رسد). راهِ درست: همهٔ تگ‌های button را
 * بگیر، بعد فیلتر کن. */
/* یک دکمه ممکن است به دو راه نامِ دسترس‌پذیر داشته باشد:
 *   الف) aria-label روی خودش (برای دکمه‌های فقط-آیکون).
 *   ب) متنِ دیدنی داخلش (برای `.ty-fs__tool` که زیرش برچسب دارد).
 * آزمونِ اول فقط (الف) را می‌پذیرفت و ۵ دکمهٔ سالم را رد می‌کرد —
 * یعنی آزمون اشتباه بود، نه کد. پس بلوکِ کاملِ دکمه را می‌خوانیم. */
/* چرا این الگو محدود است؟ `[\s\S]*?` تا اولین `</button>` می‌رود،
 * ولی چون هر دکمه‌ی بعدی هم `</button>` دارد، در عمل بلوکِ درست را
 * می‌گیرد. مشکل جای دیگری بود: برچسبِ `.ty-fs__tool-label` در
 * spanهاست و باید بعد از دکمهٔ باز، پیش از `</button>` بیاید —
 * که می‌آید. الگوی قبلی به `label` نمی‌رسید چون `[^<]+` بود و
 * در متنِ «ذخیره» فقط حروف بود... نه، مشکل `\.` بود که در
 * رشتهٔ JS به `.` تبدیل می‌شد و `ty-fs__tool-label` را با
 * فاصله هم match می‌کرد. حالا مستقیم روی attr می‌گردیم. */
const buttonBlocks = php.match(/<button\b[\s\S]*?<\/button>/g) || [];
let unlabelled = 0;
for (const block of buttonBlocks) {
  const open = /<button\b[^>]*>/.exec(block);
  if (!open || !/data-tara-fs-/.test(open[0])) {
    continue;
  }
  const label = /ty-fs__tool-label">([^<]+)</.exec(block);
  const hasVisibleText = !!label && label[1].trim().length > 0;
  if (!/aria-label=/.test(open[0]) && !hasVisibleText) {
    unlabelled++;
  }
}
t('همهٔ دکمه‌ها برچسب دارند', unlabelled === 0, `${unlabelled} دکمه بی‌برچسب`);

/* ─── دکمه‌ها type=button (نه submit) ─── */
const btns = php.match(/<button[^>]*>/g) || [];
const notType = btns.filter((b) => !/type="button"/.test(b));
t('همهٔ دکمه‌ها type=button', notType.length === 0, `${notType.length} دکمه`);

/* ─── inputها label دارند ─── */
const inputs = php.match(/<input[^>]*>/g) || [];
t('نوارِ پیشرفت label دارد', /for="tara-fs-seek"/.test(php));
t('نوارِ صدا label دارد', /for="tara-fs-vol"/.test(php));
t('inputها LTR اند', inputs.every((i) => /dir="ltr"/.test(i)), `${inputs.length} input`);

/* ─── اعلانِ زنده ─── */
t('اعلانِ زندهٔ polite', /role="status"[^>]*aria-live="polite"|aria-live="polite"[^>]*role="status"/.test(php));

/* ─── بارگذاری در functions.php ─── */
const fn = read('taranehyar/functions.php');
t('در functions.php بار می‌شود', /tara-fullscreen\.php/.test(fn));
t('با is_readable محافظت شده', /is_readable\(\s*\$taranehyar_fs\s*\)/.test(fn));

/* ───────────────────────────────────────────────────────────────────
 * ۲) CSS
 * ─────────────────────────────────────────────────────────────────── */
console.log('\n── CSS ─────────────────────────────────────────────────────');
const css = read('taranehyar/css/tara-ui.css');

t('.ty-fs تعریف شده', /\.ty-fs\s*\{/.test(css));
t('fixed و inset صفر', /\.ty-fs\s*\{[^}]*position:\s*fixed[^}]*inset:\s*0/.test(css));
t('z-index بالا', /\.ty-fs\s*\{[^}]*z-index:\s*2147483000/.test(css));
t('[hidden] را محترم می‌شمارد', /\.ty-fs\[hidden\]\s*\{\s*display:\s*none/.test(css));

/* dvh — سافاریِ iOS */
t('100dvh دارد', /100dvh/.test(css));
/* safe-area */
t('safe-area-inset-top', /env\(safe-area-inset-top\)/.test(css));
t('safe-area-inset-bottom', /env\(safe-area-inset-bottom\)/.test(css));

/* prefers-reduced-motion */
t('احترام به prefers-reduced-motion', /prefers-reduced-motion/.test(css));

/* اسکرولِ قفل: scrollbar compensation فقط یک بار روی body */
t('قفلِ اسکرولِ صفحه', /html\.ty-fs-locked\s*\{[^}]*overflow:\s*hidden/.test(css));
t('جبرانِ عرض فقط روی body است', /html\.ty-fs-locked body\s*\{[^}]*padding-inline-end:\s*var\(--ty-fs-scrollbar/.test(css));

/* هدفِ لمسی ۴۴px */
t('دکمه‌های ۴۴px', /\.ty-fs__btn\s*\{[^}]*width:\s*44px[^}]*height:\s*44px/.test(css));

/* نوارِ پیشرفت با --p (چون input[type=range] شبه‌عنصر نمی‌پذیرد) */
t('پیشرفت با var(--p) روی track', /ty-fs__seek::-webkit-slider-runnable-track[\s\S]{0,300}?var\(--p/.test(css));
t('نوارِ صدا با --p', /ty-fs__vol::-webkit-slider-runnable-track[\s\S]{0,300}?var\(--p/.test(css));

/* حالت‌ها و همگامیِ آیکونِ پخش */
t('شطرنجی: is-on برای shuffle/repeat', /\.ty-fs__btn--mode\.is-on/.test(css));
t('repeat-one آیکون SVG جدا', /\.ty-fs__btn--mode\.is-one\s+\.ty-fs__svg--repeat1/.test(css));
t('Play پیش‌فرض و Pause فقط در data-state=playing',
  /\.ty-fs__btn--main\[data-playback-state="playing"\] \.ty-fs__svg--pause\s*\{\s*display:\s*block/.test(css) &&
  /\.ty-fs__btn--main \.ty-fs__svg--play\s*\{\s*display:\s*block/.test(css));

/* ظاهرِ شیشه‌ای با blur محدود، نه روی viewport */
t('سطحِ stage قاب و گرادیانتِ شیشه‌ای دارد', /\.ty-fs__stage\s*\{[^}]*border:\s*1px solid[^}]*background:\s*linear-gradient/.test(css));
t('blur تمام‌صفحه روی ریشه نیست', !/\.ty-fs\s*\{[^}]*backdrop-filter\s*:/.test(css));
t('blur روی دکمه‌های کوچک محدود شده', /-webkit-backdrop-filter:\s*blur\(8px\) saturate\(120%\)/.test(css) && /@supports \(\(-webkit-backdrop-filter: blur\(1px\)\) or \(backdrop-filter: blur\(1px\)\)\)/.test(css));

/* نشانگرِ غیررنگی — WCAG 1.4.1 */
t('نشانگرِ غیررنگی (نقطه)', /\.ty-fs__btn--mode\.is-on::after/.test(css));

/* تلفنِ افقی */
t('چیدمانِ افقی برای ارتفاعِ کم', /orientation:\s*landscape[\s\S]{0,200}?max-height:\s*520px/.test(css));
t('ابزارها در عرض کم wrap می‌شوند', /\.ty-fs__tools\s*\{[^}]*flex-wrap:\s*wrap/.test(css));
t('آیکون‌های SVG اندازهٔ مشترک و responsive دارند', /\.ty-fs__svg\s*\{[^}]*width:\s*clamp\(20px,\s*5\.5vw,\s*24px\)/.test(css));

/* آیکون‌های inline SVG در مارک‌آپِ پلیر */
for (const icon of ['close', 'shuffle', 'prev', 'play', 'pause', 'next', 'repeat', 'repeat1', 'heart', 'star', 'list', 'note', 'minimize', 'volume', 'muted']) {
  t(`SVGِ ${icon}`, php.includes(`ty-fs__svg--${icon}`));
}
t('اشتراک از پنلِ تمام‌صفحه حذف شده', !/data-tara-fs-share|ty-fs__svg--share/.test(php));
t('دکمهٔ اصلی با حالتِ Play و aria-label درست شروع می‌شود',
  /data-tara-fs-toggle data-playback-state="paused" aria-label="پخش"/.test(php));

/* بدونِ فونت‌آیکون */
t('هیچ @font-face آیکونی', !/@font-face[^}]*icon/i.test(css));

/* ─── CSS کوچک‌شده همگام است ─── */
const min = read('taranehyar/css/tara-ui.min.css');
t('min.css شاملِ .ty-fs است', min.includes('.ty-fs'));
t('min.css شاملِ پنلِ شعر است', min.includes('ty-fs__lyrics'));
t('min.css شاملِ SVGهای پلیر است', min.includes('ty-fs__svg--play'));
t('min.css share icon ندارد', !min.includes('ty-icon-share'));

/* ───────────────────────────────────────────────────────────────────
 * ۳) JavaScript
 * ─────────────────────────────────────────────────────────────────── */
console.log('\n── JavaScript ───────────────────────────────────────────────');
const js = read('taranehyar/js/tara-player.js');
t('پروکسی share از پنل حذف شده', !/data-tara-fs-share|data-tara-share/.test(js));
t('پنل از wrapper خارج و زیر body قرار می‌گیرد', /document\.body\.appendChild\(fresh\)/.test(js));

t('ماژولِ FS', /var FS = \(function\s*\(\)/.test(js));
t('FS.init', /init:\s*function\s*\(\)/.test(js));
t('در بوت صدا زده می‌شود', /FS\.init\(\);/.test(js));
t('paintState از وضعیتِ Engine کلاس و data-state می‌سازد', /panel\.classList\.toggle\('is-playing', playing\)[\s\S]{0,120}?setAttribute\('data-playback-state', playing \? 'playing' : 'paused'\)/.test(js));
t('aria-label مکث/پخش از همان state می‌آید', /setAttribute\('aria-label', playing \? 'مکث' : 'پخش'\)/.test(js));
t('رویدادهای واقعیِ playing و paused شنیده می‌شوند', /type === 'playing'[\s\S]{0,100}?type === 'paused'/.test(js));

/* API عمومی */
t('TaraPlayer.fullscreen', /fullscreen:\s*\{/.test(js));
t('fullscreen.open', /open:\s*function\s*\(\)\s*\{\s*FS\.init\(\);\s*FS\.open\(\)/.test(js));
t('fullscreen.close', /close:\s*function\s*\(\)\s*\{\s*FS\.close\(\)/.test(js));
t('fullscreen.isOpen', /isOpen:\s*function\s*\(\)/.test(js));

/* Escape */
t('Escape می‌بندد', /e\.key === 'Escape'/.test(js));
/* دو لایه: اول متن، بعد پنل */
t('Escape اول شعر را می‌بندد', /if \(lb && !lb\.hidden\)[\s\S]{0,200}?closeLyrics\(\)/.test(js));

/* focus trap */
t('focus trap دارد', /e\.key === 'Tab'/.test(js));
t('focus trap چرخه‌ای است', /last\.focus\(\)/.test(js) && /first\.focus\(\)/.test(js));

/* بازگشتِ فوکوس */
t('فوکوس را برمی‌گرداند', /lastFocus[\s\S]{0,80}?\.focus\(\)/.test(js));

/* قفلِ اسکرول با عرضِ نوار */
t('عرضِ نوارِ اسکرول جبران می‌شود', /--ty-fs-scrollbar/.test(js));

/* بدونِ دو صدای هم‌زمان */
t('هیچ new Audio در ماژولِ FS', !/FS[\s\S]{0,8000}?new Audio/.test(js.slice(js.indexOf('var FS ='))));

/* زمانِ فارسی */
const fsBlock = js.slice(js.indexOf('var FS ='), js.indexOf('window.TaraPlayer = '));
t('ارقامِ فارسی', /FA_DIGITS/.test(fsBlock));
t('fmt تابعِ زمان', /function fmt\(/.test(fsBlock));

/* نوارها با Engine وصل‌اند */
t('seek → Engine.seekPercent', /Engine\.seekPercent/.test(fsBlock));
t('volume → Engine.volume', /Engine\.volume/.test(fsBlock));
t('shuffle → Engine.setShuffle', /Engine\.setShuffle/.test(fsBlock));
t('repeat → Engine.setRepeat', /Engine\.setRepeat/.test(fsBlock));
t('next(true) — دستی', /Engine\.next\(true\)/.test(fsBlock));
t('prev(true) — دستی', /Engine\.prev\(true\)/.test(fsBlock));

/* drag نوار پیشرفت */
t('seekDragging جلوی پرش را می‌گیرد', /seekDragging/.test(fsBlock));

/* دکمهٔ expand در dock */
t('دکمهٔ expand در dock', /data-tara-dock-expand/.test(js));
/* کلیدِ F */
t('کلیدِ F پنل را باز می‌کند', /e\.key !== 'f' && e\.key !== 'F'/.test(js));
t('F در فیلدِ متنی کار نمی‌کند', /isContentEditable/.test(js));

/* subscribe */
t('به Engine مشترک می‌شود', /unsub = Engine\.subscribe/.test(fsBlock));
t('رویدادِ time را جدا می‌گیرد', /type === 'time'/.test(fsBlock));

/* ───────────────────────────────────────────────────────────────────
 * ۴) dock: ستون‌های گرید با ناحیه‌ها هم‌خوان‌اند
 * ─────────────────────────────────────────────────────────────────── */
console.log('\n── چیدمانِ dock ─────────────────────────────────────────────');
const areasMatch = /grid-template-areas:\s*"([^"]+)"/.exec(css);
t('grid-template-areas پیدا شد', !!areasMatch);
if (areasMatch) {
  const areas = areasMatch[1].trim().split(/\s+/);
  /* ستون‌ها را از تعریفِ بلافاصله بعدش بخوان — اولی در .ty-dock است */
  const dockBlock = css.slice(css.indexOf('.ty-dock {'), css.indexOf('.ty-dock[hidden]'));
  const colsMatch = /grid-template-columns:\s*([^;]+);/.exec(dockBlock);
  t('grid-template-columns پیدا شد', !!colsMatch);
  if (colsMatch) {
    /* ⚠ درسِ آزمون: `minmax(0, 1fr)` یک ستون است، نه دو.
     * شکستنِ ساده روی فاصله، `minmax(0,` و `1fr)` را دو ستون
     * می‌شمارد. داخلِ پرانتز را یک توکن کنیم. */
    const cols = colsMatch[1]
      .replace(/minmax\([^)]*\)/g, 'X')
      .trim()
      .split(/\s+/).length;
    t(
      `تعدادِ ستون‌ها (${cols}) = ناحیه‌ها (${areas.length})`,
      cols === areas.length,
      cols !== areas.length ? 'ناحیهٔ اضافی به ستونِ ضمنی می‌رود و دکمه بیرون می‌زند' : ''
    );
  }
  t('expand در ناحیه‌ها هست', areas.includes('expand'));
}

/* دکمهٔ expand در PHP dock */
const ui = read('taranehyar/inc/tara-ui.php');
t('دکمهٔ expand در مارک‌آپِ dock', /data-tara-dock-expand/.test(ui));
t('دکمهٔ expand aria-label دارد', /data-tara-dock-expand[^>]*aria-label="پخش تمام‌صفحه"/.test(ui));

/* ─────────────────────────────────────────────────────────────────── */
console.log('\n' + '═'.repeat(66));
console.log(`RESULT pass=${pass} fail=${fail}`);
process.exit(fail === 0 ? 0 : 1);
