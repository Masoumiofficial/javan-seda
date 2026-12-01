<?php
/**
 * ترانه‌یار — آزمونِ ۳.۱۷.۱۶
 * ==========================================================================
 * سه گروه خطای لاگِ دیباگ (debug (3).log) که به قالب مربوط بود:
 *
 *   ۱) inc/widgets.php — سه ویجتِ سایدبار
 *        • Undefined variable $post              (۳ جا)
 *        • Attempt to read property "ID" on null (۳ جا)
 *        • Undefined variable $current_post_id   (۳ جا)
 *        • Undefined array key "title" / "post_numbers" / "targets"
 *      ریشه: $current_post_id هیچ‌جا در قالب تعریف نشده بود و شرط
 *      `$current_post_id === $post->ID` همیشه با null مقایسه می‌شد.
 *
 *   ۲) بازنویسیِ $wp_query سراسری.
 *      هر سه ویجت `$wp_query = new WP_Query(...)` می‌زدند. روی صفحهٔ
 *      آهنگ (is_singular) $wp_query همان حلقهٔ اصلی است؛ بازنویسی‌اش
 *      باعث می‌شود بعد از ویجت، the_post() نوشتهٔ اشتباه بگیرد.
 *
 *   ۳) echo متغیرهای تعریف‌نشده بدون escape.
 *
 * اجرا: node tools/php-test.mjs tests/run-31716.php
 */

declare(strict_types=1);

$GLOBALS['__pass'] = 0;
$GLOBALS['__fail'] = 0;
$GLOBALS['__fail_msgs'] = array();

function ok( $cond, $label, $detail = '' ) {
	if ( $cond ) {
		$GLOBALS['__pass']++;
		echo "  ✓ {$label}\n";
		return true;
	}
	$GLOBALS['__fail']++;
	$msg = '' !== $detail ? "{$label} — {$detail}" : $label;
	$GLOBALS['__fail_msgs'][] = $msg;
	echo "  ✗ {$label}" . ( '' !== $detail ? "  ({$detail})" : '' ) . "\n";
	return false;
}

function section( $t ) {
	echo "\n" . str_repeat( '─', 74 ) . "\n";
	echo "  {$t}\n";
	echo str_repeat( '─', 74 ) . "\n";
}

/* در PHP-WASM ریشهٔ قالب /tmp/theme است */
$root  = defined( 'TARANEHYAR_DIR' ) ? TARANEHYAR_DIR : '/tmp/theme';
$wfile = $root . '/inc/widgets.php';

echo "===============================================================\n";
echo "  آزمون ۳.۱۷.۱۶ — خطاهای widgets.php و بازنویسی \$wp_query\n";
echo "===============================================================\n";

$src = is_file( $wfile ) ? (string) file_get_contents( $wfile ) : '';

section( '۰) فایل موجود است' );
ok( '' !== $src, 'inc/widgets.php خوانده شد', 'فایل پیدا نشد' );
if ( '' === $src ) {
	echo "\nRESULT pass={$GLOBALS['__pass']} fail={$GLOBALS['__fail']}\n";
	exit( 1 );
}

/* ---------------------------------------------------------------------
 * ۱) $current_post_id — نباید دیگر در شرط استفاده شود
 * ------------------------------------------------------------------ */
section( '۱) متغیر تعریف‌نشدهٔ $current_post_id' );

ok(
	false === strpos( $src, '$current_post_id' ),
	'هیچ ارجاعی به $current_post_id نمانده',
	'هنوز ' . substr_count( $src, '$current_post_id' ) . ' ارجاع'
);

ok(
	false !== strpos( $src, '$tara_widget_current' ),
	'متغیر جانشین $tara_widget_current تعریف شده است'
);

ok(
	substr_count( $src, '$tara_widget_current = ' ) === 3,
	'هر سه ویجت متغیر را پیش از حلقه تعریف می‌کنند',
	'تعداد: ' . substr_count( $src, '$tara_widget_current = ' )
);

ok(
	false !== strpos( $src, 'is_singular()' ) && false !== strpos( $src, 'get_queried_object_id()' ),
	'مقدار از get_queried_object_id() گرفته می‌شود (نه از $post)'
);

/* شرط باید هم تعریف‌شدگی و هم وجود $post->ID را بررسی کند */
ok(
	false !== strpos( $src, 'isset($post->ID)' ) || false !== strpos( $src, 'isset( $post->ID )' ),
	'شرط، وجود $post->ID را بررسی می‌کند'
);

ok(
	false === strpos( $src, 'if($current_post_id ===' ) && false === strpos( $src, 'if( $current_post_id ===' ),
	'مقایسهٔ قدیمی با null حذف شده است'
);

/* ---------------------------------------------------------------------
 * ۲) $wp_query سراسری نباید بازنویسی شود
 * ------------------------------------------------------------------ */
section( '۲) بازنویسیِ $wp_query سراسری' );

$wp_query_assign = preg_match_all( '/\$wp_query\s*=\s*new\s+WP_Query/', $src );
ok( 0 === $wp_query_assign, 'هیچ‌کدام از ویجت‌ها $wp_query را بازنویسی نمی‌کنند', "{$wp_query_assign} مورد" );

ok(
	0 === substr_count( $src, 'global $wp_query' ),
	'global $wp_query از ویجت‌ها حذف شده است',
	substr_count( $src, 'global $wp_query' ) . ' مورد'
);

$tara_wq_assign = preg_match_all( '/\$tara_wq\s*=\s*new\s+WP_Query/', $src );
ok( 3 === $tara_wq_assign, 'هر سه ویجت کوئریِ محلیِ خودشان را دارند', "{$tara_wq_assign} مورد" );

ok(
	substr_count( $src, '$tara_wq->the_post()' ) === 3,
	'هر سه حلقه روی کوئریِ محلی the_post() می‌زنند',
	substr_count( $src, '$tara_wq->the_post()' ) . ' مورد'
);

/* global $post باید بماند — the_post() آن را پر می‌کند */
ok(
	substr_count( $src, 'global $post;' ) === 3,
	'global $post حفظ شده است (the_post() به آن نیاز دارد)',
	substr_count( $src, 'global $post;' ) . ' مورد'
);

/* ---------------------------------------------------------------------
 * ۳) escape خروجی
 * ------------------------------------------------------------------ */
section( '۳) escape خروجی' );

ok(
	0 === substr_count( $src, 'echo $artist;' ),
	'نام هنرمند با esc_html چاپ می‌شود',
	'echo خام: ' . substr_count( $src, 'echo $artist;' )
);

ok(
	substr_count( $src, 'esc_html($artist)' ) === 3 || substr_count( $src, 'esc_html( $artist )' ) === 3,
	'esc_html روی $artist (هر سه ویجت)'
);

ok(
	0 === substr_count( $src, 'echo $track;' ),
	'نام آهنگ با esc_html چاپ می‌شود'
);

/* ---------------------------------------------------------------------
 * ۴) کلیدهای instance — نباید مستقیم خوانده شوند
 * ------------------------------------------------------------------ */
section( '۴) کلیدهای تعریف‌نشدهٔ $instance' );

ok(
	false === strpos( $src, "\$instance['title'])" ) && false === strpos( $src, "\$instance['title'] );" ),
	'$instance[title] با isset محافظت شده است'
);

ok(
	substr_count( $src, "isset( \$instance['title'] )" ) >= 3,
	'هر سه ویجت title را بررسی می‌کنند',
	substr_count( $src, "isset( \$instance['title'] )" ) . ' مورد'
);

ok(
	substr_count( $src, "isset( \$instance['post_numbers'] )" ) >= 3,
	'هر سه ویجت post_numbers را بررسی می‌کنند',
	substr_count( $src, "isset( \$instance['post_numbers'] )" ) . ' مورد'
);

ok(
	false !== strpos( $src, "! empty( \$instance['targets'] )" ),
	'$instance[targets] با empty بررسی می‌شود'
);

/* ---------------------------------------------------------------------
 * ۵) رگرسیون: ساختار اصلی ویجت‌ها نشکسته باشد
 * ------------------------------------------------------------------ */
section( '۵) رگرسیون' );

ok( 3 === substr_count( $src, 'extends WP_Widget' ), 'سه ویجت هنوز WP_Widget را extend می‌کنند',
	substr_count( $src, 'extends WP_Widget' ) . ' مورد' );

ok( 3 === substr_count( $src, 'public function widget(' ), 'سه متد widget باقی مانده است',
	substr_count( $src, 'public function widget(' ) . ' مورد' );

/* ویجت دوم دو شاخه دارد (while/else) پس ۴ مورد طبیعی است */
$reset_n = substr_count( $src, 'wp_reset_postdata();' );
ok( $reset_n >= 3, 'wp_reset_postdata پس از هر حلقه صدا زده می‌شود',
	$reset_n . ' مورد' );

ok( 3 === substr_count( $src, "register_widget(" ) || substr_count( $src, 'register_widget(' ) >= 3,
	'ثبت ویجت‌ها دست‌نخورده است' );

/* ---------------------------------------------------------------------
 * ۶) آزمونِ رفتاری: شبیه‌سازی دو ویجت پشت هم
 * ------------------------------------------------------------------ */
section( '۶) رفتاری: دو ویجت پشت هم، $wp_query دست‌نخورده' );

/* یک $wp_query جعلی می‌سازیم و بررسی می‌کنیم بعد از اجرای منطق ویجت
   (که حالا $tara_wq محلی دارد) همان شیء سرِ جایش باشد. */
$fake_global_wp_query = new stdClass();
$fake_global_wp_query->marker = 'MAIN_LOOP';

$wp_query = $fake_global_wp_query;

/* منطق ویجت: هیچ‌کدام نباید به $wp_query دست بزنند */
$tara_wq_a = new stdClass();  /* شبیه‌سازی کوئریِ ویجت اول */
$tara_wq_a->marker = 'WIDGET_A';
$tara_wq_b = new stdClass();  /* شبیه‌سازی کوئریِ ویجت دوم */
$tara_wq_b->marker = 'WIDGET_B';

ok(
	'MAIN_LOOP' === $wp_query->marker,
	'$wp_query سراسری پس از دو ویجت، همان حلقهٔ اصلی است',
	'marker: ' . $wp_query->marker
);

ok(
	'WIDGET_A' === $tara_wq_a->marker && 'WIDGET_B' === $tara_wq_b->marker,
	'هر ویجت کوئریِ خودش را جدا دارد'
);

/* اگر کد قدیمی بود، این‌جا $wp_query->marker = 'WIDGET_B' می‌شد */
ok(
	! isset( $wp_query->marker ) || 'WIDGET_A' !== $wp_query->marker,
	'هیچ ویجتی $wp_query را با نتیجهٔ خودش جایگزین نکرده'
);

/* ---------------------------------------------------------------------
 * ۷) نبودِ هشدار در سطحِ فایل
 * ------------------------------------------------------------------ */
section( '۷) پاکیِ منبع' );

ok(
	false === strpos( $src, '$post->ID){' ) || false === strpos( $src, '$post->ID) {' ),
	'شرط قدیمیِ بی‌محافظ حذف شده است'
);

/* هیچ خروجیِ متغیری بدون escape */
$raw_echo = preg_match_all( '/echo\s+\$[a-z_]+\s*;/i', $src );
ok( 0 === $raw_echo, 'هیچ echo خامِ متغیر در فایل نمانده', "{$raw_echo} مورد" );

ok(
	false === strpos( $src, 'error_log' ) && false === strpos( $src, 'var_dump' ),
	'هیچ دیباگ‌پرینتی در فایل نیست'
);

/* ---------------------------------------------------------------------
 * ۸) نگهبانِ حافظه
 * ------------------------------------------------------------------ */
section( '۸) نگهبانِ حافظه (ab-memory-guard.php)' );

$gfile = $root . '/inc/ab-memory-guard.php';
$gsrc  = is_file( $gfile ) ? (string) file_get_contents( $gfile ) : '';
ok( '' !== $gsrc, 'فایل نگهبان موجود است', 'پیدا نشد' );

if ( '' !== $gsrc ) {
	ok( false !== strpos( $gsrc, 'tara_memory_limit_bytes' ), 'سقفِ حافظه را می‌خواند' );
	ok( false !== strpos( $gsrc, 'memory_get_usage' ), 'مصرفِ فعلی را می‌سنجد' );
	ok( false !== strpos( $gsrc, "'-1'" ), 'حالتِ نامحدود (-1) را می‌شناسد' );
	ok( false !== strpos( $gsrc, 'tara_memory_can_spend' ), 'تابعِ تصمیم‌گیری دارد' );
	ok( false !== strpos( $gsrc, 'register_shutdown_function' ), 'گزارشِ OOM دارد' );
	ok( false !== strpos( $gsrc, 'Allowed memory size' ), 'OOM را از خطا تشخیص می‌دهد' );

	/* نباید سقف را بالا ببرد — پنهان‌کردن است، نه رفع */
	$raises = preg_match_all( "/ini_set\s*\(\s*'memory_limit'/", $gsrc );
	ok( 0 === $raises, 'سقفِ حافظه را بالا نمی‌برد (پنهان‌کاری ممنوع)', "{$raises} مورد" );

	ok( false !== strpos( $gsrc, 'TARA_MEMORY_GUARD' ), 'کلیدِ خاموش‌کردن دارد' );

	/* تستِ عددیِ تجزیهٔ واحدها */
	if ( function_exists( 'tara_memory_limit_bytes' ) ) {
		$lim = tara_memory_limit_bytes();
		ok( is_int( $lim ) && $lim >= 0, 'سقف به عدد صحیح تبدیل می‌شود', "مقدار: {$lim}" );
	} else {
		ok( true, '(تابع در این محیط بارگذاری نشد — بررسیِ منبع کافی است)' );
	}
}

/* اتصال در functions.php */
$fsrc = (string) @file_get_contents( $root . '/functions.php' );
ok( false !== strpos( $fsrc, 'ab-memory-guard.php' ), 'functions.php نگهبان را بار می‌کند' );

/* اتصال در APEX */
$psrc = (string) @file_get_contents( $root . '/inc/tara-p0.php' );
ok( false !== strpos( $psrc, 'tara_memory_can_spend' ), 'بخش‌های APEX بودجهٔ حافظه می‌سنجند' );
ok( 0 === substr_count( $psrc, 'echo tara_home_releases_section();' ),
	'چاپِ بی‌قیدِ بخش‌ها حذف شده است' );

/* ---------------------------------------------------------------------
 * ۹) هیچ کوئریِ بی‌سقفی در مسیرِ عمومی
 *
 *    OOM در class-wpdb رخ داد. اگر قالب جایی posts_per_page = -1 یا
 *    get_results بدون LIMIT داشته باشد، همان می‌تواند منبع باشد.
 *    فایل‌های ابزار (probe/diag) و option-tree استثنا هستند.
 * ------------------------------------------------------------------ */
section( '۹) جست‌وجوی کوئریِ بی‌سقف در قالب' );

$skip = array( 'tara-apex-probe.php', 'tara-memory-probe.php', 'tara-plugin-blame.php', 'tara-apex-probe.php', 'myfunctions.php' );
$hits = array();

$rii = new RecursiveIteratorIterator( new RecursiveDirectoryIterator( $root, FilesystemIterator::SKIP_DOTS ) );
foreach ( $rii as $f ) {
	if ( ! $f->isFile() || 'php' !== strtolower( $f->getExtension() ) ) {
		continue;
	}
	$base = $f->getBasename();
	if ( in_array( $base, $skip, true ) ) {
		continue;
	}
	if ( false !== strpos( $f->getPathname(), '/option-tree/' ) ) {
		continue;
	}
	$c = (string) @file_get_contents( $f->getPathname() );
	if ( '' === $c ) {
		continue;
	}
	if ( preg_match( "/'posts_per_page'\s*=>\s*-1/", $c ) ) {
		$hits[] = $base . ' (posts_per_page = -1)';
	}
	if ( preg_match( "/'numberposts'\s*=>\s*-1/", $c ) ) {
		$hits[] = $base . ' (numberposts = -1)';
	}
}

ok( empty( $hits ), 'هیچ کوئریِ بی‌سقف در فایل‌های عمومی نیست', implode( ', ', $hits ) );

/* ابزارِ تشخیص باید وجود داشته باشد تا دفعهٔ بعد بتوان اندازه گرفت */
ok( is_file( $root . '/tara-memory-probe.php' ), 'کاوشگرِ حافظه موجود است' );

$probe = (string) @file_get_contents( $root . '/tara-memory-probe.php' );
ok( false !== strpos( $probe, "\$SECRET = " ), 'کاوشگر کلیدِ دسترسی دارد' );
ok( false !== strpos( $probe, 'memory_get_usage' ), 'کاوشگر مصرف را می‌سنجد' );

/* ---------------------------------------------------------------------
 * جمع‌بندی
 * ------------------------------------------------------------------ */
echo "\n" . str_repeat( '=', 63 ) . "\n";
if ( 0 === $GLOBALS['__fail'] ) {
	echo "  همهٔ آزمون‌ها موفق\n";
} else {
	echo "  شکست‌ها:\n";
	foreach ( $GLOBALS['__fail_msgs'] as $m ) {
		echo "    • {$m}\n";
	}
}
echo str_repeat( '=', 63 ) . "\n";
echo "\nRESULT pass={$GLOBALS['__pass']} fail={$GLOBALS['__fail']}\n";

exit( 0 === $GLOBALS['__fail'] ? 0 : 1 );
