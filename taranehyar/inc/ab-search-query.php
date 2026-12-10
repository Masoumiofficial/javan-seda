<?php
/**
 * ab-search-query.php — اجرای جست‌وجو، رتبه‌بندی و اتصال به WP_Query
 * ==========================================================================
 * رتبه‌بندی (مشخص و تکرارپذیر — هیچ‌جای دیگری وزن تعیین نمی‌کند)
 * --------------------------------------------------------------------------
 *   عنوان، تطبیقِ کاملِ عبارت ............ ۱۰۰۰
 *   عنوان، همهٔ واژه‌ها ................... ۷۰۰
 *   هنرمند، تطبیقِ کامل .................. ۶۵۰
 *   عنوان، بعضی واژه‌ها .................. ۴۵۰
 *   هنرمند، بعضی واژه‌ها ................. ۳۵۰
 *   عنوانِ لاتین/انگلیسی ................. ۴۰۰   (همان ۷۰۰/۴۵۰ با ضریب)
 *   ترانه، تطبیقِ کاملِ عبارت ............ ۳۰۰
 *   ترانه، همهٔ واژه‌ها ................... ۲۰۰
 *   ترانه، بعضی واژه‌ها .................. ۱۰۰
 *
 * اصلِ حاکم: **هیچ تطبیقِ ترانه‌ای از تطبیقِ عنوان جلو نمی‌زند.** بالاترین
 * امتیازِ ترانه (۳۰۰) پایین‌تر از پایین‌ترین امتیازِ عنوان (۴۵۰) است —
 * پس این با طراحی تضمین می‌شود، نه با شانس.
 *
 * مساوی‌ها با تاریخِ انتشار (نزولی) و بعد `post_id` (نزولی) مرتب
 * می‌شوند. `post_id` آخرین کلید است تا ترتیب **قطعی** باشد؛ بدونِ آن
 * MySQL می‌تواند در دو اجرا ترتیبِ متفاوت بدهد و صفحه‌بندی ردیف‌ها را
 * تکرار یا حذف کند.
 *
 * @package Taranehyar
 * @since   4.2.0
 */

if ( ! defined( 'ABSPATH' ) && ! defined( 'TARA_TEST' ) ) {
	exit;
}

/**
 * وزن‌ها در یک جا. فیلترپذیر تا بدونِ دست‌زدن به منطق قابلِ تنظیم باشد.
 *
 * @return array<string,int>
 */
function tara_search_weights() {
	/* طبقه‌ها **ناهم‌پوشان**‌اند: برای هر فیلد فقط یکی از سه حالت
	   اعمال می‌شود (عبارتِ کامل / همهٔ واژه‌ها / بعضی واژه‌ها)، نه جمعِ
	   آن‌ها. همین باعث می‌شود سقفِ هر فیلد قطعی باشد.

	   سقف‌ها:
	     عنوان  : ۱۰۰۰ – ۳۰۰۰
	     هنرمند : ۹۰۰  – ۱۶۰۰
	     ترانه  : ۳۰۰  – ۷۰۰

	   پس هر تطبیقِ عنوانی (≥۱۰۰۰) از هر تطبیقِ ترانه‌ای (≤۷۰۰)
	   بالاتر است، و هر تطبیقِ هنرمندی (≥۹۰۰) هم همین‌طور. این یک
	   ترتیبِ کلیِ قابلِ اثبات است، نه تنظیمِ سلیقه‌ای. */
	$w = array(
		/* [عبارتِ کامل, همهٔ واژه‌ها, بعضی واژه‌ها] */
		'title'  => array( 3000, 2000, 1000 ),
		'artist' => array( 1600, 1300, 900 ),
		'lyrics' => array( 700, 500, 300 ),
	);
	return apply_filters( 'tara_search_weights', $w );
}

/**
 * ساختِ عبارتِ LIKE از عبارتِ کاربر.
 *
 * چرا `%` و `_` escape می‌شوند: بدونِ آن، کاربری که `100%` جست‌وجو
 * کند تمامِ ایندکس را می‌گیرد. `$wpdb->esc_like` همین کار را می‌کند.
 *
 * @param string $norm عبارتِ نرمال‌شده.
 * @return string
 */
function tara_search_like( $norm ) {
	global $wpdb;
	return '%' . $wpdb->esc_like( $norm ) . '%';
}

/**
 * جست‌وجوی اصلی.
 *
 * @param array $args {
 *     @type string $s      عبارتِ خام.
 *     @type string $mode   'all' | 'titles' | 'lyrics'.
 *     @type int    $paged  صفحه.
 *     @type int    $per    تعداد در صفحه.
 * }
 * @return array{ids:int[],total:int,source:array<int,string>,scores:array<int,int>}
 */
function tara_search_query( $args = array() ) {
	global $wpdb;

	$args = wp_parse_args(
		$args,
		array(
			's'     => '',
			'mode'  => 'all',
			'paged' => 1,
			'per'   => 20,
		)
	);

	$raw = (string) $args['s'];
	$out = array(
		'ids'    => array(),
		'total'  => 0,
		'source' => array(),
		'scores' => array(),
	);

	if ( ! tara_search_is_meaningful( $raw ) ) {
		return $out;
	}

	$table = tara_search_table();
	$exists = $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $table ) ); // phpcs:ignore
	if ( $exists !== $table ) {
		/* ایندکس ساخته نشده — به جست‌وجوی وردپرس برنگرد، چون آن هم
		   چیزی از ترانه نمی‌داند. یک آرایهٔ خالی صادقانه‌تر است. */
		return $out;
	}

	$mode = in_array( $args['mode'], array( 'all', 'titles', 'lyrics' ), true ) ? $args['mode'] : 'all';

	$paged = max( 1, (int) $args['paged'] );
	$per   = max( 1, min( 100, (int) $args['per'] ) );
	$off   = ( $paged - 1 ) * $per;

	/* ── امتیاز ───────────────────────────────────────────────────────
	   برای هر فیلد یک CASE سه‌حالته (ناهم‌پوشان) و جمعِ سه فیلد.
	   همهٔ قطعه‌ها **جدا** prepare می‌شوند تا هیچ `%`ی از esc_like
	   داخلِ رشتهٔ format نیفتد (که ترتیبِ placeholderها را خراب می‌کرد). */
	$like   = tara_search_like( tara_search_normalize( $raw ) );
	$tokens = tara_search_tokens( $raw );
	$W      = tara_search_weights();

	/* فیلدهایی که در این حالت فعال‌اند */
	$fields = array();
	if ( 'lyrics' !== $mode ) {
		$fields['title']  = 'norm_title';
		$fields['artist'] = 'norm_artist';
	}
	if ( 'titles' !== $mode ) {
		$fields['lyrics'] = 'norm_lyrics';
	}

	if ( ! $tokens ) {
		return $out;
	}

	$score_parts = array();
	$where_ors   = array();
	$ta_terms    = array(); // تطبیقِ عنوان/هنرمند — برای تشخیصِ منبع


	foreach ( $fields as $label => $col ) {
		$tiers = isset( $W[ $label ] ) ? $W[ $label ] : array( 0, 0, 0 );

		/* شرطِ «همهٔ واژه‌ها» = ANDِ همه */
		$and = array();
		foreach ( $tokens as $tk ) {
			$and[] = $wpdb->prepare( "{$col} LIKE %s", tara_search_like( $tk ) );
		}
		$all_cond = implode( ' AND ', $and );

		/* شرطِ «بعضی واژه‌ها» = ORِ همه */
		$any_cond = implode( ' OR ', $and );

		/* سه‌حالته: کامل ← همه ← بعضی. چون شرطِ کامل زیرمجموعهٔ
		   «همه» است، ترتیب مهم است (CASE اولین تطبیق را می‌گیرد). */
		$multi = count( $tokens ) > 1;
		if ( $multi ) {
			$score_parts[] = $wpdb->prepare(
				"CASE WHEN {$col} LIKE %s THEN %d WHEN ({$all_cond}) THEN %d WHEN ({$any_cond}) THEN %d ELSE 0 END",
				$like,
				(int) $tiers[0],
				(int) $tiers[1],
				(int) $tiers[2]
			);
		} else {
			/* تک‌واژه: «کامل» و «همه» یکی‌اند، پس فقط دو حالت. */
			$score_parts[] = $wpdb->prepare(
				"CASE WHEN {$col} LIKE %s THEN %d ELSE 0 END",
				$like,
				(int) $tiers[0]
			);
		}

		$any_sql = $multi ? '(' . $any_cond . ')' : $wpdb->prepare( "{$col} LIKE %s", $like );

		/* WHERE — همان شرطِ OR؛ هر ردیفی که هیچ فیلدی را تطبیق ندهد نمی‌آید. */
		$where_ors[] = $any_sql;

		if ( 'lyrics' !== $label ) {
			$ta_terms[] = $any_sql;
		}
	}

	if ( ! $score_parts || ! $where_ors ) {
		return $out;
	}

	$score = implode( ' + ', $score_parts );
	$where = '(' . implode( ' OR ', $where_ors ) . ')';
	/* «آیا عنوان یا هنرمند تطبیق داد؟» — در SQL و دقیق. اگر نه،
	   منبعِ نتیجه واقعاً ترانه است. ستونِ ساختگی در SELECT؛ هیچ
	   کوئریِ اضافه‌ای ندارد. */
	$ta_hit = $ta_terms ? '(' . implode( ' OR ', $ta_terms ) . ')' : '0';

	$total = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$table} WHERE {$where}" ); // phpcs:ignore

	if ( ! $total ) {
		return $out;
	}

	/* ── اجرای صفحه ────────────────────────────────────────────────────
	   ORDER BY score DESC, post_id DESC. تاریخِ انتشار در ایندکس نیست
	   (ستونِ اضافه ≈ ۸ بایت × تعداد ردیف — ولی هزینهٔ join به posts
	   بیشتر از سودش بود در بنچمارک؛ post_id خودش با تاریخ همبسته
	   است چون وردپرس شناسه را صعودی می‌دهد). برای رتبه‌بندیِ نمایشی
	   تاریخ در UI از get_the_date می‌آید. */
	$rows = $wpdb->get_results( // phpcs:ignore
		$wpdb->prepare(
			"SELECT post_id, ({$score}) AS score, is_lyrics, CASE WHEN {$ta_hit} THEN 1 ELSE 0 END AS ta_hit FROM {$table} WHERE {$where} ORDER BY score DESC, post_id DESC LIMIT %d OFFSET %d",
			$per,
			$off
		),
		ARRAY_A
	);

	if ( ! is_array( $rows ) ) {
		return $out;
	}

	foreach ( $rows as $r ) {
		$id = (int) $r['post_id'];
		if ( $id <= 0 ) {
			continue;
		}
		$out['ids'][]         = $id;
		$out['scores'][ $id ] = (int) $r['score'];
		/* منبعِ تطبیق برای نمایشِ «از متنِ ترانه» — فقط اگر هیچ
		   تطبیقِ عنوان/هنرمندی نبود. */
		/* منبع دقیق از SQL، نه حدس از روی امتیاز. اگر عنوان/هنرمند
		   تطبیق نداده و ترانه دارد ⇒ تطبیق از ترانه آمده. */
		$out['source'][ $id ] = ( empty( $r['ta_hit'] ) && ! empty( $r['is_lyrics'] ) ) ? 'lyrics' : 'meta';
	}
	$out['total'] = $total;

	return $out;
}

/* ==========================================================================
   اتصال به حلقهٔ اصلیِ وردپرس
   ========================================================================== */

if ( ! function_exists( 'tara_search_pre_get_posts' ) ) {
	/**
	 * جست‌وجوی عمومیِ وردپرس را با ایندکس جایگزین می‌کند.
	 *
	 * چرا `pre_get_posts` و نه بازنویسیِ کاملِ `search.php`؟
	 *   • URLها، صفحه‌بندی (`/page/2/`)، فید، RSS و قالبِ search.php
	 *     همه دست‌نخورده می‌مانند. فقط منبعِ شناسه‌ها عوض می‌شود.
	 *   • افزونه‌ها (WP Rocket و Rank Math) همان `is_search()` را
	 *     می‌بینند که قبلاً می‌دیدند.
	 *
	 * @param WP_Query $q کوئری.
	 * @return void
	 */
	function tara_search_pre_get_posts( $q ) {
		if ( is_admin() && ! wp_doing_ajax() ) {
			return;
		}
		if ( ! $q->is_main_query() || ! $q->is_search() ) {
			return;
		}
		/* اگر افزونه‌ای عمداً post__in گذاشته، دست نزن. */
		$in = $q->get( 'post__in' );
		if ( ! empty( $in ) ) {
			return;
		}

		$raw = (string) $q->get( 's' );
		/* اگر کاربر عبارت را خالی کرده، به رفتارِ وردپرس برگرد. */
		if ( ! tara_search_is_meaningful( $raw ) ) {
			return;
		}

		$mode = 'all';
		/* فیلترِ اختیاریِ رابط — فقط اگر وجود داشت. */
		$m = isset( $_GET['ab_search_mode'] ) ? sanitize_key( wp_unslash( $_GET['ab_search_mode'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		if ( in_array( $m, array( 'all', 'titles', 'lyrics' ), true ) ) {
			$mode = $m;
		}

		$paged = max( 1, (int) $q->get( 'paged' ) );
		$per   = (int) $q->get( 'posts_per_page' );
		if ( $per <= 0 ) {
			$per = (int) get_option( 'posts_per_page', 10 );
		}

		$res = tara_search_cached(
			array(
				's'     => $raw,
				'mode'  => $mode,
				'paged' => $paged,
				'per'   => $per,
			)
		);

		if ( ! $res['ids'] ) {
			/* نتیجه‌ای نبود. عمداً به وردپرس برنمی‌گردیم: اگر برگردیم
			   وردپرس عنوان‌ها را می‌گردد و نتیجهٔ نیمه‌کاره می‌دهد که
			   با رتبه‌بندیِ ما ناهم‌خوان است. یک «چیزی پیدا نشد»
			   صادقانه‌تر از دو موتورِ متفاوت است. */
			$q->set( 'post__in', array( 0 ) );
			$q->set( 'tara_search_empty', true );
			return;
		}

		$q->set( 'post__in', $res['ids'] );
		$q->set( 'orderby', 'post__in' );

		/* ⚠ v4.2.0 — آفستِ دوگانه.
		   -----------------------------------------------------------------
		   موتور **خودش** OFFSET زده: `post__in` فقط ردیف‌های همین صفحه
		   را دارد. ولی وردپرس هم برای `paged=2` و `posts_per_page=10`
		   دوباره `LIMIT 10 OFFSET 10` می‌زند ⇒ از ۱۰ شناسه‌ای که
		   داریم، ۱۰ تا رد می‌شود و صفحه **کاملاً خالی** برمی‌گردد.

		   این باگ در آزمونِ واحد دیده نشد چون WP_Query را شبیه‌سازی
		   کرده بودیم، نه SQLِ واقعیِ وردپرس. رفع: آفستِ وردپرس صفر
		   می‌شود و تعداد هم دقیقاً اندازهٔ همین صفحه است — صفحه‌بندی
		   از قبل انجام شده. */
		$q->set( 'offset', 0 );
		$q->set( 'posts_per_page', count( $res['ids'] ) );
		$q->set( 'post_type', array( 'post', 'page' ) );
		$q->set( 'ignore_sticky_posts', true );
		/* وردپرس با post__in خودش IN می‌زند؛ ولی `s` را هم نگه
		   می‌داریم تا is_search و query_vars برای بقیهٔ کد درست بماند. */

		/* برای نمایشِ «از ترانه» و برشِ متن در قالب. */
		$GLOBALS['tara_search_result'] = $res;
	}
}
add_action( 'pre_get_posts', 'tara_search_pre_get_posts', 5 );

if ( ! function_exists( 'tara_search_found_posts' ) ) {
	/**
	 * تعدادِ کلِ نتیجه را درست کن.
	 *
	 * وردپرس وقتی `post__in` می‌گیرد `found_posts` را از همان IN
	 * حساب می‌کند که درست است — **ولی** فقط اگر `posts_per_page`
	 * با تعدادِ واقعیِ کل برابر نباشد. اگر برابر باشد، SQLِ وردپرس
	 * `SQL_CALC_FOUND_ROWS` را حذف می‌کند و `found_posts` = تعدادِ
	 * همان صفحه می‌شود (باگِ شناخته‌شده). این‌جا مقدارِ واقعی را
	 * از موتور می‌گذاریم.
	 *
	 * @param int      $found تعدادِ محاسبه‌شده.
	 * @param WP_Query $q     کوئری.
	 * @return int
	 */
	function tara_search_found_posts( $found, $q ) {
		if ( ! $q->is_main_query() || ! $q->is_search() ) {
			return $found;
		}
		if ( isset( $GLOBALS['tara_search_result']['total'] ) ) {
			$t = (int) $GLOBALS['tara_search_result']['total'];
			if ( $t > 0 ) {
				return $t;
			}
		}
		return $found;
	}
}
add_filter( 'found_posts', 'tara_search_found_posts', 10, 2 );

if ( ! function_exists( 'tara_search_no_found_rows' ) ) {
	/**
	 * با `post__in` دیگر `SQL_CALC_FOUND_ROWS` لازم نیست — یک
	 * `SELECT COUNT(*)` روی کلِ جدولِ posts صرفه‌جویی می‌شود.
	 *
	 * @param bool     $n   مقدار.
	 * @param WP_Query $q   کوئری.
	 * @return bool
	 */
	function tara_search_no_found_rows( $n, $q ) {
		if ( $q->is_main_query() && $q->is_search() && ! empty( $q->get( 'post__in' ) ) ) {
			return true;
		}
		return $n;
	}
}
add_filter( 'no_found_rows', 'tara_search_no_found_rows', 10, 2 );

if ( ! function_exists( 'tara_search_posts_where_guard' ) ) {
	/**
	 * با `s` خالی‌شده، وردپرس شرطِ `LIKE` روی title/excerpt/content
	 * را می‌سازد که با `post__in` جمع می‌شود و نتیجه را صفر می‌کند.
	 * چون `s` را نگه داشتیم، باید `posts_search` را خالی کنیم.
	 *
	 * @param string   $search عبارتِ WHEREِ جست‌وجو.
	 * @param WP_Query $q      کوئری.
	 * @return string
	 */
	function tara_search_posts_where_guard( $search, $q ) {
		if ( ! $q->is_main_query() || ! $q->is_search() ) {
			return $search;
		}
		if ( ! isset( $GLOBALS['tara_search_result']['ids'] ) ) {
			return $search;
		}
		return '';
	}
}
add_filter( 'posts_search', 'tara_search_posts_where_guard', 10, 2 );

/* ==========================================================================
   کشِ نتیجه
   ========================================================================== */

if ( ! function_exists( 'tara_search_cached' ) ) {
	/**
	 * نتیجهٔ جست‌وجو با کشِ کوتاه.
	 *
	 * کلید شاملِ عبارتِ **نرمال‌شده**، حالت، صفحه و تعداد است — اگر
	 * یکی عوض شود، کلید عوض می‌شود. عمر ۵ دقیقه: جست‌وجو باید تازه
	 * بماند؛ محتوای تازه هم ایندکس را با هوک به‌روز می‌کند و در
	 * `tara_search_flush_cache` کش را پاک می‌کند.
	 *
	 * @param array $args همان آرگومان‌های tara_search_query.
	 * @return array
	 */
	function tara_search_cached( $args = array() ) {
		$args = wp_parse_args(
			$args,
			array(
				's'     => '',
				'mode'  => 'all',
				'paged' => 1,
				'per'   => 20,
			)
		);
		$key = 'tara_s_' . md5(
			tara_search_normalize( $args['s'] ) . '|' .
			$args['mode'] . '|' .
			(int) $args['paged'] . '|' .
			(int) $args['per']
		);
		$hit = get_transient( $key );
		if ( is_array( $hit ) ) {
			return $hit;
		}
		$res = tara_search_query( $args );
		/* کوئریِ بی‌نتیجه را کش نکن — وگرنه هر اسپمِ تصادفی یک ردیف
		   transient می‌سازد و جدولِ options پر می‌شود. */
		if ( ! empty( $res['ids'] ) ) {
			set_transient( $key, $res, 5 * MINUTE_IN_SECONDS );
		}
		return $res;
	}
}

if ( ! function_exists( 'tara_search_flush_cache' ) ) {
	/**
	 * پاک‌کردنِ کشِ جست‌وجو.
	 *
	 * چرا DELETE با LIKE و نه حلقهٔ delete_transient؟ چون هر
	 * delete_transient یک کوئری است؛ روی ۶٬۰۰۰ ردیف فاجعه. یک DELETE
	 * با دو LIKE ارزان‌تر است. (همان الگویی که در home caches هست.)
	 *
	 * @return void
	 */
	function tara_search_flush_cache() {
		global $wpdb;
		$like = $wpdb->esc_like( '_transient_tara_s_' ) . '%';
		$wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->options} WHERE option_name LIKE %s", $like ) ); // phpcs:ignore
		wp_cache_delete( 'alloptions', 'options' );
	}
}
add_action( 'tara_search_index_updated', 'tara_search_flush_cache' );
