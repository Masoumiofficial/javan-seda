<?php
/**
 * آزمونِ ۳.۱۷.۲۰ — رنگِ باکسِ ویدیو + لیستِ آهنگ‌های آلبوم
 * ==========================================================================
 * دو گزارشِ کاربر، دو ریشهٔ کاملاً متفاوت:
 *
 * ۱) «رنگ باکسِ موزیک‌ویدیو با باکسِ آهنگ یکی نیست»
 *    ریشه: یک قاعده در `css/tara-hub.css` هر دو باکس را توپرِ آبی
 *    می‌کرد (متنِ سفید روی `#185adb`). آن فایل فقط برای **کاربرانِ
 *    واردشده** بار می‌شود، پس مدیر توپرِ آبی می‌دید و مهمان شیشه‌ایِ
 *    روشن. قاعده به چیدمان محدود شد.
 *
 * ۲) «لیستِ آهنگ‌های آلبوم در صفحهٔ آلبوم دیده نمی‌شود»
 *    ریشه: `tara_get_sub_field()` مقدارِ خامِ ACF را برمی‌گرداند. با
 *    `return_format = array` نتیجه آرایه است؛ آرایهٔ ناتهی در PHP
 *    «truthy» است، پس:
 *       • `if ( ! $tara_album_src )` هرگز false نمی‌شد؛
 *       • آرایه در `'src'` قطعه می‌نشست و `tara_player()` آن را
 *         نامعتبر می‌دانست؛
 *       • `$tara_total` صفر می‌شد و شرطِ `> 1` دکمهٔ «فهرست پخش» را
 *         پنهان می‌کرد.
 *
 * اجرا: node tools/run-31720.mjs
 *
 * @package Taranehyar
 */

$GLOBALS['t_pass'] = 0;
$GLOBALS['t_fail'] = 0;

/**
 * یک سنجه.
 *
 * @param string $name نام.
 * @param bool   $cond شرط.
 * @param string $note توضیحِ شکست.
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

$root = getenv( 'TARA_ROOT' );
if ( ! $root || ! is_dir( $root . '/taranehyar' ) ) {
	$root = dirname( __DIR__ );
}
$theme = $root . '/taranehyar';

echo "══════════════════════════════════════════════════════════════\n";
echo "  آزمونِ ۳.۱۷.۲۰ — باکسِ ویدیو + لیستِ آلبوم\n";
echo "══════════════════════════════════════════════════════════════\n\n";

/* =====================================================================
 * ۱) رنگِ باکسِ ویدیو
 * ===================================================================== */
echo "--- ۱) رنگِ باکسِ موزیک‌ویدیو ---\n";

$hub = @file_get_contents( $theme . '/css/tara-hub.css' );
$ui  = @file_get_contents( $theme . '/css/tara-ui.css' );

t( 'tara-hub.css خوانده شد', '' !== $hub );
t( 'tara-ui.css خوانده شد', '' !== $ui );

/* کامنت‌ها را قبل از جستجو حذف می‌کنیم تا توضیحِ خودِ رفع،
   false positive نسازد (همان دامی که در ۳.۱۷.۱۷ خوردیم). */
$hub_code = preg_replace( '#/\*.*?\*/#s', '', (string) $hub );

/* فقط دکمه‌هایِ دانلود مهم‌اند؛ دکمه‌های پنل و حبابِ دایرکت
   مشروعاً آبی‌اند و نباید سنجیده شوند. */
$hub_dl = '';
if ( preg_match_all( '/\.dl_links[v]?_box[^{]*\{[^}]*\}/', $hub_code, $mm ) ) {
	$hub_dl = implode( "\n", $mm[0] );
}

t(
	'هیچ قاعدهٔ dl_links در tara-hub.css پس‌زمینهٔ توپر ندارد',
	false === strpos( $hub_dl, '#185adb' ),
	'یافت‌شده: ' . substr( $hub_dl, 0, 120 )
);

t(
	'tara-hub.css هیچ background روی .dl_linksv_box ندارد',
	0 === preg_match( '/\.dl_linksv_box[^{]*\{[^}]*background\s*:/', $hub_code ),
	'رنگ باید فقط از tara-ui.css بیاید'
);

t(
	'tara-hub.css هیچ color روی .dl_linksv_box ندارد',
	0 === preg_match( '/\.dl_linksv_box[^{]*\{[^}]*\bcolor\s*:/', $hub_code ),
	'همان دلیل'
);

t(
	'چیدمانِ ty-download-link در tara-hub.css حفظ شده',
	false !== strpos( $hub, 'display: inline-flex' ),
	'رگرسیون: فقط رنگ حذف شد، نه چیدمان'
);

t(
	'tara-ui.css برای هر دو باکس پس‌زمینهٔ گرادیانیِ روشن دارد',
	false !== strpos( $ui, '.dl_links_box a,' ) && false !== strpos( $ui, 'linear-gradient(135deg, rgba(24, 90, 219, 0.10)' ),
	'مبنای ظاهرِ یکسان'
);

t(
	'هر دو باکس در یک قاعدهٔ مشترکِ رنگ هستند',
	(bool) preg_match( '/\.dl_links_box a,\s*\n\s*\.dl_linksv_box a\s*\{/', $ui ),
	'اگر جدا شوند، دوباره از هم می‌افتند'
);

/* =====================================================================
 * ۲) نرمال‌سازیِ زیرفیلد
 * ===================================================================== */
echo "\n--- ۲) تابعِ tara_sub_value() ---\n";

$acf = @file_get_contents( $theme . '/inc/acf-compat.php' );
t( 'acf-compat.php خوانده شد', '' !== $acf );

t(
	'تابعِ tara_sub_value تعریف شده',
	false !== strpos( $acf, 'function tara_sub_value' )
);

t(
	'با function_exists محافظت شده',
	(bool) preg_match( '/if \( ! function_exists\( .tara_sub_value. \) \)/', $acf )
);

t(
	'آرایهٔ ACF را به url تبدیل می‌کند',
	false !== strpos( $acf, "isset( \$v['url'] )" ),
	'قلبِ رفعِ باگ'
);

t(
	'کلیدِ value را هم می‌شناسد',
	false !== strpos( $acf, "isset( \$v['value'] )" ),
	'بعضی فیلدها value می‌دهند نه url'
);

t(
	'شیء را هم نرمال می‌کند',
	false !== strpos( $acf, 'is_object( $v )' ),
	'WP_Post/WP_Term ممکن است برگردد'
);

t(
	'bool را رشته نمی‌کند',
	false !== strpos( $acf, 'is_bool( $v )' ),
	'true → "1" یک باگِ خاموش می‌سازد'
);

t(
	'مقدارِ بازگشتی trim و strip_tags می‌شود',
	false !== strpos( $acf, 'wp_strip_all_tags' )
);

/* =====================================================================
 * ۳) single.php از تابع استفاده می‌کند
 * ===================================================================== */
echo "\n--- ۳) صفحهٔ آلبوم (single.php) ---\n";

$single = @file_get_contents( $theme . '/single.php' );
t( 'single.php خوانده شد', '' !== $single );

t(
	'از tara_sub_value برای فایلِ قطعه استفاده می‌کند',
	false !== strpos( $single, "tara_sub_value( 'albumlink320' )" ),
	'قبلاً tara_get_sub_field خام بود'
);

t(
	'از tara_sub_value برای نامِ قطعه استفاده می‌کند',
	false !== strpos( $single, "tara_sub_value( 'song_names' )" )
);

t(
	'دیگر از tara_get_sub_field خام برای albumlink استفاده نمی‌کند',
	false === strpos( $single, "tara_get_sub_field( 'albumlink" ),
	'رگرسیون: همان باگِ اصلی'
);

t(
	'شرطِ خالی‌بودن با === \'\' بررسی می‌شود',
	false !== strpos( $single, "if ( '' === \$tara_album_src )" ),
	'قبلاً `! $src` بود که آرایهٔ ناتهی را رد نمی‌کرد'
);

t(
	'اولویت ۳۲۰ بر ۱۲۸ است',
	(bool) preg_match( "/albumlink320' \\);\s*\n\s*if \( '' === \\\$tara_album_src \)/", $single )
);

/* =====================================================================
 * ۴) هم‌سانی با فهرستِ چسبان
 * ===================================================================== */
echo "\n--- ۴) هم‌سانی با ab-post-extras ---\n";

$extras = @file_get_contents( $theme . '/inc/ab-post-extras.php' );
t( 'ab-post-extras.php خوانده شد', '' !== $extras );

t(
	'فهرست چسبان هم اول ۳۲۰ را می‌آزماید',
	(bool) preg_match( "/\\\$src = tara_x_sub\( 'albumlink320' \);\s*\n\s*if \( '' === \\\$src \)/", $extras ),
	'قبلاً برعکس بود و دو جا یک آهنگ را متفاوت پخش می‌کردند'
);

/* =====================================================================
 * ۵) «فهرست پخش» برای آلبوم دیده می‌شود
 * ===================================================================== */
echo "\n--- ۵) دکمهٔ فهرست پخش ---\n";

$ui_php = @file_get_contents( $theme . '/inc/tara-ui.php' );
t( 'tara-ui.php خوانده شد', '' !== $ui_php );

t(
	'دکمهٔ فهرست پخش با total > 1 نمایش داده می‌شود',
	false !== strpos( $ui_php, 'if ( $tara_total > 1 )' ),
	'با رفعِ باگِ بالا، total درست محاسبه می‌شود'
);

t(
	'پاپ‌آپ فهرست پخش وجود دارد',
	false !== strpos( $ui_php, 'function tara_playlist_modal' )
);

/* =====================================================================
 * ۶) نسخه
 * ===================================================================== */
echo "\n--- ۶) نسخه ---\n";

$style = @file_get_contents( $theme . '/style.css' );
preg_match( '/Version:\s*([0-9.]+)/', (string) $style, $m );
$ver = isset( $m[1] ) ? $m[1] : '?';
t( 'نسخهٔ style.css = 3.17.20', '3.17.20' === $ver, "یافت‌شده: $ver" );

echo "\n══════════════════════════════════════════════════════════════\n";
echo '  نتیجه: ' . $GLOBALS['t_pass'] . ' موفق، ' . $GLOBALS['t_fail'] . " ناموفق\n";
echo "══════════════════════════════════════════════════════════════\n";

exit( $GLOBALS['t_fail'] > 0 ? 1 : 0 );
