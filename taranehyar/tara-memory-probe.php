<?php
/**
 * ترانه‌یار — کاوشگر حافظه (نسخه ۳.۱۷.۱۶)
 * ==========================================================================
 * انگیزه: لاگ debug (3).log چند بار این را نشان داد:
 *
 *     Allowed memory size of 536870912 bytes exhausted
 *     (tried to allocate 234885120 bytes) in class-wpdb.php on line 1277
 *
 * این یعنی **۲۲۴ مگابایت در یک تخصیص**. ولی لاگ نمی‌گوید کدام کوئری.
 * این فایل همان را می‌گوید: هر بخش را جدا اجرا می‌کند، پیش و پس از آن
 * `memory_get_usage()` را می‌خواند و تفاوت را گزارش می‌دهد.
 *
 * نصب:
 *     فایل را در ریشه قالب بگذارید (همان‌جا که style.css هست).
 *
 * اجرا:
 *     https://ahangban.ir/wp-content/themes/taranehyar/tara-memory-probe.php?key=taranehyar
 *     https://ahangban.ir/wp-content/themes/taranehyar/tara-memory-probe.php?key=taranehyar&target=plugins
 *     https://ahangban.ir/wp-content/themes/taranehyar/tara-memory-probe.php?key=taranehyar&target=db
 *
 * ⚠ پس از تشخیص، فایل را **پاک کنید**. کلید را هم عوض نکنید و در
 *   مخزن عمومی نگه ندارید.
 *
 * @package Taranehyar
 */

/* =====================================================================
 * v3.18.1 — قفل امنیتی این ابزار تشخیصی
 * =====================================================================
 * مشکل: پیش از این تنها محافظ، یک کلید ثابت و **هاردکدشده** بود:
 *
 *     $SECRET = 'taranehyar';
 *
 * این کلید در مخزن عمومی گیت‌هاب است. یعنی هر کسی که نام فایل را
 * حدس بزند (یا از فهرست فایل‌های زیپ ببیند) می‌تواند این ابزار را
 * روی سایت زنده اجرا کند. برای tara-plugin-blame.php این یعنی
 * غیرفعال/فعال‌کردن افزونه‌های سایت از راه یک درخواست GET.
 *
 * سه لایه محافظ حالا لازم است — تا وقتی یک لایه شکست، بقیه بندند:
 *
 *   ۱) کلید دیگر هاردکد نیست. از ثابت `TARA_PROBE_KEY` در
 *      wp-config.php خوانده می‌شود، یا از فایل
 *      `wp-content/tara-probe.key` (بیرون این پوشه).
 *   ۲) فقط کاربر وارد‌شده با مجوز `manage_options` (مدیر سایت).
 *      این تنها لایه‌ای است که با حدس‌زدن شکسته نمی‌شود.
 *   ۳) اگر کلیدی تنظیم نشده باشد، ابزار **کاملا غیرفعال** است.
 *
 * راه استفاده:
 *   در wp-config.php این خط را اضافه کنید (رشته تصادفی بلند):
 *     define( 'TARA_PROBE_KEY', 'یک-رشته-تصادفی-۶۴-کاراکتری' );
 *   سپس:  ?key=همان-رشته
 *   بعد از تشخیص، فایل را حذف کنید.
 *
 * اگر وردپرس بار نشود (مثلا برای اندازه‌گیری خطای پیش از بارگذاری)،
 * فقط بررسی کلید انجام می‌شود و لایه ۲ در دسترس نیست — پس کلید
 * باید واقعا تصادفی باشد، نه یک واژه.
 * ===================================================================== */
function tara_probe_key() {
	/* ۱) ثابت wp-config.php — امن‌ترین جا، بیرون کنترل گیت */
	if ( defined( 'TARA_PROBE_KEY' ) && is_string( TARA_PROBE_KEY ) && '' !== TARA_PROBE_KEY ) {
		return (string) TARA_PROBE_KEY;
	}
	/* ۲) فایل کلید بیرون قالب (wp-content/tara-probe.key) */
	$candidates = array(
		dirname( __FILE__, 2 ) . '/tara-probe.key',   // wp-content/tara-probe.key
		dirname( __FILE__, 3 ) . '/tara-probe.key',   // یک پله بالاتر
	);
	foreach ( $candidates as $f ) {
		if ( is_readable( $f ) ) {
			$k = trim( (string) file_get_contents( $f ) );
			if ( '' !== $k ) {
				return $k;
			}
		}
	}
	return '';
}

function tara_probe_deny() {
	header( 'HTTP/1.1 404 Not Found' );
	echo 'Not found.';
	exit;
}

$SECRET = tara_probe_key();

/* اگر کلیدی تنظیم نشده، ابزار کامل خاموش است — نه با یک پیش‌فرض حدس‌زدنی */
if ( '' === $SECRET ) {
	tara_probe_deny();
}

if ( ! isset( $_GET['key'] ) || ! hash_equals( $SECRET, (string) $_GET['key'] ) ) {
	tara_probe_deny();
}

/* لایه دوم: فقط مدیر وارد‌شده. اگر وردپرس در دسترس است، این شرط
   الزامی است. اگر وردپرس بار نشده (ابزار پیش از بارگذاری)، این
   بررسی ممکن نیست و به کلید تصادفی تکیه می‌کنیم. */
if ( ! defined( 'TARA_PROBE_SKIP_CAP' ) ) {
	$tara_wp_load = dirname( __FILE__ ) . '/wp-load.php';
	if ( is_readable( $tara_wp_load ) && ! function_exists( 'current_user_can' ) ) {
		require_once $tara_wp_load;
	}
	if ( function_exists( 'current_user_can' ) && ! current_user_can( 'manage_options' ) ) {
		tara_probe_deny();
	}
}

@ini_set( 'display_errors', '0' );
@ini_set( 'output_buffering', '0' );
@ini_set( 'zlib.output_compression', '0' );
@ini_set( 'implicit_flush', '1' );
while ( ob_get_level() > 0 ) {
	@ob_end_flush();
}
header( 'Content-Type: text/html; charset=utf-8' );

/* v4.0.0 — whitelist، مثلِ tara-apex-probe.php */
$TARGET = isset( $_GET['target'] ) && is_string( $_GET['target'] )
	? sanitize_key( wp_unslash( $_GET['target'] ) )
	: 'sections';
if ( ! in_array( $TARGET, array( 'sections', 'plugins', 'db' ), true ) ) {
	$TARGET = 'sections';
}

/* ------------------------------------------------------------------ */
/* ابزار                                                               */
/* ------------------------------------------------------------------ */

function mp_num( $bytes ) {
	$bytes = (float) $bytes;
	if ( $bytes >= 1073741824 ) {
		return round( $bytes / 1073741824, 2 ) . ' GB';
	}
	if ( $bytes >= 1048576 ) {
		return round( $bytes / 1048576, 1 ) . ' MB';
	}
	if ( $bytes >= 1024 ) {
		return round( $bytes / 1024, 0 ) . ' KB';
	}
	return $bytes . ' B';
}

function mp_lim_bytes() {
	$raw = (string) ini_get( 'memory_limit' );
	if ( '-1' === $raw || '' === $raw ) {
		return 0;
	}
	$unit = strtolower( substr( $raw, -1 ) );
	$num  = (float) $raw;
	if ( $num <= 0 ) {
		return 0;
	}
	if ( 'g' === $unit ) {
		$num *= 1073741824;
	} elseif ( 'm' === $unit ) {
		$num *= 1048576;
	} elseif ( 'k' === $unit ) {
		$num *= 1024;
	}
	return (int) $num;
}

function mp_head() {
	$lim = mp_lim_bytes();
	$raw = (string) ini_get( 'memory_limit' );
	echo '<!doctype html><html dir="rtl" lang="fa"><meta charset="utf-8">';
	echo '<title>کاوشگر حافظه — ترانه‌یار</title>';
	echo '<style>
		body{font:14px/1.9 Tahoma,sans-serif;background:#0f1117;color:#e6e8ef;margin:0;padding:22px;direction:rtl}
		h1{font-size:19px;margin:0 0 14px;color:#fff;border-bottom:2px solid #185adb;padding-bottom:9px}
		h2{font-size:15px;margin:26px 0 10px;color:#8fb7ff;border-inline-start:4px solid #185adb;padding-inline-start:9px}
		table{border-collapse:collapse;width:100%;margin:9px 0 22px;font-size:12.5px}
		th,td{border:1px solid #2a2f3d;padding:7px 10px;text-align:right;vertical-align:top}
		th{background:#1a1f2b;color:#b8c4dd;font-weight:700}
		tr:nth-child(even) td{background:#141824}
		.ok{color:#4ade80;font-weight:700}
		.warn{color:#fbbf24;font-weight:700}
		.bad{color:#f87171;font-weight:700}
		.mono{font-family:ui-monospace,Consolas,monospace;direction:ltr;text-align:left}
		.bar{height:7px;border-radius:4px;background:#2a2f3d;overflow:hidden;min-width:90px}
		.bar i{display:block;height:100%;background:linear-gradient(90deg,#185adb,#6d28d9)}
		.note{background:#1a1f2b;border:1px solid #2a2f3d;border-radius:9px;padding:12px 15px;margin:14px 0;font-size:12.5px;line-height:2}
		code{background:#242938;padding:1px 5px;border-radius:4px;font-family:ui-monospace,monospace;direction:ltr;display:inline-block}
	</style>';
	echo "<h1>کاوشگر حافظه — ترانه‌یار ۳.۱۷.۱۶</h1>";
	echo '<div class="note">';
	printf(
		'سقف: <b>%s</b> · مصرف در شروع: <b>%s</b> · اوج: <b>%s</b>',
		$raw,
		mp_num( memory_get_usage( true ) ),
		mp_num( memory_get_peak_usage( true ) )
	);
	if ( $lim > 0 ) {
		printf( ' · <b>%s%%</b> از سقف', round( ( memory_get_usage( true ) / $lim ) * 100, 1 ) );
	} else {
		echo ' · <span class="warn">سقف حافظه نامحدود است (-1)</span>';
	}
	echo '<br>زمان: ' . date( 'Y-m-d H:i:s' );
	echo '</div>';
}

function mp_run( $label, $fn ) {
	$before = memory_get_usage( true );
	$t0     = microtime( true );
	$err    = '';
	$out    = 0;

	try {
		$r   = call_user_func( $fn );
		$out = is_string( $r ) ? strlen( $r ) : ( is_array( $r ) ? count( $r ) : (int) $r );
	} catch ( Throwable $e ) {
		$err = $e->getMessage();
	}

	$took   = ( microtime( true ) - $t0 ) * 1000;
	$after  = memory_get_usage( true );
	$delta  = $after - $before;
	$peak   = memory_get_peak_usage( true );

	$lim = mp_lim_bytes();
	$pct = $lim > 0 ? (int) round( ( $delta / $lim ) * 100 ) : 0;

	if ( '' !== $err ) {
		$cls = 'bad';
		$val = '<span class="bad">خطا: ' . htmlspecialchars( $err ) . '</span>';
	} elseif ( $delta > 33554432 ) {
		$cls = 'bad';
		$val = '<b class="bad">' . mp_num( $delta ) . '</b>';
	} elseif ( $delta > 8388608 ) {
		$cls = 'warn';
		$val = '<b class="warn">' . mp_num( $delta ) . '</b>';
	} else {
		$cls = 'ok';
		$val = '<b class="ok">' . mp_num( $delta ) . '</b>';
	}

	echo '<tr>';
	echo '<td>' . htmlspecialchars( $label ) . '</td>';
	echo '<td class="mono">' . number_format( $took, 0 ) . ' ms</td>';
	echo '<td>' . $val . '</td>';
	echo '<td class="mono">' . esc_html( mp_num( $peak ) ) . '</td>';
	echo '<td><div class="bar"><i style="width:' . max( 1, min( 100, $pct * 4 ) ) . '%"></i></div></td>';
	echo '<td class="mono">' . esc_html( (string) $out ) . '</td>';
	echo '</tr>';
}

function mp_table_open() {
	echo '<table><tr><th>بخش</th><th>زمان</th><th>حافظه افزوده</th><th>اوج پس از آن</th><th>٪ سقف</th><th>خروجی</th></tr>';
}
function mp_table_close() {
	echo '</table>';
}

mp_head();

/* ------------------------------------------------------------------ */
/* بارگذاری وردپرس                                                     */
/* ------------------------------------------------------------------ */

$wp_load = dirname( dirname( dirname( dirname( __FILE__ ) ) ) ) . '/wp-load.php';
if ( ! is_readable( $wp_load ) ) {
	echo '<div class="note bad">wp-load.php پیدا نشد: ' . esc_html( $wp_load ) . '</div>';
	exit;
}
require_once $wp_load;

/* ------------------------------------------------------------------ */
/* target=sections — بخش‌های خانه                                       */
/* ------------------------------------------------------------------ */

if ( 'sections' === $TARGET ) {
	echo '<h2>۱) بخش‌های صفحه اصلی — هر کدام جدا</h2>';
	echo '<div class="note">اگر یکی از این‌ها حافظه زیادی می‌برد، همان مقصر است. عدد «حافظه افزوده» تفاضل پیش و پس از فراخوانی است، پس کش وردپرس هم حساب می‌شود.</div>';

	$fns = array(
		'tara_home_releases_section' => 'انتشارها',
		'tara_home_video_section'    => 'موزیک‌ویدیو',
		'tara_home_album_section'    => 'آلبوم‌ها',
		'tara_home_mood_section'     => 'حال‌وهوا',
		'tara_home_news_section'     => 'اخبار',
	);

	mp_table_open();
	foreach ( $fns as $fn => $label ) {
		if ( ! function_exists( $fn ) ) {
			echo '<tr><td>' . $label . '</td><td colspan="5" class="warn">تابع نیست: ' . esc_html( $fn ) . '</td></tr>';
			continue;
		}
		mp_run( $label, $fn );
	}
	mp_table_close();

	echo '<h2>۲) هسته APEX</h2>';
	mp_table_open();
	mp_run( 'tara_latest_releases_ids(8)', function () {
		return count( (array) tara_latest_releases_ids( 8 ) );
	} );
	mp_run( 'tara_news_posts(4)', function () {
		$n = tara_news_posts( 4 );
		return isset( $n['items'] ) ? count( $n['items'] ) : 0;
	} );
	mp_table_close();

	echo '<h2>۳) پلیر، رادیو و تاکسونومی</h2>';
	mp_table_open();
	mp_run( 'tara_radio_tracks(limit=20)', function () {
		return count( (array) tara_radio_tracks( array( 'limit' => 20 ) ) );
	} );
	mp_run( 'get_terms tara_mood ×12', function () {
		return count( (array) get_terms( array( 'taxonomy' => 'tara_mood', 'number' => 12, 'hide_empty' => true ) ) );
	} );
	if ( function_exists( 'tara_artist_tax' ) ) {
		mp_run( 'wp_count_terms artist', function () {
			return wp_count_terms( array( 'taxonomy' => tara_artist_tax(), 'hide_empty' => false ) );
		} );
	}
	mp_table_close();
}

/* ------------------------------------------------------------------ */
/* target=plugins — چه کسی حافظه می‌خورد؟                              */
/* ------------------------------------------------------------------ */

if ( 'plugins' === $TARGET ) {
	echo '<h2>افزونه‌ها و مصرف حافظه</h2>';
	echo '<div class="note">';
	echo 'این جدول فقط نشان می‌دهد کدام افزونه فعال است و اندازه کدش چقدر است. ';
	echo 'مصرف واقعی را باید با <code>target=sections</code> دید. ';
	echo 'برای دیدن اینکه کدام افزونه هنگام درخواست، حافظه می‌خورد، در ';
	echo '<code>wp-config.php</code> قبل از بارگذاری وردپرس این را بگذارید: ';
	echo '<code>define(\'WP_MEMORY_LIMIT\',\'256M\');</code> — ولی توجه: این کار OOM را پنهان می‌کند، نه حل.';
	echo '</div>';

	$plugins = get_option( 'active_plugins', array() );
	echo '<table><tr><th>افزونه</th><th>اندازه پوشه</th><th>محل OOM در لاگ</th></tr>';

	foreach ( (array) $plugins as $p ) {
		$dir  = WP_PLUGIN_DIR . '/' . dirname( $p );
		$size = 0;
		if ( is_dir( $dir ) ) {
			try {
				$it = new RecursiveIteratorIterator( new RecursiveDirectoryIterator( $dir, FilesystemIterator::SKIP_DOTS ) );
				foreach ( $it as $f ) {
					if ( $f->isFile() ) {
						$size += $f->getSize();
					}
				}
			} catch ( Exception $e ) {
				$size = 0;
			}
		}
		$note = '';
		if ( false !== stripos( $p, 'apex' ) ) {
			$note = '<b class="bad">در لاگ: class-artist.php (Deprecated ×12)</b>';
		}
		if ( false !== stripos( $p, 'RTL-CareUnit' ) || false !== stripos( $p, 'careunit' ) ) {
			$note = '<b class="warn">در لاگ: Undefined array key "REMOTE_ADDR"</b>';
		}
		echo '<tr><td class="mono">' . esc_html( $p ) . '</td><td class="mono">' . esc_html( mp_num( $size ) ) . '</td><td>' . $note . '</td></tr>'; // phpcs:ignore
	}
	echo '</table>';
}

/* ------------------------------------------------------------------ */
/* target=db — کوئری‌های سنگین                                         */
/* ------------------------------------------------------------------ */

if ( 'db' === $TARGET ) {
	global $wpdb;

	echo '<h2>۱) بزرگ‌ترین جدول‌ها</h2>';
	$rows = $wpdb->get_results( 'SHOW TABLE STATUS' ); // phpcs:ignore
	echo '<table><tr><th>جدول</th><th>ردیف (تخمین)</th><th>حجم داده</th><th>حجم ایندکس</th><th>موتور</th></tr>';
	foreach ( (array) $rows as $r ) {
		if ( false === stripos( (string) $r->Name, $wpdb->prefix ) ) {
			continue;
		}
		$cls = ( $r->Rows > 3000000 ) ? 'bad' : ( ( $r->Rows > 500000 ) ? 'warn' : '' );
		echo '<tr>';
		echo '<td class="mono">' . esc_html( $r->Name ) . '</td>';
		echo '<td class="mono ' . esc_attr( $cls ) . '">' . number_format( (int) $r->Rows ) . '</td>';
		echo '<td class="mono">' . esc_html( mp_num( (int) $r->Data_length ) ) . '</td>';
		echo '<td class="mono">' . esc_html( mp_num( (int) $r->Index_length ) ) . '</td>';
		echo '<td class="mono">' . esc_html( (string) $r->Engine ) . '</td>';
		echo '</tr>';
	}
	echo '</table>';

	echo '<h2>۲) ایندکس‌های postmeta</h2>';
	$idx = $wpdb->get_results( "SHOW INDEX FROM {$wpdb->postmeta}" ); // phpcs:ignore
	$grouped = array();
	foreach ( (array) $idx as $r ) {
		$grouped[ $r->Key_name ][] = $r->Column_name;
	}
	echo '<table><tr><th>نام ایندکس</th><th>ستون‌ها</th><th>وضعیت</th></tr>';
	foreach ( $grouped as $name => $cols ) {
		$ok = ( 'meta_key' === $name || 'post_id' === $name || ( in_array( 'meta_key', $cols, true ) && in_array( 'post_id', $cols, true ) ) );
		echo '<tr><td class="mono">' . esc_html( $name ) . '</td>';
		echo '<td class="mono">' . esc_html( implode( ', ', $cols ) ) . '</td>';
		echo '<td>' . ( $ok ? '<span class="ok">کافی برای meta_query</span>' : '<span class="warn">کمکی</span>' ) . '</td></tr>';
	}
	echo '</table>';

	echo '<h2>۳) EXPLAIN کوئری‌های حساس</h2>';
	$q = "SELECT post_id FROM {$wpdb->postmeta} WHERE meta_key = 'views' ORDER BY meta_value_num DESC";
	echo '<div class="note mono">' . esc_html( $q ) . '</div>';
	$ex = $wpdb->get_results( 'EXPLAIN ' . $q ); // phpcs:ignore
	echo '<table><tr><th>table</th><th>type</th><th>key</th><th>rows</th><th>Extra</th></tr>';
	foreach ( (array) $ex as $r ) {
		$type = isset( $r->type ) ? (string) $r->type : '';
		$cls  = in_array( $type, array( 'ALL', 'index' ), true ) ? 'bad' : 'ok';
		echo '<tr><td class="mono">' . esc_html( (string) $r->table ) . '</td>';
		echo '<td class="mono ' . esc_attr( $cls ) . '">' . esc_html( $type ) . '</td>';
		echo '<td class="mono">' . esc_html( (string) ( isset( $r->key ) ? $r->key : '' ) ) . '</td>';
		echo '<td class="mono">' . esc_html( (string) ( isset( $r->rows ) ? $r->rows : '' ) ) . '</td>';
		echo '<td class="mono">' . esc_html( (string) ( isset( $r->Extra ) ? $r->Extra : '' ) ) . '</td></tr>';
	}
	echo '</table>';
}

/* ------------------------------------------------------------------ */
/* جمع‌بندی                                                            */
/* ------------------------------------------------------------------ */

$lim  = mp_lim_bytes();
$used = memory_get_usage( true );
$peak = memory_get_peak_usage( true );

echo '<h2>جمع‌بندی</h2>';
echo '<div class="note">';
echo 'اوج مصرف در این اجرا: <b class="mono">' . esc_html( mp_num( $peak ) ) . '</b>';
if ( $lim > 0 ) {
	printf( ' از <b class="mono">%s</b> (%%%s)', esc_html( mp_num( $lim ) ), esc_html( (string) round( ( $peak / $lim ) * 100, 1 ) ) );
	if ( $peak > $lim * 0.8 ) {
		echo ' — <b class="bad">نزدیک سقف</b>';
	}
}
echo '<br>حداکثر زمان اجرا: <code>' . esc_html( (string) ini_get( 'max_execution_time' ) ) . '</code>';
echo ' · نسخه PHP: <code>' . esc_html( PHP_VERSION ) . '</code>';
echo ' · WP: <code>' . esc_html( get_bloginfo( 'version' ) ) . '</code>';
echo '</div>';

echo '<div class="note warn">⚠ این فایل را پس از تشخیص <b>پاک کنید</b>. کلید ثابتی دارد و هر کسی با آن می‌تواند وضعیت سرور را ببیند.</div>';

if ( function_exists( 'tara_memory_report' ) ) {
	$rep = tara_memory_report();
	echo '<h2>گزارش نگهبان</h2><table><tr><th>کلید</th><th>مقدار</th></tr>';
	foreach ( $rep as $k => $v ) {
		echo '<tr><td class="mono">' . esc_html( $k ) . '</td><td class="mono">' . esc_html( (string) $v ) . '</td></tr>';
	}
	echo '</table>';
}

echo '<p style="opacity:.5;font-size:11px;margin-top:30px">tara-memory-probe.php — ترانه‌یار ۳.۱۷.۱۶</p>';
