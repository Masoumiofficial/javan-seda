/**
 * ساختِ هارنسِ آزمونِ مرورگر از **خروجیِ واقعیِ PHP**
 * =================================================================
 * پیش از این، صفحهٔ آزمون دستی در `/tmp` ساخته می‌شد و با regex از
 * PHP بازسازی می‌شد. آن روش شکننده بود و در هر سشن از نو لازم بود.
 *
 * این اسکریپت:
 *   ۱) `tara_video()` را در PHPِ واقعی با بدل‌های وردپرس اجرا می‌کند
 *      و مارک‌آپِ کارت را می‌گیرد.
 *   ۲) همان مارک‌آپ را برای سناریوهای مختلف (عادی، ۴۰۴، ۵۰۰، کند،
 *      قطعِ اتصال، محتوای خراب) تکرار می‌کند.
 *   ۳) CSS و JS واقعیِ قالب را داخلش می‌گذارد.
 *   ۴) یک «کارتِ دستی» هم با `controls` می‌سازد تا رفتارِ کنترلِ بومی
 *      مستقل از پلیر سنجیده شود.
 *
 * خروجی: tests/fixtures/browser/index.html
 * اجرا:   node tests/browser/build-harness.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PhpNode } = require('php-wasm/PhpNode');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const THEME = path.join(ROOT, 'taranehyar');
const OUT_DIR = path.join(ROOT, 'tests', 'fixtures', 'browser');
/* پورتِ سرورِ فیکسچر — همهٔ URLها از همین ساخته می‌شوند تا آزمون
   به پورتِ ثابت گره نخورد (و با سرورِ کهنه در پورتِ دیگر اشتباه نشود). */
const PORT = Number(process.env.TARA_PORT || 8500);
const BASE = `http://127.0.0.1:${PORT}`;

/* ── بدل‌های وردپرس و اجرای تابعِ واقعیِ tara_video() ── */
const php = `<?php
function wp_parse_args($a,$d){ return array_merge($d,(array)$a); }
function esc_html($s){ return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
function esc_attr($s){ return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
function esc_url($s){ return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
function esc_url_raw($s){ return (string)$s; }
function wp_unique_id($p=''){ static $n=0; return $p . (++$n); }
function wp_json_encode($v,$o=0){ return json_encode($v,(int)$o); }
function is_ssl(){ return true; }
function is_admin(){ return false; }
function apply_filters($t,$v){ return $v; }
function add_filter($t,$c,$p=10,$a=1){ return true; }
function add_action($t,$c,$p=10,$a=1){ return true; }
function do_action($t){ return true; }
function shortcode_exists($t){ return false; }
function wp_kses_post($s){ return $s; }
function sanitize_text_field($s){ return trim((string)$s); }
function wp_strip_all_tags($s){ return strip_tags((string)$s); }
function absint($n){ return abs((int)$n); }
function get_option($k,$d=false){ return $d; }
function get_bloginfo($k=''){ return ''; }
function home_url($p=''){ return 'https://example.test' . $p; }
function get_template_directory_uri(){ return 'https://example.test/theme'; }
function get_stylesheet_directory_uri(){ return 'https://example.test/theme'; }
function get_template_directory(){ return '/tmp/theme'; }
function get_stylesheet_directory(){ return '/tmp/theme'; }
function __($s,$d=null){ return $s; }
function esc_html__($s,$d=null){ return $s; }
function esc_attr__($s,$d=null){ return $s; }
function _n($s,$p,$n,$d=null){ return 1==$n?$s:$p; }
function wp_get_attachment_url($id){ return ''; }
function wp_get_attachment_metadata($id){ return array(); }
function get_post_meta($id,$k,$s=false){ return ''; }
function get_the_ID(){ return 0; }
function tara_fa_number($n){
  $fa=['۰','۱','۲','۳','۴','۵','۶','۷','۸','۹'];
  return str_replace(array_map('strval',range(0,9)),$fa,(string)$n);
}
if(!defined('ABSPATH')) define('ABSPATH','/');
if(!defined('TARANEHYAR_DIR')) define('TARANEHYAR_DIR','/tmp/theme');
if(!defined('TARANEHYAR_URI')) define('TARANEHYAR_URI','https://example.test/theme');
if(!defined('TARANEHYAR_VERSION')) define('TARANEHYAR_VERSION','3.18.1');

require '/tmp/theme/inc/tara-ui.php';

if(!function_exists('tara_video')){
  fwrite(STDERR, "PROBLEM: tara_video تعریف نشد\\n"); exit(1);
}

/* یک کارت با چند کیفیت + پوستر — همان شکلِ واقعیِ قالب */
$html = tara_video([
  'src'    => 'BASEURL_PLACEHOLDER/media/q720.mp4',
  'poster' => 'BASEURL_PLACEHOLDER/poster.jpg',
  'title'  => 'پرچم سفید',
  'artist' => 'محسن چاوشی',
  /* شکلِ درست: نگاشتِ «کیفیت ⇒ آدرس». تابعِ واقعی کلیدِ آرایه را
     به‌عنوانِ شمارهٔ کیفیت می‌خواند و برچسب را از آن می‌سازد، پس
     آرایه‌ای از آبجکت‌ها نتیجه‌اش «0p/1p/2p» می‌شود. */
  'sources' => [
    1080 => 'BASEURL_PLACEHOLDER/media/q1080.mp4',
    720  => 'BASEURL_PLACEHOLDER/media/q720.mp4',
    480  => 'BASEURL_PLACEHOLDER/media/q480.mp4',
  ],
]);

echo "===VIDEO===\\n" . $html;
`;

fs.mkdirSync('/tmp/theme/inc', { recursive: true });
fs.writeFileSync('/tmp/harness-php.php', php);

const files = [
  { parent: '/tmp/theme/inc', name: 'tara-ui.php', url: 'file://' + path.join(THEME, 'inc', 'tara-ui.php') },
  { parent: '/preload', name: 'run.php', url: 'file:///tmp/harness-php.php' },
];

const engine = new PhpNode({ files });
let out = '';
engine.onoutput = (t) => { out += t && t.detail !== undefined ? t.detail : String(t); };
let errOut = '';
engine.onerror = (e) => { errOut += e && e.detail !== undefined ? e.detail : String(e); };

await engine.run('<?php require "/preload/run.php";');

const marker = out.indexOf('===VIDEO===');
if (marker < 0) {
  console.error('tara_video() خروجی نداد.');
  console.error(out.slice(0, 500));
  if (errOut) console.error(errOut.slice(0, 500));
  process.exit(1);
}

let cardHtml = out.slice(marker + '===VIDEO==='.length).trim()
  .split('BASEURL_PLACEHOLDER').join(BASE);
if (!cardHtml.includes('<video')) {
  console.error('مارک‌آپِ کارت <video> ندارد — تولید ناقص است.');
  process.exit(1);
}

const css = fs.readFileSync(path.join(THEME, 'css', 'tara-ui.css'), 'utf8');
const js = fs.readFileSync(path.join(THEME, 'js', 'tara-player.js'), 'utf8');

/* ── کارت‌های سناریو: همان مارک‌آپِ واقعی با src عوض‌شده ── */
const swapSrc = (html, src) =>
  html.replace(/(<video[^>]*\ssrc=")[^"]*(")/, (m, a, b) => a + src + b);

const scenarios = [
  ['normal', cardHtml],
  ['404', swapSrc(cardHtml, BASE + '/cdn/404')],
  ['500', swapSrc(cardHtml, BASE + '/cdn/500.mp4')],
  ['bad', swapSrc(cardHtml, BASE + '/cdn/bad.mp4')],
  ['slow', swapSrc(cardHtml, BASE + '/cdn/slow.mp4')],
  ['abort', swapSrc(cardHtml, BASE + '/cdn/abort.mp4')],
];

const tagged = scenarios.map(([id, html]) =>
  `<div class="scenario" data-test="${id}" style="margin:24px 0">${html}</div>`
).join('\n');

/* دو کارتِ دیگر برای آزمونِ چند‌پلیر.
   کارتِ اول با `data-test="multi"` (آزمون همین نام را می‌خواهد) و
   دومی با `multi2` تا وجودِ همزمانِ چند پلیر هم پوشش داشته باشد. */
const multi = [['multi', 1], ['multi2', 2]].map(([id, n]) =>
  `<div class="scenario" data-test="${id}" style="margin:24px 0">${cardHtml}</div>`
).join('\n');

/* کارتِ کنترلِ بومی: برای سنجشِ ارتفاع و flicker */
const native = `
<div class="scenario" data-test="native" style="margin:24px 0">
  <div class="ty-video__stage" style="position:relative;aspect-ratio:16/9;background:#000;overflow:hidden">
    <video id="native-video" controls preload="metadata"
           poster="${BASE}/poster.jpg"
           src="${BASE}/media/q720.mp4"
           style="display:block;width:100%;height:100%;object-fit:contain;background:#000"></video>
  </div>
</div>`;

const page = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>هارنسِ آزمونِ پلیر — v3.18.1</title>
<style>
  ${css}
  body { margin: 0; padding: 16px; background: #14101f; color: #f2f0fb;
         font-family: Vazirmatn, system-ui, sans-serif; }
  .scenario { max-width: 760px; }
</style>
</head>
<body>
<main class="wrap">
<div id="js-off" style="display:none">JS خاموش است</div>
${tagged}
${multi}
${native}
</main>
<script>
${js}
</script>
</body>
</html>`;

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, 'index.html'), page);

const videoTags = (page.match(/<video/g) || []).length;
const sourceTags = (page.match(/<source\s/g) || []).length;
console.log('هارنس ساخته شد: tests/fixtures/browser/index.html');
console.log(`  کارت‌ها: ${scenarios.length} + ${multi.split('data-test').length - 1} چند‌پلیر + ۱ بومی`);
console.log(`  <video>: ${videoTags}  ·  <source> فرزند: ${sourceTags}`);
console.log(`  حجم: ${(page.length / 1024).toFixed(0)} KB`);

if (sourceTags > 0) {
  console.error('هشدار: <source> فرزند پیدا شد — خطای مدیا را پنهان می‌کند.');
  process.exit(1);
}
