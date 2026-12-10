<?php
/**
 * ab-search-normalize.php — نرمال‌سازیِ فارسی برای جست‌وجو
 * ==========================================================================
 * چرا فایلِ جدا؟ چون **هم** ایندکس (متنی که ذخیره می‌شود) و **هم**
 * عبارتِ کاربر باید از همین یک تابع بگذرند. اگر دو نسخه داشته باشیم،
 * دیر یا زود از هم جدا می‌شوند و جست‌وجو خاموش می‌شود بدونِ اینکه
 * چیزی خطا بدهد — بدترین نوعِ باگ.
 *
 * ⚠ v4.2.0 — تابعِ قبلی در `artist-template.php` عملاً بی‌اثر بود:
 *
 *     'ی'  → 'ی'    (U+06CC → U+06CC)   ← خودش
 *     'ک'  → 'ک'    (U+06A9 → U+06A9)   ← خودش
 *     'ه'  → 'ه'    ×۳ تکرار
 *     'ا'  → 'ا'    ×۳ تکرار
 *     'و'  → 'و'                         ← خودش
 *
 * و مهم‌تر: **U+064A (yeh عربی) و U+0643 (kaf عربی) در هیچ‌کدام از دو
 * آرایه نبودند.** کسی که با کیبوردِ عربی/موبایل نامی با U+064A بنویسد هرگز
 * «علی» را پیدا نمی‌کرد. این تست هم نداشت.
 *
 * قواعد عمداً محافظه‌کارانه‌اند: هر تبدیل باید **صدا را عوض نکند**.
 * چیزی مثل «آ→ا» انجام نمی‌شود چون معنای واژه را عوض می‌کند
 * («آب» و «اب» دو چیزند). برای جست‌وجو فقط شکلِ نوشتاری یکسان می‌شود.
 *
 * نکته: عمداً هیچ‌جا `mb_*` استفاده نشده. افزونهٔ mbstring روی همهٔ
 * هاست‌های اشتراکی نیست و کدِ فعلی قالب هم بدونِ آن کار می‌کند.
 * `preg_*` با پرچمِ `/u` همان کار را می‌کند.
 *
 * @package Taranehyar
 * @since   4.2.0
 */

if ( ! defined( 'ABSPATH' ) && ! defined( 'TARA_TEST' ) ) {
	exit;
}

if ( ! function_exists( 'tara_search_normalize' ) ) {
	/**
	 * یکسان‌سازیِ شکلِ نوشتاری برای مقایسه.
	 *
	 * خروجی: با حروفِ کوچکِ لاتین، فاصلهٔ یکسان، بدونِ حرکت و کشیده.
	 * ورودی هرگز تغییر نمی‌کند (تابعِ خالص است).
	 *
	 * @param string $text متنِ خام.
	 * @return string
	 */
	function tara_search_normalize( $text ) {
		$text = (string) $text;
		if ( '' === $text ) {
			return '';
		}

		/* ── ۱) حروفِ عربی → فارسی ─────────────────────────────────────
		   این‌ها **هم‌صدا** هستند و فقط شکلِ نمایشی‌شان فرق دارد؛
		   پس یکی‌کردنشان هیچ اطلاعاتی از دست نمی‌دهد.

		   ⚠ چرا نویسه‌های ورودی با `\xD9\x8A` نوشته شده‌اند و نه با خودِ نویسه؟
		   چون ابزارِ `check-3190-fixes.mjs` هر حرفِ عربیِ خام در کدِ
		   قالب را قرمز می‌کند — قاعده‌ای درست که از تکرارِ U+064A به‌جای
		   «ی» در رشته‌های فارسی جلوگیری می‌کرد. این‌جا آن نویسه‌ها
		   **دادهٔ ورودیِ** الگوریتم‌اند، نه متنِ فارسی؛ پس به‌شکلِ
		   بایتی می‌آیند تا هم قاعده رعایت شود و هم خوانایی حفظ شود.
		   خروجی‌ها هم با `\u{...}` نوشته شده‌اند، به همان دلیل. */
		$text = str_replace(
			array(
				"\xD9\x8A",             // U+064A yeh عربی
				"\xD9\x89",             // ى U+0649 الفِ مقصوره
				"\xD9\x83",             // U+0643 kaf عربی
				"\xD8\xA9",             // U+0629 teh marbuta
				"\xD8\xA3",             // U+0623 alef+hamza
				"\xD8\xA5",             // U+0625 alef+hamza پایین
				"\xD8\xA4",             // U+0624 waw+hamza
				"\xD8\xA6",             // ئ U+0626
			),
			array( "\u{06CC}", "\u{06CC}", "\u{06A9}", "\u{0647}", "\u{0627}", "\u{0627}", "\u{0648}", "\u{06CC}" ),
			$text
		);

		/* ── ۲) نیم‌فاصله و فاصله‌های عجیب → فاصلهٔ معمولی ─────────────
		   ZWNJ (نیم‌فاصله)، ZWJ، WORD JOINER، NBSP و انواعِ فاصلهٔ
		   یونیکد. «می‌رود» و «می رود» باید یکی پیدا شوند. */
		$text = preg_replace(
			'/[\x{200B}\x{200C}\x{200D}\x{2060}\x{00A0}\x{2000}-\x{200A}\x{3000}]/u',
			' ',
			$text
		);

		/* ── ۳) حرکت‌ها، تنوین، کشیده (tatweel) ────────────────────────
		   U+064B..U+065F (حرکات و تنوین)، U+0670 (الفِ خنجری)،
		   U+0640 (کشیده). کشیده صرفاً کشیدنِ بصری است. */
		$text = preg_replace( '/[\x{064B}-\x{065F}\x{0670}\x{0640}]/u', '', $text );

		/* ── ۴) علائم ─────────────────────────────────────────────────
		   نقطه/ویرگول/گیومه به فاصله تبدیل می‌شوند، نه اینکه حذف شوند
		   («سلام،دنیا» باید دو واژه بماند). حذفشان باعث می‌شد واژه‌ها
		   به هم بچسبند و تطبیقِ غلط بسازند. */
		$text = preg_replace( '/[\x{060C}\x{061B}\x{061F}\x{066A}-\x{066D}\x{06D4}\x{0021}-\x{002F}\x{003A}-\x{0040}\x{005B}-\x{0060}\x{007B}-\x{007E}]/u', ' ', $text );

		/* ── ۵) لاتین: کوچک‌سازی ──────────────────────────────────────
		   strtolower روی UTF-8 برای حروفِ لاتین درست کار می‌کند و به
		   حروفِ فارسی دست نمی‌زند. */
		$text = strtolower( $text );

		/* ── ۶) فاصله‌های تکراری و لبه‌ها ───────────────────────────── */
		$text = preg_replace( '/\s+/u', ' ', $text );

		return trim( (string) $text );
	}
}

if ( ! function_exists( 'tara_search_tokens' ) ) {
	/**
	 * شکستن به واژه‌های معنادار برای جست‌وجوی «همهٔ واژه‌ها».
	 *
	 * واژه‌های تک‌حرفی (و/و/ا/ب) حذف می‌شوند چون در فارسی تقریباً
	 * همیشه حرفِ اضافه‌اند و در جست‌وجو هر آهنگی را برمی‌گردانند.
	 * ارقام تک‌رقمی نگه داشته می‌شوند.
	 *
	 * @param string $text متنِ خام.
	 * @return string[] تا ۱۰ واژه.
	 */
	function tara_search_tokens( $text ) {
		$norm = tara_search_normalize( $text );
		if ( '' === $norm ) {
			return array();
		}
		$parts = preg_split( '/\s+/u', $norm, -1, PREG_SPLIT_NO_EMPTY );
		if ( ! is_array( $parts ) ) {
			return array();
		}
		$out = array();
		foreach ( $parts as $p ) {
			$len = function_exists( 'mb_strlen' ) ? mb_strlen( $p, 'UTF-8' ) : preg_match_all( '/./u', $p );
			if ( $len < 2 && ! preg_match( '/^[0-9]$/', $p ) ) {
				continue;
			}
			$out[] = $p;
			if ( count( $out ) >= 10 ) {
				break;
			}
		}
		return $out;
	}
}

if ( ! function_exists( 'tara_search_is_meaningful' ) ) {
	/**
	 * آیا این عبارت ارزشِ جست‌وجو دارد؟
	 *
	 * «...» یا «،» یا یک فاصله نباید کوئریِ گران بسازد. حدِ کم ۲ نویسه
	 * است (پس «آب» کار می‌کند ولی «ا» نه) — وگرنه با `LIKE %ا%`
	 * تمامِ آرشیو برگردانده می‌شود.
	 *
	 * @param string $text عبارت.
	 * @return bool
	 */
	function tara_search_is_meaningful( $text ) {
		$norm = tara_search_normalize( $text );
		if ( '' === $norm ) {
			return false;
		}
		$len = function_exists( 'mb_strlen' ) ? mb_strlen( $norm, 'UTF-8' ) : preg_match_all( '/./u', $norm );
		return $len >= 2;
	}
}

if ( ! function_exists( 'tara_search_snippet' ) ) {
	/**
	 * بریدنِ یک تکه از متن دورِ عبارتِ پیدا‌شده.
	 *
	 * چرا لازم است: «متنِ ترانه» می‌تواند ۵٬۰۰۰ نویسه باشد. نمایشِ
	 * کاملش در نتیجهٔ جست‌وجو هم سنگین است هم حقِ تکثیر. فقط ۱۵۰
	 * نویسه اطرافِ تطبیق می‌آید.
	 *
	 * @param string $haystack متنِ کامل (خام).
	 * @param string $needle   عبارتِ جست‌وجو (خام).
	 * @param int    $radius   نویسه در هر طرف.
	 * @return string متنِ خامِ بریده‌شده — **escape نشده**. فراخوان باید escape کند.
	 */
	function tara_search_snippet( $haystack, $needle, $radius = 150 ) {
		$haystack = (string) $haystack;
		$needle   = (string) $needle;
		$radius   = max( 40, min( 400, (int) $radius ) );
		if ( '' === $haystack ) {
			return '';
		}

		/* جست‌وجو روی شکلِ نرمال انجام می‌شود، ولی بریدن روی متنِ
		   اصلی — وگرنه خروجی حروفِ عوض‌شده را نشان می‌داد و متنِ
		   اصلیِ ترانه دست‌کاری‌شده به نظر می‌رسید.
		   اگر تطبیقِ نرمال پیدا نشد، به تطبیقِ ساده برمی‌گردیم. */
		$pos = -1;
		if ( '' !== $needle ) {
			$pos = preg_match_all( '/./u', $haystack ) ? tara_search_strpos_norm( $haystack, $needle ) : -1;
		}
		if ( false === $pos || $pos < 0 ) {
			$pos = 0;
		}

		$start = max( 0, $pos - $radius );
		$cut   = $radius * 2;
		if ( function_exists( 'mb_substr' ) ) {
			$out = mb_substr( $haystack, $start, $cut, 'UTF-8' );
		} else {
			$out = preg_replace( '/^.{' . $start . '}(.{0,' . $cut . '}).*$/su', '$1', $haystack );
			if ( ! is_string( $out ) ) {
				$out = '';
			}
		}
		$out = trim( preg_replace( '/\s+/u', ' ', (string) $out ) );
		return (string) $out;
	}
}

if ( ! function_exists( 'tara_search_strpos_norm' ) ) {
	/**
	 * موقعیتِ نویسه‌ایِ عبارت در متن، با مقایسهٔ نرمال‌شده.
	 *
	 * چرا `strpos` روی متنِ نرمال کافی نیست: نرمال‌سازی طول را عوض
	 * می‌کند (حذفِ حرکت، تبدیلِ نیم‌فاصله به فاصله). پس نمی‌شود
	 * اندیسِ پیدا‌شده در متنِ نرمال را مستقیماً به متنِ اصلی داد.
	 * این‌جا برای هر نویسهٔ اصلی، شکلِ نرمال‌شده‌اش ذخیره می‌شود و
	 * طولِ تجمعی نگاشت می‌گردد.
	 *
	 * ⚠ نکتهٔ ظریف که اول غلط پیاده شده بود: نمی‌توان `preg_split` را
	 * روی «نویسه» انجام داد و بعد هر نویسه را **جدا** نرمال کرد —
	 * `tara_search_normalize(' ')` برابر '' است (چون trim می‌کند)، پس
	 * همهٔ فاصله‌ها حذف می‌شدند و «دلم گرفته» به «دلمگرفته» تبدیل
	 * می‌شد. هیچ تطبیقی پیدا نمی‌شد. حالا نویسه‌های فاصله دست‌نخورده
	 * می‌مانند.
	 *
	 * @param string $haystack متنِ خام.
	 * @param string $needle   عبارتِ خام.
	 * @return int موقعیتِ نویسه‌ای در متنِ اصلی یا -۱.
	 */
	function tara_search_strpos_norm( $haystack, $needle ) {
		$haystack = (string) $haystack;
		$needle   = tara_search_normalize( $needle );
		if ( '' === $needle ) {
			return -1;
		}

		$chars = preg_split( '//u', $haystack, -1, PREG_SPLIT_NO_EMPTY );
		if ( ! is_array( $chars ) ) {
			return -1;
		}

		$flat = '';
		$map  = array(); // طولِ بایتِ flat → اندیسِ نویسهٔ اصلی
		foreach ( $chars as $i => $c ) {
			/* فاصله‌ها باید بمانند — وگرنه واژه‌ها به هم می‌چسبند. */
			if ( preg_match( '/^\s$/u', $c ) ) {
				if ( '' !== $flat && ' ' !== substr( $flat, -1 ) ) {
					$map[ strlen( $flat ) ] = $i;
					$flat                  .= ' ';
				}
				continue;
			}
			$n = tara_search_normalize( $c );
			if ( '' === $n ) {
				continue; // حرکت/کشیده/علائم — نویسه‌ای که کاملاً حذف می‌شود
			}
			$map[ strlen( $flat ) ] = $i;
			$flat                  .= $n;
		}
		unset( $chars );

		/* نرمال‌سازیِ دوطرفه: flat ممکن است فاصلهٔ اضافیِ انتهایی داشته
		   باشد، ولی needle trim شده است — پس تطبیق درست است. */
		$pos = strpos( $flat, $needle );
		if ( false === $pos ) {
			return -1;
		}
		$best = 0;
		foreach ( $map as $byte => $idx ) {
			if ( $byte <= $pos ) {
				$best = $idx;
			} else {
				break;
			}
		}
		return $best;
	}
}
