<?php
/**
 * آزمونِ هم‌زیستی قالب با APEX Ω — v3.17.19
 * ==========================================================================
 * چرا این فایل؟
 *
 * کاربر گزارش داد: «چرا با افزونهٔ APEX Ω تداخل دارد و نمی‌توانم فعالش کنم؟»
 *
 * بررسیِ کد و لاگ‌های خودِ افزونه سه چیزِ جدا را نشان داد:
 *
 *   ۱) **مشکلِ واقعیِ شمارشِ دوگانه.** هم قالب و هم APEX روی متای
 *      `views` می‌نویسند (`Adapter_Views::META_KEY = 'views'`). قالب
 *      مکانیزمِ «اگر افزونهٔ دیگری می‌شمارد، من نشمار» داشت — ولی
 *      APEX را نمی‌شناخت. نتیجه: هر بازدید دو واحد.
 *
 *   ۲) **OOM، که تقصیر قالب نیست.** کوئریِ ۲۲۴ مگابایتی از
 *      `wp_options`/`wp_options`-like می‌آید و در `class-wpdb.php:1277`.
 *      خودِ لاگِ APEX می‌گوید `max_len=482B` — یعنی متنِ کوئری‌های
 *      اجراشده کوتاه بوده؛ ۲۲۴MB از **نتیجه** آمده نه از متن.
 *
 *   ۳) **نسخهٔ نصب‌شده ≠ مخزن.** در `boot.log` سایت، فایلی به نام
 *      `includes/class-debug.php` بار می‌شود که **در مخزن AWPSCS
 *      وجود ندارد**. و فایل‌های افزونه در هر درخواست **دو بار**
 *      بارگذاری می‌شوند (۲۶ فایل × ۲). این یعنی نسخهٔ روی سایت
 *      دستکاری‌شده یا قدیمی‌تر است.
 *
 * این آزمون موردِ ۱ را می‌سنجد — تنها بخشی که در اختیار قالب است.
 *
 * اجرا: node tools/run-31719.mjs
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

$fn = $root . '/taranehyar/functions.php';
$src = file_exists( $fn ) ? file_get_contents( $fn ) : '';

echo "══════════════════════════════════════════════════════════════\n";
echo "  آزمونِ هم‌زیستی با APEX Ω — ۳.۱۷.۱۹\n";
echo "══════════════════════════════════════════════════════════════\n\n";

t( 'functions.php موجود است', '' !== $src );

/* ---- ۱) تشخیص APEX ---- */

echo "\n--- ۱) تشخیصِ APEX در taranehyar_other_view_counter() ---\n";

$start = strpos( $src, 'function taranehyar_other_view_counter()' );
$body  = false !== $start ? substr( $src, $start, 2200 ) : '';
$end   = strpos( $body, "\n\t}" );
if ( false !== $end ) {
	$body = substr( $body, 0, $end );
}

t( 'بدنهٔ تابع پیدا شد', '' !== $body );

t(
	'ثابتِ APEX_OMEGA_VERSION بررسی می‌شود',
	false !== strpos( $body, 'APEX_OMEGA_VERSION' ),
	'ثابت در فایلِ اصلیِ افزونه تعریف می‌شود؛ ارزان‌ترین نشانه'
);

t(
	'ثابتِ APEX_OMEGA_FILE هم بررسی می‌شود',
	false !== strpos( $body, 'APEX_OMEGA_FILE' ),
	'نسخه‌های قدیمی‌تر ممکن است فقط این را داشته باشند'
);

t(
	'کلاسِ ApexOmega\\Core\\Adapter_Views بررسی می‌شود',
	false !== strpos( $body, 'Adapter_Views' ),
	'کلاسِ اصلیِ نوشتنِ views در APEX'
);

t(
	'تابعِ apex_omega() هم بررسی می‌شود',
	false !== strpos( $body, 'apex_omega' ),
	'سومین نشانه — برای وقتی که ثابت/کلاس عوض شوند'
);

t(
	'رشتهٔ نمایشی «APEX Ω» برگردانده می‌شود',
	false !== strpos( $body, "'APEX Ω'" ),
	'این رشته در پیام‌های مدیر و فیلتر استفاده می‌شود'
);

/* ---- ۲) ترتیب: APEX آخر بررسی می‌شود ---- */

echo "\n--- ۲) ترتیبِ بررسی ---\n";

$pos_wp   = strpos( $body, 'WP-PostViews' );
$pos_apex = strpos( $body, 'APEX_OMEGA_VERSION' );

t(
	'APEX بعد از افزونه‌های شناخته‌شده بررسی می‌شود',
	false !== $pos_wp && false !== $pos_apex && $pos_apex > $pos_wp,
	'اگر جابه‌جا شود، پیامِ «کدام افزونه» می‌تواند گمراه‌کننده باشد'
);

/* ---- ۳) سپرِ چهارم: APEX خاموش ---- */

echo "\n--- ۳) اگر APEX نصب باشد ولی نشمارد ---\n";

t(
	'وضعیتِ apex_omega_light_mode خوانده می‌شود',
	false !== strpos( $src, 'apex_omega_light_mode' ),
	'بدون این، اگر مدیر شمارشِ APEX را خاموش کند همه‌چیز صفر می‌ماند'
);

t(
	'فیلترِ taranehyar_count_when_apex_off وجود دارد',
	false !== strpos( $src, 'taranehyar_count_when_apex_off' ),
	'راهِ فرار برای مدیر'
);

t(
	'بررسی فقط وقتی APEX فعال است اجرا می‌شود',
	false !== strpos( $src, "'APEX Ω' === \$other" ),
	'روی سایت‌های بدون APEX نباید هزینه داشته باشد'
);

t(
	'get_option با مقدار پیش‌فرض null صدا زده می‌شود',
	false !== strpos( $src, "get_option( 'apex_omega_light_mode', null )" ),
	'null = گزینه وجود ندارد؛ 0 = خاموش'
);

/* ---- ۴) فیلترِ موجود حفظ شده ---- */

echo "\n--- ۴) سازگاریِ عقب‌رو ---\n";

t(
	'فیلترِ taranehyar_skip_view_count دست‌نخورده مانده',
	false !== strpos( $src, 'taranehyar_skip_view_count' ),
	'رگرسیون: این API عمومی است و نباید حذف شود'
);

t(
	'فیلترِ taranehyar_count_views دست‌نخورده مانده',
	false !== strpos( $src, 'taranehyar_count_views' ),
	'رگرسیون'
);

t(
	'افزونه‌های قبلی (WP-PostViews و…) هنوز تشخیص داده می‌شوند',
	false !== strpos( $src, 'process_postviews' ) && false !== strpos( $src, 'pvc_get_post_views' ),
	'رگرسیون: هیچ‌کدام نباید حذف شوند'
);

/* ---- ۵) نوشتنِ متا فقط در یک جا ---- */

echo "\n--- ۵) نقطهٔ نوشتن ---\n";

$writes = preg_match_all( "/update_post_meta\([^;]*'views'/", $src );
t(
	'فقط یک نقطهٔ نوشتنِ views در functions.php',
	1 === $writes,
	'یافت‌شده: ' . $writes . ' — بیش از یکی یعنی شمارشِ دوگانه'
);

/* ---- ۶) نسخه ---- */

echo "\n--- ۶) نسخه ---\n";

$style = @file_get_contents( $root . '/taranehyar/style.css' );
preg_match( '/Version:\s*([0-9.]+)/', (string) $style, $m );
$ver = isset( $m[1] ) ? $m[1] : '?';
t( 'نسخهٔ style.css = 3.17.19', '3.17.20' === $ver, "یافت‌شده: $ver" );

/* ---- خلاصه ---- */

echo "\n══════════════════════════════════════════════════════════════\n";
echo '  نتیجه: ' . $GLOBALS['t_pass'] . ' موفق، ' . $GLOBALS['t_fail'] . " ناموفق\n";
echo "══════════════════════════════════════════════════════════════\n";

exit( $GLOBALS['t_fail'] > 0 ? 1 : 0 );
