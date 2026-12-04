<?php
/**
 * آزمونِ ۳.۱۸.۰ — خروجیِ تابعِ tara_video()
 * ==========================================================================
 * این آزمون خودِ `tara_video()` را با PHPِ واقعی اجرا می‌کند و HTMLِ
 * تولیدشده را می‌سنجد — نه رشتهٔ CSS، نه ادعا.
 *
 * آنچه سنجیده می‌شود:
 *   ۱) `controls` در تگِ <video> هست (Fallbackِ بدونِ JS).
 *   ۲) متنِ جانشین و لینکِ دریافت برای مرورگرِ ناتوان هست.
 *   ۳) ناحیهٔ وضعیت با role/aria-live چاپ می‌شود.
 *   ۴) دکمهٔ «تلاش دوباره» پیش‌فرض پنهان است.
 *   ۵) **باگِ پوستر:** اگر poster=false برسد (نبودِ تصویر شاخص) هیچ
 *      `poster=""` یا `<img src="">` چاپ نمی‌شود.
 *   ۶) کیفیت‌ها نزولی مرتب و بالاترین پیش‌فرض است.
 *   ۷) هر URL خروجی escape شده است (بدونِ نقل‌قولِ خام).
 *   ۸) منبعِ خالی ⇒ رشتهٔ خالی، بدونِ اخطار.
 *
 * اجرا: node tools/php-test.mjs tests/run-3180-video.php
 *
 * @package Taranehyar
 */

$GLOBALS['t_pass'] = 0;
$GLOBALS['t_fail'] = 0;
$GLOBALS['t_php_errors'] = array();

/* هر اخطار/نوتیسِ PHP باید تست را بشکند، نه اینکه در لاگ گم شود. */
set_error_handler(
	function ( $no, $str, $file, $line ) {
		$GLOBALS['t_php_errors'][] = $str . ' @' . basename( $file ) . ':' . $line;
		return true;
	}
);

function t( $name, $cond, $note = '' ) {
	if ( $cond ) {
		$GLOBALS['t_pass']++;
		echo "PASS {$name}\n";
	} else {
		$GLOBALS['t_fail']++;
		echo "FAIL {$name}" . ( '' !== $note ? " — {$note}" : '' ) . "\n";
	}
}

/* ---------- بدل‌های وردپرس ---------- */
function wp_parse_args( $a, $d ) { return array_merge( $d, (array) $a ); }
function esc_html( $s ) { return htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8' ); }
function esc_attr( $s ) { return htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8' ); }
function esc_url( $s ) { return htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8' ); }
function esc_url_raw( $s ) { return (string) $s; }
function wp_get_attachment_url( $id ) { return 'https://cdn.test/att-' . (int) $id . '.mp4'; }
function is_admin() { return false; }
function is_ssl() { return true; }
function apply_filters( $tag, $value ) { return $value; }

/* فقط همان توابعِ لازم از tara-ui.php؛ کلِ فایل به وردپرسِ کامل نیاز دارد.
   توابع عیناً از منبع کپی می‌شوند تا آزمون روی کدِ واقعیِ محصول باشد. */
$tara_src = file_get_contents( '/tmp/theme/inc/tara-ui.php' );

function tara_extract_fn( $src, $name ) {
	/* از tokenizerِ خودِ PHP استفاده می‌کنیم، نه شمارشِ سادهٔ آکولاد —
	   چون آکولاد داخلِ رشته‌ها (مثل `'{' === $value[0]`) شمارشِ خام را
	   می‌شکند و تابعِ ناقص/اضافی برمی‌گرداند. */
	$tokens = token_get_all( $src );
	$out    = '';
	$take   = false;
	$depth  = 0;
	$n      = count( $tokens );

	for ( $i = 0; $i < $n; $i++ ) {
		if ( ! $take ) {
			if ( is_array( $tokens[ $i ] ) && T_FUNCTION === $tokens[ $i ][0] ) {
				/* نامِ تابع پس از T_FUNCTION و فاصله */
				for ( $j = $i + 1; $j < $n; $j++ ) {
					if ( is_array( $tokens[ $j ] ) && T_STRING === $tokens[ $j ][0] ) {
						if ( $tokens[ $j ][1] === $name ) {
							$take = true;
							$out  = 'function ' . $name;
							$i    = $j;   /* ادامه از نامِ تابع، تا '(' هم بیاید */
						}
						break;
					}
					if ( ! is_array( $tokens[ $j ] ) ) { break; }
				}
			}
			continue;
		}

		$t = $tokens[ $i ];
		$text = is_array( $t ) ? $t[1] : $t;
		$out .= $text;
		if ( '{' === $text ) { $depth++; }
		elseif ( '}' === $text ) {
			$depth--;
			if ( 0 === $depth ) { break; }
		}
	}

	return $take ? $out : '';
}

foreach ( array( 'tara_media_fix_scheme', 'tara_media_url', 'tara_video' ) as $tara_fn ) {
	if ( function_exists( $tara_fn ) ) { continue; }
	$tara_body = tara_extract_fn( $tara_src, $tara_fn );
	if ( '' === $tara_body ) {
		echo "FAIL تابعِ {$tara_fn} در tara-ui.php پیدا نشد\n";
		$GLOBALS['t_fail']++;
		continue;
	}
	eval( $tara_body );
}

/* ══════════════════════════════════════════════════════════════════
   ۱) پخشِ عادی با سه کیفیت
   ══════════════════════════════════════════════════════════════════ */
$html = tara_video(
	array(
		'sources' => array(
			'480'  => 'https://cdn.test/a-480.mp4',
			'1080' => 'https://cdn.test/a-1080.mp4',
			'720'  => 'https://cdn.test/a-720.mp4',
		),
		'poster'  => 'https://cdn.test/poster.jpg',
		'title'   => 'آهنگ تست',
	)
);

t( 'HTML غیرخالی تولید شد', '' !== trim( $html ), strlen( $html ) . 'B' );
t( 'تگِ <video> هست', false !== strpos( $html, '<video' ) );
t( '`controls` در تگِ <video> هست (Fallbackِ بدونِ JS)',
	false !== strpos( $html, 'controls' ) );
t( 'playsinline برای موبایل هست', false !== strpos( $html, 'playsinline' ) );
t( 'preload="metadata" هست', false !== strpos( $html, 'preload="metadata"' ) );
t( 'aria-label روی ویدیو هست', false !== strpos( $html, 'aria-label="آهنگ تست"' ) );

/* v3.18.1 — منبع حالا `src` روی خودِ <video> است، نه <source> فرزند.
   دلیل در README-3.18.1 توضیح داده شده: با <source>، کروم خطای
   ۴۰۴/۵۰۰ را روی عنصرِ <source> می‌فرستد و `video.error` خالی
   می‌ماند ⇒ پلیر هیچ‌وقت خطا را نمی‌فهمد. */
t( 'بالاترین کیفیت (1080) روی src خودِ <video> است',
	(bool) preg_match( '/<video[^>]*src="https:\/\/cdn\.test\/a-1080\.mp4"/', $html ),
	substr( $html, 0, 200 ) );
t( 'هیچ <source> فرزندی چاپ نمی‌شود (شرطِ تشخیصِ خطا)',
	false === strpos( $html, '<source ' ) );
t( 'برچسبِ کیفیت پیش‌فرض 1080p است',
	false !== strpos( $html, 'data-tara-video-quality>1080p<' ) );

/* ترتیبِ نزولی در منوی کیفیت */
$pos1080 = strpos( $html, 'data-tara-video-q="1080"' );
$pos720  = strpos( $html, 'data-tara-video-q="720"' );
$pos480  = strpos( $html, 'data-tara-video-q="480"' );
t( 'کیفیت‌ها در منو نزولی مرتب‌اند (1080 → 720 → 480)',
	false !== $pos1080 && false !== $pos720 && false !== $pos480
	&& $pos1080 < $pos720 && $pos720 < $pos480 );

/* ناحیهٔ وضعیت */
t( 'ناحیهٔ وضعیت با role="status" هست', false !== strpos( $html, 'role="status"' ) );
t( 'aria-live="polite" هست', false !== strpos( $html, 'aria-live="polite"' ) );
t( 'دکمهٔ تلاش دوباره هست', false !== strpos( $html, 'data-tara-video-retry' ) );
t( 'دکمهٔ تلاش دوباره پیش‌فرض مخفی است',
	(bool) preg_match( '/data-tara-video-retry[^>]*\bhidden\b/', $html ) );
t( 'spinner پیش‌فرض مخفی است',
	(bool) preg_match( '/data-tara-video-spinner[^>]*\bhidden\b/', $html ) );

/* متنِ جانشین */
t( 'متنِ «پشتیبانی نمی‌کند» برای مرورگرِ ناتوان هست',
	false !== strpos( $html, 'پشتیبانی نمی‌کند' ) );
t( 'لینکِ دریافتِ مستقیم هست', false !== strpos( $html, 'download>دریافت فایل ویدیو' ) );

/* پوستر */
t( 'پوسترِ معتبر روی <video> هست', false !== strpos( $html, 'poster="https://cdn.test/poster.jpg"' ) );
t( 'تصویرِ پوستر با alt="" (تزئینی) هست', false !== strpos( $html, 'alt=""' ) );
t( 'پوستر lazy بارگذاری می‌شود', false !== strpos( $html, 'loading="lazy"' ) );

/* کنترل‌ها */
foreach ( array( 'data-tara-video-play', 'data-tara-video-mute', 'data-tara-video-fs',
	'data-tara-video-settings', 'data-tara-video-seek', 'data-tara-video-pip' ) as $attr ) {
	t( "کنترلِ {$attr} هست", false !== strpos( $html, $attr ) );
}
t( 'نوار پیشرفت aria-label دارد', false !== strpos( $html, 'aria-label="جای پخش ویدیو"' ) );

/* ══════════════════════════════════════════════════════════════════
   ۲) باگِ پوستر: poster=false (نبودِ تصویر شاخص)
   ══════════════════════════════════════════════════════════════════ */
$html_false = tara_video(
	array(
		'sources' => array( '720' => 'https://cdn.test/b.mp4' ),
		'poster'  => false,   /* ← همان چیزی که get_the_post_thumbnail_url() می‌دهد */
		'title'   => 'بدونِ کاور',
	)
);
t( 'poster=false ⇒ HTML تولید شد', '' !== trim( $html_false ) );
t( 'poster=false ⇒ attributeِ poster="" چاپ نشد',
	false === strpos( $html_false, 'poster=""' ),
	'poster="" یافت شد' );
t( 'poster=false ⇒ <img src=""> چاپ نشد',
	! (bool) preg_match( '/<img[^>]+src=""/', $html_false ) );
t( 'poster=false ⇒ هیچ <img> پوستری چاپ نشد',
	false === strpos( $html_false, 'ty-video__poster' ) );

/* ══════════════════════════════════════════════════════════════════
   ۳) آرایهٔ خالی / منبعِ نامعتبر
   ══════════════════════════════════════════════════════════════════ */
t( 'منبعِ خالی ⇒ رشتهٔ خالی', '' === tara_video( array( 'sources' => array() ) ) );
t( 'منبعِ null ⇒ رشتهٔ خالی', '' === tara_video( array( 'sources' => null ) ) );
t( 'رشتهٔ خالی به‌عنوان منبع نادیده گرفته می‌شود',
	'' === tara_video( array( 'sources' => array( '720' => '' ) ) ) );

/* ══════════════════════════════════════════════════════════════════
   ۴) امنیت: URLِ آلوده باید escape شود
   ══════════════════════════════════════════════════════════════════ */
$evil = tara_video(
	array(
		'sources' => array( '720' => 'https://cdn.test/x.mp4"><script>alert(1)</script>' ),
		'title'   => '"><img src=x onerror=alert(1)>',
		'poster'  => 'https://cdn.test/p.jpg" onerror="alert(1)',
	)
);
t( 'تزریقِ <script> در منبع escape شد', false === strpos( $evil, '<script>' ) );
t( 'تزریقِ onerror در عنوان escape شد', false === strpos( $evil, 'onerror=alert(1)>' )
	|| false !== strpos( $evil, '&quot;' ) );
t( 'نقل‌قولِ پوستر escape شد', false === strpos( $evil, '" onerror="alert(1)' )
	|| false !== strpos( $evil, '&quot;' ) );

/* ══════════════════════════════════════════════════════════════════
   ۵) کیفیتِ نامعتبر/کودِ عددی — بدونِ خطا
   ══════════════════════════════════════════════════════════════════ */
$weird = tara_video(
	array(
		'sources' => array(
			'a'  => 'https://cdn.test/w-a.mp4',
			'10' => 'https://cdn.test/w-10.mp4',
			'2'  => 'https://cdn.test/w-2.mp4',
		),
	)
);
t( 'کیفیت‌های غیرعددی بدونِ خطا رندر شدند', '' !== trim( $weird ) );
t( 'ترتیبِ عددی درست است (۱۰ پیش از ۲)',
	( strpos( $weird, 'w-10.mp4' ) ?: PHP_INT_MAX ) < ( strpos( $weird, 'w-2.mp4' ) ?: PHP_INT_MAX ) );

/* ══════════════════════════════════════════════════════════════════
   ۶) اخطارِ PHP در هیچ‌کدام از مسیرها نباید رخ دهد
   ══════════════════════════════════════════════════════════════════ */
t( 'هیچ اخطار/نوتیسِ PHP ثبت نشد', 0 === count( $GLOBALS['t_php_errors'] ),
	implode( ' | ', array_slice( $GLOBALS['t_php_errors'], 0, 3 ) ) );

echo "\nRESULT pass={$GLOBALS['t_pass']} fail={$GLOBALS['t_fail']}\n";
exit( $GLOBALS['t_fail'] === 0 ? 0 : 1 );
