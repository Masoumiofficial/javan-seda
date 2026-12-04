<?php
/**
 * آزمونِ رفتاریِ add_sections() — v3.17.18
 * ==========================================================================
 * تستِ run-31718.php فقط وجودِ محافظت را در سورس می‌سنجد (ایستا).
 * این فایل خودِ تابع را با یک کلاسِ واقعی اجرا می‌کند و می‌شمارد
 * چند بار `add_settings_section` صدا زده شد و آیا هشداری داد یا نه.
 *
 * اجرا: node tools/run-31718-behavior.mjs
 *
 * @package Taranehyar
 */

$GLOBALS['bh_sections'] = array();
$GLOBALS['bh_warnings'] = array();
$GLOBALS['bh_pass']     = 0;
$GLOBALS['bh_fail']     = 0;

/* ---- شبیه‌سازیِ وردپرس ---------------------------------------------- */

if ( ! function_exists( 'add_settings_section' ) ) {
	/**
	 * جایگزینِ وردپرس.
	 *
	 * @param string   $id       شناسه.
	 * @param string   $title    عنوان.
	 * @param callable $callback تابع.
	 * @param string   $page     صفحه.
	 * @return void
	 */
	function add_settings_section( $id, $title, $callback, $page ) {
		$GLOBALS['bh_sections'][] = array(
			'id'    => $id,
			'title' => $title,
			'page'  => $page,
		);
	}
}

if ( ! function_exists( '__' ) ) {
	/**
	 * ترجمهٔ ساختگی.
	 *
	 * @param string $s متن.
	 * @return string
	 */
	function __( $s ) {
		return $s;
	}
}

if ( ! function_exists( 'esc_attr' ) ) {
	/**
	 * فرارِ ساختگی.
	 *
	 * @param string $s متن.
	 * @return string
	 */
	function esc_attr( $s ) {
		return htmlspecialchars( (string) $s, ENT_QUOTES );
	}
}

if ( ! function_exists( 'esc_html' ) ) {
	/**
	 * فرارِ ساختگی.
	 *
	 * @param string $s متن.
	 * @return string
	 */
	function esc_html( $s ) {
		return htmlspecialchars( (string) $s, ENT_QUOTES );
	}
}

/**
 * گرفتنِ هشدارهای PHP به‌جای چاپ‌شدن.
 *
 * @param int    $no   شماره.
 * @param string $str  متن.
 * @param string $file فایل.
 * @param int    $line خط.
 * @return bool
 */
function bh_err( $no, $str, $file, $line ) {
	$GLOBALS['bh_warnings'][] = $str . ' @ ' . basename( (string) $file ) . ':' . $line;
	return true;
}
set_error_handler( 'bh_err' );

/* ---- استخراجِ کلاس از فایلِ واقعی ---------------------------------- */

$src_file = dirname( __DIR__ ) . '/taranehyar/inc/option-tree/includes/ot-settings-api.php';

if ( ! file_exists( $src_file ) ) {
	echo "FAIL  فایل ot-settings-api.php پیدا نشد: $src_file\n";
	exit( 1 );
}

$src = file_get_contents( $src_file );

/* فقط تابع add_sections را برمی‌داریم و در یک کلاسِ آزمایشی می‌گذاریم.
   این کار باعث می‌شود بقیهٔ کلاس (که به وردپرسِ کامل نیاز دارد) بار نشود. */
$start = strpos( $src, 'public function add_sections()' );
if ( false === $start ) {
	echo "FAIL  تابع add_sections در سورس پیدا نشد\n";
	exit( 1 );
}

/* پیدا کردنِ پایانِ تابع با شمارشِ آکولاد */
$i     = strpos( $src, '{', $start );
$depth = 0;
$end   = $i;
$len   = strlen( $src );
for ( ; $i < $len; $i++ ) {
	if ( '{' === $src[ $i ] ) {
		$depth++;
	} elseif ( '}' === $src[ $i ] ) {
		$depth--;
		if ( 0 === $depth ) {
			$end = $i;
			break;
		}
	}
}
$body = substr( $src, $start, $end - $start + 1 );

/* کلاسِ آزمایشی با همان متد */
$class_code = "
class Bh_OT {
	public \$options = array();
	public \$pages = array();
	public \$sections_map = array();

	public function get_pages( \$option ) {
		return isset( \$option['pages'] ) ? \$option['pages'] : false;
	}

	public function get_sections( \$page ) {
		if ( ! is_array( \$page ) || empty( \$page['sections'] ) ) {
			return false;
		}
		return \$page['sections'];
	}

	public function display_section() {}

	$body
}
";

eval( $class_code ); // phpcs:ignore

/* ---- اجرای سناریوها -------------------------------------------------- */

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
		$GLOBALS['bh_pass']++;
		echo "PASS  $name\n";
	} else {
		$GLOBALS['bh_fail']++;
		echo "FAIL  $name" . ( '' !== $note ? "  ← $note" : '' ) . "\n";
	}
}

/**
 * اجرای یک سناریو.
 *
 * @param array $options مقدار options.
 * @return array{count:int,warnings:array}
 */
function bh_run( $options ) {
	$GLOBALS['bh_sections'] = array();
	$GLOBALS['bh_warnings'] = array();

	$o          = new Bh_OT();
	$o->options = $options;

	/* متد private نیست، پس از بیرون صدا می‌زنیم */
	$o->add_sections();

	return array(
		'count'    => count( $GLOBALS['bh_sections'] ),
		'sections' => $GLOBALS['bh_sections'],
		'warnings' => $GLOBALS['bh_warnings'],
	);
}

echo "══════════════════════════════════════════════════════════════\n";
echo "  آزمونِ رفتاریِ add_sections() — ۳.۱۷.۱۸\n";
echo "══════════════════════════════════════════════════════════════\n\n";

/* ── سناریو ۱: حالتِ سالم ───────────────────────────────────────── */
$r = bh_run(
	array(
		array(
			'pages' => array(
				array(
					'menu_slug' => 'ot-theme-options',
					'sections'  => array(
						array( 'id' => 'general', 'title' => 'عمومی' ),
						array( 'id' => 'player', 'title' => 'پلیر' ),
					),
				),
			),
		),
	)
);
b( 'سالم: هر دو بخش ثبت شد', 2 === $r['count'], 'ثبت‌شده: ' . $r['count'] );
b( 'سالم: هشداری نداد', 0 === count( $r['warnings'] ), implode( ' | ', $r['warnings'] ) );
b( 'سالم: menu_slug درست منتقل شد', 'ot-theme-options' === $r['sections'][0]['page'] );
b( 'سالم: عنوان درست منتقل شد', 'عمومی' === $r['sections'][0]['title'] );

/* ── سناریو ۲: عنصر false — همان خطای پروداکشن ─────────────────── */
$r = bh_run(
	array(
		array(
			'pages' => array(
				array(
					'menu_slug' => 'ot-theme-options',
					'sections'  => array(
						array( 'id' => 'general', 'title' => 'عمومی' ),
						false,      /* ← مقصرِ اصلی */
						array( 'id' => 'player', 'title' => 'پلیر' ),
					),
				),
			),
		),
	)
);
b( 'عنصر false: دو بخشِ سالم ثبت شد', 2 === $r['count'], 'ثبت‌شده: ' . $r['count'] );
b( 'عنصر false: هیچ هشداری نداد', 0 === count( $r['warnings'] ), implode( ' | ', $r['warnings'] ) );
b(
	'عنصر false: شناسه‌های ثبت‌شده درست‌اند',
	array( 'general', 'player' ) === array_column( $r['sections'], 'id' ),
	implode( ',', array_column( $r['sections'], 'id' ) )
);

/* ── سناریو ۳: عنصر null ────────────────────────────────────────── */
$r = bh_run(
	array(
		array(
			'pages' => array(
				array(
					'menu_slug' => 'ot-theme-options',
					'sections'  => array( null, array( 'id' => 'general', 'title' => 'عمومی' ) ),
				),
			),
		),
	)
);
b( 'عنصر null: یک بخشِ سالم ثبت شد', 1 === $r['count'] );
b( 'عنصر null: هشداری نداد', 0 === count( $r['warnings'] ), implode( ' | ', $r['warnings'] ) );

/* ── سناریو ۴: عنصر بدون id ────────────────────────────────────── */
$r = bh_run(
	array(
		array(
			'pages' => array(
				array(
					'menu_slug' => 'ot-theme-options',
					'sections'  => array(
						array( 'title' => 'بدون شناسه' ),
						array( 'id' => 'player', 'title' => 'پلیر' ),
					),
				),
			),
		),
	)
);
b( 'بدون id: فقط یکی ثبت شد', 1 === $r['count'], 'ثبت‌شده: ' . $r['count'] );
b( 'بدون id: هشداری نداد', 0 === count( $r['warnings'] ), implode( ' | ', $r['warnings'] ) );
b( 'بدون id: شناسهٔ ثبت‌شده player است', 'player' === $r['sections'][0]['id'] );

/* ── سناریو ۵: sections = false ────────────────────────────────── */
$r = bh_run(
	array(
		array(
			'pages' => array(
				array( 'menu_slug' => 'ot-theme-options', 'sections' => false ),
			),
		),
	)
);
b( 'sections=false: صفر ثبت شد', 0 === $r['count'] );
b( 'sections=false: هشداری نداد', 0 === count( $r['warnings'] ), implode( ' | ', $r['warnings'] ) );

/* ── سناریو ۶: صفحه بدون menu_slug ─────────────────────────────── */
$r = bh_run(
	array(
		array(
			'pages' => array(
				array( 'sections' => array( array( 'id' => 'general', 'title' => 'عمومی' ) ) ),
				array( 'menu_slug' => 'ok', 'sections' => array( array( 'id' => 'x', 'title' => 'X' ) ) ),
			),
		),
	)
);
b( 'بدون menu_slug: صفحه رد شد', 1 === $r['count'], 'ثبت‌شده: ' . $r['count'] );
b( 'بدون menu_slug: هشداری نداد', 0 === count( $r['warnings'] ), implode( ' | ', $r['warnings'] ) );

/* ── سناریو ۷: title غایب — باید رشتهٔ خالی بدهد، نه هشدار ─────── */
$r = bh_run(
	array(
		array(
			'pages' => array(
				array(
					'menu_slug' => 'ot-theme-options',
					'sections'  => array( array( 'id' => 'only_id' ) ),
				),
			),
		),
	)
);
b( 'بدون title: ثبت شد', 1 === $r['count'] );
b( 'بدون title: هشداری نداد', 0 === count( $r['warnings'] ), implode( ' | ', $r['warnings'] ) );
b( 'بدون title: عنوان رشتهٔ خالی است', '' === $r['sections'][0]['title'] );

/* ── سناریو ۸: id عددی ──────────────────────────────────────────── */
$r = bh_run(
	array(
		array(
			'pages' => array(
				array(
					'menu_slug' => 'ot-theme-options',
					'sections'  => array( array( 'id' => 42, 'title' => 'عدد' ) ),
				),
			),
		),
	)
);
b( 'id عددی: ثبت شد', 1 === $r['count'] );
b( 'id عددی: به رشته تبدیل شد', '42' === $r['sections'][0]['id'], var_export( $r['sections'][0]['id'], true ) );

/* ── سناریو ۹: کلِ options خالی ─────────────────────────────────── */
$r = bh_run( array() );
b( 'options خالی: صفر ثبت، بدون هشدار', 0 === $r['count'] && 0 === count( $r['warnings'] ) );

/* ---- خلاصه -------------------------------------------------------- */

restore_error_handler();

echo "\n══════════════════════════════════════════════════════════════\n";
echo '  نتیجه: ' . $GLOBALS['bh_pass'] . ' موفق، ' . $GLOBALS['bh_fail'] . " ناموفق\n";
echo "══════════════════════════════════════════════════════════════\n";

exit( $GLOBALS['bh_fail'] > 0 ? 1 : 0 );
