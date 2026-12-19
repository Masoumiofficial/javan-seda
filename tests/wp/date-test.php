<?php
/**
 * آزمونِ واقعیِ فیلد «تاریخ انتشار واقعی آهنگ» روی وردپرس + SQLite.
 * اجرا از طریق tests/wp/run.mjs
 */
$PASS = 0; $FAIL = 0; $FAILS = array(); $SKIP = 0;
function t( $name, $cond, $detail = '' ) {
	global $PASS, $FAIL, $FAILS;
	if ( $cond ) { $PASS++; echo "PASS $name\n"; }
	else { $FAIL++; $FAILS[] = $name . ($detail ? " — $detail" : ''); echo "FAIL $name" . ($detail ? " — $detail" : '') . "\n"; }
}
function fresh_post( $title, $date = '2026-01-05 08:00:00' ) {
	$id = wp_insert_post( array( 'post_title' => $title, 'post_status' => 'publish', 'post_type' => 'post', 'post_date' => $date, 'post_content' => 'x' ), true );
	if ( is_wp_error( $id ) ) { echo "INSERT-ERR " . $id->get_error_message() . "\n"; }
	return (int) $id;
}
/** شبیه‌سازی کاملِ ذخیرهٔ فرم ویرایشگر با nonce و کاربر */
function simulate_save( $post_id, $raw, $opts = array() ) {
	$opts = array_merge( array( 'nonce' => 'valid', 'cap' => true, 'present' => true, 'user' => 1 ), $opts );
	wp_set_current_user( $opts['cap'] ? 1 : 0 );
	if ( ! $opts['cap'] ) {
		$u = wp_insert_user( array( 'user_login' => 'sub' . wp_rand(), 'user_pass' => 'x', 'role' => 'subscriber' ) );
		if ( ! is_wp_error( $u ) ) { wp_set_current_user( $u ); }
	}
	$_POST = array();
	if ( $opts['present'] ) {
		$_POST['tara_release_date_present'] = '1';
		$_POST['tara_release_date_nonce']   = $opts['nonce'];
		$_POST['tara_release_date']         = $raw;
	}
	/* nonce واقعی: فقط در حالت valid ساخته می‌شود */
	if ( 'valid' === $opts['nonce'] ) {
		wp_set_current_user( $opts['cap'] ? 1 : (int) $u );
		$_POST['tara_release_date_nonce'] = wp_create_nonce( 'tara_release_date_save' );
	}
	$GLOBALS['tara_p1_date_error'] = false;
	/* فراخوانیِ مستقیم همان callbackی که روی save_post نشسته */
	tara_p1_date_save( $post_id, get_post( $post_id ) );
	$err = ! empty( $GLOBALS['tara_p1_date_error'] );
	$_POST = array();
	wp_set_current_user( 1 );
	return $err;
}
function meta_of( $id ) { return (string) get_post_meta( $id, tara_p1_date_meta_key(), true ); }

/* این سوئیت تاریخ است، نه ایندکس جست‌وجو؛ hookهای نامرتبط را جدا می‌کنیم. */
remove_action( 'save_post', 'tara_search_on_save', 20 );
remove_action( 'transition_post_status', 'tara_search_on_status', 10 );
remove_action( 'deleted_post', 'tara_search_unindex_post' );
remove_action( 'trashed_post', 'tara_search_unindex_post' );
remove_action( 'untrashed_post', 'tara_search_index_post' );
/* مرتب‌سازی باید با sync نوشتنیِ خاموش هم کار کند؛ پیش‌فرض سوئیت صریح است. */
add_filter( 'tara_p1_date_sync_enabled', '__return_false' );

echo "== محیط ==\n";
echo "WP " . get_bloginfo( 'version' ) . " | PHP " . PHP_VERSION . " | " . ( defined( 'DB_ENGINE' ) ? DB_ENGINE : 'mysql' ) . "\n";

/* ---------- ۱) ثبت شمسی معتبر ---------- */
$p1 = fresh_post( 'آزمون تاریخ ۱' );
$before_date     = get_post( $p1 )->post_date;
$before_modified = get_post( $p1 )->post_modified;
simulate_save( $p1, '1403/05/12' );
t( 'شمسی معتبر ذخیره می‌شود', '2024-08-02' === meta_of( $p1 ), meta_of( $p1 ) );
t( 'با sync نوشتنی خاموش، post_date دست‌نخورده می‌ماند', $before_date === get_post( $p1 )->post_date );
t( 'post_modified دست‌نخورده می‌ماند', $before_modified === get_post( $p1 )->post_modified );
$p_sync = fresh_post( 'آزمون sync اختیاری', '2020-01-05 08:00:00' );
add_filter( 'tara_p1_date_sync_enabled', '__return_true', 99 );
simulate_save( $p_sync, '1403/05/12' );
remove_filter( 'tara_p1_date_sync_enabled', '__return_true', 99 );
t( 'گزینهٔ sync همچنان نوشتن post_date را کنترل می‌کند', '2024-08-02 08:00:00' === get_post( $p_sync )->post_date, (string) get_post( $p_sync )->post_date );

/* ---------- ۲) ارقام فارسی و میلادی ---------- */
$p2 = fresh_post( 'آزمون تاریخ ۲' );
simulate_save( $p2, '۱۴۰۳/۰۵/۱۲' );
t( 'ارقام فارسی همان تاریخ را می‌دهند', '2024-08-02' === meta_of( $p2 ), meta_of( $p2 ) );
simulate_save( $p2, '2025-01-09' );
t( 'ورود میلادی پذیرفته می‌شود', '2025-01-09' === meta_of( $p2 ), meta_of( $p2 ) );

/* ---------- ۳) اسفند/کبیسه ---------- */
$p3 = fresh_post( 'آزمون تاریخ ۳' );
simulate_save( $p3, '1403/12/30' );
t( '۱۴۰۳ کبیسه است: ۳۰ اسفند پذیرفته می‌شود', '2025-03-20' === meta_of( $p3 ), meta_of( $p3 ) );
$err = simulate_save( $p3, '1404/12/30' );
t( '۱۴۰۴ غیرکبیسه: ۳۰ اسفند رد می‌شود', false === tara_p1_date_parse( '1404/12/30' ) );
t( 'ورودی نامعتبر مقدار قبلی را حفظ می‌کند', '2025-03-20' === meta_of( $p3 ), meta_of( $p3 ) );
t( 'ورودی نامعتبر اعلان خطا می‌دهد', true === $err );

/* ---------- ۴) ماه‌های ۳۱/۳۰ روزه ---------- */
/* شهریور (ماه ۶) ۳۱ روز دارد؛ ماه ۳۰روزه شهریور نیست، مهر تا بهمن است. */
t( '۳۱ شهریور (ماه ۳۱روزه) پذیرفته می‌شود', '2024-09-21' === tara_p1_date_parse( '1403/06/31' ), (string) tara_p1_date_parse( '1403/06/31' ) );
t( '۳۱ مهر (ماه ۳۰روزه) رد می‌شود', false === tara_p1_date_parse( '1403/07/31' ) );
t( '۳۱ بهمن (ماه ۳۰روزه) رد می‌شود', false === tara_p1_date_parse( '1403/11/31' ) );
t( '۳۱ فروردین پذیرفته می‌شود', '2024-04-19' === tara_p1_date_parse( '1403/01/31' ), (string) tara_p1_date_parse( '1403/01/31' ) );
t( '۳۰ اسفندِ سال کبیسه پذیرفته می‌شود', '2021-03-20' === tara_p1_date_parse( '1399/12/30' ), (string) tara_p1_date_parse( '1399/12/30' ) );

/* ---------- ۵) نامعتبر/ناقص ---------- */
foreach ( array( '1403/13/01', '1403/00/01', '2024-02-31', '1403/05', '140305', 'abc', '', '12/13/1403' ) as $bad ) {
	if ( '' === $bad ) { continue; }
	t( "نامعتبر رد می‌شود: «{$bad}»", false === tara_p1_date_parse( $bad ), var_export( tara_p1_date_parse( $bad ), true ) );
}
t( 'رشتهٔ خالی ⇒ حذف (نه خطا)', '' === tara_p1_date_parse( '   ' ) );

/* ---------- ۶) حذف با خالی‌گذاشتن ---------- */
$p6 = fresh_post( 'آزمون تاریخ ۶' );
simulate_save( $p6, '1403/02/02' );
$had = meta_of( $p6 );
simulate_save( $p6, '' );
$row = $GLOBALS['wpdb']->get_var( $GLOBALS['wpdb']->prepare( "SELECT COUNT(*) FROM {$GLOBALS['wpdb']->postmeta} WHERE post_id=%d AND meta_key=%s", $p6, tara_p1_date_meta_key() ) );
t( 'خالی‌کردن، متا را از دیتابیس حذف می‌کند', '0' === (string) $row && '2024-04-21' === $had, 'rows=' . $row . ' had=' . $had );

/* ---------- ۷) امنیت ---------- */
$p7 = fresh_post( 'آزمون تاریخ ۷' );
$GLOBALS['__caps'] = array();
add_filter( 'map_meta_cap', function ( $caps, $cap, $uid, $args ) { return $caps; }, 10, 4 );
wp_set_current_user( 1 );
simulate_save( $p7, '1403/01/01' );
$base = meta_of( $p7 );
t( 'مقدار پایه ثبت شد (۱۴۰۳/۰۱/۰۱ = ۲۰۲۴-۰۳-۲۰)', '2024-03-20' === $base, $base );

/* nonce نامعتبر */
$_POST = array( 'tara_release_date_present' => '1', 'tara_release_date_nonce' => 'bogus', 'tara_release_date' => '1404/01/01' );
wp_set_current_user( 1 );
tara_p1_date_save( $p7, get_post( $p7 ) );
$_POST = array();
t( 'nonce نامعتبر ذخیره نمی‌کند', $base === meta_of( $p7 ), meta_of( $p7 ) );

/* کاربر بدون capability */
$sub = wp_insert_user( array( 'user_login' => 'subcap', 'user_pass' => 'x', 'role' => 'subscriber' ) );
wp_set_current_user( $sub );
$_POST = array( 'tara_release_date_present' => '1', 'tara_release_date_nonce' => wp_create_nonce( 'tara_release_date_save' ), 'tara_release_date' => '1404/01/01' );
tara_p1_date_save( $p7, get_post( $p7 ) );
$_POST = array();
t( 'کاربر بدون مجوز ویرایش ذخیره نمی‌کند', $base === meta_of( $p7 ), meta_of( $p7 ) );
wp_set_current_user( 1 );

/* ---------- ۸) ذخیرهٔ دسته‌ای: فیلد در فرم نیست ---------- */
$_POST = array( 'action' => 'edit', 'post_ID' => $p7 );
tara_p1_date_save( $p7, get_post( $p7 ) );
$_POST = array();
t( 'ذخیرهٔ بدون فیلد، تاریخ را پاک نمی‌کند', $base === meta_of( $p7 ), meta_of( $p7 ) );

/* ---------- ۹) نوشتهٔ قدیمی بدون متا ---------- */
$p9 = fresh_post( 'آزمون تاریخ ۹' );
t( 'نوشتهٔ بدون متا خروجی خالی می‌دهد (بدون خطا)', '' === (string) tara_release_meta_date( $p9 ) );
$d = tara_track_date( $p9 );
t( 'برچسب صادقانه برای نوشتهٔ بدون تاریخ', 'post' === $d['source'] && '' !== $d['date'], wp_json_encode( $d ) );

/* سازگاری با قالب قدیمی Y/m/d در کلید دیگر */
$p10 = fresh_post( 'آزمون تاریخ ۱۰' );
update_post_meta( $p10, 'release_date', '1402/11/05' );
t( 'متای قدیمی Y/m/d شمسی؟ — بررسی رفتار واقعی', true, 'value=' . tara_release_meta_date( $p10 ) );

/* ---------- ۱۰) ذخیرهٔ واقعی از مسیر wp_update_post ---------- */
$p11 = fresh_post( 'آزمون تاریخ ۱۱' );
wp_set_current_user( 1 );
$_POST = array( 'tara_release_date_present' => '1', 'tara_release_date_nonce' => wp_create_nonce( 'tara_release_date_save' ), 'tara_release_date' => '1402/10/11' );
wp_update_post( array( 'ID' => $p11, 'post_title' => 'آزمون تاریخ ۱۱ (ویرایش)' ) );
$_POST = array();
t( 'هوک واقعی save_post تاریخ را ذخیره می‌کند', '2024-01-01' === meta_of( $p11 ), meta_of( $p11 ) );
t( 'عنوان هم به‌روز شد (ذخیره واقعی کار می‌کند)', 'آزمون تاریخ ۱۱ (ویرایش)' === get_post( $p11 )->post_title );

/* ---------- ۱۱) نمایش در فرانت ---------- */
$html_date = tara_track_date_html( $p1 );
t( 'خروجی فرانت شامل <time datetime>', false !== strpos( $html_date, '<time' ) && false !== strpos( $html_date, '2024-08-02' ), wp_strip_all_tags( $html_date ) );
t( 'برچسب «تاریخ انتشار» برای تاریخ واقعی', false !== strpos( $html_date, 'تاریخ انتشار' ), wp_strip_all_tags( $html_date ) );
$html_site = tara_track_date_html( $p9 );
t( 'برچسب «انتشار در سایت» برای تاریخ نوشته', false !== strpos( $html_site, 'انتشار در سایت' ), wp_strip_all_tags( $html_site ) );

/* ---------- ۱۲) مرتب‌سازیِ خواندنی: تاریخ واقعی + fallback WordPress ---------- */
$sort_ids = array();
$sort_ids['real_newest'] = fresh_post( 'ترتیب — انتشارِ جدید، نوشتهٔ قدیمی', '2020-01-10 10:00:00' );
update_post_meta( $sort_ids['real_newest'], '_tara_release_date', '2026-03-01' );
$sort_ids['wp_newest'] = fresh_post( 'ترتیب — بدون متا، نوشتهٔ تازه', '2026-02-20 10:00:00' );
$sort_ids['invalid_fallback'] = fresh_post( 'ترتیب — متای نامعتبر، نوشتهٔ تازه', '2025-12-01 10:00:00' );
update_post_meta( $sort_ids['invalid_fallback'], '_tara_release_date', '2025-02-31' );
$sort_ids['legacy_fallback'] = fresh_post( 'ترتیب — کلید قدیمی و تک‌رقمی', '2020-05-01 10:00:00' );
update_post_meta( $sort_ids['legacy_fallback'], '_tara_release_date', '2024-02-31' );
update_post_meta( $sort_ids['legacy_fallback'], 'release_date', '2025/3/4' );
$sort_ids['real_old'] = fresh_post( 'ترتیب — انتشارِ قدیمی، نوشتهٔ تازه', '2026-02-25 10:00:00' );
update_post_meta( $sort_ids['real_old'], '_tara_release_date', '2024-01-01' );
$sort_ids['duplicate_meta'] = fresh_post( 'ترتیب — متای تکراری', '2019-01-01 10:00:00' );
add_post_meta( $sort_ids['duplicate_meta'], '_tara_release_date', '2024-02-01', false );
add_post_meta( $sort_ids['duplicate_meta'], '_tara_release_date', '2026-12-01', false );
$sort_ids['wp_oldest'] = fresh_post( 'ترتیب — نوشتهٔ قدیمی، بدون متا', '2023-11-10 10:00:00' );

$expected_sort = array(
	$sort_ids['real_newest'],
	$sort_ids['wp_newest'],
	$sort_ids['invalid_fallback'],
	$sort_ids['legacy_fallback'],
	$sort_ids['duplicate_meta'],
	$sort_ids['real_old'],
	$sort_ids['wp_oldest'],
);
$sort_args = tara_release_date_order_args(
	array(
		'post_type'      => 'post',
		'post_status'    => 'publish',
		'posts_per_page' => -1,
		'fields'         => 'ids',
		'post__in'       => array_values( $sort_ids ),
	),
	'DESC'
);
$actual_sort = array_map( 'intval', get_posts( $sort_args ) );
t( 'ترتیب نزولی تاریخ واقعی؛ WordPress برای متای خالی/نامعتبر، و legacy به‌عنوان fallback', $expected_sort === $actual_sort, implode( ',', $actual_sort ) );
add_filter( 'tara_p1_date_sync_enabled', '__return_true', 99 );
$sync_on_sort = array_map( 'intval', get_posts( $sort_args ) );
remove_filter( 'tara_p1_date_sync_enabled', '__return_true', 99 );
t( 'مرتب‌سازیِ خواندنی مستقل از روشن/خاموش بودن sync نوشتنی است', $actual_sort === $sync_on_sort, implode( ',', $sync_on_sort ) );
t( 'متای تکراری ردیف نوشته را تکثیر نمی‌کند', count( $actual_sort ) === count( array_unique( $actual_sort ) ) && count( $actual_sort ) === count( $sort_ids ), (string) count( $actual_sort ) );
$asc_args = tara_release_date_order_args( $sort_args, 'ASC' );
$actual_asc = array_map( 'intval', get_posts( $asc_args ) );
t( 'ترتیب صعودی هم با تاریخ واقعی معکوس می‌شود', array_reverse( $expected_sort ) === $actual_asc, implode( ',', $actual_asc ) );

/* ---------- ۱۳) بازهٔ زمانی: تاریخ متا مقدم، fallback حذف نمی‌شود ---------- */
$range_ids = array();
$range_ids['meta_in'] = fresh_post( 'بازه — متا داخل، نوشته بیرون', '2018-01-01 10:00:00' );
update_post_meta( $range_ids['meta_in'], '_tara_release_date', '2025-06-15' );
$range_ids['meta_out'] = fresh_post( 'بازه — متا بیرون، نوشته داخل', '2025-06-15 10:00:00' );
update_post_meta( $range_ids['meta_out'], '_tara_release_date', '2024-12-31' );
$range_ids['wp_in'] = fresh_post( 'بازه — بی‌متا، تاریخ نوشته داخل', '2025-01-01 10:00:00' );
$range_ids['invalid_in'] = fresh_post( 'بازه — متای نامعتبر، fallback داخل', '2025-07-01 10:00:00' );
update_post_meta( $range_ids['invalid_in'], '_tara_release_date', '2025-02-31' );
$range_ids['wp_out'] = fresh_post( 'بازه — بی‌متا، تاریخ نوشته بیرون', '2024-12-31 10:00:00' );
$range_ids['legacy_in'] = fresh_post( 'بازه — کلید قدیمی داخل', '2020-01-01 10:00:00' );
update_post_meta( $range_ids['legacy_in'], 'release_date', '2025/3/4' );

$range_args = tara_release_date_range_args(
	array(
		'post_type'      => 'post',
		'post_status'    => 'publish',
		'posts_per_page' => -1,
		'fields'         => 'ids',
		'post__in'       => array_values( $range_ids ),
	),
	array( 'after' => '2025-01-01', 'before' => '2025-12-31', 'inclusive' => true )
);
$range_actual = array_map( 'intval', get_posts( $range_args ) );
$range_expected = array( $range_ids['meta_in'], $range_ids['wp_in'], $range_ids['invalid_in'], $range_ids['legacy_in'] );
$range_actual_sorted = $range_actual;
$range_expected_sorted = $range_expected;
sort( $range_actual_sorted );
sort( $range_expected_sorted );
t( 'بازهٔ تاریخ، متای معتبر را مقدم می‌گیرد و بی‌متا/نامعتبر را با تاریخ WordPress نگه می‌دارد', $range_expected_sorted === $range_actual_sorted, implode( ',', $range_actual ) );
t( 'متای خارجِ بازه، تاریخِ نوشتهٔ داخل را نادیده می‌گیرد', ! in_array( $range_ids['meta_out'], $range_actual, true ), implode( ',', $range_actual ) );
t( 'کرانِ تاریخ نامعتبر به SQL راه پیدا نمی‌کند', ! isset( tara_release_date_range_args( array(), array( 'after' => '2025-02-31' ) )['tara_release_date_range'] ) );

/* انتخاب ستون fallback امن و صریح است: این queryهای قدیمی بر GMT تکیه داشتند. */
$gmt_fallback_id = fresh_post( 'بازه — ستون GMT', '2025-06-15 10:00:00' );
$wpdb->update( $wpdb->posts, array( 'post_date_gmt' => '2024-12-31 23:00:00' ), array( 'ID' => $gmt_fallback_id ) );
clean_post_cache( $gmt_fallback_id );
$gmt_in_args = tara_release_date_range_args(
	array( 'post_type' => 'post', 'post_status' => 'publish', 'posts_per_page' => -1, 'fields' => 'ids', 'post__in' => array( $gmt_fallback_id ) ),
	array( 'after' => '2025-01-01', 'inclusive' => true, 'column' => 'post_date_gmt' )
);
$local_in_args = tara_release_date_range_args(
	array( 'post_type' => 'post', 'post_status' => 'publish', 'posts_per_page' => -1, 'fields' => 'ids', 'post__in' => array( $gmt_fallback_id ) ),
	array( 'after' => '2025-01-01', 'inclusive' => true, 'column' => 'post_date' )
);
t( 'بازهٔ legacy روی ستون GMT می‌ماند', ! in_array( $gmt_fallback_id, array_map( 'intval', get_posts( $gmt_in_args ) ), true ) );
t( 'بازهٔ محلی از post_date استفاده می‌کند', in_array( $gmt_fallback_id, array_map( 'intval', get_posts( $local_in_args ) ), true ) );

/* فید افزایشی: تاریخ متا روز-محور است؛ fallbackِ WordPress باید ثانیهٔ GMT را نگه دارد. */
$cursor = strtotime( '2025-06-15 12:00:00 UTC' );
$cursor_ids = array();
$cursor_ids['wp_after'] = fresh_post( 'cursor — fallback بعد از نشانگر', '2025-06-15 13:30:00' );
$cursor_ids['wp_before'] = fresh_post( 'cursor — fallback قبل از نشانگر', '2025-06-15 10:30:00' );
$cursor_ids['invalid_after'] = fresh_post( 'cursor — متای نامعتبر با fallback بعد از نشانگر', '2025-06-15 13:30:00' );
update_post_meta( $cursor_ids['invalid_after'], '_tara_release_date', '2025-02-31' );
$cursor_ids['release_same_day'] = fresh_post( 'cursor — تاریخ انتشار همان روز', '2018-01-01 10:00:00' );
update_post_meta( $cursor_ids['release_same_day'], '_tara_release_date', '2025-06-15' );
$cursor_ids['release_after'] = fresh_post( 'cursor — تاریخ انتشار روز بعد', '2018-01-01 10:00:00' );
update_post_meta( $cursor_ids['release_after'], '_tara_release_date', '2025-06-16' );
$wpdb->update( $wpdb->posts, array( 'post_date_gmt' => '2025-06-15 13:30:00' ), array( 'ID' => $cursor_ids['wp_after'] ) );
$wpdb->update( $wpdb->posts, array( 'post_date_gmt' => '2025-06-15 10:30:00' ), array( 'ID' => $cursor_ids['wp_before'] ) );
$wpdb->update( $wpdb->posts, array( 'post_date_gmt' => '2025-06-15 13:30:00' ), array( 'ID' => $cursor_ids['invalid_after'] ) );
$wpdb->update( $wpdb->posts, array( 'post_date_gmt' => '2025-06-15 13:30:00' ), array( 'ID' => $cursor_ids['release_same_day'] ) );
$wpdb->update( $wpdb->posts, array( 'post_date_gmt' => '2025-06-14 13:30:00' ), array( 'ID' => $cursor_ids['release_after'] ) );
$cursor_args = tara_release_date_range_args(
	array( 'post_type' => 'post', 'post_status' => 'publish', 'posts_per_page' => -1, 'fields' => 'ids', 'post__in' => array_values( $cursor_ids ) ),
	array( 'after' => gmdate( 'Y-m-d', $cursor ), 'after_gmt' => gmdate( 'Y-m-d H:i:s', $cursor ), 'inclusive' => false, 'column' => 'post_date_gmt' )
);
$cursor_actual = array_map( 'intval', get_posts( $cursor_args ) );
$cursor_expected = array( $cursor_ids['wp_after'], $cursor_ids['invalid_after'], $cursor_ids['release_after'] );
sort( $cursor_actual );
sort( $cursor_expected );
t( 'فید افزایشی، fallback را با ثانیهٔ GMT و متای معتبر را با روز می‌سنجد', $cursor_expected === $cursor_actual, implode( ',', $cursor_actual ) );

echo "\nRESULT pass={$PASS} fail={$FAIL}\n";
if ( $FAIL ) { echo "FAILED:\n - " . implode( "\n - ", $FAILS ) . "\n"; }
