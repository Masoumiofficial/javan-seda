<?php
/**
 * ترانه‌یار — ناوبری بدون ریلود (نسخهٔ ۳.۱۷.۱۷)
 * ==========================================================================
 * مشکلِ اصلیِ تجربهٔ کاربری که تا امروز حل نشده بود:
 *
 *   آهنگ در نوارِ پایین پخش است → روی ژانرِ دیگر کلیک می‌کنی →
 *   مرورگر کل صفحه را می‌سازد → **موسیقی قطع می‌شود** → باید از اول.
 *
 * برای سایتی که کلِ محصولش «گوش دادن» است، این بدترین باگ ممکن است.
 *
 * چه می‌کند؟
 * --------------------------------------------------------------------------
 * کلیک روی لینک‌های داخلی را می‌گیرد، صفحهٔ بعد را با `fetch` می‌آورد،
 * `<main>` را عوض می‌کند و `history.pushState` می‌زند. نوارِ چسبان و
 * المانِ صوتی **دست‌نخورده** می‌مانند؛ پخش ادامه پیدا می‌کند.
 *
 * چه چیزی عوض نمی‌شود؟ (این مهم‌ترین بخش است)
 * --------------------------------------------------------------------------
 *   • لینکِ صفحهٔ آهنگ: هر کلیک یک ریلود کامل است — با ناوبری معمولی
 *     یکی است. هیچ رفتاری تغییر نمی‌کند؛ فقط سریع‌تر می‌شود.
 *   • لینک‌های بیرونی، `target=_blank`، دانلود، `#anchor`،
 *     `mailto:`، `tel:` — همه با مرورگر کار می‌کنند.
 *   • دکمه‌های کاربر/حساب که POST می‌فرستند.
 *   • اگر JS خاموش باشد: هیچ کاری نمی‌کند، سایت مثل قبل.
 *
 * چرا فقط <main>؟
 * --------------------------------------------------------------------------
 * هدر، فوتر، سایدبار و نوارِ چسبان از `<main>` بیرون‌اند. پس اسکریپت
 * ها، المانِ صوتی و حالتِ پلیر از بین نمی‌روند. اگر بخشی از صفحه بیرون
 * از `<main>` باشد و باید عوض شود (مثل عنوانِ صفحه در `<title>`)، جدا
 * به‌روزش می‌کنیم.
 *
 * احتیاط‌های عمدی:
 * --------------------------------------------------------------------------
 *   ۱) **ویجت‌ها**: اگر صفحه‌ای ویجتِ جاوااسکریپتی داشته باشد که با
 *      بارگذاری اجرا می‌شود، بعد از تعویض `<main>` دوباره اجرا نمی‌شود.
 *      برای همین یک رویداد `tara:navigated` می‌فرستیم تا هر کدی که
 *      نیاز دارد، خودش را از نو راه بیندازد. پلیر و رادیو از همین
 *      مسیر دوباره به ردیف‌های تازه وصل می‌شوند.
 *   ۲) **اسکریپت‌های داخل صفحهٔ تازه**: تگِ `<script>` که در `<main>`
 *      باشد، با innerHTML اجرا نمی‌شود. عمداً اجرا نمی‌کنیم — اجرای
 *      دوبارهٔ اسکریپت‌های inline می‌تواند پلیر را دو بار بسازد.
 *      اسکریپت‌هایی که با `wp_enqueue` آمده‌اند در `<head>`/فوترند و
 *      دست‌نخورده می‌مانند.
 *   ۳) **سقفِ اندازه**: اگر پاسخ بیش از ۲MB بود، ناوبری معمولی می‌شود.
 *   ۴) **خطا**: هر شکستی (شبکه، ۴۰۴، HTML بی‌ساختار) ⇒ `location.href`
 *      همان لینک. کاربر هیچ‌وقت در صفحهٔ نیمه‌کاره نمی‌ماند.
 *
 * خاموش‌کردن:
 *     add_filter( 'tara_nav_instant_on', '__return_false' );
 *     // یا: define( 'TARA_NAV_INSTANT', false );
 *
 * @package Taranehyar
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/* -------------------------------------------------------------------------
 * ۰) کلیدِ روشن/خاموش
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_nav_instant_on' ) ) {
	/**
	 * آیا ناوبریِ بدون ریلود روشن است؟
	 *
	 * فقط برای کاربرِ مهمان و خارج از پیشخوان. در ویرایشگر و صفحهٔ
	 * ورود هم خاموش است تا فرم‌ها نشکنند.
	 *
	 * @return bool
	 */
	function tara_nav_instant_on() {
		if ( defined( 'TARA_NAV_INSTANT' ) && ! TARA_NAV_INSTANT ) {
			return false;
		}
		if ( function_exists( 'is_admin' ) && is_admin() ) {
			return false;
		}
		if ( function_exists( 'is_user_logged_in' ) && is_user_logged_in() ) {
			/* کاربرِ واردشده ممکن است در حال ویرایش باشد؛ محافظه‌کار.
			   با فیلتر می‌شود روشنش کرد. */
			return (bool) apply_filters( 'tara_nav_instant_logged_in', false );
		}
		return (bool) apply_filters( 'tara_nav_instant_on', true );
	}
}

/* -------------------------------------------------------------------------
 * ۱) برچسبِ <main>
 *
 *    برای اینکه JS بتواند فقط محتوا را عوض کند، <main> باید شناسه داشته
 *    باشد. header.php آن را چاپ می‌کند؛ این‌جا فقط یک جایگزین امن است
 *    اگر قالبِ فرزند <main> بی‌شناسه داشت.
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_nav_main_id' ) ) {
	/**
	 * شناسهٔ عنصرِ اصلی.
	 *
	 * @return string
	 */
	function tara_nav_main_id() {
		return 'tara-main';
	}
}

/* -------------------------------------------------------------------------
 * ۲) بارگذاریِ اسکریپت
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_nav_instant_enqueue' ) ) {
	/**
	 * ثبتِ اسکریپتِ ناوبری.
	 *
	 * عمداً خیلی سبک است: بدونِ وابستگی، `defer`، و فقط وقتی روشن است.
	 * اگر فایل نبود، کاری نمی‌کند.
	 *
	 * @return void
	 */
	function tara_nav_instant_enqueue() {
		if ( ! tara_nav_instant_on() ) {
			return;
		}
		$rel = '/js/tara-nav.js';
		if ( ! function_exists( 'TARANEHYAR_DIR' ) && ! defined( 'TARANEHYAR_DIR' ) ) {
			return;
		}
		if ( ! file_exists( TARANEHYAR_DIR . $rel ) ) {
			return;
		}
		$ver = function_exists( 'taranehyar_asset_ver' )
			? taranehyar_asset_ver( $rel )
			: ( defined( 'TARANEHYAR_VERSION' ) ? TARANEHYAR_VERSION : '0' );

		wp_enqueue_script(
			'taranehyar-nav',
			TARANEHYAR_URI . $rel,
			array(),
			$ver,
			true
		);
		wp_script_add_data( 'taranehyar-nav', 'strategy', 'defer' );
	}
}
add_action( 'wp_enqueue_scripts', 'tara_nav_instant_enqueue', 20 );

/* -------------------------------------------------------------------------
 * ۳) پیکربندی برای JS
 *
 *    سقفِ اندازه، لیستِ الگوهای ممنوع و شناسهٔ main را می‌دهیم تا منطق
 *    همه‌اش در JS بماند و PHP سبک باشد.
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_nav_config' ) ) {
	/**
	 * پیکربندیِ ناوبری برای اسکریپت.
	 *
	 * @return array
	 */
	function tara_nav_config() {
		return (array) apply_filters(
			'tara_nav_config',
			array(
				'main'      => tara_nav_main_id(),
				'maxBytes'  => 2 * 1024 * 1024,
				/* مسیرهایی که هرگز نباید بدونِ ریلود بار شوند:
				   پرداخت، ورود، خروج، حساب و هر چیزی که POST می‌خواهد. */
				'blocked'   => array(
					'/wp-admin',
					'/wp-login',
					'/wp-json',
					'/checkout',
					'/cart',
					'/my-account',
					'logout',
					'action=',
					'?s=', /* جست‌وجوی زنده خودش کار می‌کند */
				),
				'titleSuffix' => ' — ' . ( function_exists( 'get_bloginfo' ) ? (string) get_bloginfo( 'name' ) : '' ),
			)
		);
	}
}

if ( ! function_exists( 'tara_nav_config_js' ) ) {
	/**
	 * چاپِ پیکربندی در فوتر، فقط اگر اسکریپت بار شده باشد.
	 *
	 * @return void
	 */
	function tara_nav_config_js() {
		if ( ! tara_nav_instant_on() || ! wp_script_is( 'taranehyar-nav', 'enqueued' ) ) {
			return;
		}
		$cfg = tara_nav_config();
		echo '<script id="tara-nav-config">window.TaraNav=' . wp_json_encode( $cfg, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP ) . ';</script>' . "\n";
	}
}
add_action( 'wp_footer', 'tara_nav_config_js', 5 );

/* -------------------------------------------------------------------------
 * ۴) کلاسِ نشانه روی <body>
 *
 *    برای این‌که CSS بداند ناوبری فعال است (مثلاً انیمیشنِ نرمِ ورود).
 *    اگر JS نبود، کلاس هم نیست — پس هیچ استایلی به حالتِ بی‌JS ضرر نمی‌زند.
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_nav_body_class' ) ) {
	/**
	 * افزودنِ کلاس به body.
	 *
	 * @param array $classes کلاس‌ها.
	 * @return array
	 */
	function tara_nav_body_class( $classes ) {
		if ( tara_nav_instant_on() ) {
			$classes[] = 'tara-nav-instant';
		}
		return $classes;
	}
}
add_filter( 'body_class', 'tara_nav_body_class' );
