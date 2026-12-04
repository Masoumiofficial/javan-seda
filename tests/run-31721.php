<?php
/**
 * آزمونِ ۳.۱۷.۲۱ — نمایشِ فهرستِ آهنگ‌های آلبوم روی خودِ صفحه
 * ==========================================================================
 * پیش از این، نامِ قطعه‌ها فقط داخلِ پاپ‌آپِ «فهرست پخش» دیده می‌شد و
 * آن هم مشروط به اجرای JS. کاربر می‌خواست نگاهِ اولِ صفحه خودِ آلبوم
 * باشد: ۱۰ ردیف با نام و هر دو کیفیت (۱۲۸/۳۲۰)، قابلِ کلیک.
 *
 * این فایل همان زنجیرهٔ واقعی را می‌سنجد:
 *   ACF (دارای have_rows/get_sub_field) → single.php → $tara_tracks
 *   → tara_album_tracks_section() → HTML
 *
 * اجرا: node tools/run-31721.mjs
 *
 * @package Taranehyar
 */

$GLOBALS['t_pass'] = 0;
$GLOBALS['t_fail'] = 0;

function t( $name, $cond, $note = '' ) {
	if ( $cond ) { $GLOBALS['t_pass']++; echo "PASS {$name}\n"; }
	else { $GLOBALS['t_fail']++; echo "FAIL {$name}" . ( '' !== $note ? " — {$note}" : '' ) . "\n"; }
}

/* ---------- پیکربندیِ دادهٔ واقعی (پست ۲۳۳۲۰) ---------- */
$base = 'https://dl.ahangban.ir/album/m/mohsen-chavoshi/Mohsen%20Chavoshi%20-%20Parchame%20Sefid';
$seed = array(
	array( 'پرچم سفید', 'Parchame Sefid', '01' ),
	array( 'خوان هفتصد', 'Khane Haftsad', '02' ),
	array( 'خواب بعد از ظهر', 'Khabe Bad Az Zohr', '03' ),
	array( 'جوابم نکن', 'Javabam Nakon', '04' ),
	array( 'هر روز پاییزه', 'Har Rooz Payize', '05' ),
	array( 'قطار', 'Ghatar', '06' ),
	array( 'با من بمون', 'Ba Man Bemon', '07' ),
	array( 'تقاص', 'Teghes', '08' ),
	array( 'مردم آزار', 'Mardom Azar', '09' ),
	array( 'بگو مگو', 'Bego Mego', '10' ),
);

$GLOBALS['t_rows'] = array();
foreach ( $seed as $i => $s ) {
	$GLOBALS['t_rows'][] = array(
		'song_names'   => $s[0],
		'albumlink128' => $base . '/%5B128%5D/' . $s[2] . '.%20Mohsen%20Chavoshi%20-%20' . $s[1] . '%20%5B128%5D.mp3',
		'albumlink320' => $base . '/%5B320%5D/' . $s[2] . '.%20Mohsen%20Chavoshi%20-%20' . $s[1] . '%20%5B320%5D.mp3',
	);
}

/* ---------- بدل‌های وردپرس ---------- */
$GLOBALS['t_ptr'] = -1;
$GLOBALS['t_continue'] = 0;

function have_rows( $key ) {
	if ( 'album' !== $key ) { return false; }
	return ( $GLOBALS['t_ptr'] + 1 ) < count( $GLOBALS['t_rows'] );
}
function the_row() { $GLOBALS['t_ptr']++; }
function get_sub_field( $key ) {
	$r = $GLOBALS['t_rows'][ $GLOBALS['t_ptr'] ] ?? array();
	return isset( $r[ $key ] ) ? $r[ $key ] : null;
}
function get_the_ID() { return 23320; }
function get_permalink() { return 'https://ahangban.ir/mohsen-chavoshi-parchame-sefid-album/'; }
function has_post_thumbnail() { return false; }
function get_the_post_thumbnail_url() { return ''; }
function is_ssl() { return true; }
function wp_parse_args( $a, $d ) { return array_merge( $d, (array) $a ); }
function wp_unique_id( $p = '' ) { static $i = 0; return $p . ( ++$i ); }
function wp_json_encode( $d, $f = 0 ) { return json_encode( $d, $f ); }
function esc_html( $s ) { return htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8' ); }
function esc_attr( $s ) { return htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8' ); }
function esc_url( $s ) { return htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8' ); }
function tara_track_cover() { return ''; }
function tara_have_rows( $key ) { return have_rows( $key ); }
function tara_the_row() { the_row(); }
/* نامِ متغیرهای پیش‌فرضِ single.php که بلوک به آن‌ها تکیه می‌کند */
$GLOBALS['taranehyar_artist'] = 'محسن چاوشی';
$GLOBALS['taranehyar_song']   = 'پرچم سفید';
$taranehyar_artist = 'محسن چاوشی';
$taranehyar_song   = 'پرچم سفید';
function tara_sub_value( $key, $fallback = '' ) {
	$v = get_sub_field( $key );
	if ( is_array( $v ) ) { $v = isset( $v['url'] ) && is_scalar( $v['url'] ) ? $v['url'] : ''; }
	if ( ! is_scalar( $v ) || is_bool( $v ) ) { return $fallback; }
	$v = trim( strip_tags( (string) $v ) );
	return ( '' !== $v ) ? $v : $fallback;
}
function tara_safe_media_src( $url ) {
	$url = trim( (string) $url );
	return preg_match( '#^(https?:)?//#i', $url ) ? $url : '';
}
function tara_fa_number( $n ) {
	return strtr( (string) $n, array( '0'=>'۰','1'=>'۱','2'=>'۲','3'=>'۳','4'=>'۴','5'=>'۵','6'=>'۶','7'=>'۷','8'=>'۸','9'=>'۹' ) );
}
function tara_player( $args ) { return '<!--player-->'; }

$root = getenv( 'TARA_ROOT' );

/* ---------- ۱) استخراجِ تابعِ سکشن از فایلِ واقعی ---------- */
$ui = file_get_contents( $root . '/taranehyar/inc/tara-ui.php' );
$start = strpos( $ui, "if ( ! function_exists( 'tara_album_tracks_section' ) ) {" );
$end   = strpos( $ui, "if ( ! function_exists( 'tara_fa_number' ) ) {", (int) $start );
t( 'تابعِ tara_album_tracks_section در inc/tara-ui.php هست', false !== $start );
t( 'بلوکِ تابع با تابعِ بعدی مرز دارد', false !== $end && $end > $start );
if ( false !== $start && false !== $end ) {
	eval( substr( $ui, $start, $end - $start ) );
}
t( 'تابع پس از استخراج قابلِ فراخوانی است', function_exists( 'tara_album_tracks_section' ) );

/* ---------- ۲) استخراجِ منطقِ ساختِ صف از single.php ---------- */
$single = file_get_contents( $root . '/taranehyar/single.php' );
$s_begin = strpos( $single, '$tara_tracks     = array();' );
$s_end   = strpos( $single, 'if ( empty( $tara_tracks ) && function_exists', (int) $s_begin );
t( 'بلوکِ ساختِ صف در single.php پیدا شد', false !== $s_begin && false !== $s_end );

$tracks = array();
if ( false !== $s_begin && false !== $s_end ) {
	$block = substr( $single, $s_begin, $s_end - $s_begin );
	/* متغیرهای همسایه که بلوک به آن‌ها تکیه می‌کند */
	$tara_cover_big  = '';
	$tara_cover_full = '';
	$tara_artist_big = $GLOBALS['taranehyar_artist'];
	$tara_song_big   = $GLOBALS['taranehyar_song'];
	$tara_link_big   = get_permalink();
	eval( $block );
	$tracks = isset( $tara_tracks ) ? $tara_tracks : array();
}

t( '۱۰ قطعه از ACF ساخته شد', 10 === count( $tracks ), 'count=' . count( $tracks ) );

/* ---------- ۳) هر قطعه هر دو کیفیت را دارد ---------- */
$with320 = 0; $with128 = 0;
foreach ( $tracks as $tr ) {
	if ( ! empty( $tr['src_320'] ) ) { $with320++; }
	if ( ! empty( $tr['src_128'] ) ) { $with128++; }
}
t( 'همهٔ ۱۰ قطعه src_320 دارند', 10 === $with320, "count={$with320}" );
t( 'همهٔ ۱۰ قطعه src_128 دارند', 10 === $with128, "count={$with128}" );
t( 'src پخش = کیفیت ۳۲۰', $tracks[0]['src'] === $tracks[0]['src_320'] );
t( 'عنوانِ فارسی حفظ شد', 'پرچم سفید' === $tracks[0]['title'], $tracks[0]['title'] );

/* ---------- ۴) رندرِ سکشن ---------- */
$html = tara_album_tracks_section( $tracks, array( 'album' => 'پرچم سفید' ) );

t( 'سکشن خروجی دارد', strlen( $html ) > 2000, 'len=' . strlen( $html ) );
t( '۱۰ ردیف رندر شد', 10 === substr_count( $html, 'class="ty-album__row"' ) );
t( 'ساختار جدول است', false !== strpos( $html, '<table class="ty-album__table">' ) );
t( 'سربرگ ستون‌ها هست', false !== strpos( $html, '<th scope="col">نام اثر</th>' ) );
t( 'استایل درون‌خطی همراه HTML است', false !== strpos( $html, '<style class="ty-album__style">' ) );
t( '۱۱ دکمهٔ پخش (۱۰ ردیف + پخشِ همه)', 11 === substr_count( $html, 'data-tara-track-play' ) );
t( 'دکمهٔ «پخش همه» هست', false !== strpos( $html, 'ty-album__playall' ) );
/* شمارش فقط روی <a>ها: نامِ کلاس در CSSِ درون‌خطی هم تکرار می‌شود */
t( '۱۰ لینک ۳۲۰', 10 === preg_match_all( '#<a[^>]*ty-album__dl--320#', $html ) );
t( '۱۰ لینک ۱۲۸', 10 === preg_match_all( '#<a[^>]*ty-album__dl--128#', $html ) );

/* هر ۱۰ نامِ آهنگ در HTML هست */
$names_found = 0;
foreach ( $seed as $s ) {
	if ( false !== strpos( $html, '>' . $s[0] . '<' ) ) { $names_found++; }
}
t( 'هر ۱۰ نامِ آهنگ در HTML هست', 10 === $names_found, "found={$names_found}" );

/* آدرس‌ها واقعاً همان آدرس‌های ACF‌اند (escape فقط & را عوض می‌کند) */
$hrefs = array();
if ( preg_match_all( '#href="([^"]+)"#', $html, $m ) ) {
	$hrefs = array_map( 'html_entity_decode', $m[1] );
}
t( '۲۰ لینکِ دانلود در href هست', 20 === count( $hrefs ), 'count=' . count( $hrefs ) );
t( 'آدرسِ ۳۲۰ِ قطعهٔ اول درست است',
	in_array( $tracks[0]['src_320'], $hrefs, true ) ? true : false );
t( 'آدرسِ ۱۲۸ِ قطعهٔ اول درست است',
	in_array( $tracks[0]['src_128'], $hrefs, true ) ? true : false );

/* ---------- ۵) امنیت و دسترس‌پذیری ---------- */
t( 'همهٔ لینک‌ها download دارند', substr_count( $html, 'download' ) >= 20 );
t( 'a11y: هر ۱۰ دکمهٔ پخش aria-label دارند', 10 === substr_count( $html, 'aria-label="پخش ' ) );
t( 'سکشن dir=rtl دارد', false !== strpos( $html, 'dir="rtl"' ) );
t( 'JSON صف در سکشن هست', false !== strpos( $html, 'class="ty-album__data"' ) );
t( 'تعداد در JSON با ردیف‌ها می‌خواند',
	count( json_decode( preg_replace( '#^.*?<script[^>]*>|</script>.*$#s', '', $html ), true ) ?: array() ) === 10 );

/* ---------- ۶) حالتِ تک‌قطعه‌ای: سکشن نباید بیاید ---------- */
$one = tara_album_tracks_section( array( $tracks[0] ), array( 'album' => 'x' ) );
t( 'با یک قطعه، سکشن چاپ نمی‌شود', '' === $one );

/* ---------- ۷) دادهٔ ناقص: ردیفِ بی‌آدرس حذف می‌شود، بقیه می‌مانند ---------- */
$broken = $tracks;
$broken[3]['src'] = '';
$broken[3]['src_320'] = '';
$broken[3]['src_128'] = '';
$html2 = tara_album_tracks_section( $broken, array( 'album' => 'x' ) );
t( 'ردیفِ بی‌آدرس رندر نمی‌شود', 9 === substr_count( $html2, 'class="ty-album__row"' ),
	'rows=' . substr_count( $html2, 'class="ty-album__row"' ) );
t( 'بقیهٔ ۹ ردیف سالم‌اند', 9 === preg_match_all( '#<a[^>]*ty-album__dl--320#', $html2 ) );

/* ---------- ۸) قطعه‌ای که فقط یک کیفیت دارد ----------
 * خواستهٔ صریح: جدول **همیشه** هر دو ستون را دارد. اگر کیفیتی نبود،
 * به‌جای حذفِ ستون (که چیدمانِ بقیهٔ ردیف‌ها را به‌هم می‌ریخت) یک
 * خطِ تیره «—» می‌نشیند. پس تعداد <a> یک کم است ولی ستون سرجایش.
 */
$same = array(
	$tracks[0],
	array_merge( $tracks[1], array( 'src_128' => '' ) ),
);
$html3 = tara_album_tracks_section( $same, array( 'album' => 'x' ) );
t( 'قطعهٔ بی‌کیفیت، لینک ۱۲۸ ندارد', 1 === preg_match_all( '#<a[^>]*ty-album__dl--128#', $html3 ) );
t( 'جای خالی با خط تیره پر می‌شود', false !== strpos( $html3, 'ty-album__na' ) );

/* ---------- ۹) امنیتِ پروتکل ---------- */
$evil = array( $tracks[0], array_merge( $tracks[1], array(
	'src' => 'javascript:alert(1)', 'src_320' => '', 'src_128' => '',
) ) );
$html4 = tara_album_tracks_section( $evil, array( 'album' => 'x' ) );
t( 'آدرسِ javascript: نه در HTML و نه در JSON صف نیست', false === strpos( $html4, 'javascript:' ) );
t( 'با یک قطعهٔ سالم و یک قطعهٔ آلوده، سکشن تک‌قطعه می‌شود و چاپ نمی‌شود', '' === $html4 );

/* ---------- ۱۰) در single.php هم صدا زده می‌شود ---------- */
t( 'single.php تابع را صدا می‌زند', false !== strpos( $single, 'tara_album_tracks_section(' ) );
t( 'single.php بعد از پلیر است',
	strpos( $single, 'tara_album_tracks_section(' ) > strpos( $single, 'tara_player(' ) );

/* ---------- ۱۱) فایل‌های CSS/JS ---------- */
$css = file_get_contents( $root . '/taranehyar/css/tara-ui.css' );
$js  = file_get_contents( $root . '/taranehyar/js/tara-player.js' );

t( 'CSS: سکشن با توکنِ --ab-surface سطح می‌گیرد',
	false !== strpos( $html, '--ta-surface: var(--ab-surface' ) );
t( 'CSS: حالتِ شب سطحِ تیره دارد', false !== strpos( $html, 'html[data-tara-night="1"] .ty-album' ) );
t( 'CSS: ریسپانسیو برای موبایل هست', false !== strpos( $html, '@media (max-width: 560px)' ) );
t( 'JS: TrackSection تعریف شده', false !== strpos( $js, 'function TrackSection(' ) );
t( 'JS: در boot() وصل می‌شود',
	1 === preg_match( '#var sections = document\.querySelectorAll\(\'\[data-tara-track-section\]\'#', $js ) );
t( 'JS: در rebindAfterNav هم وصل می‌شود', 2 === substr_count( $js, 'TrackSection(sections[s])' ) + substr_count( $js, 'TrackSection(sections[s]);' ) - 1
	|| substr_count( $js, 'TrackSection(' ) >= 3 );

/* ---------- ۱۲) نسخه ----------
   v3.18.0 — این آزمون تاریخِ ۳.۱۷.۲۱ را به‌عنوان «کف» می‌سنجد، نه
   نسخهٔ دقیق. قفل‌کردن روی یک شمارهٔ خاص باعث می‌شد هر انتشارِ بعدی
   این آزمونِ *قابلیت* را قرمز کند — در حالی که چیزِ کاربری نشکسته
   بود. آنچه اهمیت دارد این است که نسخه از ۳.۱۷.۲۱ عقب نرود. */
$style = file_get_contents( $root . '/taranehyar/style.css' );
preg_match( '/Version:\s*([0-9.]+)/', $style, $m );
$tara_ver = isset( $m[1] ) ? $m[1] : '';
t( 'نسخه ۳.۱۷.۲۱ یا بالاتر است', '' !== $tara_ver && version_compare( $tara_ver, '3.17.21', '>=' ), $tara_ver );

$GLOBALS['t_rows'] = array();
echo "\nRESULT pass={$GLOBALS['t_pass']} fail={$GLOBALS['t_fail']}\n";
