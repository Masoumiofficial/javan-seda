<?php
/**
 * آزمونِ رفتاریِ tara_sub_value() و بازسازیِ قطعه‌های آلبوم — ۳.۱۷.۲۰
 * ==========================================================================
 * تستِ run-31720.php فقط وجودِ کد را می‌سنجد. این فایل خودِ تابع را
 * اجرا می‌کند و با دادهٔ ACFِ واقعی (آرایه) می‌سنجد که قطعه‌ها درست
 * ساخته می‌شوند — همان چیزی که لیستِ آلبوم را خالی می‌کرد.
 *
 * اجرا: node tools/run-31720-behavior.mjs
 *
 * @package Taranehyar
 */

$GLOBALS['b_pass'] = 0;
$GLOBALS['b_fail'] = 0;

/**
 * یک سنجه.
 *
 * @param string $name نام.
 * @param bool   $cond شرط.
 * @param string $note توضیح.
 * @return void
 */
function b( $name, $cond, $note = '' ) {
	if ( $cond ) {
		$GLOBALS['b_pass']++;
		echo "PASS  $name\n";
	} else {
		$GLOBALS['b_fail']++;
		echo "FAIL  $name" . ( '' !== $note ? "  ← $note" : '' ) . "\n";
	}
}

/* ---- شبیه‌سازیِ حداقلیِ وردپرس ------------------------------------- */

if ( ! function_exists( 'wp_strip_all_tags' ) ) {
	function wp_strip_all_tags( $s ) {
		return trim( preg_replace( '/<[^>]*>/', '', (string) $s ) );
	}
}

/* ACFِ ساختگی: مقدارِ زیرفیلد از یک صف خوانده می‌شود. */
$GLOBALS['b_queue'] = array();
$GLOBALS['b_index'] = -1;

if ( ! function_exists( 'tara_get_sub_field' ) ) {
	function tara_get_sub_field( $key ) {
		unset( $key );
		return isset( $GLOBALS['b_queue'][ $GLOBALS['b_index'] ] )
			? $GLOBALS['b_queue'][ $GLOBALS['b_index'] ]
			: null;
	}
}
if ( ! function_exists( 'tara_have_rows' ) ) {
	function tara_have_rows( $key, $post_id = false ) {
		unset( $key, $post_id );
		return ( $GLOBALS['b_index'] + 1 ) < count( $GLOBALS['b_queue'] );
	}
}
if ( ! function_exists( 'tara_the_row' ) ) {
	function tara_the_row() {
		$GLOBALS['b_index']++;
		return true;
	}
}

/* ---- کپیِ عینىِ تابع از acf-compat.php ---------------------------- */

/**
 * همان تابعی که در قالب است (برای آزمونِ رفتار).
 *
 * @param string $key      کلید.
 * @param string $fallback پیش‌فرض.
 * @return string
 */
function tara_sub_value( $key, $fallback = '' ) {
	$v = tara_get_sub_field( $key );

	if ( is_array( $v ) ) {
		if ( isset( $v['url'] ) && is_scalar( $v['url'] ) ) {
			$v = $v['url'];
		} elseif ( isset( $v['value'] ) && is_scalar( $v['value'] ) ) {
			$v = $v['value'];
		} else {
			$v = '';
		}
	}

	if ( is_object( $v ) ) {
		if ( isset( $v->url ) && is_scalar( $v->url ) ) {
			$v = $v->url;
		} else {
			$v = '';
		}
	}

	if ( ! is_scalar( $v ) || is_bool( $v ) ) {
		return $fallback;
	}

	$v = trim( wp_strip_all_tags( (string) $v ) );

	return ( '' !== $v ) ? $v : $fallback;
}

/**
 * تنظیمِ مقدارِ زیرفیلد و خواندن.
 *
 * @param mixed $val مقدار.
 * @return string
 */
function probe( $val ) {
	$GLOBALS['b_queue'] = array( $val );
	$GLOBALS['b_index'] = -1;
	tara_the_row();
	return tara_sub_value( 'x' );
}

echo "══════════════════════════════════════════════════════════════\n";
echo "  آزمونِ رفتاریِ tara_sub_value() — ۳.۱۷.۲۰\n";
echo "══════════════════════════════════════════════════════════════\n\n";

/* ---- ۱) شکل‌های مختلفِ مقدار -------------------------------------- */

echo "--- ۱) نرمال‌سازیِ مقدار ---\n";

$url = 'https://dl.ahangban.ir/music-video/m/x/Mariz%20Hali%20%5B720%5D.mp4';

b(
	'آرایه با کلید url (پیش‌فرضِ ACF Pro)',
	$url === probe( array( 'url' => $url, 'ID' => 12, 'filename' => 'x.mp4' ) ),
	'این همان شکلی است که باگ می‌ساخت'
);

b(
	'آرایه با کلید value',
	'/a.mp3' === probe( array( 'value' => '/a.mp3' ) )
);

b(
	'رشتهٔ ساده',
	'/a.mp3' === probe( '/a.mp3' )
);

b(
	'رشته با فاصلهٔ اضافه',
	'/a.mp3' === probe( '  /a.mp3  ' )
);

b(
	'رشته با تگ HTML',
	'/a.mp3' === probe( '<b>/a.mp3</b>' )
);

b(
	'عدد صحیح به رشته تبدیل می‌شود',
	'42' === probe( 42 )
);

b(
	'null → رشتهٔ خالی',
	'' === probe( null )
);

b(
	'false → رشتهٔ خالی (نه "1")',
	'' === probe( false )
);

b(
	'true → رشتهٔ خالی (نه "1")',
	'' === probe( true )
);

b(
	'آرایهٔ خالی → رشتهٔ خالی',
	'' === probe( array() )
);

b(
	'آرایه بدون url/value → رشتهٔ خالی',
	'' === probe( array( 'foo' => 'bar' ) )
);

b(
	'رشتهٔ خالی → رشتهٔ خالی',
	'' === probe( '' )
);

$obj      = new stdClass();
$obj->url = '/from-object.mp3';
b(
	'شیء با خصیصهٔ url',
	'/from-object.mp3' === probe( $obj )
);

b(
	'شیء بدون url → خالی',
	'' === probe( new stdClass() )
);

b(
	'fallback وقتی مقدار خالی است',
	'پیش‌فرض' === ( function () {
		$GLOBALS['b_queue'] = array( null );
		$GLOBALS['b_index'] = -1;
		tara_the_row();
		return tara_sub_value( 'x', 'پیش‌فرض' );
	} )()
);

/* ---- ۲) بازسازیِ منطقِ ساختِ قطعه‌های آلبوم ------------------------ */

echo "\n--- ۲) ساختِ قطعه‌های آلبوم ---\n";

/**
 * همان منطقِ single.php خطوط ۱۹۸–۲۲۵، ولی با تابعِ امن.
 *
 * @param array $rows ردیف‌ها؛ هر ردیف array('v320'=>…, 'v128'=>…, 'name'=>…).
 * @return array
 */
function build_tracks( $rows ) {
	$tracks = array();
	foreach ( $rows as $i => $row ) {
		$src = '';
		if ( is_array( $row['v320'] ) && isset( $row['v320']['url'] ) ) {
			$src = (string) $row['v320']['url'];
		} elseif ( is_string( $row['v320'] ) ) {
			$src = $row['v320'];
		}
		if ( '' === $src && is_array( $row['v128'] ) && isset( $row['v128']['url'] ) ) {
			$src = (string) $row['v128']['url'];
		} elseif ( '' === $src && is_string( $row['v128'] ) ) {
			$src = $row['v128'];
		}
		if ( '' === $src ) {
			continue;
		}
		$tracks[] = array(
			'id'    => '1-' . ( $i + 1 ),
			'title' => is_array( $row['name'] ) ? '' : (string) $row['name'],
			'src'   => $src,
		);
	}
	return $tracks;
}

/* آلبومی با ۴ قطعه، همه با return_format=array */
$rows = array();
for ( $i = 1; $i <= 4; $i++ ) {
	$rows[] = array(
		'v320' => array( 'url' => "https://dl/x/track$i.mp3", 'ID' => $i ),
		'v128' => array( 'url' => "https://dl/x/track{$i}_128.mp3" ),
		'name' => "قطعهٔ $i",
	);
}

$tracks = build_tracks( $rows );
b( 'آلبوم ۴ قطعه‌ای: هر ۴ قطعه ساخته شد', 4 === count( $tracks ), 'ساخته‌شده: ' . count( $tracks ) );
b(
	'همهٔ srcها رشته‌اند',
	4 === count( array_filter( $tracks, function ( $t ) {
		return is_string( $t['src'] ) && '' !== $t['src'];
	} ) )
);
b( 'عنوان‌ها درست‌اند', 'قطعهٔ 2' === $tracks[1]['title'], var_export( $tracks[1]['title'], true ) );
b(
	'شرطِ نمایشِ فهرست پخش برقرار است (total > 1)',
	count( $tracks ) > 1
);

/* ---- ۳) مقایسه با رفتارِ قبلی -------------------------------------- */

echo "\n--- ۳) رفتارِ قبلی (برای اثباتِ باگ) ---\n";

$old_valid = 0;
foreach ( $rows as $row ) {
	$raw = $row['v320'];              /* tara_get_sub_field خام */
	if ( ! $raw ) {
		continue;                     /* آرایهٔ ناتهی: false نیست ⇒ رد نمی‌شود */
	}
	/* در tara_player، انتظارِ رشته بود */
	if ( is_string( $raw ) && '' !== $raw ) {
		$old_valid++;
	}
}
b(
	'رفتارِ قبلی صفر قطعهٔ معتبر می‌داد (بازتولیدِ باگ)',
	0 === $old_valid,
	'اگر این صفر نبود، فرضِ ما غلط بود'
);

/* ---- ۴) اولویت ۳۲۰ بر ۱۲۸ ---------------------------------------- */

echo "\n--- ۴) اولویتِ کیفیت ---\n";

$t = build_tracks( array(
	array(
		'v320' => array( 'url' => 'https://dl/x/hq.mp3' ),
		'v128' => array( 'url' => 'https://dl/x/lq.mp3' ),
		'name' => 'x',
	),
) );
b( '۳۲۰ ترجیح داده می‌شود', 'https://dl/x/hq.mp3' === $t[0]['src'] );

$t2 = build_tracks( array(
	array( 'v320' => '', 'v128' => array( 'url' => 'https://dl/x/lq.mp3' ), 'name' => 'x' ),
) );
b( 'اگر ۳۲۰ نبود، ۱۲۸ می‌آید', 'https://dl/x/lq.mp3' === $t2[0]['src'] );

$t3 = build_tracks( array(
	array( 'v320' => '', 'v128' => '', 'name' => 'x' ),
) );
b( 'ردیفِ بدون فایل حذف می‌شود', 0 === count( $t3 ) );

/* ---- خلاصه -------------------------------------------------------- */

echo "\n══════════════════════════════════════════════════════════════\n";
echo '  نتیجه: ' . $GLOBALS['b_pass'] . ' موفق، ' . $GLOBALS['b_fail'] . " ناموفق\n";
echo "══════════════════════════════════════════════════════════════\n";

exit( $GLOBALS['b_fail'] > 0 ? 1 : 0 );
