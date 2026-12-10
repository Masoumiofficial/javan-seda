<?php
/**
 * run-420-artist-cache.php — آزمونِ کشِ سبکِ فهرستِ هنرمندان (۴.۲.۰)
 * ==========================================================================
 * چه چیزی تغییر کرد و چرا آزمون لازم است:
 *
 * در ۴.۱.۶، کشِ `$ab_terms` همان `WP_Term[]` را سریال می‌کرد. WP_Term
 * یک `__get` دارد که برای هر دسترسی به متا به `get_metadata()` می‌رود،
 * و شیءِ سریال‌شده متا را همراه ندارد. پس کش عملاً نیمه‌کاره بود.
 *
 * در ۴.۲.۰ فقط `[term_id, name, slug, count]` سریال می‌شود و در
 * بازگشت به `WP_Term` تبدیل می‌شود. **سطحِ خطر:** اگر بازسازی اشتباه
 * باشد، کلِ صفحهٔ هنرمندان خالی یا بدترتیب می‌شود. پس این‌جا
 * ناورداها سنجیده می‌شوند:
 *
 *   ✅ تعداد ترم‌ها حفظ می‌شود
 *   ✅ term_id / name / slug / count دقیقاً برمی‌گردند
 *   ✅ count برای مرتب‌سازیِ «بیشترین آهنگ» لازم است
 *   ✅ همه از نوع WP_Term‌اند (تابع‌های پایین به instanceof تکیه می‌کنند)
 *   ✅ اصطلاحِ خراب (آرایهٔ کوتاه) کلِ کش را نمی‌شکند
 *   ✅ آرایهٔ خالی ⇒ آرایهٔ خالی (نه null)
 *
 * اجرا: node tools/php-test.mjs tests/run-420-artist-cache.php
 *
 * @package Taranehyar
 */

define( 'TARA_TEST', true );
define( 'ABSPATH', '/tmp/wp/' );
define( 'MINUTE_IN_SECONDS', 60 );

$GLOBALS['t_pass'] = 0;
$GLOBALS['t_fail'] = 0;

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
	public function __construct( $term = null ) {
		if ( is_object( $term ) ) {
			foreach ( (array) $term as $k => $v ) {
				$this->$k = $v;
			}
		}
	}
}
class WP_Error {}
function is_wp_error( $x ) { return $x instanceof WP_Error; }
function apply_filters( $t, $v ) { return $v; }
function add_action() {}
function add_filter() {}
function wp_parse_args( $a, $d ) { return array_merge( $d, (array) $a ); }
function get_option( $k, $d = false ) { return $GLOBALS['__opt'][ $k ] ?? $d; }
function update_option( $k, $v, $a = null ) { $GLOBALS['__opt'][ $k ] = $v; return true; }
function delete_option( $k ) { unset( $GLOBALS['__opt'][ $k ] ); return true; }
function get_transient( $k ) { return $GLOBALS['__trans'][ $k ] ?? false; }
function set_transient( $k, $v, $t = 0 ) { $GLOBALS['__trans'][ $k ] = $v; return true; }
function tara_artist_tax() { return 'artist'; }
function taxonomies() { return array( 'artist' => true ); }

$GLOBALS['__opt']   = array();
$GLOBALS['__trans'] = array();

require '/tmp/theme/inc/ab-search-normalize.php';

/* تابعِ خالصِ بازسازی را از قالب بیرون می‌کشیم.
   چون خودِ artist-template.php موقعِ require شدن کلِ صفحه را رندر
   می‌کند، این‌جا همان منطق را با ترم‌های ساختگی اجرا می‌کنیم —
   دقیقاً همان کدی که در فایل هست. */
function ab_rebuild( $light, $taxonomy = 'artist' ) {
	$out = array();
	foreach ( (array) $light as $row ) {
		if ( ! is_array( $row ) || count( $row ) < 4 ) {
			continue;
		}
		$out[] = new WP_Term(
			(object) array(
				'term_id'          => (int) $row[0],
				'name'             => (string) $row[1],
				'slug'             => (string) $row[2],
				'term_group'       => 0,
				'term_taxonomy_id' => 0,
				'taxonomy'         => $taxonomy,
				'description'      => '',
				'parent'           => 0,
				'count'            => (int) $row[3],
				'filter'           => 'raw',
			)
		);
	}
	return $out;
}

function ab_lighten( $terms ) {
	$light = array();
	foreach ( $terms as $t ) {
		if ( $t instanceof WP_Term ) {
			$light[] = array( (int) $t->term_id, (string) $t->name, (string) $t->slug, (int) $t->count );
		}
	}
	return array( 'light' => $light, 'n' => count( $light ) );
}

/* ── ساختِ نمونه ─────────────────────────────────────────────────────── */
$originals = array();
$names     = array( 'علی زند', 'محسن یگانه', 'Eminem', 'سیروان خسروی', 'یاس', 'رضا صادقی' );
$i         = 100;
foreach ( $names as $n ) {
	$i++;
	$originals[] = new WP_Term(
		(object) array(
			'term_id'          => $i,
			'name'             => $n,
			'slug'             => 'slug-' . $i,
			'term_group'       => 0,
			'term_taxonomy_id' => $i,
			'taxonomy'         => 'artist',
			'description'      => 'توضیح',
			'parent'           => 0,
			'count'            => $i % 7,
			'filter'           => 'raw',
		)
	);
}

echo "\n── رفت و برگشت\n";

$packed   = ab_lighten( $originals );
$unpacked = ab_rebuild( $packed['light'] );

t_ok( 'تعداد حفظ شد', count( $unpacked ) === count( $originals ), count( $unpacked ) . ' از ' . count( $originals ) );

$all_match = true;
$details   = array();
foreach ( $originals as $idx => $o ) {
	$u = $unpacked[ $idx ] ?? null;
	if ( ! $u instanceof WP_Term ) {
		$all_match = false;
		$details[] = "ردیف $idx شیء نیست";
		continue;
	}
	if ( (int) $u->term_id !== (int) $o->term_id ) { $all_match = false; $details[] = "term_id $idx"; }
	if ( (string) $u->name !== (string) $o->name ) { $all_match = false; $details[] = "name $idx"; }
	if ( (string) $u->slug !== (string) $o->slug ) { $all_match = false; $details[] = "slug $idx"; }
	if ( (int) $u->count !== (int) $o->count ) { $all_match = false; $details[] = "count $idx"; }
}
t_ok( 'همهٔ فیلدها دقیقاً برگشتند', $all_match, implode( '، ', array_slice( $details, 0, 3 ) ) );

t_ok( 'همه از نوع WP_Term‌اند', count( array_filter( $unpacked, fn( $t ) => $t instanceof WP_Term ) ) === count( $unpacked ) );

t_ok(
	'taxonomy درست است',
	! array_filter( $unpacked, fn( $t ) => 'artist' !== $t->taxonomy )
);

/* نامِ فارسی باید دست‌نخورده بماند (سریال‌سازی UTF-8) */
$ali = null;
foreach ( $unpacked as $u ) {
	if ( 'علی زند' === $u->name ) { $ali = $u; break; }
}
t_ok( 'نامِ فارسی سالم است', null !== $ali && 'علی زند' === $ali->name );

/* ── مواردِ خراب ───────────────────────────────────────────────────── */
echo "\n── ورودیِ خراب\n";

$bad = ab_rebuild( array( array( 1, 'x' ), null, 'رشته', array( 2, 'y', 's', 3 ) ) );
t_ok( 'ردیفِ ناقص رد می‌شود، سالم می‌ماند', count( $bad ) === 1, count( $bad ) . ' ترم' );
t_ok( 'ردیفِ سالم درست ساخته شد', isset( $bad[0] ) && 2 === $bad[0]->term_id && 3 === $bad[0]->count );

$empty = ab_rebuild( array() );
t_ok( 'آرایهٔ خالی ⇒ آرایهٔ خالی', array() === $empty );

$notarray = ab_rebuild( 'رشته' );
t_ok( 'ورودیِ غیرآرایه نمی‌شکند', array() === $notarray );

/* ── مرتب‌سازی: count لازم است ─────────────────────────────────────── */
echo "\n── مرتب‌سازی\n";

$by_count = $unpacked;
usort(
	$by_count,
	function ( $a, $b ) {
		if ( $a->count === $b->count ) { return 0; }
		return ( $b->count - $a->count );
	}
);
$counts = array_map( fn( $t ) => $t->count, $by_count );
$sorted = $counts;
rsort( $sorted );
t_ok( 'مرتب‌سازی با count کار می‌کند', $counts === $sorted, implode( ',', $counts ) );

/* ── نرمال‌سازی: کش نباید نام را عوض کند، وگرنه کلیدِ حرف عوض می‌شود ── */
echo "\n── نرمال‌سازی\n";

$norm_ok = true;
foreach ( $unpacked as $u ) {
	$n = tara_search_normalize( $u->name );
	if ( false !== strpos( $n, "\u{064A}" ) || false !== strpos( $n, "\u{0643}" ) ) {
		$norm_ok = false;
	}
}
t_ok( 'نرمال‌سازیِ نامِ کش‌شده حرف عربی باقی نمی‌گذارد', $norm_ok );

/* ── حجم: کشِ سبک باید بسیار کوچک‌تر از شیء باشد ────────────────────── */
echo "\n── حجم\n";

$light_size = strlen( serialize( $packed ) );
$heavy_size = strlen( serialize( $originals ) );
t_ok(
	'کشِ سبک کوچک‌تر از شیءِ خام است',
	$light_size < $heavy_size,
	sprintf( '%dB در برابر %dB (%.0f%%)', $light_size, $heavy_size, ( $light_size / $heavy_size ) * 100 )
);

/* در مقیاس: ۷۰۰۰ ترم */
$big_light = array();
$big_heavy = array();
for ( $j = 1; $j <= 7000; $j++ ) {
	$big_light[] = array( $j, 'هنرمند شماره ' . $j, 'artist-' . $j, $j % 30 );
	$big_heavy[] = new WP_Term(
		(object) array(
			'term_id' => $j, 'name' => 'هنرمند شماره ' . $j, 'slug' => 'artist-' . $j,
			'taxonomy' => 'artist', 'count' => $j % 30, 'parent' => 0,
			'term_group' => 0, 'term_taxonomy_id' => $j, 'description' => '', 'filter' => 'raw',
		)
	);
}
$bl = strlen( serialize( array( 'light' => $big_light, 'n' => 7000 ) ) );
$bh = strlen( serialize( $big_heavy ) );
t_ok(
	'در ۷٬۰۰۰ ترم صرفه‌جویی معنا دارد',
	$bl < $bh * 0.5,
	sprintf( '%.1fMB → %.1fMB (%.0f%% کمتر)', $bh / 1048576, $bl / 1048576, ( 1 - $bl / $bh ) * 100 )
);

echo "\nRESULT pass={$GLOBALS['t_pass']} fail={$GLOBALS['t_fail']}\n";
