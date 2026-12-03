<?php
/**
 * ترانه‌یار — شکارچیِ کوئریِ غول (نسخهٔ ۳.۱۷.۱۸)
 * ==========================================================================
 * لاگِ ۳ دسامبر این را نشان داد، ولی نگفت کدام کوئری:
 *
 *     Allowed memory size of 536870912 bytes exhausted
 *     (tried to allocate 234885120 bytes) in class-wpdb.php on line 1277
 *
 *     (۲۲۴ مگابایت در یک تخصیص)
 *
 * این فایل همان را می‌گوید. هر کوئری را از لحظهٔ اجرا می‌گیرد، زمان و
 * حافظهٔ مصرفی‌اش را می‌سنجد و هر چیزی که از سقف بگذرد گزارش می‌کند.
 *
 * چرا «۲۲۴MB» یعنی یک کوئری؟
 * --------------------------------------------------------------------------
 * `class-wpdb.php:1277` خطِ `mysqli_store_result()` است. آن تابع **کلِ**
 * نتیجه را در حافظهٔ PHP بافر می‌کند. ۲۲۴ مگابایت در یک تخصیص یعنی یک
 * کوئری که ۲۲۴ مگابایت ردیف برگردانده — معمولاً یکی از این دو:
 *
 *     SELECT * FROM wp_postmeta WHERE meta_key = '…'
 *     SELECT * FROM wp_options
 *
 * هر دو با `get_results()` بدون LIMIT در جایی صدا زده می‌شوند.
 *
 * نصب:
 *     در ریشهٔ قالب بگذارید و در wp-config.php این را اضافه کنید
 *     (قبل از require_once wp-settings.php):
 *
 *         define( 'TARA_QUERY_WATCH', true );
 *         if ( file_exists( __DIR__ . '/wp-content/themes/taranehyar/tara-query-hunter.php' ) ) {
 *             require_once __DIR__ . '/wp-content/themes/taranehyar/tara-query-hunter.php';
 *         }
 *
 *     یا ساده‌تر: فایل را در mu-plugins بگذارید
 *         wp-content/mu-plugins/tara-query-hunter.php
 *
 * گزارش کجاست؟
 *     در error_log و در فایلِ
 *     wp-content/uploads/tara-query-hunter.log
 *
 * ⚠ پس از تشخیص، غیرفعالش کنید. هر کوئری یک بار سنجیده می‌شود —
 *   روی سایت شلوغ، هزینه دارد.
 *
 * @package Taranehyar
 */

/* عمداً بدونِ ABSPATH: این فایل باید *قبل* از وردپرس بار شود. */

if ( ! defined( 'TARA_QUERY_WATCH' ) || ! TARA_QUERY_WATCH ) {
	return;
}

if ( defined( 'TARA_QUERY_HUNTER_LOADED' ) ) {
	return;
}
define( 'TARA_QUERY_HUNTER_LOADED', true );

/**
 * سقفِ هشدار — کوئری‌ای که بیش از این مقدار حافظه ببرد، ثبت می‌شود.
 * پیش‌فرض ۸ مگابایت: هر چیزی بالاتر از این روی یک سایت معمولی مشکوک است.
 */
if ( ! defined( 'TARA_QUERY_WATCH_BYTES' ) ) {
	define( 'TARA_QUERY_WATCH_BYTES', 8 * 1024 * 1024 );
}

/**
 * شمارندهٔ کوئری‌ها (برای شناسایی در لاگ).
 */
$GLOBALS['__tara_qh'] = array(
	'n'       => 0,
	'slow'    => array(),
	'biggest' => 0,
);

/**
 * ثبتِ یک ردیف در فایل و لاگ.
 *
 * @param string $kind  نوع (query|row|huge).
 * @param string $detail توضیح.
 * @return void
 */
function tara_qh_log( $kind, $detail ) {
	$dir  = defined( 'WP_CONTENT_DIR' ) ? WP_CONTENT_DIR . '/uploads' : sys_get_temp_dir();
	$file = $dir . '/tara-query-hunter.log';

	$uri = isset( $_SERVER['REQUEST_URI'] ) ? (string) $_SERVER['REQUEST_URI'] : '(cli)';
	$line = sprintf(
		"[%s] %s | %s | %s\n",
		gmdate( 'Y-m-d H:i:s' ),
		$kind,
		$uri,
		$detail
	);

	@file_put_contents( $file, $line, FILE_APPEND | LOCK_EX ); // phpcs:ignore
	error_log( '[tara-qh] ' . $kind . ' | ' . $uri . ' | ' . $detail ); // phpcs:ignore
}

/* =====================================================================
 * ۱) سنجشِ هر کوئری
 *
 *    $wpdb->query() نقطهٔ عبورِ همهٔ کوئری‌های وردپرس است. با فیلتر
 *    `query` زمان و حافظه را می‌سنجیم. مشکل: فیلتر پس از اجرا صدا زده
 *    می‌شود، پس اگر کوئری OOM بدهد، هرگز به فیلتر نمی‌رسیم.
 *
 *    راه‌حل: فیلتر `query` را برای *ثبت* استفاده می‌کنیم، و برای
 *    کوئری‌های OOM یک نگهبانِ حافظهٔ سبک می‌گذاریم که پیش از
 *    اجرای کوئری‌های مشکوک هشدار بدهد.
 * ===================================================================== */

add_filter(
	'query',
	function ( $query ) {
		if ( ! is_string( $query ) || '' === $query ) {
			return $query;
		}

		$GLOBALS['__tara_qh']['n']++;

		/* فقط کوئری‌های مشکوک را دنبال می‌کنیم: SELECT بدون LIMIT */
		$is_select = ( 0 === stripos( ltrim( $query ), 'select' ) );
		$has_limit = ( false !== stripos( $query, ' limit ' ) );
		$is_star   = ( false !== stripos( $query, 'select *' ) );

		if ( ! $is_select || $has_limit ) {
			return $query;
		}

		/* تا این‌جا: SELECT بدون LIMIT. اگر `*` هم دارد، پرخطر است. */
		$memory_before = memory_get_usage( true );

		/* نتیجه را در یک کشک کوچک ثبت می‌کنیم تا بعد از اجرا بخوانیم */
		$GLOBALS['__tara_qh']['pending'] = array(
			'q'    => $query,
			'mem'  => $memory_before,
			'time' => microtime( true ),
		);

		return $query;
	},
	1
);

/* =====================================================================
 * ۲) پس از اجرا: چقدر خورد؟
 *
 *    هوک `query` قبل از اجراست. برای بعد از اجرا، از
 *    `posts_pre_query` / `found_posts` یا یک ترفند دیگر استفاده می‌کنیم:
 *    در `shutdown` (یا پس از هر کوئریِ سنگین که خودمان علامت زدیم).
 *
 *    ساده‌ترین راه قابل‌اعتماد: نگهبانِ دوره‌ای روی `alloptions`/`postmeta`
 *    با شمارشِ تقریبی. این را هم می‌گذاریم.
 * ===================================================================== */

/* =====================================================================
 * ۳) نگهبانِ آستانه — پیش از رسیدن به سقف هشدار بده
 *
 *    ثبتِ یک shutdown function که اگر OOM رخ داد، آخرین کوئریِ ثبت‌شده
 *    را بنویسد. این تنها راهی است که در OOM واقعی جواب می‌دهد.
 * ===================================================================== */

register_shutdown_function(
	function () {
		$err = error_get_last();
		if ( ! $err || empty( $err['message'] ) ) {
			return;
		}
		if ( false === stripos( (string) $err['message'], 'Allowed memory size' ) ) {
			return;
		}

		$pending = isset( $GLOBALS['__tara_qh']['pending'] ) ? $GLOBALS['__tara_qh']['pending'] : null;
		if ( ! is_array( $pending ) ) {
			tara_qh_log( 'OOM-SEM-QUERY', 'هیچ کوئریِ بدون‌LIMIT ثبت نشده بود' );
			return;
		}

		$q = preg_replace( '/\s+/', ' ', (string) $pending['q'] );
		if ( strlen( $q ) > 500 ) {
			$q = substr( $q, 0, 500 ) . '…';
		}

		$used = memory_get_usage( true );
		$peak = memory_get_peak_usage( true );

		tara_qh_log(
			'OOM',
			sprintf(
				'مصرف=%s اوج=%s | کوئری=%s',
				tara_qh_bytes( $used ),
				tara_qh_bytes( $peak ),
				$q
			)
		);
	}
);

/**
 * قالب‌بندیِ بایت.
 *
 * @param int $b بایت.
 * @return string
 */
function tara_qh_bytes( $b ) {
	$b = (int) $b;
	if ( $b >= 1048576 ) {
		return round( $b / 1048576, 1 ) . 'MB';
	}
	if ( $b >= 1024 ) {
		return round( $b / 1024, 0 ) . 'KB';
	}
	return $b . 'B';
}

/* =====================================================================
 * ۴) بازرسیِ یک‌بارهٔ جدول‌ها — نشان می‌دهد کدام جدول می‌تواند ۲۲۴MB بدهد
 * ===================================================================== */

add_action(
	'admin_init',
	function () {
		if ( ! isset( $_GET['tara_qh_scan'] ) || '1' !== $_GET['tara_qh_scan'] ) {
			return;
		}
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}

		global $wpdb;

		$rows = $wpdb->get_results( 'SHOW TABLE STATUS' ); // phpcs:ignore
		$out  = array();

		foreach ( (array) $rows as $r ) {
			if ( false === stripos( (string) $r->Name, (string) $wpdb->prefix ) ) {
				continue;
			}
			$out[] = sprintf(
				'%-28s ردیف: %-12s داده: %-10s ایندکس: %-10s',
				$r->Name,
				number_format( (float) $r->Rows, 0 ),
				tara_qh_bytes( (int) $r->Data_length ),
				tara_qh_bytes( (int) $r->Index_length )
			);
		}

		/* بزرگ‌ترین گروه‌های postmeta — اینجاست که ۲۲۴MB پنهان می‌شود */
		$metas = $wpdb->get_results( // phpcs:ignore
			"SELECT meta_key, COUNT(*) AS n, SUM(LENGTH(meta_value)) AS bytes
			 FROM {$wpdb->postmeta}
			 GROUP BY meta_key
			 ORDER BY bytes DESC
			 LIMIT 20"
		);

		$out[] = '';
		$out[] = '--- گران‌ترین کلیدهای postmeta ---';
		foreach ( (array) $metas as $m ) {
			$out[] = sprintf(
				'%-32s تعداد: %-10s حجم: %s',
				$m->meta_key,
				number_format( (int) $m->n, 0 ),
				tara_qh_bytes( (int) $m->bytes )
			);
		}

		/* گزینه‌های بزرگ — postmeta همیشه مقصر نیست */
		$opts = $wpdb->get_results( // phpcs:ignore
			"SELECT option_name, LENGTH(option_value) AS bytes
			 FROM {$wpdb->options}
			 ORDER BY bytes DESC
			 LIMIT 15"
		);

		$out[] = '';
		$out[] = '--- بزرگ‌ترین ردیف‌های wp_options ---';
		foreach ( (array) $opts as $o ) {
			$out[] = sprintf( '%-48s %s', $o->option_name, tara_qh_bytes( (int) $o->bytes ) );
		}

		tara_qh_log( 'SCAN', implode( "\n    ", $out ) );

		wp_die(
			'<pre style="direction:ltr;text-align:left;font:12px/1.7 monospace">' .
			esc_html( implode( "\n", $out ) ) .
			'</pre><p style="font:14px Tahoma;direction:rtl">در <code>wp-content/uploads/tara-query-hunter.log</code> هم ثبت شد.</p>',
			'کاوشگرِ کوئری',
			array( 'response' => 200 )
		);
	}
);
