/**
 * تولیدِ فیکسچرِ سکشنِ آلبوم از **کدِ واقعیِ PHP**
 * =================================================================
 * چرا این ابزار؟
 *   سه آزمون (`check-album-theme-battle`, `check-album-contrast`,
 *   `check-album-js`) به `preview-album/_section.html` تکیه داشتند —
 *   فایلی که در `.gitignore` است و در هیچ checkoutِ تازه‌ای وجود
 *   ندارد. نتیجه: آن آزمون‌ها فقط روی ماشینِ سازنده اجرا می‌شدند و
 *   در واقع هیچ‌وقت بخشی از چرخهٔ کیفیت نبودند.
 *
 * راه‌حل:
 *   به‌جای یک فایلِ تولیدیِ ثابت، همان تابعِ تولیدکنندهٔ قالب
 *   (`tara_album_tracks_section`) را در PHPِ واقعی اجرا می‌کنیم و
 *   خروجی را روی دیسک می‌گذاریم. اگر مارک‌آپ عوض شود، فیکسچر هم
 *   عوض می‌شود — یعنی آزمون همیشه همان چیزی را می‌سنجد که کاربر
 *   می‌بیند.
 *
 * خروجی (در `.gitignore` نیست، چون از کد ساخته می‌شود و باید تازه بماند):
 *   tests/fixtures/album-section.html
 *   tests/fixtures/album-section.json   (دادهٔ صف، برای آزمونِ JS)
 *
 * اجرا: node tools/render-album-fixture.mjs
 *       node tools/render-album-fixture.mjs --check   (فقط تازه‌بودن)
 */
import fs from 'node:fs';
import path from 'node:path';
import { PhpNode } from 'php-wasm/PhpNode';

const ROOT = process.cwd();
const THEME = path.join(ROOT, 'taranehyar');
const OUT_DIR = path.join(ROOT, 'tests', 'fixtures');
const OUT_HTML = path.join(OUT_DIR, 'album-section.html');
const OUT_JSON = path.join(OUT_DIR, 'album-section.json');

/* همان ۱۰ قطعهٔ مرجعِ پست ۲۳۳۲۰ — دادهٔ واقعیِ آلبوم، نه ساختگی */
const BASE = 'https://dl.ahangban.ir/album/m/mohsen-chavoshi/Mohsen%20Chavoshi%20-%20Parchame%20Sefid';
const SEED = [
  ['پرچم سفید', 'Parchame Sefid', '01'],
  ['خوان هفتصد', 'Khane Haftsad', '02'],
  ['خواب بعد از ظهر', 'Khabe Bad Az Zohr', '03'],
  ['جوابم نکن', 'Javabam Nakon', '04'],
  ['هر روز پاییزه', 'Har Rooz Payize', '05'],
  ['قطار', 'Ghatar', '06'],
  ['با من بمون', 'Ba Man Bemon', '07'],
  ['تقاص', 'Teghes', '08'],
  ['مردم آزار', 'Mardom Azar', '09'],
  ['بگو مگو', 'Bego Mego', '10'],
];

/* نکته: کلیدِ `src` الزامی است — تابعِ واقعی ردیفِ بدونِ `src` را
   کامل رد می‌کند (حتی اگر src_128/src_320 داشته باشد). این دقیقاً
   همان اعتبارسنجیِ امنیتیِ v3.17.21 است و نباید دورش زد. */
const tracks = SEED.map(([name, en, no]) => ({
  id: no,
  title: name,
  artist: 'محسن چاوشی',
  src: `${BASE}/%5B320%5D/${no}.%20Mohsen%20Chavoshi%20-%20${encodeURIComponent(en)}%20%5B320%5D.mp3`,
  src_320: `${BASE}/%5B320%5D/${no}.%20Mohsen%20Chavoshi%20-%20${encodeURIComponent(en)}%20%5B320%5D.mp3`,
  src_128: `${BASE}/%5B128%5D/${no}.%20Mohsen%20Chavoshi%20-%20${encodeURIComponent(en)}%20%5B128%5D.mp3`,
  duration: `0${(no.charCodeAt(1) - 48) + 3}:2${no.charCodeAt(1) - 48}`,
}));

/* ── کدِ PHP: فایلِ واقعی را با بدل‌های وردپرس بار می‌کنیم ──
   تلاشِ اول با tokenizer بود و شکست خورد (شمارشِ آکولاد داخلِ رشته‌ها
   قابلِ اعتماد نیست). بارگذاریِ کاملِ فایل بسیار ساده‌تر و دقیق‌تر است:
   فایل فقط دو `add_action` در انتها دارد و بقیه‌اش تعریفِ تابع است. */
const php = `<?php
/* ── بدل‌های حداقلیِ وردپرس ── */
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
function wp_parse_url($u,$c=-1){ return parse_url($u,$c); }
function wp_doing_ajax(){ return false; }
function wp_is_mobile(){ return false; }
function wp_get_theme(){ return null; }
function get_option($k,$d=false){ return $d; }
function get_bloginfo($k=''){ return ''; }
function home_url($p=''){ return 'https://example.test' . $p; }
function wp_get_attachment_url($id){ return ''; }
function wp_get_attachment_metadata($id){ return array(); }
function get_post_meta($id,$k,$s=false){ return ''; }
function get_the_ID(){ return 0; }
function get_post_type($id=0){ return ''; }
function is_singular($t=''){ return false; }
function is_single($t=''){ return false; }
function is_page($t=''){ return false; }
function is_archive(){ return false; }
function in_the_loop(){ return false; }
function get_the_title($id=0){ return ''; }
function get_permalink($id=0){ return ''; }
function wp_reset_postdata(){ return true; }
function wp_enqueue_style(){} function wp_enqueue_script(){}
function wp_register_style(){} function wp_register_script(){}
function wp_localize_script(){} function wp_add_inline_style(){}
function wp_add_inline_script(){} function wp_script_is(){} 
function wp_style_is(){} function wp_enqueue_media(){}
function current_user_can($c){ return false; }
function wp_nonce_field(){} function wp_nonce_url($u){ return $u; }
function check_ajax_referer(){} function wp_send_json(){}
function wp_send_json_success(){} function wp_send_json_error(){}
function __($s,$d=null){ return $s; }
function _e($s,$d=null){ echo $s; }
function esc_html__($s,$d=null){ return $s; }
function esc_attr__($s,$d=null){ return $s; }
function esc_html_e($s,$d=null){ echo $s; }
function esc_attr_e($s,$d=null){ echo $s; }
function _n($s,$p,$n,$d=null){ return 1==$n?$s:$p; }
function wp_kses($s,$a){ return $s; }
function wp_kses_allowed_html($c=''){ return array(); }
function wp_get_global_settings(){ return array(); }
function wp_theme_has_theme_json(){ return false; }
function get_template_directory_uri(){ return 'https://example.test/theme'; }
function get_stylesheet_directory_uri(){ return 'https://example.test/theme'; }
function get_template_directory(){ return '/tmp/theme'; }
function get_stylesheet_directory(){ return '/tmp/theme'; }
function tara_fa_number($n){
  $fa=['۰','۱','۲','۳','۴','۵','۶','۷','۸','۹'];
  return str_replace(array_map('strval',range(0,9)),$fa,(string)$n);
}

if(!defined('ABSPATH')) define('ABSPATH','/');
if(!defined('TARANEHYAR_DIR')) define('TARANEHYAR_DIR','/tmp/theme');
if(!defined('TARANEHYAR_URI')) define('TARANEHYAR_URI','https://example.test/theme');
if(!defined('TARANEHYAR_VERSION')) define('TARANEHYAR_VERSION','3.18.1');

/* فایلِ واقعیِ قالب را بار کن. فقط دو add_action در انتها دارد
   که با بدل‌های بالا بی‌اثر می‌شوند. */
require '/tmp/theme/inc/tara-ui.php';

if(!function_exists('tara_album_tracks_section')){
  fwrite(STDERR, "PROBLEM: تابعِ tara_album_tracks_section تعریف نشد\\n");
  exit(1);
}

$tracks = json_decode(file_get_contents('/tmp/tracks.json'), true);
if(!is_array($tracks)){ fwrite(STDERR, "PROBLEM: tracks.json خوانده نشد\\n"); exit(1); }

$html = tara_album_tracks_section($tracks, ['title'=>'پرچم سفید','album'=>'محسن چاوشی']);
echo "===HTML===\\n" . $html;
`;

const phpFile = '/tmp/render-album-fixture.php';
fs.writeFileSync(phpFile, php);
fs.writeFileSync('/tmp/tracks.json', JSON.stringify(tracks, null, 1));

/* اگر --check: فقط مقایسه کن */
const checkOnly = process.argv.includes('--check');
const before = fs.existsSync(OUT_HTML) ? fs.readFileSync(OUT_HTML, 'utf8') : null;

const files = [
  { parent: '/tmp/theme/inc', name: 'tara-ui.php', url: 'file://' + path.join(THEME, 'inc', 'tara-ui.php') },
  { parent: '/tmp', name: 'tracks.json', url: 'file:///tmp/tracks.json' },
  { parent: '/preload', name: 'run.php', url: 'file://' + phpFile },
];

const engine = new PhpNode({ files });
let out = '';
engine.onoutput = (t) => { out += t && t.detail !== undefined ? t.detail : String(t); };
let errOut = '';
engine.onerror = (e) => { errOut += e && e.detail !== undefined ? e.detail : String(e); };

await engine.run('<?php require "/preload/run.php";');

const marker = out.indexOf('===HTML===');
if (marker < 0) {
  console.error('مارکرِ HTML در خروجیِ PHP پیدا نشد. خروجی خام:');
  console.error(out.slice(0, 800));
  process.exit(1);
}
const html = out.slice(marker + '===HTML==='.length).trim();

if (!html) {
  console.error('خروجیِ PHP خالی است — تابعِ آلبوم چیزی برنگرداند.');
  process.exit(1);
}

/* بررسیِ سلامتِ خروجی پیش از نوشتن */
const problems = [];
if (!html.includes('ty-album__table')) problems.push('جدولِ آلبوم نیست');
if (!html.includes('ty-album__row')) problems.push('ردیف نیست');
const rowCount = (html.match(/class="ty-album__row"/g) || []).length;
if (rowCount !== 10) problems.push(`تعدادِ ردیف ${rowCount} است، انتظار ۱۰`);

if (problems.length) {
  console.error('خروجیِ PHP سالم نیست:\n  · ' + problems.join('\n  · '));
  process.exit(1);
}

if (checkOnly) {
  if (before === html) {
    console.log('فیکسچر تازه است.');
  } else {
    console.error('فیکسچر کهنه است — `node tools/render-album-fixture.mjs` را اجرا کنید.');
    process.exit(1);
  }
} else {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_HTML, html);
  fs.writeFileSync(OUT_JSON, JSON.stringify(tracks, null, 2));
  console.log(`فیکسچر نوشته شد: ${path.relative(ROOT, OUT_HTML)}`);
  console.log(`  ردیف: ${rowCount}  · حجم: ${html.length} کاراکتر`);
  console.log(`دادهٔ صف: ${path.relative(ROOT, OUT_JSON)} (${tracks.length} قطعه)`);
}
