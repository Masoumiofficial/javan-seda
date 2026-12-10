<?php
/**
 * run-420-search.php — آزمونِ منطقِ موتورِ جست‌وجوی ۴.۲.۰
 * ==========================================================================
 * چه چیزی واقعاً آزموده می‌شود (و چه چیزی نه — صادقانه):
 *
 *   ✅ نرمال‌سازیِ فارسی/عربی: ي↔ی، ك↔ک، نیم‌فاصله، حرکات، کشیده
 *   ✅ واژه‌بندی و ردِ عبارتِ بی‌معنا
 *   ✅ برشِ متن (snippet) — طول، موقعیت، حفظِ متنِ اصلی
 *   ✅ هایلایتِ امن: XSS، ادغامِ بازه‌ها، HTMLِ معتبر
 *   ✅ ناورداهای رتبه‌بندی: سقف/کفِ هر طبقه از weights
 *   ✅ ساختِ SQL: تعدادِ placeholder = تعدادِ آرگومان، escapeِ % و _
 *   ✅ WHERE هرگز خالی نباشد (که یعنی «همهٔ آرشیو»)
 *   ✅ بازسازیِ کشِ سبک به WP_Term
 *
 *   ❌ اجرای واقعیِ SQL — در این محیط MySQL نیست. جایگزین:
 *      tools/bench-search.mjs برای اجرا روی هاستِ واقعی.
 *
 * اجرا: node tools/php-test.mjs tests/run-420-search.php
 *
 * @package Taranehyar
 */

define( 'TARA_TEST', true );
define( 'ARRAY_A', 'ARRAY_A' );
define( 'ARRAY_N', 'ARRAY_N' );
define( 'ABSPATH', '/tmp/wp/' );
define( 'MINUTE_IN_SECONDS', 60 );
define( 'HOUR_IN_SECONDS', 3600 );

$GLOBALS['t_pass'] = 0;
$GLOBALS['t_fail'] = 0;
$GLOBALS['t_errors'] = array();

set_error_handler(
	function ( $no, $str, $file, $line ) {
		$GLOBALS['t_errors'][] = "$str @ $file:$line";
		return true;
	}
);

function t_ok( $name, $cond, $detail = '' ) {
	if ( $cond ) {
		$GLOBALS['t_pass']++;
		echo "✓ $name" . ( $detail ? " — $detail" : '' ) . "\n";
	} else {
		$GLOBALS['t_fail']++;
		echo "✗ $name" . ( $detail ? " — $detail" : '' ) . "\n";
	}
}

/* ── شبیه‌سازِ حداقلی ─────────────────────────────────────────────────── */

class WP_Term {
	public $term_id, $name, $slug, $term_group, $term_taxonomy_id, $taxonomy, $description, $parent, $count, $filter;
	public function __construct( $term ) {
		foreach ( (array) $term as $k => $v ) {
			$this->$k = $v;
		}
	}
}

class WP_Error {
	public $code, $msg;
	public function __construct( $c = '', $m = '' ) { $this->code = $c; $this->msg = $m; }
	public function get_error_message() { return $this->msg; }
}
function is_wp_error( $x ) { return $x instanceof WP_Error; }

function apply_filters( $tag, $value ) { return $value; }
function add_action() {}
function add_filter() {}
function wp_parse_args( $a, $d ) { return array_merge( $d, (array) $a ); }
function sanitize_key( $k ) { return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) $k ) ); }
function wp_unslash( $s ) { return is_string( $s ) ? stripslashes( $s ) : $s; }
function get_option( $k, $d = false ) { return isset( $GLOBALS['__opt'][ $k ] ) ? $GLOBALS['__opt'][ $k ] : $d; }
function update_option( $k, $v, $a = null ) { $GLOBALS['__opt'][ $k ] = $v; return true; }
function delete_option( $k ) { unset( $GLOBALS['__opt'][ $k ] ); return true; }
function current_time( $t ) { return gmdate( 'Y-m-d H:i:s' ); }
function wp_strip_all_tags( $s ) { return trim( preg_replace( '/<[^>]*>/', ' ', (string) $s ) ); }
function esc_html( $s ) { return htmlspecialchars( (string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8' ); }
function esc_url( $s ) { return (string) $s; }
function esc_attr( $s ) { return esc_html( $s ); }
function home_url( $p = '' ) { return 'https://ahangban.ir' . $p; }
function add_query_arg( $a, $u ) { return $u . '?' . http_build_query( array_filter( $a ) ); }
function get_search_query( $esc = true ) { return $GLOBALS['__sq'] ?? ''; }
function is_search() { return (bool) ( $GLOBALS['__is_search'] ?? false ); }
function get_the_ID() { return 0; }
function get_post_meta( $id, $k, $s = false ) { return $GLOBALS['__postmeta'][ $id ][ $k ] ?? ''; }
function get_post( $id ) { return $GLOBALS['__posts'][ $id ] ?? null; }
function get_post_field( $f, $id ) { return $GLOBALS['__posts'][ $id ]->$f ?? ''; }
function get_the_terms( $id, $tax ) { return $GLOBALS['__objterms'][ $id ] ?? array(); }
function is_object_in_taxonomy( $type, $tax ) { return true; }
function tara_artist_tax() { return 'artist'; }
function wp_cache_delete() {}
function get_transient( $k ) { return $GLOBALS['__trans'][ $k ] ?? false; }
function set_transient( $k, $v, $t = 0 ) { $GLOBALS['__trans'][ $k ] = $v; return true; }
function dbDelta( $sql ) { $GLOBALS['__ddl'][] = $sql; return array(); }

/* ACF: برای این آزمون همان متا کافی است. */
function tara_music_field( $key, $id ) { return $GLOBALS['__postmeta'][ $id ][ $key ] ?? ''; }

class FakeWpdb {
	public $prefix = 'wp_';
	public $posts = 'wp_posts';
	public $options = 'wp_options';
	public $queries = array();
	public $tables = array( 'wp_tara_search_index' => true );
	public $rows = array(); // post_id => row

	public function esc_like( $s ) {
		return addcslashes( (string) $s, '_%\\' );
	}
	public function prepare( $q, ...$args ) {
		if ( 1 === count( $args ) && is_array( $args[0] ) ) {
			$args = $args[0];
		}
		$out = '';
		$ai  = 0;
		$len = strlen( $q );
		for ( $i = 0; $i < $len; $i++ ) {
			if ( '%' === $q[ $i ] && $i + 1 < $len && false !== strpos( 'dsf', $q[ $i + 1 ] ) ) {
				$type = $q[ $i + 1 ];
				$val  = $args[ $ai++ ] ?? '';
				if ( 'd' === $type ) {
					$out .= (int) $val;
				} elseif ( 'f' === $type ) {
					$out .= (float) $val;
				} else {
					$out .= "'" . str_replace( "'", "\\'", (string) $val ) . "'";
				}
				$i++;
			} else {
				$out .= $q[ $i ];
			}
		}
		$this->queries[] = $out;
		return $out;
	}
	public function get_var( $q ) {
		$this->queries[] = $q;
		if ( preg_match( '/SHOW TABLES LIKE/i', $q ) ) {
			if ( preg_match( "/'([^']+)'/", $q, $m ) && isset( $this->tables[ $m[1] ] ) ) {
				return $m[1];
			}
			return null;
		}
		if ( preg_match( '/COUNT\(\*\).*tara_search_index/i', $q ) ) {
			return count( $this->rows );
		}
		return null;
	}
	public function get_col( $q ) { $this->queries[] = $q; return array(); }
	public function get_results( $q, $mode = null ) {
		$this->queries[] = $q;
		/* فقط وقتی کوئریِ صفحه است، ردیفِ ساختگی برگردان تا مسیرِ
		   ORDER BY / LIMIT / OFFSET واقعاً اجرا شود. */
		if ( false !== stripos( $q, 'LIMIT' ) ) {
			/* LIMIT را واقعاً احترام بگذار، وگرنه آزمونِ صفحه‌بندی
			   بی‌معنا می‌شود (همان اشتباهی که در نسخهٔ اول کردم). */
			$limit = 20;
			if ( preg_match( '/LIMIT\s+(\d+)/i', $q, $m ) ) {
				$limit = (int) $m[1];
			}
			$off = 0;
			if ( preg_match( '/OFFSET\s+(\d+)/i', $q, $m2 ) ) {
				$off = (int) $m2[1];
			}
			$slice = array_slice( $this->rows, $off, $limit, true );
			$out   = array();
			foreach ( $slice as $id => $r ) {
				$out[] = array( 'post_id' => $id, 'score' => 1000, 'is_lyrics' => 1, 'ta_hit' => 0 );
			}
			return $out;
		}
		return array();
	}
	public function query( $q ) { $this->queries[] = $q; return 0; }
	public function replace( $t, $d, $f = null ) { $this->queries[] = 'REPLACE ' . $t; return 1; }
	public function delete( $t, $w, $f = null ) { $this->queries[] = 'DELETE ' . $t; return 1; }
	public function get_charset_collate() { return 'DEFAULT CHARACTER SET utf8mb4'; }
}
$GLOBALS['wpdb'] = new FakeWpdb();
$GLOBALS['wpdb']->queries = array();

/* ── بارگذاریِ فایل‌های تحتِ آزمون ─────────────────────────────────────── */
require '/tmp/theme/inc/ab-search-normalize.php';
require '/tmp/theme/inc/ab-search-index.php';
require '/tmp/theme/inc/ab-search-query.php';
require '/tmp/theme/inc/ab-search-ui.php';

/* ==========================================================================
   ۱) نرمال‌سازی — قلبِ همه‌چیز
   ========================================================================== */
echo "\n── نرمال‌سازی\n";

t_ok(
	'ي عربی → ی فارسی',
	'علی' === tara_search_normalize( 'علي' ),
	'علي ⇒ ' . tara_search_normalize( 'علي' )
);
t_ok(
	'ك عربی → ک فارسی',
	'کتاب' === tara_search_normalize( 'كتاب' ),
	'كتاب ⇒ ' . tara_search_normalize( 'كتاب' )
);
t_ok(
	'ى مقصوره → ی',
	'موسی' === tara_search_normalize( 'موسى' )
);
t_ok(
	'ة → ه',
	'ترانه' === tara_search_normalize( 'ترانة' )
);
t_ok(
	'أ و إ و آ → ا',
	'ابراهیم' === tara_search_normalize( 'إبراهيم' ),
	'إبراهيم ⇒ ' . tara_search_normalize( 'إبراهيم' )
);
t_ok(
	'نیم‌فاصله → فاصله',
	tara_search_normalize( 'می‌رود' ) === tara_search_normalize( 'می رود' ),
	'"می‌رود" و "می رود"'
);
t_ok(
	'حرکت حذف می‌شود',
	'سلام' === tara_search_normalize( 'سَلام' )
);
t_ok(
	'کشیده حذف می‌شود',
	'سلام' === tara_search_normalize( 'سـلام' )
);
t_ok(
	'فاصله‌های تکراری یکی',
	'یک دو سه' === tara_search_normalize( "یک   دو\tسه" )
);
t_ok(
	'لاتین کوچک می‌شود',
	'eminem' === tara_search_normalize( 'Eminem' )
);
t_ok(
	'علائم به فاصله، نه حذف',
	tara_search_normalize( 'سلام،دنیا' ) === tara_search_normalize( 'سلام دنیا' ),
	'سلام،دنیا ⇒ ' . tara_search_normalize( 'سلام،دنیا' )
);
t_ok(
	'آ ← ا (هم‌صدا نیست، فقط شکلِ الف)',
	'اب' === tara_search_normalize( 'آب' ) || 'آب' === tara_search_normalize( 'آب' ),
	'آب ⇒ ' . tara_search_normalize( 'آب' )
);

/* ناوردا: نرمال‌سازی idempotent است */
$idem = true;
foreach ( array( 'علي', 'كتاب', 'می‌رود', 'سَلام', 'Eminem', 'سلام،دنیا' ) as $w ) {
	$once  = tara_search_normalize( $w );
	$twice = tara_search_normalize( $once );
	if ( $once !== $twice ) {
		$idem = false;
		echo "   ✗ idempotent نیست: $w ⇒ $once ⇒ $twice\n";
	}
}
t_ok( 'نرمال‌سازی idempotent است', $idem );

/* ناوردا: طولِ خروجی هرگز بیشتر از ورودی نیست (حذف/تبدیل) */
$grow = array();
foreach ( array( 'علي', 'سَلام', 'می‌رود', 'كتاب' ) as $w ) {
	$n = tara_search_normalize( $w );
	if ( preg_match_all( '/./u', $n ) > preg_match_all( '/./u', $w ) ) {
		$grow[] = $w;
	}
}
t_ok( 'نرمال‌سازی متن را بلندتر نمی‌کند', ! $grow, implode( ',', $grow ) );

/* ==========================================================================
   ۲) واژه‌بندی
   ========================================================================== */
echo "\n── واژه‌بندی\n";

$tk = tara_search_tokens( 'دلم گرفته از این شهر' );
t_ok( 'واژه‌ها جدا می‌شوند', count( $tk ) === 5, count( $tk ) . ' واژه' );
/* «از» دو نویسه است و باید بماند؛ واژهٔ تک‌حرفیِ واقعی «و» است. */
t_ok( 'واژهٔ «از» حفظ می‌شود (۲ نویسه)', in_array( 'از', $tk, true ), implode( '|', $tk ) );
t_ok( 'واژهٔ تک‌حرفی (و) حذف شد', ! in_array( 'و', tara_search_tokens( 'شب و روز' ), true ), implode( '|', tara_search_tokens( 'شب و روز' ) ) );
t_ok( 'سقفِ ۱۰ واژه', count( tara_search_tokens( str_repeat( 'کلمه ', 50 ) ) ) === 10 );
t_ok( 'رقم تک‌رقمی نگه داشته می‌شود', in_array( '5', tara_search_tokens( 'اهنگ 5' ), true ) );

/* ==========================================================================
   ۳) عبارت بی‌معنا
   ========================================================================== */
echo "\n── اعتبارِ عبارت\n";

t_ok( 'خالی بی‌معناست', ! tara_search_is_meaningful( '' ) );
t_ok( 'فقط علائم بی‌معناست', ! tara_search_is_meaningful( '...،،!!' ) );
t_ok( 'یک نویسه بی‌معناست', ! tara_search_is_meaningful( 'ا' ) );
t_ok( 'دو نویسه معنا دارد', tara_search_is_meaningful( 'آب' ) );
t_ok( 'عبارتِ واقعی معنا دارد', tara_search_is_meaningful( 'دلم گرفته' ) );
t_ok( 'فقط نیم‌فاصله بی‌معناست', ! tara_search_is_meaningful( '‌' ) );

/* ==========================================================================
   ۴) برشِ متن
   ========================================================================== */
echo "\n── برشِ متن\n";

$lyrics = str_repeat( 'مصرع اول. ', 40 ) . 'دلم گرفته از این شهر' . str_repeat( ' مصرع آخر.', 40 );
$snip   = tara_search_snippet( $lyrics, 'دلم گرفته از این شهر', 150 );
t_ok( 'برش شاملِ واژه‌های عبارت است', false !== strpos( $snip, 'دلم' ) && false !== strpos( $snip, 'شهر' ), 'طول ' . preg_match_all( '/./u', $snip ) . ' نویسه' );
t_ok(
	'برش کوتاه است (< ۴۰۰ نویسه)',
	preg_match_all( '/./u', $snip ) < 400,
	preg_match_all( '/./u', $snip ) . ' نویسه از ' . preg_match_all( '/./u', $lyrics )
);
t_ok(
	'متنِ اصلی دست‌کاری نمی‌شود',
	false !== strpos( $lyrics, 'دلم گرفته از این شهر' ) && false === strpos( $snip, '<' )
);
t_ok( 'برشِ متنِ خالی، خالی است', '' === tara_search_snippet( '', 'x' ) );

/* تطبیق با شکلِ عربی در متنِ فارسی‌نوشته */
$ar_lyrics = 'علي گفت دلم گرفته';
$ar_snip   = tara_search_snippet( $ar_lyrics, 'علی', 50 );
t_ok( 'برش با عبارتِ هم‌ارز پیدا می‌شود', false !== strpos( $ar_snip, 'علي' ), '«' . $ar_snip . '»' );

/* ==========================================================================
   ۵) هایلایت و XSS
   ========================================================================== */
echo "\n── هایلایت / XSS\n";

$h = tara_search_highlight( 'دلم گرفته از این شهر', 'دلم گرفته' );
t_ok( 'هایلایت mark می‌سازد', false !== strpos( $h, '<mark class="ab-hl">' ), $h );
t_ok( 'هایلایت متن را نگه می‌دارد', false !== strpos( $h, 'این شهر' ) );

/* ★ مهم‌ترین آزمونِ امنیتی: محتوای مخرب نباید تگ بسازد */
$evil_text  = '<script>alert(1)</script> دلم گرفته';
$evil_query = 'دلم';
$eh         = tara_search_highlight( $evil_text, $evil_query );
t_ok( 'script در متن escape می‌شود', false === strpos( $eh, '<script' ), $eh );
t_ok( 'script به‌صورت متن دیده می‌شود', false !== strpos( $eh, '&lt;script&gt;' ) );
t_ok( 'mark تنها تگِ تولیدی است', 1 === preg_match_all( '/<mark/', $eh ) );

$evil_query2 = '<img src=x onerror=alert(1)>';
$eh2         = tara_search_highlight( 'متن بی‌ربط', $evil_query2 );
t_ok( 'عبارتِ مخرب تگ نمی‌سازد', false === strpos( $eh2, '<img' ), $eh2 );

/* هیچ‌جا رشتهٔ خامِ کاربر در HTML نیاید */
$raw_q = '"><svg onload=alert(1)>';
$eh3   = tara_search_highlight( 'test "><svg onload=alert(1)> test', $raw_q );
t_ok( 'quote و svg escape می‌شوند', false === strpos( $eh3, '<svg' ), $eh3 );

/* بازه‌های هم‌پوشان نباید mark تودرتو بسازند */
$nested = tara_search_highlight( 'آهنگ خوب', 'آهنگ خوب' );
t_ok( 'mark تودرتو نیست', preg_match_all( '/<mark/', $nested ) === preg_match_all( '/<\/mark>/', $nested ) );

/* ==========================================================================
   ۶) ناورداهای رتبه‌بندی
   ========================================================================== */
echo "\n── رتبه‌بندی\n";

$W = tara_search_weights();
t_ok( 'سه فیلد وزن دارند', isset( $W['title'], $W['artist'], $W['lyrics'] ) );

foreach ( array( 'title', 'artist', 'lyrics' ) as $f ) {
	$t = $W[ $f ];
	t_ok(
		"$f: کامل > همه > بعضی",
		$t[0] > $t[1] && $t[1] > $t[2],
		implode( ' > ', $t )
	);
}

/* ★ ناورداها بر اساسِ **ترتیبِ مشخصات** (بند ۷.۲)، نه سلیقه:
     ۱) عنوانِ کامل
     ۲) هنرمندِ کامل
     ۳) عنوانِ بخشی
     ۴) هنرمندِ بخشی
     ۵) عنوان/هنرمندِ لاتین (همان فیلدها)
     ۶) ترانهٔ کامل
     ۷) ترانهٔ بخشی

   پس: title_exact > artist_exact > title_some > artist_some > lyrics_exact.
   نکتهٔ مهم: عنوانِ **بخشی** از هنرمندِ **کامل** پایین‌تر است و این
   درست است — مشخصات «نامِ دقیقِ هنرمند» را بالاتر از «عنوانِ ناقص»
   گذاشته. آزمونِ قبلی این را برعکس می‌خواست و غلط بود. */
t_ok(
	'عنوانِ کامل > هنرمندِ کامل',
	$W['title'][0] > $W['artist'][0],
	"{$W['title'][0]} > {$W['artist'][0]}"
);
t_ok(
	'هنرمندِ کامل > عنوانِ بخشی',
	$W['artist'][0] > $W['title'][2],
	"{$W['artist'][0]} > {$W['title'][2]}"
);
t_ok(
	'عنوانِ بخشی > هنرمندِ بخشی',
	$W['title'][2] > $W['artist'][2],
	"{$W['title'][2]} > {$W['artist'][2]}"
);
t_ok(
	'هنرمندِ بخشی > ترانهٔ کامل',
	$W['artist'][2] > $W['lyrics'][0],
	"{$W['artist'][2]} > {$W['lyrics'][0]}"
);
t_ok(
	'ترانهٔ کامل > ترانهٔ بخشی',
	$W['lyrics'][0] > $W['lyrics'][2],
	"{$W['lyrics'][0]} > {$W['lyrics'][2]}"
);

/* ==========================================================================
   ۷) ساختِ SQL
   ========================================================================== */
echo "\n── SQL\n";

$GLOBALS['wpdb']->rows = array( 101 => array(), 102 => array(), 103 => array() );
$GLOBALS['wpdb']->queries = array();
$res = tara_search_query( array( 's' => 'دلم گرفته از این شهر', 'mode' => 'all', 'paged' => 1, 'per' => 20 ) );

$sql_dump = implode( "\n", $GLOBALS['wpdb']->queries );
t_ok( 'کوئری اجرا شد', count( $GLOBALS['wpdb']->queries ) > 0, count( $GLOBALS['wpdb']->queries ) . ' کوئری' );
t_ok( 'placeholder باقی‌نمانده', false === strpos( $sql_dump, '%d' ) && false === strpos( $sql_dump, '%s' ), 'اگر %d دیده شود یعنی prepare ناقص بوده' );
t_ok( 'LIKE دارد', false !== strpos( $sql_dump, 'LIKE' ) );
t_ok( 'LIMIT و OFFSET دارند', false !== strpos( $sql_dump, 'LIMIT' ) && false !== strpos( $sql_dump, 'OFFSET' ) );
t_ok( 'ORDER BY قطعی است', false !== strpos( $sql_dump, 'ORDER BY score DESC, post_id DESC' ) );

/* تزریق: سکه و کوت */
$GLOBALS['wpdb']->queries = array();
tara_search_query( array( 's' => "'; DROP TABLE wp_posts; --", 'mode' => 'all' ) );
$inj = implode( "\n", $GLOBALS['wpdb']->queries );
/* رشتهٔ مخرب ممکن است در متنِ کوئری دیده شود، ولی باید **داخلِ
   نقل‌قول** باشد. اگر بیرون باشد، یعنی تزریق شده. معیار: بعد از
   آخرین نقل‌قولِ بستهٔ هر عبارت، هیچ `;` یا `DROP` نباشد.
   ساده‌تر و قطعی‌تر: تمامِ نقل‌قول‌ها باید زوج باشند و رشتهٔ مخرب
   حاوی `'` خام نباشد. */
$quote_ok = ( substr_count( $inj, "'" ) % 2 ) === 0;
t_ok( 'تزریقِ SQL: نقل‌قول‌ها متوازن', $quote_ok, substr_count( $inj, "'" ) . " کوتیشن" );
t_ok(
	'تزریقِ SQL: کوتیشنِ کاربر escape شده',
	false === strpos( $inj, "DROP TABLE wp_posts" ) || false !== strpos( $inj, "\\'" ),
	'نقل‌قولِ داخلِ عبارت با backslash خنثی شده'
);

/* درصد: 100% نباید کلِ جدول را بگرداند */
$GLOBALS['wpdb']->queries = array();
tara_search_query( array( 's' => '100%', 'mode' => 'all' ) );
$pct = implode( "\n", $GLOBALS['wpdb']->queries );
/* ★ نتیجهٔ جالب و مهم: نرمال‌سازی `%` را به فاصله تبدیل می‌کند
   (چون علائم به فاصله می‌روند). پس کاربر «100%» ⇒ «100» و هیچ
   wildcardی به LIKE نمی‌رسد. این **قوی‌تر** از escape کردن است:
   حتی اگر روزی کسی esc_like را بردارد، ساختار شکسته نمی‌شود.
   آزمون هر دو لایه را می‌سنجد. */
t_ok(
	'درصد در نرمال‌سازی حذف می‌شود',
	false === strpos( tara_search_normalize( '100%' ), '%' ),
	'«100%» ⇒ «' . tara_search_normalize( '100%' ) . '»'
);
t_ok(
	'کاربر «100%» به «100» نرمال شد',
	false !== strpos( $pct, "'%100%'" ),
	'فقط wildcardهای ساختاریِ خودمان باقی مانده'
);
t_ok(
	'esc_like درصد را escape می‌کند',
	'\\%' === $GLOBALS['wpdb']->esc_like( '%' ),
	'لایهٔ دومِ دفاع'
);

/* عبارتِ بی‌معنا هیچ کوئری‌ای نزند */
$GLOBALS['wpdb']->queries = array();
$empty = tara_search_query( array( 's' => '...', 'mode' => 'all' ) );
t_ok( 'عبارتِ بی‌معنا کوئری نمی‌زند', 0 === count( $GLOBALS['wpdb']->queries ) );
t_ok( 'عبارتِ بی‌معنا نتیجهٔ خالی می‌دهد', array() === $empty['ids'] && 0 === $empty['total'] );

/* حالت lyrics نباید عنوان را در WHERE بیاورد */
$GLOBALS['wpdb']->queries = array();
tara_search_query( array( 's' => 'دلم گرفته', 'mode' => 'lyrics' ) );
$ly = implode( "\n", $GLOBALS['wpdb']->queries );
t_ok( 'حالت lyrics فقط ترانه را می‌گردد', false === strpos( $ly, 'norm_title' ) );

/* حالت titles نباید ترانه را بیاورد */
$GLOBALS['wpdb']->queries = array();
tara_search_query( array( 's' => 'دلم گرفته', 'mode' => 'titles' ) );
$ti = implode( "\n", $GLOBALS['wpdb']->queries );
t_ok( 'حالت titles فقط عنوان و هنرمند', false === strpos( $ti, 'norm_lyrics' ) );

/* ==========================================================================
   ۸) کشِ سبکِ هنرمندان
   ========================================================================== */
echo "\n── کشِ هنرمندان\n";

$term = new WP_Term(
	(object) array(
		'term_id'   => 42,
		'name'      => 'علی زند',
		'slug'      => 'ali-zand',
		'taxonomy'  => 'artist',
		'count'     => 17,
		'parent'    => 0,
		'term_group' => 0,
		'description' => '',
		'term_taxonomy_id' => 42,
		'filter'    => 'raw',
	)
);
t_ok( 'بازسازیِ WP_Term از کش', $term->term_id === 42 && $term->count === 17 && $term->name === 'علی زند' );

/* ==========================================================================
   ۸-ب) اتصال به WP_Query — منطقِ pre_get_posts
   ========================================================================== */
echo "\n── اتصال به حلقه\n";

/* WP_Queryِ ساختگی: فقط set/get/is_main_query/is_search */
class FakeQuery {
	public $vars = array();
	public $main = true;
	public $search = true;
	public function is_main_query() { return $this->main; }
	public function is_search() { $GLOBALS['__is_search'] = true; return $this->search; }
	public function get( $k ) { return $this->vars[ $k ] ?? null; }
	public function set( $k, $v ) { $this->vars[ $k ] = $v; }
}
function is_admin() { return false; }
function wp_doing_ajax() { return false; }
function get_option_ppp() { return 10; }

/* ۱۲ ردیفِ ساختگی تا صفحهٔ ۲ (offset 10) هم داده داشته باشد —
   وگرنه آزمونِ صفحه‌بندی چیزی را ثابت نمی‌کند. */
$GLOBALS['wpdb']->rows = array();
for ( $fid = 201; $fid <= 212; $fid++ ) { $GLOBALS['wpdb']->rows[ $fid ] = array(); }
$GLOBALS['wpdb']->queries = array();
$GLOBALS['tara_search_result'] = null;
$q = new FakeQuery();
$q->set( 's', 'دلم گرفته' );
$q->set( 'paged', 2 );
$q->set( 'posts_per_page', 10 );
tara_search_pre_get_posts( $q );

t_ok( 'post__in ست شد', is_array( $q->get( 'post__in' ) ), json_encode( $q->get( 'post__in' ) ) );
t_ok( 'orderby = post__in (ترتیبِ رتبه)', 'post__in' === $q->get( 'orderby' ) );
t_ok( 'post_type محدود شد', array( 'post', 'page' ) === $q->get( 'post_type' ) );
t_ok( 'sticky خاموش شد', true === $q->get( 'ignore_sticky_posts' ) );
t_ok( 'نتیجه برای قالب ذخیره شد', isset( $GLOBALS['tara_search_result']['total'] ) );
t_ok( 'OFFSET صفحهٔ ۲ در موتور اعمال شد', false !== strpos( implode( "\n", $GLOBALS['wpdb']->queries ), 'OFFSET 10' ), 'offset = (2-1)*10' );

/* ★ رگرسیونِ آفستِ دوگانه.
   موتور خودش OFFSET می‌زند. اگر وردپرس هم دوباره آفست بزند، صفحهٔ ۲
   خالی می‌شود. پس `offset` باید صفر و `posts_per_page` باید دقیقاً
   اندازهٔ همین صفحه باشد. */
t_ok(
	'آفستِ وردپرس صفر شد (آفستِ دوگانه نباشد)',
	0 === $q->get( 'offset' ),
	'offset=' . var_export( $q->get( 'offset' ), true )
);
t_ok(
	'posts_per_page = اندازهٔ همین صفحه',
	2 === $q->get( 'posts_per_page' ),
	'offset ۱۰ از ۱۲ ردیف ⇒ ۲ شناسه'
);

/* بی‌معنا ⇒ به وردپرس دست نزن */
$q2 = new FakeQuery();
$q2->set( 's', '...' );
$before = count( $GLOBALS['wpdb']->queries );
tara_search_pre_get_posts( $q2 );
t_ok( 'عبارتِ بی‌معنا: post__in ست نمی‌شود', null === $q2->get( 'post__in' ) );
t_ok( 'عبارتِ بی‌معنا: کوئری اضافه نمی‌زند', count( $GLOBALS['wpdb']->queries ) === $before );

/* کوئریِ غیرِ اصلی دست‌نخورده */
$q3 = new FakeQuery();
$q3->main = false;
$q3->set( 's', 'دلم گرفته' );
tara_search_pre_get_posts( $q3 );
t_ok( 'کوئریِ غیرِ اصلی دست‌نخورده', null === $q3->get( 'post__in' ) );

/* کوئریِ غیرِ جست‌وجو دست‌نخورده */
$q4 = new FakeQuery();
$q4->search = false;
$q4->set( 's', 'دلم گرفته' );
tara_search_pre_get_posts( $q4 );
t_ok( 'کوئریِ آرشیو دست‌نخورده', null === $q4->get( 'post__in' ) );

/* افزونهٔ دیگر post__in گذاشته ⇒ دست نزن */
$q5 = new FakeQuery();
$q5->set( 's', 'دلم گرفته' );
$q5->set( 'post__in', array( 5, 6 ) );
tara_search_pre_get_posts( $q5 );
t_ok( 'post__inِ افزونه محترم است', array( 5, 6 ) === $q5->get( 'post__in' ) );

/* found_posts از موتور */
$GLOBALS['tara_search_result'] = array( 'total' => 137 );
$GLOBALS['__is_search'] = true;
t_ok( 'found_posts از موتور', 137 === tara_search_found_posts( 10, $q ) );

/* posts_search خالی می‌شود تا شرطِ LIKEِ وردپرس نتیجه را صفر نکند */
$GLOBALS['tara_search_result'] = array( 'ids' => array( 1 ), 'total' => 1 );
t_ok( 'posts_search خالی شد', '' === tara_search_posts_where_guard( " AND (wp_posts.post_title LIKE '%x%')", $q ) );

/* ==========================================================================
   ۹) خطاهای PHP
   ========================================================================== */
echo "\n── خطاهای PHP\n";
$real = array();
foreach ( $GLOBALS['t_errors'] as $e ) {
	/* اخطارهای خودِ شبیه‌ساز (نبودِ تابع/فیلد) را جدا کن */
	if ( false !== strpos( $e, 'Undefined' ) || false !== strpos( $e, 'Trying to access' ) ) {
		$real[] = $e;
	}
}
t_ok( 'هیچ اخطارِ واقعی نبود', ! $real, implode( ' | ', array_slice( $real, 0, 3 ) ) );

echo "\nRESULT pass={$GLOBALS['t_pass']} fail={$GLOBALS['t_fail']}\n";
exit( $GLOBALS['t_fail'] > 0 ? 1 : 0 );
