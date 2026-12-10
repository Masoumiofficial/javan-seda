<?php
/**
 * bench-search.php — بنچمارکِ موتورِ جست‌وجو روی سایتِ واقعی
 * ==========================================================================
 * ⚠ این فایل را از راهِ مرورگر اجرا نکنید. باید با WP-CLI اجرا شود:
 *
 *     wp eval-file tools/bench-search.php
 *
 * یا اگر WP-CLI ندارید، در یک فایلِ mu-plugin موقت قرارش دهید و از
 * خطِ فرمان با `wp` اجرا کنید. **هرگز** در پوشهٔ عمومی وب نگذارید.
 *
 * چرا اصلاً هست: در محیطِ توسعهٔ این مخزن MySQL نیست. من نمی‌توانم
 * ادعا کنم «جست‌وجو ۴۰ms است» بدونِ اندازه‌گیری روی دادهٔ واقعی.
 * این اسکریپت همان اندازه‌گیری را روی سرورِ خودتان انجام می‌دهد و
 * عدد می‌دهد — نه تخمین.
 *
 * چه چیزی می‌سنجد:
 *   ۱) اندازهٔ جدول
 *   ۲) زمانِ جست‌وجوی عنوان، هنرمند، ترانه، ترکیبی (سرد و گرم)
 *   ۳) تعدادِ ردیفِ بررسی‌شده (rows examined) با EXPLAIN
 *   ۴) زمانِ ایندکس‌کردنِ یک نوشته (برای تخمینِ ساختِ اولیه)
 *
 * @package Taranehyar
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit( "این فایل باید با WP-CLI اجرا شود.\n" );
}

if ( ! function_exists( 'tara_search_query' ) ) {
	exit( "موتورِ جست‌وجو بارگذاری نشده. اول مطمئن شوید نسخهٔ ۴.۲.۰ فعال است.\n" );
}

global $wpdb;

$table = tara_search_table();

echo "══════════════════════════════════════════════════════════════════\n";
echo " بنچمارکِ جست‌وجوی آهنگ بان\n";
echo "══════════════════════════════════════════════════════════════════\n\n";

/* ── ۱) اندازه ────────────────────────────────────────────────────── */
$exists = $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $table ) );
if ( $exists !== $table ) {
	echo "✗ جدولِ ایندکس وجود ندارد.\n";
	echo "  یک‌بار به پیشخوان → تنظیمات → جست‌وجوی آهنگ بان بروید و «شروع» را بزنید.\n";
	exit( 1 );
}

$rows = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$table}" );
$lyr  = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$table} WHERE is_lyrics = 1" );
$size = $wpdb->get_row(
	$wpdb->prepare(
		'SELECT ROUND(((data_length + index_length) / 1024 / 1024), 2) AS mb FROM information_schema.TABLES WHERE table_schema = DATABASE() AND table_name = %s',
		$table
	)
);

echo "── اندازه\n";
printf( "  ردیف در ایندکس      : %s\n", number_format_i18n( $rows ) );
printf( "  با متنِ ترانه        : %s\n", number_format_i18n( $lyr ) );
printf( "  حجمِ جدول           : %s MB\n", $size && isset( $size->mb ) ? $size->mb : '?' );

/* چند نمونه برای آزمون: عنوان، هنرمند و یک تکه از ترانه */
$sample_title = $wpdb->get_var( "SELECT norm_title FROM {$table} WHERE norm_title <> '' LIMIT 1" );
$sample_lyric = $wpdb->get_var( "SELECT norm_lyrics FROM {$table} WHERE is_lyrics = 1 LIMIT 1" );
$sample_arist = $wpdb->get_var( "SELECT norm_artist FROM {$table} WHERE norm_artist <> '' LIMIT 1" );

if ( ! $sample_title ) {
	echo "\n✗ ایندکس خالی است. اول ایندکس‌گذاری کنید.\n";
	exit( 1 );
}

/** اولین ۳ واژهٔ یک رشته */
function bench_first_words( $s, $n = 3 ) {
	$p = preg_split( '/\s+/u', trim( (string) $s ), -1, PREG_SPLIT_NO_EMPTY );
	return implode( ' ', array_slice( (array) $p, 0, $n ) );
}

$queries = array(
	'عنوان (۳ واژه)'   => bench_first_words( $sample_title ),
	'هنرمند'           => bench_first_words( (string) $sample_arist, 2 ),
	'ترانه (۳ واژه)'   => $sample_lyric ? bench_first_words( $sample_lyric ) : '',
	'ترانه (عبارتِ ۶)' => $sample_lyric ? bench_first_words( $sample_lyric, 6 ) : '',
);

echo "\n── زمان‌ها (۳ اجرا، بهترین)\n";
printf( "  %-18s %-10s %-12s %-10s\n", 'نوع', 'بهترین ms', 'نتیجه', 'کوئری' );

$warm = array();
foreach ( $queries as $label => $q ) {
	if ( '' === trim( $q ) ) {
		printf( "  %-18s %s\n", $label, '(داده نبود)' );
		continue;
	}
	$best = PHP_INT_MAX;
	$n    = 0;
	$qc   = 0;
	for ( $i = 0; $i < 3; $i++ ) {
		$before = get_num_queries();
		$t0     = microtime( true );
		$res    = tara_search_query( array( 's' => $q, 'mode' => 'all', 'per' => 20, 'paged' => 1 ) );
		$t1     = microtime( true );
		$best   = min( $best, ( $t1 - $t0 ) * 1000 );
		$n      = (int) $res['total'];
		$qc     = get_num_queries() - $before;
	}
	printf( "  %-18s %-10.2f %-12d %-10d\n", $label, $best, $n, $qc );
	$warm[ $label ] = $best;
}

/* ── گرم/سردِ کش ──────────────────────────────────────────────────── */
echo "\n── کش\n";
$q = bench_first_words( $sample_title );
tara_search_flush_cache();
$t0 = microtime( true );
tara_search_cached( array( 's' => $q, 'mode' => 'all', 'per' => 20 ) );
$cold = ( microtime( true ) - $t0 ) * 1000;
$t0 = microtime( true );
$hit = tara_search_cached( array( 's' => $q, 'mode' => 'all', 'per' => 20 ) );
$hot = ( microtime( true ) - $t0 ) * 1000;
printf( "  سرد  : %.2f ms\n", $cold );
printf( "  گرم  : %.2f ms\n", $hot );
printf( "  نسبت : %.0f× سریع‌تر\n", $cold > 0 ? $cold / max( 0.01, $hot ) : 0 );

/* ── EXPLAIN ──────────────────────────────────────────────────────── */
echo "\n── EXPLAIN (rows examined)\n";
$like = tara_search_like( tara_search_normalize( $q ) );
$ex   = $wpdb->get_results(
	$wpdb->prepare(
		"EXPLAIN SELECT post_id FROM {$table} WHERE norm_title LIKE %s OR norm_artist LIKE %s",
		$like,
		$like
	),
	ARRAY_A
);
foreach ( (array) $ex as $r ) {
	printf(
		"  type=%s  rows=%s  key=%s  Extra=%s\n",
		isset( $r['type'] ) ? $r['type'] : '?',
		isset( $r['rows'] ) ? $r['rows'] : '?',
		isset( $r['key'] ) ? ( $r['key'] ? $r['key'] : '(none)' ) : '?',
		isset( $r['Extra'] ) ? $r['Extra'] : ''
	);
}

echo "\n── یادداشتِ صادقانه\n";
echo "  این موتور از LIKE '%...%' استفاده می‌کند. EXPLAIN احتمالاً\n";
echo "  type=ALL و key=(none) نشان می‌دهد — یعنی اسکنِ جدولِ ایندکس.\n";
echo "  تفاوتِ اصلی با جست‌وجوی خامِ وردپرس این است که جدولِ ایندکس\n";
echo "  فقط ۷ ستون دارد و هیچ join/postmeta hydration در مسیر نیست؛\n";
echo "  نه اینکه از ایندکسِ B-tree برای «شاملِ» استفاده کند.\n";
echo "  اگر rows بالا و زمان > ۲۰۰ms بود، گزینهٔ بعدی FULLTEXT با\n";
echo "  پارسرِ ngram است (نیازمندِ MySQL 5.7+ و دسترسیِ سرور).\n";

printf( "\n✓ تمام. %d ردیف بررسی شد.\n", $rows );
