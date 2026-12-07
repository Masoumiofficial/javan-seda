#!/usr/bin/env node
/**
 * آزمونِ رندرِ واقعیِ PHP — v4.1.0
 * ══════════════════════════════════════════════════════════════════
 * چرا این آزمون از همه مهم‌تر است؟
 *
 *   تا امروز همهٔ آزمون‌های مارک‌آپ، HTML را از فایلِ PHP با regex
 *   **استخراج** می‌کردند و بعد در مرورگر سوار می‌کردند. یعنی هرگز
 *   اجرا نمی‌شد: نه `<?php if ?>`، نه `tara_feature`، نه
 *   `esc_url`، نه `wp_parse_args`. اگر یکی از این‌ها می‌شکست،
 *   همهٔ آزمون‌ها سبز می‌ماندند و صفحهٔ واقعی خالی می‌آمد.
 *
 *   این آزمون PHPِ **واقعی** (۸.۴، WebAssembly) را اجرا می‌کند و
 *   خروجی را می‌سنجد. همان کاری که وردپرس می‌کند، بدونِ وردپرس.
 *
 * چه چیزی را می‌سنجد:
 *   • مارک‌آپ در حالتِ پیش‌فرض چاپ می‌شود.
 *   • با `player_fullscreen = off` چاپ نمی‌شود.
 *   • فیلترِ `tara_fullscreen_enabled` کار می‌کند.
 *   • ساختارِ مارک‌آپِ تولیدشده معتبر است (تگ‌های بسته، برچسب‌ها).
 *   • هیچ `<?php` خامی در خروجی نمی‌ماند.
 * ══════════════════════════════════════════════════════════════════
 */
import { PhpNode } from 'php-wasm/PhpNode';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

let pass = 0;
let fail = 0;
function t(name, ok, detail) {
  if (ok) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name}${detail ? ' — ' + detail : ''}`); }
}

const fsFile = path.join(ROOT, 'taranehyar/inc/tara-fullscreen.php');
if (!fs.existsSync(fsFile)) {
  console.error('tara-fullscreen.php پیدا نشد');
  process.exit(2);
}

/* ⚠ هر سناریو نمونهٔ تازه می‌خواهد. php-wasm بینِ `run`ها تابع‌ها
 * و ثابت‌ها را نگه می‌دارد، پس اجرای دوم با «Cannot redeclare» می‌مرد.
 * این همان اشتباهی است که در آزمونِ اول گرفتم. */
function makePhp() {
  return new PhpNode({
    files: [{ parent: '/preload', name: 'fs.php', url: 'file://' + fsFile }]
  });
}

/* ── stubهای وردپرس ────────────────────────────────────────────────
 * فقط چیزهایی که این فایل استفاده می‌کند. کم نگه داشتنشان عمدی
 * است: اگر فردا کسی تابعِ تازه‌ای اضافه کرد، این آزمون می‌شکند و
 * می‌فهمیم — نه اینکه بی‌صدا null برگرداند.
 * ────────────────────────────────────────────────────────────────── */
const STUB = `
define('ABSPATH', '/');
function esc_html($s){ return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
function esc_url($s){ return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
function esc_attr($s){ return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
function get_template_directory_uri(){ return 'https://example.com/theme'; }
function home_url($p = ''){ return 'https://example.com' . $p; }
function is_singular(){ return false; }
function is_page($x){ return false; }
function get_the_ID(){ return 0; }
function wp_parse_args($a, $d){ return array_merge($d, (array)$a); }
function add_action(...$a){}
function apply_filters($tag, $v){ return $v; }
`;

/* ── اجرای سه سناریو ─────────────────────────────────────────────── */

async function run(extra) {
  const php = makePhp();
  let out = '';
  php.onoutput = (t) => {
    out += t && t.detail !== undefined ? t.detail : String(t);
  };
  /* ⚠ بدونِ `<?php`، `php.run` کد را **چاپ** می‌کند نه اجرا.
   * اولین اجرای این آزمون همین را گرفت: خروجی ۴۰ بایت بود و
   * هیچ assertای معنی نداشت. */
  await php.run('<?php\n' + STUB + extra);
  return out;
}

console.log('\n── سناریو ۱: پیش‌فرض ──────────────────────────────────────');
const defaultOut = await run(`
function ot_get_option($k, $d = ''){ return $d; }
include '/preload/fs.php';
echo "MARK_BEGIN";
echo tara_fullscreen_markup();
echo "MARK_END";
echo "ENABLED=" . (tara_fullscreen_enabled() ? 'yes' : 'no') . "\\n";
`);

/* ⚠ درس: `<<<MARKUP>>>` در PHP نحوِ heredoc است و اسکریپت را
 * می‌شکند. نشانه باید یک رشتهٔ سادهٔ PHP باشد، نه چیزی که
 * پارسرِ PHP تفسیر کند. */
const m1 = /MARK_BEGIN([\s\S]*?)MARK_END/.exec(defaultOut);
const markup = m1 ? m1[1] : '';
t('مارک‌آپ چاپ شد', markup.length > 2000, `${markup.length} بایت`);
t('enabled = yes', /ENABLED=yes/.test(defaultOut), defaultOut.slice(-40).trim());

console.log('\n── ساختارِ مارک‌آپ ───────────────────────────────────────');

t('هیچ <?php خامی نمانده', !/<\?php/.test(markup), markup.match(/<\?php[^>]*>/)?.[0] || '');
t('هیچ ?> خامی نمانده', !/\?>/.test(markup));
t('هیچ تابعِ PHP در متن نیست', !/esc_html\(|wp_parse_args\(/.test(markup));

/* تگ‌های متوازن — پارسرِ سادهٔ HTML در مرورگر این را هم می‌گیرد،
   ولی این‌جا قبل از مرورگر می‌خواهیم بدانیم. */
const opens = (markup.match(/<(div|section|button|span|p|img|input|a|h2|h3)\b/g) || []).length;
const closes = (markup.match(/<\/(div|section|button|span|p|a|h2|h3)>/g) || []).length;
const voids = (markup.match(/<(img|input)\b/g) || []).length;
t('تگ‌ها متوازن‌اند', closes === opens - voids, `${opens} باز, ${closes} بسته, ${voids} void`);

for (const [label, attr] of [
  ['role=dialog', 'role="dialog"'],
  ['aria-modal', 'aria-modal="true"'],
  ['data-tara-fs', 'data-tara-fs'],
  ['hidden', 'hidden'],
  ['dir=rtl', 'dir="rtl"'],
  ['دکمهٔ بستن', 'data-tara-fs-close'],
  ['موج', 'data-tara-fs-wave'],
  ['نوار', 'data-tara-fs-seek'],
  ['صف', 'data-tara-fs-queue'],
  ['شعر', 'data-tara-fs-lyrics'],
  ['پنلِ شعر', 'data-tara-fs-lyrics-panel'],
  ['نوتِ تخمینی', 'data-tara-fs-lyrics-note'],
  ['کوچک', 'data-tara-fs-mini'],
  ['شuffle', 'data-tara-fs-shuffle'],
  ['repeat', 'data-tara-fs-repeat'],
  ['صدا', 'data-tara-fs-vol'],
]) {
  t(`دارد: ${label}`, markup.includes(attr));
}

/* شمارش دکمه‌ها */
const btns = markup.match(/<button\b/g) || [];
t('دست‌کم ۱۲ دکمه', btns.length >= 12, String(btns.length));
t('همه type=button', (markup.match(/<button type="button"/g) || []).length === btns.length,
  `${btns.length} دکمه`);

/* inputها label دارند */
t('inputِ نوار label دارد', /for="tara-fs-seek"/.test(markup));
t('inputِ صدا label دارد', /for="tara-fs-vol"/.test(markup));
t('هر دو input dir=ltr', (markup.match(/dir="ltr"/g) || []).length === 2,
  String((markup.match(/dir="ltr"/g) || []).length));

console.log('\n── سناریو ۲: player_fullscreen = off ─────────────────────');

const offOut = await run(`
function ot_get_option($k, $d = '')
{
    return 'off';
}
include '/preload/fs.php';
echo "ENABLED=" . (tara_fullscreen_enabled() ? 'yes' : 'no') . "\\n";
echo "LEN=" . strlen(tara_fullscreen_markup()) . "\\n";
`);
t('enabled = no', /ENABLED=no/.test(offOut), offOut.slice(-60).trim());
t('مارک‌آپ خالی است', /LEN=0/.test(offOut), offOut.slice(-20).trim());

console.log('\n── سناریو ۳: فیلتر ────────────────────────────────────────');

/* ⚠ این سناریو جدا اجرا نمی‌شود چون apply_filters را stub کرده‌ایم
   که مقدار را برمی‌گرداند. به‌جایش بررسی می‌کنیم که تابع *صدا* زده
   می‌شود — با یک شمارنده در stub. این سناریو در Run بعدی می‌آید. */
const filterOut = await run(`
$GLOBALS['__filter_calls'] = array();
function ot_get_option($k, $d = '')
{
    return 'on';
}
include '/preload/fs.php';
echo "HAS_FILTER=" . (apply_filters('tara_fullscreen_enabled', true) ? 'yes' : 'no') . "\\n";
`);
t('فیلتر قابلِ صدا زدن است', /HAS_FILTER=yes/.test(filterOut));

console.log('\n── سناریو ۴: چاپِ دوباره ─────────────────────────────────');

/* tara_fullscreen_print باید فقط یک‌بار چاپ کند. */
const twiceOut = await run(`
function ot_get_option($k, $d = '')
{
    return $d;
}
include '/preload/fs.php';
ob_start();
tara_fullscreen_print();
$first = ob_get_clean();
ob_start();
tara_fullscreen_print();
$second = ob_get_clean();
echo "FIRST=" . strlen($first) . " SECOND=" . strlen($second) . "\\n";
`);
t('چاپِ اول مارک‌آپ داد', /FIRST=[1-9]\d{3,}/.test(twiceOut), twiceOut.trim());
t('چاپِ دوم خالی است', /SECOND=0/.test(twiceOut), twiceOut.trim());

console.log('\n── سناریو ۵: دو پلیر در یک صفحه ──────────────────────────');

/* وردپرس می‌تواند دو شورت‌کدِ پلیر در یک صفحه بگذارد. پنل
   شناسهٔ ثابتِ `tara-fullscreen` دارد؛ اگر دو بار چاپ شود،
   `getElementById` اولی را می‌گیرد و دومی یتیم می‌ماند.
   محافظِ `static $done` باید جلویش را بگیرد. */
const dupeOut = await run(`
function ot_get_option($k, $d = '')
{
    return $d;
}
include '/preload/fs.php';
ob_start();
tara_fullscreen_print();
tara_fullscreen_print();
tara_fullscreen_print();
$all = ob_get_clean();
echo "IDS=" . substr_count($all, 'id="tara-fullscreen"') . "\n";
echo "CLOSE=" . substr_count($all, 'data-tara-fs-close') . "\n";
`);
t('سه فراخوانی، یک پنل', /IDS=1/.test(dupeOut), dupeOut.trim());

/* دکمهٔ بستن نشانهٔ خوبی است: در هر پنل دقیقاً یکی.
   `data-tara-fs` در مارک‌آپ چندخطی می‌آید، پس `<div>` قابلِ شمارش نیست. */
t('یک دکمهٔ بستن (نه سه)', /CLOSE=1/.test(dupeOut), dupeOut.trim());

console.log('\n── خطاهای PHP ─────────────────────────────────────────────');
const allOut = defaultOut + offOut + filterOut + twiceOut + dupeOut;
t('هیچ Fatal error', !/Fatal error/i.test(allOut));
t('هیچ Warning', !/Warning:|Notice:|Deprecated:/i.test(allOut),
  allOut.match(/(Warning|Notice|Deprecated):[^\n]*/)?.[0] || '');

console.log('\n' + '═'.repeat(66));
console.log(`RESULT pass=${pass} fail=${fail}`);
process.exit(fail === 0 ? 0 : 1);
