<?php
/**
 * Regression tests for front-end performance gates and settings navigation.
 * Run with: node tools/php-test.mjs tests/run-performance-guards.php
 */
require __DIR__ . '/stubs-wp.php';

define( 'TARANEHYAR_VERSION', '4.5.4' );
define( 'TARANEHYAR_DIR', '/tmp/theme' );
define( 'TARANEHYAR_URI', 'https://ex/theme' );

$GLOBALS['__scripts'] = array();
$GLOBALS['__styles']  = array();

require '/tmp/theme/inc/tara-assets.php';
require '/tmp/theme/inc/tara-critical.php';
require '/tmp/theme/inc/admin-settings-shell.php';
require '/tmp/theme/inc/admin-panel.php';

$PASS  = 0;
$FAIL  = 0;
$FAILS = array();

function perf_test( $name, $condition, $detail = '' ) {
	global $PASS, $FAIL, $FAILS;
	if ( $condition ) {
		$PASS++;
		echo "ok   $name\n";
	} else {
		$FAIL++;
		$FAILS[] = $name . ( $detail ? ' — ' . $detail : '' );
		echo 'FAIL ' . $name . ( $detail ? ' — ' . $detail : '' ) . "\n";
	}
}

function perf_test_page( $home = false, $singular = false, $page = '', $category = false ) {
	$GLOBALS['__is_front']      = false;
	$GLOBALS['__is_home']       = (bool) $home;
	$GLOBALS['__not_singular']  = ! $singular;
	$GLOBALS['__is_page']       = $page;
	$GLOBALS['__is_cat']        = (bool) $category;
}

/* One policy is shared by enqueue and the direct-print safety fallback. */
perf_test_page();
perf_test( 'پلیر در صفحهٔ عمومی نامرتبط لازم نیست', false === tara_page_needs_player() );
perf_test_page( true );
perf_test( 'صفحهٔ خانه پلیر می‌خواهد', true === tara_page_needs_player() );
perf_test_page( false, true );
perf_test( 'صفحهٔ تکی پلیر می‌خواهد', true === tara_page_needs_player() );
perf_test_page( false, false, 'playlists' );
perf_test( 'صفحهٔ پلی‌لیست پلیر می‌خواهد', true === tara_page_needs_player() );
perf_test_page( false, false, '', true );
perf_test( 'آرشیو دسته پلیر می‌خواهد', true === tara_page_needs_player() );

$GLOBALS['__hooks']['tara_needs_player'] = array( '__return_true' );
perf_test_page();
perf_test( 'فیلتر سازگار tara_needs_player همچنان کار می‌کند', true === tara_page_needs_player() );
unset( $GLOBALS['__hooks']['tara_needs_player'] );

$functions_source = (string) file_get_contents( '/tmp/theme/functions.php' );
perf_test( 'enqueue پلیر از همان شرط مشترک استفاده می‌کند', false !== strpos( $functions_source, '$tara_needs_player = tara_page_needs_player();' ) );

/* The former fallback printed the large player script on every public page. */
perf_test_page();
ob_start();
tara_assets_guard_js();
$unneeded_output = ob_get_clean();
perf_test( 'fallback در صفحهٔ نامرتبط اسکریپت پلیر چاپ نمی‌کند', '' === $unneeded_output );

perf_test_page( true );
ob_start();
tara_assets_guard_js();
$needed_output = ob_get_clean();
perf_test( 'fallback در صفحهٔ لازم پلیر را چاپ می‌کند', false !== strpos( $needed_output, 'taranehyar-player-direct' ) );

/* Multibyte search remains functional with or without the mbstring extension. */
perf_test( 'طول واژهٔ فارسی برحسب نویسه است', 2 === tara_search_text_length( 'آب' ), (string) tara_search_text_length( 'آب' ) );
$sliced_fa = tara_search_text_slice( str_repeat( 'آ', 85 ), 80 );
perf_test( 'سقف جست‌وجو ۸۰ نویسهٔ فارسی است', str_repeat( 'آ', 80 ) === $sliced_fa, 'length=' . tara_search_text_length( $sliced_fa ) );
perf_test( 'رشتهٔ کوتاهِ دوحرفی حفظ می‌شود', 2 === tara_search_text_length( tara_search_text_slice( 'آب', 80 ) ), (string) tara_search_text_length( tara_search_text_slice( 'آب', 80 ) ) );

/* Responsive image candidates are left to WordPress core again. */
$myfunctions = (string) file_get_contents( '/tmp/theme/myfunctions.php' );
perf_test(
	'srcset سراسری وردپرس دیگر خاموش نمی‌شود',
	false === strpos( $myfunctions, 'meks_disable_srcset' ) && false === strpos( $myfunctions, 'wp_calculate_image_srcset' )
);

/* All OptionTree sections must have labels/icons/hints in both admin views. */
$expected = array(
	'general', 'brand', 'homes', 'dl_pages', 'ab_ui', 'radio', 'account',
	'artisthub', 'comments', 'releaseworks', 'notices', 'footer', 'socials',
	'ads1', 'about', 'dev',
);
$theme_options = (string) file_get_contents( '/tmp/theme/inc/theme-options.php' );
preg_match_all( "/array\\(\\s*'id'=>'([^']+)','title'/", $theme_options, $section_matches );
$settings_map = tara_settings_shell_sections();
$panel_map    = taranehyar_panel_sections();
$panel_ids    = array();
foreach ( $panel_map as $section ) {
	$panel_ids[] = $section['id'];
}
perf_test( 'نقشهٔ پوسته دقیقاً با ۱۶ بخش OptionTree هم‌خوان است', $expected === $section_matches[1] && $expected === array_keys( $settings_map ) );
perf_test( 'داشبورد پنل هر ۱۶ بخش تنظیمات را فهرست می‌کند', $expected === $panel_ids );
$metadata_complete = true;
foreach ( $settings_map as $section ) {
	if ( empty( $section['title'] ) || empty( $section['icon'] ) || ! isset( $section['hint'] ) ) {
		$metadata_complete = false;
		break;
	}
}
perf_test( 'هر بخش عنوان، آیکون و راهنما دارد', $metadata_complete );

$settings_css = (string) file_get_contents( '/tmp/theme/css/admin-settings.css' );
perf_test( 'فهرست بخش‌ها نشانگر فوکوس صفحه‌کلید دارد', false !== strpos( $settings_css, 'a:focus-visible' ) );

/* Preserve the existing OptionTree storage key and form flow. */
$settings_shell = (string) file_get_contents( '/tmp/theme/inc/admin-settings-shell.php' );
perf_test( 'پنل همچنان به OptionTree و کلید option_tree متکی است', false !== strpos( $settings_shell, 'ot-theme-options' ) && false === strpos( $settings_shell, 'update_option(' ) );

printf( "\nRESULT pass=%d fail=%d\n", $PASS, $FAIL );
if ( $FAIL ) {
	echo "FAILED:\n";
	foreach ( $FAILS as $failure ) {
		echo ' - ' . $failure . "\n";
	}
}
exit( $FAIL ? 1 : 0 );
