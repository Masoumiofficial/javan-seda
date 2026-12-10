<?php
/**
 * ab-search-ui.php — نمایشِ نتیجه: برشِ متنِ ترانه، هایلایتِ امن، فیلترِ حالت
 * ==========================================================================
 * اصولِ امنیتی (بند ۷.۶):
 *   • متنِ ترانه **هرگز** کامل نمایش داده نمی‌شود؛ فقط برشِ ۱۵۰ نویسه‌ای
 *     دورِ عبارت (۳۰۰ نویسه در کل).
 *   • هایلایت با تقسیمِ رشته به قطعه‌های متنی و `esc_html` روی **هر**
 *     قطعه ساخته می‌شود — نه با `preg_replace` روی HTMLِ escape‌شده.
 *     تفاوت مهم است: اگر اول escape کنی و بعد `<mark>` تزریق کنی،
 *     محتوای متنیِ کاربر می‌تواند `<mark` بسازد و ساختار را بشکند.
 *     این‌جا `<mark>` تنها چیزی است که ما می‌نویسیم.
 *   • عبارتِ جست‌وجو با `esc_html` نمایش داده می‌شود، نه خام.
 *
 * @package Taranehyar
 * @since   4.2.0
 */

if ( ! defined( 'ABSPATH' ) && ! defined( 'TARA_TEST' ) ) {
	exit;
}

if ( ! function_exists( 'tara_search_highlight' ) ) {
	/**
	 * هایلایتِ امنِ عبارت داخلِ متنِ ساده.
	 *
	 * الگوریتم: متن را با تمامِ شکل‌های نرمال‌شدهٔ عبارت تطبیق می‌دهیم،
	 * ولی خروجی را از متنِ **اصلی** می‌سازیم. هر قطعه جدا escape
	 * می‌شود و `<mark>` فقط بینِ قطعه‌ها می‌آید.
	 *
	 * اگر عبارت چند واژه باشد، هر واژه جدا هایلایت می‌شود (کاربر
	 * انتظار دارد همهٔ واژه‌هایش را ببیند، نه فقط عبارتِ پشت‌سرهم).
	 *
	 * @param string $text  متنِ خام (بریده‌شده).
	 * @param string $query عبارتِ خامِ کاربر.
	 * @return string HTMLِ امن.
	 */
	function tara_search_highlight( $text, $query ) {
		$text = (string) $text;
		if ( '' === $text ) {
			return '';
		}

		$tokens = tara_search_tokens( $query );
		if ( ! $tokens ) {
			$tokens = array_filter( array( tara_search_normalize( $query ) ) );
		}
		if ( ! $tokens ) {
			return esc_html( $text );
		}

		/* نویسه‌به‌نویسه: برای هر نویسهٔ متنِ اصلی، شکلِ نرمال‌شده‌اش
		   را می‌سازیم و می‌بینیم آیا از این‌جا یکی از واژه‌ها شروع
		   می‌شود. طولِ تطبیق بر اساسِ **طولِ نرمالِ** واژه است.
		   ساده و قطعی؛ برای ۳۰۰ نویسه هزینهٔ ناچیز. */
		$chars = preg_split( '//u', $text, -1, PREG_SPLIT_NO_EMPTY );
		if ( ! is_array( $chars ) ) {
			return esc_html( $text );
		}

		$norm_each = array();
		foreach ( $chars as $i => $c ) {
			$norm_each[ $i ] = tara_search_normalize( $c );
		}
		/* رشتهٔ به‌هم‌چسبیده + نگاشتِ بایت‌به‌اندیس */
		$flat = '';
		$map  = array();
		foreach ( $norm_each as $i => $n ) {
			if ( '' === trim( $n ) ) {
				continue;
			}
			$map[ strlen( $flat ) ] = $i;
			$flat                  .= $n;
		}

		/* فهرستِ بازه‌های [start_char, end_char) در متنِ اصلی */
		$ranges = array();
		foreach ( $tokens as $tk ) {
			$tk = (string) $tk;
			if ( '' === $tk ) {
				continue;
			}
			$needle_len = strlen( $tk );
			$offset     = 0;
			while ( true ) {
				$pos = strpos( $flat, $tk, $offset );
				if ( false === $pos ) {
					break;
				}
				$start_char = tara_search_map_char( $map, $pos );
				$end_char   = tara_search_map_char( $map, $pos + $needle_len );
				if ( null !== $start_char && null !== $end_char && $end_char > $start_char ) {
					$ranges[] = array( $start_char, $end_char );
				}
				$offset = $pos + max( 1, $needle_len );
			}
		}

		if ( ! $ranges ) {
			return esc_html( $text );
		}

		/* ادغامِ بازه‌های هم‌پوشان، تا `<mark>` تودرتو نسازیم
		   (که HTMLِ نامعتبر است و مرورگر آن را بازتفسیر می‌کند). */
		usort(
			$ranges,
			function ( $a, $b ) {
				return $a[0] <=> $b[0];
			}
		);
		$merged = array();
		foreach ( $ranges as $r ) {
			$last = count( $merged ) - 1;
			if ( $last >= 0 && $r[0] <= $merged[ $last ][1] ) {
				$merged[ $last ][1] = max( $merged[ $last ][1], $r[1] );
			} else {
				$merged[] = $r;
			}
		}

		$html = '';
		$cur  = 0;
		foreach ( $merged as $r ) {
			$html .= esc_html( implode( '', array_slice( $chars, $cur, $r[0] - $cur ) ) );
			$html .= '<mark class="ab-hl">' . esc_html( implode( '', array_slice( $chars, $r[0], $r[1] - $r[0] ) ) ) . '</mark>';
			$cur   = $r[1];
		}
		$html .= esc_html( implode( '', array_slice( $chars, $cur ) ) );
		return $html;
	}
}

if ( ! function_exists( 'tara_search_map_char' ) ) {
	/**
	 * نزدیک‌ترین اندیسِ نویسهٔ اصلی به یک بایتِ رشتهٔ نرمال.
	 *
	 * @param array<int,int> $map   بایت → اندیسِ نویسه.
	 * @param int            $byte  بایت.
	 * @return int|null
	 */
	function tara_search_map_char( $map, $byte ) {
		if ( isset( $map[ $byte ] ) ) {
			return $map[ $byte ];
		}
		$best = null;
		foreach ( $map as $b => $idx ) {
			if ( $b <= $byte ) {
				$best = $idx;
			} else {
				break;
			}
		}
		/* اگر بایت از آخرِ نگاشت رد شده، پایانِ متن است. */
		if ( null === $best && $map ) {
			$best = 0;
		}
		return $best;
	}
}

if ( ! function_exists( 'tara_search_lyrics_snippet' ) ) {
	/**
	 * برشِ امنِ ترانه برای نتیجهٔ جست‌وجو.
	 *
	 * @param int $post_id شناسه.
	 * @param string $query عبارت.
	 * @return string HTMLِ امن یا رشتهٔ خالی.
	 */
	function tara_search_lyrics_snippet( $post_id, $query ) {
		$lyrics = tara_search_collect_lyrics( (int) $post_id );
		if ( '' === $lyrics ) {
			return '';
		}
		$snip = tara_search_snippet( $lyrics, $query, 150 );
		if ( '' === $snip ) {
			return '';
		}
		return tara_search_highlight( $snip, $query );
	}
}

/* ==========================================================================
   فیلترِ حالت — فقط اگر روشن باشد
   ========================================================================== */

if ( ! function_exists( 'tara_search_mode_enabled' ) ) {
	/**
	 * آیا فیلترِ سه‌حالته نمایش داده شود؟
	 *
	 * پیش‌فرض خاموش. دلیل: خودِ موتور همهٔ منابع را می‌گردد و
	 * نتیجهٔ درست می‌دهد؛ فیلتر فقط وقتی ارزش دارد که کاربر عمداً
	 * بخواهد دامنه را تنگ کند. اگر روشن باشد و کاربر نفهمد، ممکن
	 * است فکر کند جست‌وجو خراب است.
	 *
	 * روشن‌کردن: add_filter( 'tara_search_show_mode_filter', '__return_true' );
	 *
	 * @return bool
	 */
	function tara_search_mode_enabled() {
		return (bool) apply_filters( 'tara_search_show_mode_filter', false );
	}
}

if ( ! function_exists( 'tara_search_current_mode' ) ) {
	/**
	 * حالتِ فعال از URL.
	 *
	 * @return string
	 */
	function tara_search_current_mode() {
		$m = isset( $_GET['ab_search_mode'] ) ? sanitize_key( wp_unslash( $_GET['ab_search_mode'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		return in_array( $m, array( 'all', 'titles', 'lyrics' ), true ) ? $m : 'all';
	}
}

if ( ! function_exists( 'tara_search_mode_links' ) ) {
	/**
	 * لینک‌های سه حالت، با حفظِ عبارتِ جست‌وجو.
	 *
	 * @return string HTML.
	 */
	function tara_search_mode_links() {
		if ( ! is_search() || ! tara_search_mode_enabled() ) {
			return '';
		}
		$q      = (string) get_search_query( false );
		$cur    = tara_search_current_mode();
		$labels = array(
			'all'    => 'همه موارد',
			'titles' => 'عنوان و خواننده',
			'lyrics' => 'متن ترانه',
		);
		$html = '<nav class="ab-search-modes" aria-label="دامنهٔ جست‌وجو">';
		foreach ( $labels as $key => $label ) {
			$url = add_query_arg(
				array(
					's'              => $q,
					'ab_search_mode' => 'all' === $key ? false : $key,
				),
				home_url( '/' )
			);
			$active = ( $cur === $key );
			$html  .= sprintf(
				'<a class="ab-search-mode%1$s" href="%2$s"%3$s>%4$s</a>',
				$active ? ' is-active' : '',
				esc_url( $url ),
				$active ? ' aria-current="page"' : '',
				esc_html( $label )
			);
		}
		$html .= '</nav>';
		return $html;
	}
}

/* ==========================================================================
   CSS — کوچک، فقط در صفحهٔ جست‌وجو
   ========================================================================== */

if ( ! function_exists( 'tara_search_ui_assets' ) ) {
	/**
	 * چاپِ CSSِ نتیجه در صفحهٔ جست‌وجو.
	 *
	 * چرا inline و نه فایل؟ ~۹ قاعده است. یک درخواستِ شبکهٔ اضافه
	 * برای ۹ قاعده، هم کندتر است هم یک فایلِ دیگر برای نگه‌داری.
	 * در `wp_head` و فقط `is_search()` چاپ می‌شود — بند ۵.۲.
	 *
	 * @return void
	 */
	function tara_search_ui_assets() {
		if ( ! is_search() ) {
			return;
		}
		?>
<style id="ab-search-ui">
.ab-search-modes{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 18px}
.ab-search-mode{display:inline-flex;align-items:center;min-height:34px;padding:0 14px;border:1px solid rgba(25,90,219,.28);border-radius:999px;font-size:13px;line-height:1;text-decoration:none;color:#195ADB;background:#fff;transition:background .15s,color .15s}
.ab-search-mode:hover,.ab-search-mode:focus-visible{background:rgba(25,90,219,.08);color:#123f96}
.ab-search-mode.is-active{background:#195ADB;border-color:#195ADB;color:#fff}
.ab-search-lyrics{margin:10px 0 0;padding:10px 12px;border-inline-start:3px solid rgba(25,90,219,.45);background:rgba(25,90,219,.04);border-radius:0 6px 6px 0;font-size:13px;line-height:2;color:#3a4457;direction:rtl;text-align:right}
.ab-search-lyrics .ab-hl{background:rgba(255,196,0,.38);color:inherit;padding:0 1px;border-radius:2px}
.ab-search-lyrics__tag{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:600;color:#195ADB;margin-inline-end:6px;vertical-align:middle}
[data-theme="dark"] .ab-search-mode{background:#0d1626;color:#8fb2f5;border-color:rgba(143,178,245,.3)}
[data-theme="dark"] .ab-search-mode.is-active{background:#195ADB;color:#fff}
[data-theme="dark"] .ab-search-lyrics{background:rgba(143,178,245,.07);color:#b9c6da}
.ab-search-count{margin:0;font-size:13px;color:#6b7787}
</style>
		<?php
	}
}
add_action( 'wp_head', 'tara_search_ui_assets', 99 );

/* ==========================================================================
   چاپِ برش در قالب — قلاب برای search.php
   ========================================================================== */

if ( ! function_exists( 'tara_search_lyrics_block' ) ) {
	/**
	 * بلوکِ «از متنِ ترانه» برای یک نتیجه.
	 *
	 * فقط وقتی چاپ می‌شود که تطبیق واقعاً از ترانه آمده باشد —
	 * وگرنه زیرِ هر نتیجه یک برشِ بی‌ربط می‌آید و کاربر فکر می‌کند
	 * جست‌وجو بی‌دقت است.
	 *
	 * @param int    $post_id شناسه.
	 * @param string $query   عبارتِ اصلیِ جست‌وجو.
	 * @return string HTMLِ امن (خالی اگر ربطی ندارد).
	 */
	function tara_search_lyrics_block( $post_id, $query = '' ) {
		$post_id = (int) $post_id;
		if ( $post_id <= 0 ) {
			return '';
		}

		/* اگر در همین درخواست نتیجه را داریم، از منبعِ آن استفاده کن. */
		$source = '';
		if ( isset( $GLOBALS['tara_search_result']['source'][ $post_id ] ) ) {
			$source = (string) $GLOBALS['tara_search_result']['source'][ $post_id ];
		}
		if ( 'lyrics' !== $source ) {
			return '';
		}

		if ( '' === (string) $query ) {
			$query = (string) get_search_query( false );
		}

		$snippet = tara_search_lyrics_snippet( $post_id, $query );
		if ( '' === $snippet ) {
			return '';
		}

		return '<div class="ab-search-lyrics"><span class="ab-search-lyrics__tag">از متنِ ترانه</span>' . $snippet . '</div>';
	}
}
