<?php
/**
 * ترانه‌یار — نگهبانِ حافظه (نسخهٔ ۳.۱۷.۱۶)
 * ==========================================================================
 * چرا این فایل؟
 *
 * لاگِ debug (3).log روی ahangban.ir این را نشان داد:
 *
 *     PHP Fatal error: Allowed memory size of 536870912 bytes exhausted
 *     (tried to allocate 234885120 bytes) in class-wpdb.php on line 1277
 *
 * یعنی **۲۲۴ مگابایت در یک تخصیص**. PHP در چنین حالتی نمی‌تواند خطا را
 * بگیرد: `catch` کار نمی‌کند، صفحه سفید می‌شود و هیچ‌چیز ثبت نمی‌شود
 * جز خطای سرور.
 *
 * استدلالِ مهم که همه‌جا اشتباه فهمیده می‌شود:
 * ------------------------------------------------------------------
 * این فایل OOM را **درست نمی‌کند**. OOM جایی رخ می‌دهد که یک کوئری یا یک
 * حلقه، حافظهٔ بی‌سقف می‌خواهد — و آن‌جا جای افزونه یا سرور است، نه قالب.
 *
 * کاری که این فایل می‌کند سه چیز است:
 *
 *   ۱) **پیش‌بینی**: پیش از اجرای بخش‌های سنگینِ خانه (APEX و خواهرانش)
 *      می‌سنجد چقدر از سقفِ حافظه مصرف شده. اگر نزدیک سقف باشیم، بخش را
 *      رد می‌کند و صفحه سالم می‌مانَد — «یک بخش کم، در عوض صفحهٔ سفید»
 *      که همان فلسفهٔ نگهبانِ زمانیِ ۳.۱۷.۱۱ است.
 *
 *   ۲) **گزارش**: اگر OOM رخ داد (چه از این قالب، چه از افزونه)، یک
 *      `shutdown` هندلر حداقل نشانی و مصرف را در لاگ می‌نویسد. فایلِ
 *      لاگ کاربر گفته است `class-wpdb.php` — ولی نگفته کدام کوئری.
 *      با این گزارش، دفعهٔ بعد می‌شود گفت.
 *
 *   ۳) **سقفِ نتیجه‌ها**: هیچ تابعِ این قالب با `posts_per_page => -1`
 *      یا `get_results` بدون `LIMIT` در مسیرِ عمومی اجرا نمی‌شود.
 *      این را آزمونِ tests/run-31716.php نگه می‌دارد.
 *
 * چه چیزی را این فایل **نمی‌کند**:
 *   • `memory_limit` را بالا نمی‌برد. بالا بردنِ سقف، OOM را پنهان
 *     می‌کند و در هاستِ اشتراکی معمولاً ممکن نیست.
 *   • کوئریِ افزونهٔ `apex-omega` را عوض نمی‌کند. آن افزونه فایلِ
 *     مستقل خودش را دارد و باید جدا اصلاح شود.
 *
 * خاموش‌کردن:
 *     add_filter( 'tara_memory_guard_on', '__return_false' );
 *     // یا این‌کار: define( 'TARA_MEMORY_GUARD', false );
 *
 * @package Taranehyar
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/* -------------------------------------------------------------------------
 * ۰) تنظیمات
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_memory_guard_on' ) ) {
	/**
	 * آیا نگهبان روشن است؟
	 *
	 * @return bool
	 */
	function tara_memory_guard_on() {
		if ( defined( 'TARA_MEMORY_GUARD' ) && ! TARA_MEMORY_GUARD ) {
			return false;
		}
		return (bool) apply_filters( 'tara_memory_guard_on', true );
	}
}

if ( ! function_exists( 'tara_memory_limit_bytes' ) ) {
	/**
	 * سقفِ حافظهٔ PHP به بایت.
	 *
	 * `ini_get('memory_limit')` رشته‌هایی مثل «512M» یا «-1» برمی‌گرداند.
	 * ‎-1 به معنای «بی‌سقف» است و در آن حالت نگهبان کاری نمی‌تواند بکند،
	 * پس ۰ برمی‌گردد. اگر مقدار نامفهوم بود، پیش‌فرضِ محافظه‌کارانهٔ ۱۲۸MB.
	 *
	 * @return int بایت (۰ = سقفی نیست)
	 */
	function tara_memory_limit_bytes() {
		static $memo = null;
		if ( null !== $memo ) {
			return $memo;
		}

		$raw = (string) ini_get( 'memory_limit' );
		if ( '' === $raw ) {
			$memo = 128 * 1024 * 1024;
			return $memo;
		}
		if ( '-1' === $raw ) {
			$memo = 0;
			return $memo;
		}

		$unit = strtolower( substr( $raw, -1 ) );
		$num  = (float) $raw;
		if ( $num <= 0 ) {
			$memo = 128 * 1024 * 1024;
			return $memo;
		}

		switch ( $unit ) {
			case 'g':
				$num *= 1024;
				/* fall through */
			case 'm':
				$num *= 1024;
				/* fall through */
			case 'k':
				$num *= 1024;
		}

		$memo = (int) $num;
		return $memo;
	}
}

if ( ! function_exists( 'tara_memory_headroom' ) ) {
	/**
	 * چقدر حافظه مانده؟
	 *
	 * @param int $reserve_bytes حاشیهٔ ایمنی که باید دست‌نخورده بماند.
	 * @return int بایتِ باقی‌مانده (۰ = سقفی نیست یا نامحدود)
	 */
	function tara_memory_headroom( $reserve_bytes = 0 ) {
		$limit = tara_memory_limit_bytes();
		if ( $limit <= 0 ) {
			return 0;
		}
		$used = (int) memory_get_usage( true );
		return max( 0, $limit - $used - (int) $reserve_bytes );
	}
}

if ( ! function_exists( 'tara_memory_can_spend' ) ) {
	/**
	 * آیا می‌شود بخشی را با این بودجهٔ حافظه اجرا کرد؟
	 *
	 * این تابع پیش از بخش‌های سنگین صدا زده می‌شود. عددِ بودجهٔ پیش‌فرض
	 * از لاگ گرفته شده: بزرگ‌ترین تخصیصی که ثبت شد ۲۲۴MB بود، ولی آن از
	 * افزونه بود. برای قالب، ۳۲MB سقفِ سخاوتمندانه‌ای است — بخش‌های خانه
	 * هر کدام زیر ۲MB مصرف می‌کنند.
	 *
	 * @param int $need_bytes حافظهٔ لازم برای این بخش.
	 * @return bool
	 */
	function tara_memory_can_spend( $need_bytes = 33554432 ) {
		if ( ! tara_memory_guard_on() ) {
			return true;
		}

		/* حاشیهٔ ایمنی: ۱۲MB یا ۱۵٪ از سقف، هر کدام بزرگ‌تر. */
		$limit   = tara_memory_limit_bytes();
		$reserve = 12 * 1024 * 1024;
		if ( $limit > 0 ) {
			$reserve = max( $reserve, (int) ( $limit * 0.15 ) );
		}

		$room = tara_memory_headroom( $reserve );
		if ( 0 === $room ) {
			/* یا سقف نامحدود است، یا حاشیه خورده شده */
			return tara_memory_limit_bytes() <= 0 ? true : false;
		}

		$ok = $room >= (int) $need_bytes;
		return (bool) apply_filters( 'tara_memory_can_spend', $ok, (int) $need_bytes, $room );
	}
}

if ( ! function_exists( 'tara_memory_report' ) ) {
	/**
	 * خلاصهٔ وضعیت حافظه — برای نمایش در ابزارِ تشخیص.
	 *
	 * @return array
	 */
	function tara_memory_report() {
		$limit = tara_memory_limit_bytes();
		return array(
			'limit_raw' => (string) ini_get( 'memory_limit' ),
			'limit'     => $limit,
			'used'      => (int) memory_get_usage( true ),
			'peak'      => (int) memory_get_peak_usage( true ),
			'headroom'  => tara_memory_headroom(),
			'percent'   => $limit > 0 ? round( ( memory_get_usage( true ) / $limit ) * 100, 1 ) : 0,
		);
	}
}

/* -------------------------------------------------------------------------
 * ۱) نگهبانِ بخش‌های خانه
 *
 *    بخش‌های APEX (انتشارها، ویدیو، آلبوم، حال‌وهوا، اخبار) پشتِ این
 *    فیلتر می‌روند. اگر حافظه تنگ باشد، هر پنج بخش با هم رد می‌شوند تا
 *    صفحه سالم باز شود.
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_home_apex_budget_ok' ) ) {
	/**
	 * آیا پنج بخش APEX جا می‌شوند؟
	 *
	 * @return bool
	 */
	function tara_home_apex_budget_ok() {
		/* ۵ بخش × ~۲MB + بلوک‌های تصویر ≈ ۱۶MB. */
		return tara_memory_can_spend( 16777216 );
	}
}

/* -------------------------------------------------------------------------
 * ۲) گزارشِ OOM
 *
 *    وقتی memory_limit خورده می‌شود PHP فقط shutdown function را صدا
 *    می‌زند (نه catch، نه finally). این‌جا آخرین مصرف را ثبت می‌کنیم تا
 *    دفعهٔ بعد معلوم باشد کدام مسیر بود.
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_memory_oom_watch' ) ) {
	/**
	 * ثبتِ OOM در error_log با بافتِ کافی.
	 *
	 * @return void
	 */
	function tara_memory_oom_watch() {
		$err  = error_get_last();
		$is_oom = $err && isset( $err['type'], $err['message'] )
			&& ( E_ERROR === (int) $err['type'] || E_USER_ERROR === (int) $err['type'] )
			&& false !== stripos( (string) $err['message'], 'Allowed memory size' );

		if ( ! $is_oom ) {
			return;
		}

		$rep = tara_memory_report();
		$uri = isset( $_SERVER['REQUEST_URI'] ) ? (string) $_SERVER['REQUEST_URI'] : '(cli)';

		/* v3.17.18 — اطلاعاتی که لاگِ ۳ دسامبر نداشت و ما را کور گذاشت:
		   «کدام کوئری؟» و «کدام افزونه؟». حالا هر دو را می‌نویسیم. */
		$query  = '';
		$caller = '';
		if ( isset( $GLOBALS['wpdb'] ) && is_object( $GLOBALS['wpdb'] ) && ! empty( $GLOBALS['wpdb']->last_query ) ) {
			$query = (string) $GLOBALS['wpdb']->last_query;
			$query = preg_replace( '/\s+/', ' ', $query );
			if ( strlen( $query ) > 300 ) {
				$query = substr( $query, 0, 300 ) . '…';
			}
		}
		if ( function_exists( 'debug_backtrace' ) ) {
			$bt = debug_backtrace( DEBUG_BACKTRACE_IGNORE_ARGS, 40 );
			/* اولین فریمی که در wp-content/plugins است = افزونهٔ مقصر */
			foreach ( (array) $bt as $frame ) {
				if ( empty( $frame['file'] ) ) {
					continue;
				}
				if ( false !== strpos( $frame['file'], '/plugins/' ) ) {
					$caller = $frame['file'] . ':' . ( isset( $frame['line'] ) ? (int) $frame['line'] : 0 );
					break;
				}
			}
			if ( '' === $caller ) {
				foreach ( (array) $bt as $frame ) {
					if ( ! empty( $frame['file'] ) && false !== strpos( $frame['file'], '/themes/' ) ) {
						$caller = $frame['file'] . ':' . ( isset( $frame['line'] ) ? (int) $frame['line'] : 0 );
						break;
					}
				}
			}
		}

		$msg = sprintf(
			'[tara-memory] OOM در %s | سقف=%s مصرف=%s اوج=%s | فایل=%s:%d | افزونه/قالب=%s | آخرین‌کوئری=%s',
			$uri,
			$rep['limit_raw'],
			size_format_bytes_guard( $rep['used'] ),
			size_format_bytes_guard( $rep['peak'] ),
			isset( $err['file'] ) ? $err['file'] : '?',
			isset( $err['line'] ) ? (int) $err['line'] : 0,
			'' !== $caller ? $caller : '(نامعلوم)',
			'' !== $query ? $query : '(خالی)'
		);

		/* حافظه تنگ است؛ لاگ می‌نویسیم و کاری نمی‌کنیم. */
		error_log( $msg ); // phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_error_log
	}
}

if ( ! function_exists( 'size_format_bytes_guard' ) ) {
	/**
	 * قالب‌بندیِ بایت به MB/KB — بدون وابستگی به size_format وردپرس
	 * (که در لحظهٔ shutdown ممکن است بارگذاری نشده باشد).
	 *
	 * @param int $bytes بایت.
	 * @return string
	 */
	function size_format_bytes_guard( $bytes ) {
		$bytes = (int) $bytes;
		if ( $bytes >= 1048576 ) {
			return round( $bytes / 1048576, 1 ) . 'MB';
		}
		if ( $bytes >= 1024 ) {
			return round( $bytes / 1024, 0 ) . 'KB';
		}
		return $bytes . 'B';
	}
}

/* ثبت فقط یک‌بار و فقط وقتی نگهبان روشن است. */
if ( tara_memory_guard_on() && ! has_action( 'shutdown', 'tara_memory_oom_watch' ) ) {
	register_shutdown_function( 'tara_memory_oom_watch' );
	/* هشدار: register_shutdown_function هرگز آن‌جایی که خودِ PHP نمی‌تواند
	   shutdown را اجرا کند (بعضی محدودیت‌های هاست) هم اجرا نمی‌شود. */
}

/* -------------------------------------------------------------------------
 * ۳) فیلترِ آسان برای جاهایی که نمی‌خواهیم بازنویسی کنیم
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_guard_section' ) ) {
	/**
	 * اجرای یک تابعِ سنگین فقط اگر حافظه کافی باشد.
	 *
	 * جایگزینِ کوتاه برای الگوی تکراریِ «آیا جا هست؟ پس اجرا کن».
	 *
	 * @param callable $fn        تابع.
	 * @param int      $need_bytes حافظهٔ لازم.
	 * @param string   $label     برچسب برای لاگ.
	 * @return string خروجی تابع، یا رشتهٔ خالی.
	 */
	function tara_guard_section( $fn, $need_bytes = 8388608, $label = '' ) {
		if ( ! is_callable( $fn ) ) {
			return '';
		}
		if ( ! tara_memory_can_spend( (int) $need_bytes ) ) {
			if ( defined( 'WP_DEBUG' ) && WP_DEBUG ) {
				error_log( sprintf( '[tara-memory] بخش «%s» رد شد: حافظه کم است.', $label ) ); // phpcs:ignore
			}
			return '';
		}
		$out = call_user_func( $fn );
		return is_string( $out ) ? $out : '';
	}
}
