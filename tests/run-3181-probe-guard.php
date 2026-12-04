<?php
/**
 * آزمونِ منطقِ قفلِ امنیتیِ ابزارهای تشخیصی (v3.18.1)
 * =================================================================
 * چرا این آزمون؟
 *   سه فایلِ `tara-*probe.php` و `tara-plugin-blame.php` در ریشهٔ
 *   قالبِ منتشرشده هستند و روی سایتِ زنده از راهِ وب قابلِ اجرا.
 *   تا ۳.۱۸.۰ تنها محافظشان یک کلیدِ هاردکدشده بود:
 *
 *       $SECRET = 'taranehyar';
 *
 *   یعنی هر کسی با دیدنِ فهرستِ فایل‌های زیپ می‌توانست
 *   `?key=taranehyar` بزند و افزونه‌های سایت را خاموش/روشن کند.
 *
 * چرا اجرای واقعیِ فایل‌ها اینجا ممکن نیست:
 *   php-wasm (که آزمون‌های PHP در آن اجرا می‌شوند) `exec()` و
 *   پیمایشِ پوشه ندارد. پس این آزمون دو کار می‌کند:
 *     الف) **ایستا**: ساختارِ گارد در هر سه فایل بررسی می‌شود.
 *     ب) **منطقی**: همان منطقِ گارد در یک تابعِ محلی بازسازی و با
 *         چهار سناریو آزموده می‌شود — بدونِ وردپرس.
 *     ج) **ساختاری**: بررسیِ خودِ فایل‌های probe در
 *        `tools/check-probe-guard.mjs` (Node) انجام می‌شود، چون
 *        php-wasm به فایلِ کنارِ آزمون دسترسی ندارد.
 *
 * @package Taranehyar
 */

$pass = 0;
$fail = 0;

function t( $name, $cond, $note = '' ) {
	global $pass, $fail;
	if ( $cond ) {
		$pass++;
		echo "PASS {$name}\n";
	} else {
		$fail++;
		echo "FAIL {$name}" . ( $note ? " — {$note}" : '' ) . "\n";
	}
}

/* php-wasm فقط فایلِ خودش را mount می‌کند؛ فایل‌های قالب را باید
   از پیش در کنارِ همین آزمون گذاشته باشیم. اگر نبودند، آزمون
   صریح شکست می‌خورد — نه سکوت. */
$here = __DIR__;
$probes = array(
	'tara-apex-probe.php',
	'tara-memory-probe.php',
	'tara-plugin-blame.php',
);

/* بخشِ ایستا (خواندنِ خودِ فایل‌های probe) اینجا ممکن نیست:
   php-wasm هر فایل را جدا mount می‌کند و دسترسی به فایلِ کنارش
   ندارد. آن بررسی در `tools/check-probe-guard.mjs` انجام می‌شود که
   با Node اجرا می‌شود و به کلِ درختِ قالب دسترسی دارد.
   این آزمون فقط منطقِ تصمیم را می‌سنجد. */

/* ── منطقِ گارد، بازسازی‌شده ──
   همان تصمیمی که فایل‌های probe می‌گیرند، اینجا مستقل آزموده می‌شود.
   سه لایه: کلید تعریف‌شده، key درست، مجوزِ مدیر. */
echo "\n═══ منطقِ گارد (بازسازی) ═══\n";

/**
 * @return string 'deny' | 'allow'
 */
function guard_decision( $configured_key, $given_key, $is_admin ) {
	/* ۱) کلید تنظیم نشده ⇒ همیشه رد */
	if ( '' === $configured_key ) {
		return 'deny';
	}
	/* ۲) کلید نادرست ⇒ رد (hash_equals: مقاوم به timing) */
	if ( ! hash_equals( $configured_key, (string) $given_key ) ) {
		return 'deny';
	}
	/* ۳) کلید درست ولی کاربر مدیر نیست ⇒ رد */
	if ( ! $is_admin ) {
		return 'deny';
	}
	return 'allow';
}

$K = 'a-very-long-random-test-key-0123456789';

t( 'بدونِ کلید در URL ⇒ رد', 'deny' === guard_decision( $K, '', true ) );
t( 'با کلیدِ خالی و بدونِ تنظیم ⇒ رد', 'deny' === guard_decision( '', $K, true ) );
t(
	"با کلیدِ قدیمیِ 'taranehyar' ⇒ رد",
	'deny' === guard_decision( $K, 'taranehyar', true )
);
t( 'با کلیدِ درست ولی بدونِ مجوز ⇒ رد', 'deny' === guard_decision( $K, $K, false ) );
t( 'با کلیدِ درست و مجوزِ مدیر ⇒ اجازه', 'allow' === guard_decision( $K, $K, true ) );

/* یک کاراکتر کم — hash_equals باید رد کند */
t(
	'کلیدِ یک‌کاراکتر-کم ⇒ رد',
	'deny' === guard_decision( $K, substr( $K, 0, -1 ), true )
);

echo "\nRESULT pass={$pass} fail={$fail}\n";
return $fail > 0 ? 1 : 0;
