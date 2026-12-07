<?php
/**
 * inc/tara-input.php — لایهٔ استانداردِ خواندنِ ورودی (v4.0.0)
 * ==========================================================================
 * چرا این فایل؟
 *
 * پیش از این، خواندنِ `$_GET` در ۶۱ جای مختلف با ۶۱ الگوی متفاوت انجام
 * می‌شد:
 *
 *     isset( $_GET['tax'] ) ? sanitize_key( wp_unslash( $_GET['tax'] ) ) : ''
 *     isset( $_GET['term'] ) ? absint( $_GET['term'] ) : 0
 *     isset( $_GET['list'] ) && is_scalar( $_GET['list'] ) ? absint( $_GET['list'] ) : 0
 *     isset( $_GET['target'] ) ? (string) $_GET['target'] : 'apex'
 *
 * بیشترشان امن بودند، ولی **هیچ راهی نبود بفهمیم کدام نه** بدونِ
 * خواندنِ تک‌تکِ ۶۱ مورد. یعنی هر بازبینیِ امنیتی آینده گران بود.
 *
 * این تابع آن مشکل را حل می‌کند: یک جا، یک رفتار، یک آزمون.
 *
 * ── چرا «نوع» و نه «تابعِ پاک‌سازی»؟ ──────────────────────────────────
 * اگر فقط `sanitize_text_field()` را می‌پوشاندیم، هیچ چیزی عوض نمی‌شد.
 * تفاوتِ واقعی این است که نوع **اعتبارسنجی** می‌کند، نه فقط پاک‌سازی:
 *
 *     tara_get( 'paged', 'int', 1 )        ورودیِ "abc" را رد می‌کند، نه ۰
 *     tara_get( 'sort', 'enum', 'new', [ 'new', 'old' ] )
 *                                          هر مقدارِ خارج از فهرست را رد می‌کند
 *
 * ── آرایه هرگز پذیرفته نمی‌شود ────────────────────────────────────────
 * `?paged[]=1` باعث می‌شد `(int) array()` در PHP ۸ خطا بدهد و در
 * PHP ۷ به ۱ تبدیل شود. این تابع همیشه آرایه را رد می‌کند و مقدارِ
 * پیش‌فرض برمی‌گرداند.
 *
 * @package Taranehyar
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! function_exists( 'tara_scalar_from' ) ) {
	/**
	 * گرفتنِ یک مقدارِ اسکالر از یک ابرآرایه، با رد کردنِ آرایه‌ها.
	 *
	 * @param array  $src    معمولاً $_GET یا $_POST.
	 * @param string $key    نامِ کلید.
	 * @param mixed  $absent مقداری که اگر کلید نبود برگردانده می‌شود.
	 * @return mixed null یعنی «کلید نیست یا آرایه است».
	 */
	function tara_scalar_from( $src, $key, $absent = null ) {
		if ( ! is_array( $src ) || ! isset( $src[ $key ] ) ) {
			return $absent;
		}
		$v = $src[ $key ];
		if ( is_array( $v ) || is_object( $v ) ) {
			/* ?key[]=x — عمداً رد می‌شود، نه اینکه به رشته تبدیل شود */
			return $absent;
		}
		return wp_unslash( (string) $v );
	}
}

if ( ! function_exists( 'tara_get' ) ) {
	/**
	 * خواندنِ امنِ یک ورودیِ GET با نوعِ مشخص.
	 *
	 * @param string $key     نامِ پارامتر.
	 * @param string $type    یکی از: int | absint | key | text | raw | bool | enum | slug
	 * @param mixed  $default مقدارِ پیش‌فرض (اگر کلید نبود یا نامعتبر بود).
	 * @param array  $extra   بستگی به نوع:
	 *                          int    → [ 'min' => 0, 'max' => 100 ]
	 *                          enum   → فهرستِ مقادیرِ مجاز
	 *                          text   → [ 'max' => 100 ]
	 * @return mixed
	 */
	function tara_get( $key, $type = 'text', $default = '', $extra = array() ) {
		$raw = tara_scalar_from( $_GET, $key, null );

		if ( null === $raw ) {
			return $default;
		}

		switch ( $type ) {
			case 'int':
				if ( ! preg_match( '/^-?\d+$/', trim( $raw ) ) ) {
					return $default;
				}
				$n = (int) $raw;
				if ( isset( $extra['min'] ) && $n < (int) $extra['min'] ) {
					return $default;
				}
				if ( isset( $extra['max'] ) && $n > (int) $extra['max'] ) {
					return $default;
				}
				return $n;

			case 'absint':
				/* علامتِ منفی پذیرفته و abs می‌شود — رفتارِ قبلیِ کد هم
				   همین بود (`absint( $_GET[...] )`). */
				if ( ! preg_match( '/^-?\d+$/', trim( $raw ) ) ) {
					return $default;
				}
				return absint( $raw );

			case 'key':
				return sanitize_key( $raw );

			case 'slug':
				return sanitize_title( $raw );

			case 'text':
				$t = sanitize_text_field( $raw );
				if ( isset( $extra['max'] ) ) {
					/* mbstring روی همهٔ نصب‌های وردپرس نیست. اگر نبود،
					   strlen بایتی است — برای سقفِ امنیتی کافی است. */
					$len = function_exists( 'mb_strlen' ) ? mb_strlen( $t, 'UTF-8' ) : strlen( $t );
					if ( $len > (int) $extra['max'] ) {
						return $default;
					}
				}
				return $t;

			case 'bool':
				return in_array( $raw, array( '1', 'true', 'on', 'yes' ), true );

			case 'enum':
				/* مهم: نسخهٔ قدیمیِ کد `sanitize_key()` را قبل از in_array
				   صدا می‌زد. یعنی `?sort=title%20` (با فاصله) به 'title'
				   تبدیل و **پذیرفته** می‌شد. اگر این‌جا مستقیم مقایسه
				   می‌کردیم، همان لینک می‌شکست.
				   پس همان تبدیلِ قبلی انجام می‌شود، بعد مقایسه. */
				$allowed = is_array( $extra ) ? $extra : array();
				$cand    = sanitize_key( $raw );
				return in_array( $cand, $allowed, true ) ? $cand : $default;

			case 'raw':
			default:
				/* ⚠ فقط برای مقادیری که با === مقایسه می‌شوند یا به
				   text/plain چاپ می‌شوند. برای HTML استفاده نکنید. */
				return $raw;
		}
	}
}

if ( ! function_exists( 'tara_post' ) ) {
	/**
	 * همان `tara_get` برای POST.
	 *
	 * @param string $key     نام.
	 * @param string $type    نوع.
	 * @param mixed  $default پیش‌فرض.
	 * @param array  $extra   پارامترهای اضافیِ نوع.
	 * @return mixed
	 */
	function tara_post( $key, $type = 'text', $default = '', $extra = array() ) {
		$raw = tara_scalar_from( $_POST, $key, null );
		if ( null === $raw ) {
			return $default;
		}
		switch ( $type ) {
			case 'int':
				if ( ! preg_match( '/^-?\d+$/', trim( $raw ) ) ) {
					return $default;
				}
				$n = (int) $raw;
				if ( isset( $extra['min'] ) && $n < (int) $extra['min'] ) { return $default; }
				if ( isset( $extra['max'] ) && $n > (int) $extra['max'] ) { return $default; }
				return $n;
			case 'absint':
				if ( ! preg_match( '/^\d+$/', trim( $raw ) ) ) { return $default; }
				return absint( $raw );
			case 'key':
				return sanitize_key( $raw );
			case 'text':
				return sanitize_text_field( $raw );
			case 'raw':
			default:
				return $raw;
		}
	}
}
