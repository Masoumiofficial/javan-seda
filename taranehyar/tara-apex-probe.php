<?php
/**
 * ترانه‌یار — کاوشگر ریز دو بخش کند (v3.17.9)
 *
 * داده واقعی از سایت ahangban.ir:
 *
 *   apex         79,516.5ms   32 کوئری   ⚠⚠⚠
 *   vip_slider   23,511.1ms   55 کوئری   ⚠⚠⚠
 *   hty             520.0ms  248 کوئری   ⚠⚠
 *   mostviews       186.6ms  126 کوئری   ⚠
 *
 * نکته مهم: mostviews با ۱۲۶ کوئری در ۱۸۶ms تمام شد، ولی apex با
 * ۳۲ کوئری ۷۹ ثانیه گرفت. یعنی کندی از **تعداد کوئری** نیست؛ از
 * چیزی است که در PHP رخ می‌دهد.
 *
 * این فایل آن دو بخش را به کوچک‌ترین واحدها می‌شکند.
 *
 *   ?key=taranehyar&target=apex     (پیش‌فرض)
 *   ?key=taranehyar&target=vip
 *   ?key=taranehyar&target=hty
 *   ?key=taranehyar&target=db     ← ایندکس‌ها و EXPLAIN (اثبات قطعی)
 *
 * با **مرورگر** باز کنید. فایل را پس از تشخیص پاک کنید.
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

@ini_set( 'output_buffering', '0' );
@ini_set( 'zlib.output_compression', '0' );
@ini_set( 'implicit_flush', '1' );
@ini_set( 'max_execution_time', '600' );
@ini_set( 'memory_limit', '512M' );
@set_time_limit( 600 );
while ( ob_get_level() > 0 ) {
	@ob_end_flush();
}
ob_implicit_flush( true );

header( 'Content-Type: text/plain; charset=utf-8' );
header( 'X-Robots-Tag: noindex, nofollow' );
header( 'Cache-Control: no-store' );
header( 'X-Accel-Buffering: no' );

$T0     = microtime( true );
$LAST   = '(شروع)';
/* v4.0.0 — whitelist به‌جای (string) خام. مقدار در خروجیِ text/plain
   چاپ می‌شود و با === مقایسه می‌شد، پس XSS نبود — ولی whitelist
   هم ساده‌تر است و هم هر مقدارِ ناشناخته را زودتر رد می‌کند. */
$TARGET = isset( $_GET['target'] ) && is_string( $_GET['target'] )
	? sanitize_key( wp_unslash( $_GET['target'] ) )
	: 'apex';
if ( ! in_array( $TARGET, array( 'apex', 'vip', 'db', 'hty' ), true ) ) {
	$TARGET = 'apex';
}

function say( $m ) {
	global $T0, $LAST;
	$LAST = $m;
	echo '[' . str_pad( round( ( microtime( true ) - $T0 ) * 1000, 1 ), 10, ' ', STR_PAD_LEFT ) . 'ms] ' . $m . "\n";
	@flush();
}
function el( $t ) {
	return round( ( microtime( true ) - $t ) * 1000, 1 );
}

register_shutdown_function( function () {
	global $T0, $LAST;
	$e = error_get_last();
	echo "\n==================================================\n";
	echo 'آخرین مرحله: ' . $LAST . "\n";
	echo 'زمان کل: ' . round( ( microtime( true ) - $T0 ) * 1000, 1 ) . "ms\n";
	echo 'حافظه اوج: ' . round( memory_get_peak_usage( true ) / 1048576, 1 ) . "MB\n";
	if ( $e ) {
		echo 'خطای PHP: ' . $e['message'] . "\n";
		echo '  در ' . basename( (string) $e['file'] ) . ':' . $e['line'] . "\n";
	}
	echo "==================================================\n";
} );

say( '=== کاوشگر ریز / target=' . $TARGET . ' ===' );
say( 'PHP ' . PHP_VERSION );

$root = dirname( __FILE__ );
define( 'WP_USE_THEMES', true );
$t = microtime( true );
require_once $root . '/wp-load.php';
say( 'بوت: ' . el( $t ) . 'ms | افزونه: ' . count( (array) get_option( 'active_plugins', array() ) ) );

global $wpdb;
say( 'پرسش تا اینجا: ' . (int) $wpdb->num_queries );
say( '' );

/* routing خانه */
$_SERVER['REQUEST_URI']    = '/';
$_SERVER['SCRIPT_NAME']    = '/index.php';
$_SERVER['PHP_SELF']       = '/index.php';
$_SERVER['QUERY_STRING']   = '';
$_SERVER['REQUEST_METHOD'] = 'GET';
$_GET                      = array();

global $wp;
$wp = new WP();
$wp->init();
$wp->parse_request();
$wp->send_headers();
$wp->query_posts();
$wp->handle_404();
$wp->register_globals();
say( 'routing: is_home=' . ( is_home() ? '1' : '0' ) . ' نتایج=' . (int) $GLOBALS['wp_query']->found_posts );
say( '' );

/**
 * یک واحد را اجرا و زمان‌گیری کن.
 */
function probe( $label, callable $fn ) {
	global $wpdb;
	$t   = microtime( true );
	$q0  = (int) $wpdb->num_queries;
	$lvl = ob_get_level();
	say( '▶ ' . $label );
	ob_start();
	try {
		$r = $fn();
	} catch ( Throwable $e ) {
		while ( ob_get_level() > $lvl ) {
			ob_end_clean();
		}
		say( '  ✗ خطا: ' . $e->getMessage() );
		return null;
	}
	$out = ob_get_clean();
	$ms  = el( $t );
	$q   = (int) $wpdb->num_queries - $q0;
	$flag = '';
	if ( $ms > 5000 ) {
		$flag = '  ⚠⚠⚠ خیلی کند';
	} elseif ( $ms > 500 ) {
		$flag = '  ⚠⚠';
	} elseif ( $ms > 100 ) {
		$flag = '  ⚠';
	}
	say( '  ✔ ' . $ms . 'ms | ' . strlen( $out ) . ' بایت | ' . $q . ' کوئری' . $flag . ( null !== $r ? ' | بازگشت: ' . substr( var_export( $r, true ), 0, 60 ) : '' ) );
	return $r;
}

/* ==================================================================
 * target=apex
 * ================================================================== */
if ( 'apex' === $TARGET ) {
	say( '--- apex: پنج زیربخش ---' );
	say( '' );

	/* ۰) تنظیمات روشن/خاموش */
	say( '--- تنظیمات روشن/خاموش ---' );
	if ( function_exists( 'tara_home_section_on' ) ) {
		foreach ( array( 'home_sec_releases', 'home_sec_video', 'home_sec_album', 'home_sec_mood', 'home_sec_news' ) as $k ) {
			$t = microtime( true );
			$on = tara_home_section_on( $k );
			say( '  ' . str_pad( $k, 20 ) . ( $on ? 'روشن' : 'خاموش' ) . ' (' . el( $t ) . 'ms)' );
		}
	} else {
		say( '  تابع tara_home_section_on نیست.' );
	}
	say( '' );

	/* ۱) انتشارها */
	say( '--- ۱) tara_latest_releases_ids ---' );
	if ( function_exists( 'tara_release_meta_keys' ) ) {
		$keys = tara_release_meta_keys();
		say( '  کلیدهای تاریخ: ' . implode( ', ', (array) $keys ) . ' (' . count( (array) $keys ) . ' کلید)' );
		/* هر کلید جدا: اینجا احتمالا فاجعه است */
		foreach ( (array) $keys as $key ) {
			probe(
				'get_posts meta_key=' . $key,
				function () use ( $key ) {
					return get_posts(
						array(
							'post_type'           => 'post',
							'post_status'         => 'publish',
							'posts_per_page'      => 8,
							'fields'              => 'ids',
							'no_found_rows'       => true,
							'ignore_sticky_posts' => true,
							'meta_key'            => $key, // phpcs:ignore WordPress.DB.SlowDBQuery
							'orderby'             => 'meta_value',
							'order'               => 'DESC',
						)
					);
				}
			);
		}
		/* و کل تابع */
		probe( 'tara_latest_releases_ids(8)', function () { return count( (array) tara_latest_releases_ids( 8 ) ); } );
		probe( 'tara_latest_releases_ids(8) — بار دوم (کش؟)', function () { return count( (array) tara_latest_releases_ids( 8 ) ); } );
	}
	say( '' );

	/* ۲) موزیک‌ویدیو */
	say( '--- ۲) tara_home_video_section ---' );
	probe( 'tara_home_query (video720/video1080)', function () {
		return count( (array) tara_home_query( array(
			'posts_per_page' => 8,
			'meta_query'     => array( // phpcs:ignore WordPress.DB.SlowDBQuery
				'relation' => 'OR',
				array( 'key' => 'video720', 'compare' => 'EXISTS' ),
				array( 'key' => 'video1080', 'compare' => 'EXISTS' ),
			),
		) ) );
	} );
	probe( 'همان بار دوم (کش؟)', function () {
		return count( (array) tara_home_query( array(
			'posts_per_page' => 8,
			'meta_query'     => array( // phpcs:ignore WordPress.DB.SlowDBQuery
				'relation' => 'OR',
				array( 'key' => 'video720', 'compare' => 'EXISTS' ),
				array( 'key' => 'video1080', 'compare' => 'EXISTS' ),
			),
		) ) );
	} );
	probe( 'tara_home_video_section()', function () { return strlen( (string) tara_home_video_section() ); } );
	say( '' );

	/* ۳) آلبوم */
	say( '--- ۳) tara_home_album_section ---' );
	probe( 'tara_home_query (musics_type IN)', function () {
		return count( (array) tara_home_query( array(
			'posts_per_page' => 8,
			'meta_query'     => array( // phpcs:ignore WordPress.DB.SlowDBQuery
				array( 'key' => 'musics_type', 'value' => array( 'آلبوم', 'album', 'Album' ), 'compare' => 'IN' ),
			),
		) ) );
	} );
	probe( 'tara_home_album_section()', function () { return strlen( (string) tara_home_album_section() ); } );
	say( '' );

	/* ۴) حال‌وهوا */
	say( '--- ۴) tara_home_mood_section ---' );
	probe( 'get_terms tara_mood', function () {
		$t = get_terms( array( 'taxonomy' => 'tara_mood', 'hide_empty' => true, 'number' => 12, 'orderby' => 'count', 'order' => 'DESC' ) );
		return is_wp_error( $t ) ? 'WP_Error' : count( $t );
	} );
	probe( 'tara_home_mood_section()', function () { return strlen( (string) tara_home_mood_section() ); } );
	say( '' );

	/* ۵) اخبار */
	say( '--- ۵) tara_home_news_section ---' );
	probe( 'tara_home_news_section()', function () { return strlen( (string) tara_home_news_section() ); } );
	say( '' );

	/* ۶) کارت‌ها — آیا tara_post_card کند است؟ */
	say( '--- ۶) tara_post_card × ۲۰ ---' );
	$ids = get_posts( array( 'post_type' => 'post', 'posts_per_page' => 20, 'fields' => 'ids', 'no_found_rows' => true ) );
	say( '  ' . count( $ids ) . ' شناسه' );
	$GLOBALS['tara_card_play'] = true;
	probe( 'tara_post_card × ۲۰', function () use ( $ids ) {
		$n = 0;
		foreach ( $ids as $id ) {
			$n += strlen( (string) tara_post_card( $id ) );
		}
		return $n;
	} );
	$GLOBALS['tara_card_play'] = false;
	say( '' );

	/* ۷) و کل apex */
	probe( 'tara_home_apex_sections() — کل', function () { return strlen( (string) tara_home_apex_sections() ); } );
}

/* ==================================================================
 * target=vip
 * ================================================================== */
if ( 'vip' === $TARGET ) {
	/* ---- آیا fallback ۳.۱۶.۰ فعال است؟ این پاسخ «چرا ۳.۱۵.۰ سالم بود» است ---- */
	say( '--- vip: چرا ۳.۱۵.۰ سالم بود؟ ---' );
	$vn = function_exists( 'ot_get_option' ) ? ot_get_option( 'vip_num' ) : '(ot نیست)';
	say( '  vip_num = ' . var_export( $vn, true ) . ' → موثر: ' . ( ! empty( $vn ) ? (int) $vn : 5 ) );
	$t = microtime( true );
	$vq = new WP_Query(
		array(
			'post_type'      => 'post',
			'post_status'    => 'publish',
			'posts_per_page' => 5,
			'meta_query'     => array( // phpcs:ignore WordPress.DB.SlowDBQuery
				array( 'key' => 'vip_song', 'value' => '1', 'compare' => 'LIKE' ),
			),
		)
	);
	say( '  کوئری vip_song: ' . $vq->post_count . ' نتیجه در ' . el( $t ) . 'ms' );
	if ( $vq->have_posts() ) {
		say( '  ✓ vip_song پر است → در ۳.۱۵.۰ هم همین ۵ اسلاید رندر می‌شد.' );
		say( '     پس کندی vip از fallback نیست؛ از خود حلقه است.' );
	} else {
		say( '  ✗ vip_song خالی است → fallback فعال می‌شود.' );
		say( '     در ۳.۱۵.۰: هیچ اسلایدی چاپ نمی‌شد (صفر کار).' );
		say( '     از ۳.۱۶.۰: ۵ اسلاید کامل رندر می‌شود ← این تفاوت اصلی است.' );
		$t = microtime( true );
		$fq = new WP_Query( array( 'post_type' => 'post', 'post_status' => 'publish', 'posts_per_page' => 5, 'ignore_sticky_posts' => true ) );
		say( '     کوئری fallback: ' . $fq->post_count . ' نتیجه در ' . el( $t ) . 'ms' );
		/* هزینه هر اسلاید: همان چیزی که حلقه انجام می‌دهد */
		if ( $fq->have_posts() ) {
			$t   = microtime( true );
			$got = 0;
			foreach ( $fq->posts as $fp ) {
				get_post_meta( $fp->ID, 'video1080', true );
				get_post_meta( $fp->ID, 'video720', true );
				get_post_meta( $fp->ID, 'video480', true );
				if ( function_exists( 'tara_post_has_video' ) ) {
					tara_post_has_video( $fp->ID );
				}
				$thumb = (int) get_post_thumbnail_id( $fp->ID );
				if ( $thumb ) {
					wp_get_attachment_image_url( $thumb, 'full' );
					wp_get_attachment_image_srcset( $thumb, 'full' );
				}
				++$got;
			}
			say( '     هزینه متا/تصویر ' . $got . ' اسلاید: ' . el( $t ) . 'ms' );
		}
	}
	say( '' );
	say( '--- vip_slider: گام‌به‌گام ---' );
	say( '' );

	probe( 'ot_get_option fixbvip', function () { return var_export( function_exists( 'ot_get_option' ) ? ot_get_option( 'fixbvip' ) : 'no ot', true ); } );
	probe( 'ot_get_option hty', function () {
		$a = function_exists( 'ot_get_option' ) ? ot_get_option( 'hty', array() ) : array();
		return is_array( $a ) ? 'آرایه با ' . count( $a ) . ' عضو' : gettype( $a );
	} );
	probe( 'پرونده قالب: inc/vip_slider', function () {
		get_template_part( 'inc/vip_slider' );
		return '';
	} );
	say( '' );
	say( 'اگر همین یک مورد کند بود، داخل خود فایل است.' );
	say( 'بزرگ‌ترین مظنون: wp_get_attachment_image_srcset روی تصاویری که' );
	say( 'فایلشان نیست — WordPress برای هر سایز دنبال پرونده می‌گردد.' );
}


/* ==================================================================
 * target=db — چرا روی این سرور کند است؟ (اثبات با EXPLAIN)
 * ================================================================== */
if ( 'db' === $TARGET ) {
	say( '--- db: جدول‌ها، ایندکس‌ها، EXPLAIN ---' );
	say( 'درایور: ' . $wpdb->db_server_info() );
	say( '' );

	$tables = array(
		$wpdb->posts      => 'نوشته‌ها',
		$wpdb->postmeta   => 'متا',
		$wpdb->options    => 'تنظیمات',
		$wpdb->term_relationships => 'ارتباط دسته',
	);
	say( '--- اندازه جدول‌ها ---' );
	foreach ( $tables as $tbl => $lbl ) {
		$t   = microtime( true );
		$n   = (int) $wpdb->get_var( "SELECT COUNT(*) FROM `$tbl`" ); // phpcs:ignore
		$ms  = el( $t );
		$flag = $n > 300000 ? '  ⚠ بزرگ' : '';
		say( '  ' . str_pad( $lbl, 16 ) . str_pad( number_format( $n ), 12, ' ', STR_PAD_LEFT ) . ' ردیف  (' . $ms . 'ms)' . $flag );
	}
	say( '' );

	say( '--- ایندکس‌های postmeta (این تعیین‌کننده است) ---' );
	$prev_suppress = $wpdb->suppress_errors( true );
	$idx           = $wpdb->get_results( "SHOW INDEX FROM `{$wpdb->postmeta}`" ); // phpcs:ignore
	$wpdb->suppress_errors( $prev_suppress );
	if ( $idx ) {
		$by = array();
		foreach ( $idx as $r ) {
			$by[ $r->Key_name ][] = $r->Column_name . '(' . $r->Seq_in_index . ')';
		}
		foreach ( $by as $name => $cols ) {
			$have = ( 'meta_key' === $cols[0] || 0 === strpos( $cols[0], 'meta_key' ) );
			say( '  ' . str_pad( $name, 34 ) . implode( ', ', $cols ) . ( $have ? '  ✓ با meta_key' : '' ) );
		}
		/* ایندکسی که ستون اولش meta_key است (نامش ممکن است meta_key یا meta_key_2 باشد) */
		$mk = array();
		foreach ( $by as $name => $cols ) {
			if ( 'meta_key' === substr( (string) $cols[0], 0, 8 ) ) {
				$mk = $cols;
				break;
			}
		}
		if ( ! $mk ) {
			say( '  ⚠⚠⚠ هیچ ایندکسی با ستون اول meta_key نیست! هر meta_query = اسکن کامل جدول.' );
			say( '     ↑ این به‌تنهایی می‌تواند ۷۹ ثانیه را توضیح دهد.' );
		} elseif ( count( $mk ) >= 2 && false !== strpos( (string) $mk[1], 'post_id' ) ) {
			say( '  ✓ meta_key+post_id هست — کوئری‌های تک‌کلیدی باید از ایندکس بروند.' );
			say( '     اگر باز هم کند است، گلوگاه JOIN/GROUP BY روی دو meta_query است، نه اسکن.' );
		} else {
			say( '  ⚠ ایندکس meta_key هست ولی post_id همراهش نیست — نیمه‌کارآمد.' );
		}
	} else {
		say( '  ✗ SHOW INDEX خالی برگشت.' );
	}
	say( '' );

	/* --- EXPLAIN کوئری‌های واقعی دو بخش کند --- */
	$cases = array();
	if ( function_exists( 'tara_release_meta_keys' ) ) {
		$keys = (array) tara_release_meta_keys();
		if ( $keys ) {
			$k0 = reset( $keys );
			$cases['releases: meta_key+orderby=meta_value (کلید ' . $k0 . ')'] = array(
				'post_type'      => 'post',
				'post_status'    => 'publish',
				'posts_per_page' => 8,
				'fields'         => 'ids',
				'no_found_rows'  => true,
				'meta_key'       => $k0,
				'orderby'        => 'meta_value',
				'order'          => 'DESC',
			);
		}
	}
	$cases['video: OR + EXISTS روی ۲ کلید'] = array(
		'post_type'      => 'post',
		'post_status'    => 'publish',
		'posts_per_page' => 8,
		'fields'         => 'ids',
		'no_found_rows'  => true,
		'meta_query'     => array(
			'relation' => 'OR',
			array( 'key' => 'video720', 'compare' => 'EXISTS' ),
			array( 'key' => 'video1080', 'compare' => 'EXISTS' ),
		),
	);
	$cases['vip: meta_value LIKE \'%1%\''] = array(
		'post_type'      => 'post',
		'post_status'    => 'publish',
		'posts_per_page' => 5,
		'meta_query'     => array(
			array( 'key' => 'vip_song', 'value' => '1', 'compare' => 'LIKE' ),
		),
	);
	$cases['album: musics_type IN'] = array(
		'post_type'      => 'post',
		'post_status'    => 'publish',
		'posts_per_page' => 8,
		'fields'         => 'ids',
		'no_found_rows'  => true,
		'meta_query'     => array(
			array( 'key' => 'musics_type', 'value' => array( 'آلبوم', 'album', 'Album' ), 'compare' => 'IN' ),
		),
	);

	foreach ( $cases as $label => $args ) {
		say( '' );
		say( '--- EXPLAIN: ' . $label . ' ---' );
		$t = microtime( true );
		$q = new WP_Query( $args );
		$ms = el( $t );
		say( '  اجرا: ' . $ms . 'ms | نتایج: ' . ( $q->post_count ? (int) $q->post_count : (int) $q->found_posts ) . ' | آرگومان post__in: ' . count( (array) $q->posts ) );
		/* SQL خام — حتی اگر EXPLAIN در دسترس نباشد، این تنها شاهد واقعی است */
		say( '  SQL: ' . mb_substr( preg_replace( '/\s+/', ' ', (string) $q->request ), 0, 400, 'UTF-8' ) );

		$prev_suppress = $wpdb->suppress_errors( true );
		$rows          = $wpdb->get_results( 'EXPLAIN ' . $q->request ); // phpcs:ignore
		$exp_err       = $wpdb->last_error;
		$wpdb->suppress_errors( $prev_suppress );
		if ( $rows ) {
			foreach ( $rows as $r ) {
				$r = (array) $r;
				foreach ( array( 'table', 'type', 'possible_keys', 'key', 'key_len', 'ref', 'rows', 'filtered', 'Extra' ) as $c ) {
					if ( isset( $r[ $c ] ) && '' !== (string) $r[ $c ] ) {
						say( '    ' . str_pad( $c, 14 ) . ' = ' . $r[ $c ] );
					}
				}
				say( '    ' . str_repeat( '-', 30 ) );
			}
		} else {
			/* پیام خطای wpdb می‌تواند HTML کامل باشد — پاکش کن تا گزارش خراب نشود */
			$exp_txt = trim( preg_replace( '/\s+/', ' ', html_entity_decode( wp_strip_all_tags( (string) $exp_err ), ENT_QUOTES | ENT_HTML5, 'UTF-8' ) ) );
			say( '  ✗ EXPLAIN خالی' . ( '' !== $exp_txt ? ' — ' . mb_substr( $exp_txt, 0, 140, 'UTF-8' ) : ' (سرور EXPLAIN نمی‌دهد)' ) );
		}
	}

	say( '' );
	say( '--- پیشنهاد: آیا SHOW INDEX با داده خودتان مطابق است؟ اگر meta_key تنها نبود، همین کافی است. ---' );
}

/* ==================================================================
 * target=hty
 * ================================================================== */
if ( 'hty' === $TARGET ) {
	say( '--- hty: دسته‌های تنظیمات (۲۴۸ کوئری!) ---' );
	say( '' );
	$artista = function_exists( 'ot_get_option' ) ? ot_get_option( 'hty', array() ) : array();
	if ( ! is_array( $artista ) || ! $artista ) {
		say( 'hty خالی است.' );
	} else {
		say( count( $artista ) . ' دسته در تنظیمات' );
		$i = 0;
		foreach ( $artista as $artise ) {
			$i++;
			$cat = isset( $artise['hty-cat'] ) ? $artise['hty-cat'] : '';
			$num = isset( $artise['hty-t'] ) ? $artise['hty-t'] : '';
			probe(
				'دسته ' . $i . ' (cat=' . $cat . ' num=' . $num . ')',
				function () use ( $cat, $num ) {
					$q = new WP_Query( array(
						'post_type'           => 'post',
						'post_status'         => 'publish',
						'cat'                 => $cat,
						'orderby'             => 'date',
						'posts_per_page'      => $num,
						'no_found_rows'       => true,
						'ignore_sticky_posts' => true,
						'update_post_term_cache' => false,
					) );
					$n = 0;
					while ( $q->have_posts() ) {
						$q->the_post();
						$n += strlen( (string) tara_post_card( get_the_ID() ) );
					}
					wp_reset_postdata();
					return $q->post_count . ' نوشته، ' . $n . ' بایت';
				}
			);
		}
	}
}

say( '' );
say( '=== پایان / target=' . $TARGET . ' ===' );
say( 'کل: ' . el( $T0 ) . 'ms | کوئری: ' . (int) $wpdb->num_queries );
