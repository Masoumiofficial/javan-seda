<?php
/**
 * تیک آبی کنار نام خواننده در همهٔ صفحات (۴.۳.۱)
 * =========================================================================
 * چه چیزی را حل می‌کند
 * ---------------------------------------------------------------------
 * ۱) نشان تایید مارک‌آپش در `inc/tara-trust.php` بود، ولی **استایلش فقط
 *    در `css/tara-hub.css`** — و آن فایل تنها برای کاربرانِ واردشده بار
 *    می‌شد (`tara_hub_assets`). یعنی مهمان — که تقریباً همهٔ بازدیدهاست —
 *    SVGِ بی‌رنگ می‌دید. SVGِ بی‌رنگ به `currentColor` می‌افتد، `currentColor`
 *    از `a{color:#333}` در `style.css` می‌آید، پس تیک روی صفحهٔ اصلی
 *    **مشکی** بود. در صفحهٔ هنرمند هم `.ty-verified--lg` تعریف‌نشده
 *    می‌ماند و `<svg width="24" height="24">` داخلِ `h1` با فونتِ
 *    `clamp(26px, 4.4vw, 42px)` هم‌خط می‌شد و از بالای خط بیرون می‌زد.
 *    دو «باگِ» ظاهراً جدا، **یک ریشه**: استایل در فایلی که مهمان نمی‌گیرد.
 *    ⇒ رفع در CSS: قواعدِ هسته به `css/tara-ui.css` منتقل شد که همه‌جا
 *      بار می‌شود (بخشِ «نشان تایید» در همان فایل).
 *
 * ۲) نام خواننده در کارت آهنگ و ردیف پخش یک **رشتهٔ متنی** از متای
 *    `artist` است، نه یک ترمِ لینک‌شده. برای همین جای نشان‌گذاری نداشت:
 *    نه می‌دانستیم کدام تِرم است، نه می‌توانستیم مطمئن باشیم تایید شده.
 *
 *    `tara_artist_marks()` یک رشتهٔ نام می‌گیرد و نشانِ هر هنرمندِ
 *    تاییدشدهٔ داخلش را برمی‌گرداند. اگر نامی با هیچ ترمی جور نشود،
 *    **هیچ** نشانه‌ای نمی‌گذارد — هرگز به اثرِ هنرمندِ دیگر نشان نمی‌دهیم.
 *    (متای `artist` چند هنرمند را با «, » جدا می‌کند؛ `tara_save_post_artists`
 *    همین را می‌نویسد.)
 *
 * تطبیق چطور کار می‌کند
 * ---------------------------------------------------------------------
 * نام کامل، بخش‌به‌بخش. نه `LIKE` و نه جست‌وجوی زیررشته: «علی» نباید
 * داخلِ «علی‌رضا» پیدا شود و به آهنگِ او نشانِ اشتباه بدهد. هر بخش با
 * `get_term_by('name', …)` مقایسه می‌شود و فقط ترمِ تاییدشده رد می‌شود.
 * نتیجه برای هر رشته ذخیره می‌شود (یک کوئری در هر صفحه، نه یکی در هر کارت).
 *
 * @package Taranehyar
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! function_exists( 'tara_artist_marks_terms' ) ) {
	/**
	 * ترم‌های تاییدشده‌ای که نامشان در این رشته می‌آید.
	 *
	 * @param string $names رشتهٔ نامِ هنرمند(ها)، جدا‌شده با ویرگول.
	 * @return array<int,WP_Term> ترم‌های تاییدشده، به ترتیبِ ظاهرشان.
	 */
	function tara_artist_marks_terms( $names ) {
		static $cache = array();

		$names = trim( (string) $names );
		if ( '' === $names ) {
			return array();
		}
		$cache_key = md5( $names );
		if ( isset( $cache[ $cache_key ] ) ) {
			return $cache[ $cache_key ];
		}

		$out = array();
		if ( ! function_exists( 'get_term_by' ) || ! function_exists( 'tara_artist_is_verified' ) ) {
			$cache[ $cache_key ] = $out;
			return $out;
		}

		$taxonomy = function_exists( 'tara_artist_tax' ) ? tara_artist_tax() : 'artist';
		if ( ! function_exists( 'taxonomy_exists' ) || ! taxonomy_exists( $taxonomy ) ) {
			$cache[ $cache_key ] = $out;
			return $out;
		}

		/* ویرگولِ فارسی و لاتین، و «و» به‌عنوان جداکنندهٔ فارسی. */
		$parts = preg_split( '/\s*(?:,|،|\bو\b)\s*/u', $names );
		$parts = array_values( array_filter( array_map( 'trim', (array) $parts ), 'strlen' ) );

		foreach ( $parts as $part ) {
			$term = get_term_by( 'name', $part, $taxonomy );
			if ( $term && ! is_wp_error( $term ) && tara_artist_is_verified( $term ) ) {
				$out[] = $term;
			}
		}

		$cache[ $cache_key ] = $out;
		return $out;
	}
}

if ( ! function_exists( 'tara_artist_marks' ) ) {
	/**
	 * نشان‌های تایید برای رشتهٔ نامِ هنرمند(ها).
	 *
	 * @param string $names نام‌ها.
	 * @param array  $args  همان آرگومان‌های tara_verified_badge.
	 * @return string خالی اگر هیچ هنرمندِ تاییدشده‌ای نبود.
	 */
	function tara_artist_marks( $names, $args = array() ) {
		if ( ! function_exists( 'tara_verified_badge' ) || ! function_exists( 'tara_artist_verified_badge' ) ) {
			return '';
		}
		$terms = tara_artist_marks_terms( $names );
		if ( empty( $terms ) ) {
			return '';
		}
		$html = '';
		foreach ( $terms as $term ) {
			$badge = tara_artist_verified_badge( $term, $args );
			if ( '' !== $badge ) {
				$html .= $badge;
			}
		}
		return $html;
	}
}

if ( ! function_exists( 'tara_artist_marks_for_track' ) ) {
	/**
	 * نشان برای یک نوشتهٔ آهنگ — با دو لایهٔ تطبیق.
	 *
	 * لایهٔ ۱ (دقیق): تاکسونومیِ هنرمندِ همان نوشته. این تنها راهی است که
	 *   وقتی نامِ متا با نامِ ترم یکی نیست (مثلاً «محسن یگانه» در متا و
	 *   «Mohsen Yeganeh» در ترم) هم کار می‌کند، چون رابطه از خودِ دیتابیس
	 *   می‌آید نه از تطبیقِ رشته.
	 *
	 * لایهٔ ۲ (سنتی): متای متنیِ `artist`، برای آثاری که پیش از وصل شدنِ
	 *   تاکسونومی ثبت شده‌اند و ترم ندارند. `tara_save_post_artists` این
	 *   متا را با نامِ ترم‌ها هم‌گام می‌کند، پس در حالتِ عادی نتیجه یکی است.
	 *
	 * @param int    $post_id شناسهٔ نوشته.
	 * @param string $names   نامِ نمایشی (همان چیزی که چاپ می‌شود).
	 * @param array  $args    آرگومان‌های نشان.
	 * @return string
	 */
	function tara_artist_marks_for_track( $post_id, $names = '', $args = array() ) {
		$post_id = (int) $post_id;
		if ( $post_id <= 0 ) {
			return '';
		}

		/* لایهٔ ۱ — رابطهٔ واقعیِ نوشته با ترمِ هنرمند. */
		if ( function_exists( 'get_the_terms' ) && function_exists( 'tara_artist_tax' ) && function_exists( 'tara_artist_verified_badge' ) ) {
			$taxonomy = tara_artist_tax();
			if ( function_exists( 'taxonomy_exists' ) && taxonomy_exists( $taxonomy ) ) {
				$terms = get_the_terms( $post_id, $taxonomy );
				if ( is_array( $terms ) && ! empty( $terms ) ) {
					$html = '';
					foreach ( $terms as $term ) {
						if ( $term && ! is_wp_error( $term ) && tara_artist_is_verified( $term ) ) {
							$html .= tara_artist_verified_badge( $term, $args );
						}
					}
					/* وجودِ رابطه مرجع است؛ خالی‌بودن خروجی یعنی هیچ termِ مرتبطی تایید نشده.
					   به متای متنی fall back نکن تا نامِ کهنه نشانِ هنرمندِ دیگری نسازد. */
					return $html;
				}
			}
		}

		/* لایهٔ ۲ — متای متنی. */
		return tara_artist_marks( $names, $args );
	}
}

if ( ! function_exists( 'tara_artist_name_html' ) ) {
	/**
	 * نام + نشان‌ها، آمادهٔ چاپ.
	 *
	 * نام همیشه escape می‌شود؛ نشان از تابعِ داخلی می‌آید و امن است.
	 *
	 * @param string $names نام‌ها.
	 * @param array  $args  آرگومان‌های نشان.
	 * @return string
	 */
	function tara_artist_name_html( $names, $args = array() ) {
		$names = (string) $names;
		if ( '' === $names ) {
			return '';
		}
		return esc_html( $names ) . tara_artist_marks( $names, $args );
	}
}
