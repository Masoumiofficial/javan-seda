<?php
/**
 * تستِ رگرسیونِ ۳.۱۷.۱۸ — رفعِ «array offset on false»
 * ==========================================================================
 * این تست ۳ مسئلهٔ مستقل را می‌سنجد:
 *
 *   ۱) `add_sections()` در برابر هر شکلِ خرابِ sections مقاوم است
 *      — همان که ۳۰ بار در لاگِ ۳ دسامبر آمد.
 *   ۲) تب‌های ناوبریِ پیشخوان (`ui-tabs-nav`) با عنصر خراب، تبِ
 *      «بی‌نام» نمی‌سازند.
 *   ۳) `ot-functions-admin.php` با `sections` غایب/نادرست نمی‌ترکد.
 *
 * اجرا:
 *     php tests/run-31718.php
 *
 * خروجی: «PASS» یا «FAIL» برای هر سنجه + خلاصه.
 *
 * @package Taranehyar
 */

$GLOBALS['t_pass'] = 0;
$GLOBALS['t_fail'] = 0;

/**
 * یک سنجه.
 *
 * @param string $name  نام.
 * @param bool   $cond  شرط.
 * @param string $note  توضیحِ شکست.
 * @return void
 */
function t( $name, $cond, $note = '' ) {
	if ( $cond ) {
		$GLOBALS['t_pass']++;
		echo "PASS  $name\n";
	} else {
		$GLOBALS['t_fail']++;
		echo "FAIL  $name" . ( '' !== $note ? "  ← $note" : '' ) . "\n";
	}
}

/* در php-wasm ممکن است dirname(__DIR__) مسیر درست ندهد؛
   متغیر محیطی یا ثابتِ TARA_ROOT اولویت دارد. */
$root = getenv( 'TARA_ROOT' );
if ( ! $root || ! is_dir( $root ) ) {
	$root = dirname( __DIR__ );
}
if ( ! is_dir( $root . '/taranehyar' ) ) {
	/* آخرین تلاش: از محلِ فایلِ تست */
	$root = dirname( dirname( __FILE__ ) );
}

echo "══════════════════════════════════════════════════════════════\n";
echo "  تستِ رگرسیون ۳.۱۷.۱۸ — خطاهای لاگِ پروداکشن\n";
echo "══════════════════════════════════════════════════════════════\n\n";

$api = $root . '/taranehyar/inc/option-tree/includes/ot-settings-api.php';
$adm = $root . '/taranehyar/inc/option-tree/includes/ot-functions-admin.php';

t( 'فایل ot-settings-api.php موجود است', file_exists( $api ) );
t( 'فایل ot-functions-admin.php موجود است', file_exists( $adm ) );

$src_api = file_exists( $api ) ? file_get_contents( $api ) : '';
$src_adm = file_exists( $adm ) ? file_get_contents( $adm ) : '';

/* =====================================================================
 * ۱) add_sections — محافظتِ عنصر
 * ===================================================================== */
echo "\n--- ۱) add_sections() ---\n";

/* فقط بدنهٔ add_sections را برمی‌داریم */
$start = strpos( $src_api, 'public function add_sections()' );
$body  = false !== $start ? substr( $src_api, $start, 2600 ) : '';
$end   = strpos( $body, 'return false;' );
if ( false !== $end ) {
	$body = substr( $body, 0, $end );
}

t( 'بدنهٔ add_sections پیدا شد', '' !== $body );

t(
	'add_sections هر عنصر را آرایه‌بودن می‌سنجد (is_array)',
	false !== strpos( $body, 'is_array( $section )' ),
	'بدون این، $section[\'id\'] روی false هشدار می‌دهد'
);

t(
	'add_sections عنصر بدون id را رد می‌کند',
	false !== strpos( $body, "isset( \$section['id'] )" ),
	'id خالی = تبِ بی‌نام در پیشخوان'
);

t(
	'add_sections صفحهٔ بدون menu_slug را رد می‌کند',
	false !== strpos( $body, "isset( \$page['menu_slug'] )" ),
	'add_settings_section بدون slug بی‌معناست'
);

t(
	'add_sections از esc/string-cast برای id استفاده می‌کند',
	false !== strpos( $body, '(string) $section' ),
	'id غیررشته‌ای (مثلاً int) باعث type-juggling می‌شد'
);

/* الگویِ ضدِ رگرسیون: نباید دوباره مستقیم $section['id'] بدون بررسی باشد */
$bad = preg_match(
	'/add_settings_section\s*\(\s*\n\s*\$section\[/',
	$body
);
t(
	'الگویِ قدیمی (add_settings_section با $section مستقیم) برنگشته',
	0 === $bad,
	'این همان کدی است که در خط ۳۹۹ خطا می‌داد'
);

/* =====================================================================
 * ۲) تب‌های ناوبری
 * ===================================================================== */
echo "\n--- ۲) تب‌های ناوبری (ui-tabs-nav) ---\n";

t(
	'بررسی is_array روی page[sections] هست',
	false !== strpos( $src_api, "is_array( \$page['sections'] )" ),
	'اگر sections رشته باشد، count() در PHP 8 fatal می‌دهد'
);

t(
	'عنصرهای خراب در ساخت تب رد می‌شوند',
	(bool) preg_match( '/foreach\(\s*\$page\[.sections.\]\s+as\s+\$section\s*\)\s*\{\s*\n\s*if \( ! is_array\( \$section \)/', $src_api ),
	'وگرنه tab_ با id خالی ساخته می‌شد'
);

t(
	'تب‌ها فقط وقتی چاپ می‌شوند که حداقل یکی سالم باشد',
	false !== strpos( $src_api, "'<ul class=\"ui-tabs-nav\">' . \$nav_tabs" ),
	'وگرنه یک <ul> خالی در HTML می‌ماند'
);

/* =====================================================================
 * ۳) ot-functions-admin
 * ===================================================================== */
echo "\n--- ۳) ot-functions-admin.php ---\n";

/* هر دو حلقه‌ای که sections را می‌چرخانند */
$loops = preg_match_all(
	'/foreach\(\s*\$page\[.sections.\]\s+as\s+\$section_key\s*=>\s*\$section\s*\)/',
	$src_adm
);
t( 'هر دو حلقهٔ sections پیدا شدند', 2 === (int) $loops, 'یافت‌شده: ' . (int) $loops );

$guarded = preg_match_all(
	'/if \( isset\( \$page\[.sections.\] \) && is_array\( \$page\[.sections.\] \) \)/',
	$src_adm
);
t( 'هر دو حلقه با is_array محافظت شده‌اند', 2 === (int) $guarded, 'یافت‌شده: ' . (int) $guarded );

t(
	'داخل حلقه‌ها عنصر غیرآرایه رد می‌شود',
	(bool) preg_match( '/foreach.*\$section_key.*\{\s*\n\s*if \( ! is_array\( \$section \)/s', $src_adm ),
	'وگرنه $section[\'id\'] روی false هشدار می‌دهد'
);

/* =====================================================================
 * ۴) دروازهٔ حافظه — گزارشِ OOM باید کوئری و افزونه را بنویسد
 * ===================================================================== */
echo "\n--- ۴) نگهبانِ حافظه ---\n";

$guard = $root . '/taranehyar/inc/ab-memory-guard.php';
$src_g = file_exists( $guard ) ? file_get_contents( $guard ) : '';

t( 'فایل نگهبان حافظه موجود است', '' !== $src_g );

t(
	'گزارشِ OOM آخرین کوئری را ثبت می‌کند',
	false !== strpos( $src_g, 'last_query' ),
	'بدون این، لاگ می‌گوید «224MB» ولی نمی‌گوید کدام کوئری'
);

t(
	'گزارشِ OOM افزونهٔ مقصر را از backtrace پیدا می‌کند',
	false !== strpos( $src_g, 'debug_backtrace' ),
	'بدون این، نمی‌دانیم قالب مقصر است یا افزونهٔ دیگر'
);

t(
	'گزارش همچنان فایل و خط را می‌نویسد',
	false !== strpos( $src_g, "\$err['file']" ),
	'رگرسیون: این بخش نباید حذف شود'
);

/* =====================================================================
 * ۵) شکارچیِ کوئری — فایل موجود و سالم
 * ===================================================================== */
echo "\n--- ۵) شکارچیِ کوئری ---\n";

$hunter = $root . '/taranehyar/tara-query-hunter.php';

t( 'فایل شکارچی موجود است', file_exists( $hunter ) );

$src_h = file_exists( $hunter ) ? file_get_contents( $hunter ) : '';

t(
	'شکارچی به‌طور پیش‌فرض خاموش است (نیاز به TARA_QUERY_WATCH)',
	false !== strpos( $src_h, "defined( 'TARA_QUERY_WATCH' )" ),
	'اگر خودکار بار شود، روی هر بازدید هزینه دارد'
);

t(
	'شکارچی فقط به مدیر اجازهٔ اسکن می‌دهد',
	false !== strpos( $src_h, "current_user_can( 'manage_options' )" ),
	'بدون این، هر کاربری می‌توانست SHOW TABLE STATUS اجرا کند'
);

t(
	'شکارچی در OOM هم گزارش می‌دهد (shutdown)',
	false !== strpos( $src_h, 'register_shutdown_function' ),
	'فیلتر query در OOM هرگز اجرا نمی‌شود'
);

/* =====================================================================
 * ۶) قالب همچنان سالم
 * ===================================================================== */
echo "\n--- ۶) سلامتِ کلی ---\n";

foreach ( array( 'functions.php', 'header.php', 'style.css', 'inc/tara-nav.php' ) as $f ) {
	t( "فایل $f سرِ جایش هست", file_exists( $root . '/taranehyar/' . $f ) );
}

/* نسخه */
$style = @file_get_contents( $root . '/taranehyar/style.css' );
preg_match( '/Version:\s*([0-9.]+)/', (string) $style, $m );
$ver = isset( $m[1] ) ? $m[1] : '?';
t( 'نسخهٔ style.css = 3.17.20', '3.17.20' === $ver, "یافت‌شده: $ver" );

/* =====================================================================
 * خلاصه
 * ===================================================================== */
echo "\n══════════════════════════════════════════════════════════════\n";
echo '  نتیجه: ' . $GLOBALS['t_pass'] . ' موفق، ' . $GLOBALS['t_fail'] . " ناموفق\n";
echo "══════════════════════════════════════════════════════════════\n";

exit( $GLOBALS['t_fail'] > 0 ? 1 : 0 );
