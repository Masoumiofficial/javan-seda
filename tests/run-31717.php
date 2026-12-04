<?php
/**
 * آزمونِ ۳.۱۷.۱۷ — ناوبریِ بدونِ ریلود (سمتِ PHP)
 * اجرا: node tools/php-test.mjs tests/run-31717.php
 */
declare(strict_types=1);

$GLOBALS['__p'] = 0;
$GLOBALS['__f'] = 0;
$GLOBALS['__m'] = array();

function ok( $c, $l, $d = '' ) {
	if ( $c ) { $GLOBALS['__p']++; echo "  ✓ {$l}\n"; return true; }
	$GLOBALS['__f']++;
	$GLOBALS['__m'][] = '' !== $d ? "{$l} — {$d}" : $l;
	echo "  ✗ {$l}" . ( '' !== $d ? "  ({$d})" : '' ) . "\n";
	return false;
}
function section( $t ) {
	echo "\n" . str_repeat( '─', 72 ) . "\n  {$t}\n" . str_repeat( '─', 72 ) . "\n";
}

$root = defined( 'TARANEHYAR_DIR' ) ? TARANEHYAR_DIR : '/tmp/theme';

echo "===============================================================\n";
echo "  آزمون ۳.۱۷.۱۷ — ناوبریِ بدونِ ریلود\n";
echo "===============================================================\n";

section( '۱) فایل‌ها' );

$nav = is_file( $root . '/inc/tara-nav.php' ) ? (string) file_get_contents( $root . '/inc/tara-nav.php' ) : '';
$js  = is_file( $root . '/js/tara-nav.js' ) ? (string) file_get_contents( $root . '/js/tara-nav.js' ) : '';
$hdr = (string) @file_get_contents( $root . '/header.php' );
$fn  = (string) @file_get_contents( $root . '/functions.php' );

ok( '' !== $nav, 'inc/tara-nav.php موجود است' );
ok( '' !== $js, 'js/tara-nav.js موجود است' );
ok( false !== strpos( $fn, 'tara-nav.php' ), 'functions.php آن را بار می‌کند' );

section( '۲) <main> شناسه دارد' );

ok( false !== strpos( $hdr, 'id="tara-main"' ), 'header.php شناسهٔ tara-main را می‌دهد' );
ok( substr_count( $hdr, '<main' ) === 1, 'فقط یک <main> در header' );
ok( false !== strpos( $js, "var MAIN = CFG.main || 'tara-main'" ), 'JS همان شناسه را پیش‌فرض دارد' );

section( '۳) روشن/خاموش' );

ok( false !== strpos( $nav, 'TARA_NAV_INSTANT' ), 'کلیدِ define دارد' );
ok( false !== strpos( $nav, "'tara_nav_instant_on'" ), 'فیلتر دارد' );
ok( false !== strpos( $nav, 'is_user_logged_in' ), 'کاربرِ واردشده محافظه‌کارانه' );
ok( false !== strpos( $nav, 'is_admin' ), 'پیشخوان مسدود است' );

section( '۴) بارگذاریِ اسکریپت' );

ok( false !== strpos( $nav, 'wp_enqueue_script' ), 'wp_enqueue_script استفاده می‌شود' );
ok( false !== strpos( $nav, 'taranehyar_asset_ver' ), 'نسخه‌گذاری با filemtime' );
ok( false !== strpos( $nav, "'defer'" ), 'defer دارد' );
ok( false !== strpos( $nav, "file_exists( TARANEHYAR_DIR" ), 'وجود فایل بررسی می‌شود' );

section( '۵) پیکربندی برای JS' );

ok( false !== strpos( $nav, 'tara_nav_config' ), 'تابع پیکربندی هست' );
ok( false !== strpos( $nav, "'maxBytes'" ), 'سقفِ اندازه دارد' );
ok( false !== strpos( $nav, "'blocked'" ), 'فهرستِ مسیرهای مسدود دارد' );
ok( false !== strpos( $nav, 'JSON_HEX_TAG' ), 'JSON با HEX_TAG (ضدِ XSS)' );

/* مسیرهای حساس باید مسدود باشند */
/* در کد به‌شکل '/wp-admin' آمده (با کوتیشن و اسلش) */
$must = array( "/wp-admin'", "/wp-login'", "/checkout'", "action='" );
foreach ( $must as $m ) {
	ok( false !== strpos( $nav, $m ), "مسیرِ «{$m}» مسدود است" );
}

section( '۶) کلاسِ body' );

ok( false !== strpos( $nav, "'tara-nav-instant'" ), 'کلاسِ نشانه روی body' );
ok( false !== strpos( $nav, 'body_class' ), 'فیلترِ body_class' );
ok( 0 === preg_match( '/add_action\(\s*[\'"]init[\'"]\s*,\s*[\'"]tara_nav/', $nav ), 'روی init سنگین نیست' );

section( '۷) JS — رفتار' );

ok( false !== strpos( $js, 'shouldIntercept' ), 'تابعِ تصمیم‌گیری' );
ok( false !== strpos( $js, 'event.preventDefault()' ), 'ریلود را می‌گیرد' );
ok( false !== strpos( $js, 'history.pushState' ), 'آدرس را عوض می‌کند' );
ok( false !== strpos( $js, 'popstate' ), 'دکمهٔ بازگشت پوشش دارد' );
ok( false !== strpos( $js, 'tara:navigated' ), 'رویدادِ ناوبری' );
ok( false !== strpos( $js, 'tara:navfailed' ), 'رویدادِ خطا' );
ok( false !== strpos( $js, 'location.href = ' ), 'خطا ⇒ ریلود کامل' );
ok( false !== strpos( $js, 'AbortController' ), 'سقفِ زمانی دارد' );

/* استثناهای امنیتی */
ok( false !== strpos( $js, 'metaKey' ), 'Ctrl/Cmd+کلیک گرفته نمی‌شود' );
ok( false !== strpos( $js, "'download'" ), 'download گرفته نمی‌شود' );
ok( false !== strpos( $js, 'mailto:' ), 'mailto گرفته نمی‌شود' );
ok( false !== strpos( $js, 'target' ), 'target بررسی می‌شود' );
ok( false !== strpos( $js, 'sameOrigin' ), 'خارجی گرفته نمی‌شود' );

/* حرکت/دسترس‌پذیری */
ok( false !== strpos( $js, "'tabindex'" ) || false !== strpos( $js, '"tabindex"' ), 'فوکوس به main منتقل می‌شود' );

section( '۸) JS — پاکی' );

ok( 0 === preg_match( '/\bconsole\.log\b/', $js ), 'هیچ console.log نمانده' );
ok( false !== strpos( $js, 'use strict' ), 'strict mode' );
/* فقط کامنت اسم را برده. فراخوانیِ واقعی را با نوارِ کد می‌سنجیم:
   هر خطی که با * یا // شروع نشود و $( یا jQuery. داشته باشد. */
$code_lines = array();
foreach ( preg_split( '/\R/', $js ) as $ln ) {
	$t = ltrim( $ln );
	if ( '' === $t || 0 === strpos( $t, '*' ) || 0 === strpos( $t, '/*' ) || 0 === strpos( $t, '//' ) ) {
		continue;
	}
	$code_lines[] = $ln;
}
$code = implode( "\n", $code_lines );
ok( 0 === preg_match( '/\$\(|jQuery\./', $code ), 'بدونِ jQuery (فراخوانی)' );
ok( false === strpos( $js, 'innerHTML = html' ), 'HTML خامِ کامل نمی‌ریزد' );

section( '۹) رگرسیونِ پلیر و رادیو' );

$pl = (string) @file_get_contents( $root . '/js/tara-player.js' );
$ra = (string) @file_get_contents( $root . '/js/tara-radio.js' );

ok( false !== strpos( $pl, "addEventListener('tara:navigated'" ), 'پلیر به ناوبری گوش می‌دهد' );
ok( false !== strpos( $pl, 'root.__taraCard = true' ), 'کارتِ پلیر دوبار وصل نمی‌شود' );
ok( false !== strpos( $pl, 'root.__taraVideo = true' ), 'ویدیو دوبار وصل نمی‌شود' );
ok( false !== strpos( $ra, "addEventListener('tara:navigated'" ), 'رادیو به ناوبری گوش می‌دهد' );

/* boot() پلیر نباید دوباره صدا زده شود از ناوبری */
ok( false === strpos( $pl, "addEventListener('tara:navigated', boot" ), 'boot() کامل دوباره اجرا نمی‌شود' );

section( '۱۰) CSS' );

$css = (string) @file_get_contents( $root . '/css/tara-ui.css' );
ok( false !== strpos( $css, 'tara-nav-busy' ), 'نوارِ بارگذاری' );
ok( false !== strpos( $css, 'prefers-reduced-motion' ), 'کاهشِ حرکت احترام دارد' );
ok( false !== strpos( $css, '@keyframes tara-nav-sweep' ), 'انیمیشن تعریف شده' );

echo "\n" . str_repeat( '=', 63 ) . "\n";
if ( 0 === $GLOBALS['__f'] ) {
	echo "  همهٔ آزمون‌ها موفق\n";
} else {
	echo "  شکست‌ها:\n";
	foreach ( $GLOBALS['__m'] as $m ) { echo "    • {$m}\n"; }
}
echo str_repeat( '=', 63 ) . "\n";
echo "\nRESULT pass={$GLOBALS['__p']} fail={$GLOBALS['__f']}\n";

exit( 0 === $GLOBALS['__f'] ? 0 : 1 );
