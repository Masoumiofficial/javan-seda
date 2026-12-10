<?php
/**
 * ab-search-index.php — موتورِ جست‌وجوی آهنگ بان (ایندکسِ اختصاصی)
 * ==========================================================================
 * مسئله
 * --------------------------------------------------------------------------
 * جست‌وجوی خامِ وردپرس فقط `post_title` و `post_content` و `post_excerpt`
 * را می‌بیند. متنِ ترانه در ACF (`music_text` = postmeta) است، پس
 * «دلم گرفته از این شهر» هیچ نتیجه‌ای نمی‌داد.
 *
 * و `LIKE '%...%'` روی `wp_postmeta` برای این کار **غلط** است: با
 * ۶٬۰۰۰ آهنگ یعنی ~۶٬۰۰۰ ردیفِ متا در هر جست‌وجو، اسکنِ کاملِ جدول،
 * و روی هاستِ اشتراکی به‌سرعت timeout.
 *
 * راه‌حل
 * --------------------------------------------------------------------------
 * یک ایندکسِ نرمال‌شده در جدولِ خودش (`{prefix}tara_search_index`):
 *
 *     post_id      BIGINT UNSIGNED  PK
 *     norm_title   TEXT             عنوانِ نرمال‌شده (فارسی + لاتین)
 *     norm_artist  TEXT             نامِ هنرمندِ نرمال‌شده
 *     norm_lyrics  LONGTEXT         متنِ ترانهٔ نرمال‌شده
 *     lyrics_hash  CHAR(32)         برای تشخیصِ تغییرِ واقعی
 *     is_lyrics    TINYINT          ۰ = ترانه ندارد
 *     indexed_at   DATETIME
 *
 * چرا این و نه FULLTEXT؟
 *   • FULLTEXTِ MySQL به دیکشنریِ واژه نیاز دارد؛ برای فارسی پارسرِ
 *     بومی ندارد (نه InnoDB نه MyISAM). با `ngram` هم فقط روی MySQL
 *     5.7+ و با تنظیمِ سرور کار می‌کند که روی هاستِ اشتراکی در دستِ
 *     ما نیست. یعنی FULLTEXT روی این سایت **کار نمی‌کرد**.
 *   • ایدهٔ «هیچ ایندکسی، فقط LIKE» یعنی اسکنِ کامل در هر بازدید.
 *   • ایندکسِ خودمان: یک SELECT با `LIKE` روی **یک** جدولِ کوچک که
 *     ایندکسِ `post_id` دارد، و شمارش/صفحه‌بندی در SQL انجام می‌شود.
 *     متنِ ترانه در همان جدول است، پس join لازم نیست.
 *
 * محدودیتِ صادقانه: این هنوز `LIKE '%...%'` است و از ایندکسِ B-tree
 * برای بخشِ «شاملِ» استفاده نمی‌کند. تفاوتِ اصلی با طرحِ قبلی این است
 * که ۱) روی جدولِ مخصوص و باریک‌ترِ خودش است نه postmetaِ مشترک با
 * بقیهٔ افزونه‌ها، ۲) هیچ postmeta hydration و هیچ WP_Queryِ سنگین
 * در مسیر نیست، ۳) صفحه‌بندی و شمارش در SQL است نه در PHP.
 * بنچمارکِ واقعی در `tools/bench-search.mjs` است؛ عدد را آن‌جا ببینید،
 * نه در این کامنت.
 *
 * @package Taranehyar
 * @since   4.2.0
 */

if ( ! defined( 'ABSPATH' ) && ! defined( 'TARA_TEST' ) ) {
	exit;
}

/**
 * نامِ جدولِ ایندکس.
 *
 * @return string
 */
function tara_search_table() {
	global $wpdb;
	return $wpdb->prefix . 'tara_search_index';
}

/**
 * نسخهٔ اسکیمای ایندکس. تغییرِ ساختار ⇒ bump و `tara_search_maybe_install`
 * جدول را بازمی‌سازد (بدونِ حذفِ داده: ستون‌ها با ALTER اضافه می‌شوند).
 *
 * @return string
 */
function tara_search_schema_version() {
	return '1';
}

/* ==========================================================================
   نصب — فقط یک‌بار، در هوکِ admin_init
   ========================================================================== */
if ( ! function_exists( 'tara_search_maybe_install' ) ) {
	/**
	 * ساختِ جدول اگر نبود (یا نسخه‌اش قدیمی بود).
	 *
	 * عمداً `dbDelta` استفاده شده تا با استانداردِ وردپرس هم‌خوان باشد
	 * و اگر جدول از قبل هست، دست نزند.
	 *
	 * @return bool آیا جدول آماده است.
	 */
	function tara_search_maybe_install() {
		global $wpdb;

		$installed = (string) get_option( 'tara_search_schema', '' );
		if ( tara_search_schema_version() === $installed ) {
			return true;
		}

		require_once ABSPATH . 'wp-admin/includes/upgrade.php';

		$table   = tara_search_table();
		$collate = $wpdb->get_charset_collate();

		/* utf8mb4 لازم است: نام‌های هنرمند ایموجی/نویسه‌های کمیاب دارند. */
		$sql = "CREATE TABLE {$table} (
			post_id BIGINT(20) UNSIGNED NOT NULL,
			norm_title TEXT NULL,
			norm_artist TEXT NULL,
			norm_lyrics LONGTEXT NULL,
			lyrics_hash CHAR(32) NOT NULL DEFAULT '',
			is_lyrics TINYINT(1) NOT NULL DEFAULT 0,
			indexed_at DATETIME NOT NULL DEFAULT '0000-00-00 00:00:00',
			PRIMARY KEY  (post_id),
			KEY lyrics_flag (is_lyrics)
		) {$collate};";

		dbDelta( $sql );

		/* اگر dbDelta به هر دلیلی جدول را نساخت، صادقانه گزارش کن. */
		$exists = $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $table ) ); // phpcs:ignore
		if ( $exists !== $table ) {
			update_option( 'tara_search_schema_error', 'table_missing', false );
			return false;
		}

		update_option( 'tara_search_schema', tara_search_schema_version(), false );
		delete_option( 'tara_search_schema_error' );
		return true;
	}
}

/* ==========================================================================
   ایندکس‌کردنِ یک نوشته
   ========================================================================== */

if ( ! function_exists( 'tara_search_collect_artist' ) ) {
	/**
	 * نامِ هنرمند برای ایندکس.
	 *
	 * ترتیبِ تلاش: فیلدِ ACF/ACom `artist` → تاکسونومیِ هنرمند →
	 * فیلدِ `artist_en`. همه با هم جمع می‌شوند (نه «اولی که پیدا شد»)
	 * چون آهنگ‌های دونفره هر دو خواننده را در تاکسونومی دارند و
	 * جست‌وجو باید هر دو را پیدا کند.
	 *
	 * @param int $post_id شناسه.
	 * @return string
	 */
	function tara_search_collect_artist( $post_id ) {
		$names = array();

		/* فیلدهای متنی */
		foreach ( array( 'artist', 'artist_en' ) as $key ) {
			$v = function_exists( 'tara_music_field' ) ? tara_music_field( $key, $post_id ) : get_post_meta( $post_id, $key, true );
			if ( is_array( $v ) ) {
				$v = implode( ' ', array_filter( array_map( 'strval', $v ) ) );
			}
			$v = trim( (string) $v );
			if ( '' !== $v ) {
				$names[] = $v;
			}
		}

		/* تاکسونومی‌ها */
		if ( function_exists( 'tara_artist_tax' ) ) {
			$tax = tara_artist_tax();
			if ( $tax && is_object_in_taxonomy( 'post', $tax ) ) {
				$terms = get_the_terms( $post_id, $tax );
				if ( is_array( $terms ) ) {
					foreach ( $terms as $t ) {
						if ( isset( $t->name ) ) {
							$names[] = (string) $t->name;
						}
					}
				}
			}
		}

		return implode( ' ', array_unique( array_filter( $names ) ) );
	}
}

if ( ! function_exists( 'tara_search_collect_lyrics' ) ) {
	/**
	 * متنِ ترانه — فقط از فیلدِ `music_text`.
	 *
	 * ⚠ این تابع هرگز به فیلد برنمی‌نویسد. فقط می‌خواند.
	 *
	 * @param int $post_id شناسه.
	 * @return string
	 */
	function tara_search_collect_lyrics( $post_id ) {
		$raw = function_exists( 'tara_music_field' ) ? tara_music_field( 'music_text', $post_id ) : get_post_meta( $post_id, 'music_text', true );
		if ( is_array( $raw ) ) {
			$raw = implode( "\n", array_filter( array_map( 'strval', $raw ) ) );
		}
		$raw = (string) $raw;
		/* ترانه ممکن است HTML داشته باشد (ویرایشگر). تگ‌ها باید بروند،
		   وگرنه «<p>» هم در ایندکس می‌آید و عبارت‌های مزخرف تطبیق می‌دهند. */
		$raw = wp_strip_all_tags( $raw );
		return trim( $raw );
	}
}

if ( ! function_exists( 'tara_search_index_post' ) ) {
	/**
	 * ایندکس (یا حذف از ایندکس) یک نوشته.
	 *
	 * @param int  $post_id شناسه.
	 * @param bool $force   حتی اگر هش عوض نشده، بازنویسی کن.
	 * @return bool
	 */
	function tara_search_index_post( $post_id, $force = false ) {
		global $wpdb;

		$post_id = (int) $post_id;
		if ( $post_id <= 0 ) {
			return false;
		}
		$post = get_post( $post_id );
		if ( ! $post ) {
			return false;
		}

		$table = tara_search_table();

		/* وضعیت‌هایی که **نباید** در جست‌وجوی عمومی بیایند.
		   `inherit` هم رد می‌شود: revision و attachment. */
		$indexable = in_array( $post->post_status, array( 'publish', 'future', 'private' ), true );

		/* private واقعاً باید در جست‌وجو بیاید؟ نه برای کاربرِ مهمان.
		   ولی برای کاربرِ واردشده بله. راهِ ساده و درست: private را
		   ایندکس می‌کنیم و در کوئری با capability فیلتر می‌کنیم.
		   این‌جا فقط draft/trash/inherit بیرون می‌مانند. */
		if ( ! $indexable ) {
			$wpdb->delete( $table, array( 'post_id' => $post_id ), array( '%d' ) ); // phpcs:ignore
			return true;
		}

		$title  = (string) get_post_field( 'post_title', $post_id );
		$artist = tara_search_collect_artist( $post_id );
		$lyrics = tara_search_collect_lyrics( $post_id );

		$norm_title  = tara_search_normalize( $title );
		$norm_artist = tara_search_normalize( $artist );
		$norm_lyrics = tara_search_normalize( $lyrics );

		/* هش فقط از متنِ ترانه — تغییرِ عنوان ایندکسِ ترانه را بی‌دلیل
		   بازنویسی نمی‌کند، ولی چون کلِ ردیف یک‌جا نوشته می‌شود،
		   هر سه فیلد هم‌زمان به‌روز می‌شوند. */
		$hash = md5( $norm_lyrics );

		if ( ! $force ) {
			$old = $wpdb->get_var( $wpdb->prepare( "SELECT lyrics_hash FROM {$table} WHERE post_id = %d", $post_id ) ); // phpcs:ignore
			if ( null !== $old && $old === $hash ) {
				return true; // تغییری نیست
			}
		}

		$data = array(
			'post_id'     => $post_id,
			'norm_title'  => $norm_title,
			'norm_artist' => $norm_artist,
			'norm_lyrics' => $norm_lyrics,
			'lyrics_hash' => $hash,
			'is_lyrics'   => '' !== $norm_lyrics ? 1 : 0,
			'indexed_at'  => current_time( 'mysql' ),
		);
		$fmt  = array( '%d', '%s', '%s', '%s', '%s', '%d', '%s' );

		/* REPLACE INTO: یک کوئری، بدونِ SELECTِ اضافه. روی جدولِ با
		   کلیدِ اصلیِ post_id به‌اندازهٔ کافی سریع است. */
		$ok = $wpdb->replace( $table, $data, $fmt ); // phpcs:ignore
		return false !== $ok;
	}
}

if ( ! function_exists( 'tara_search_unindex_post' ) ) {
	/**
	 * حذف از ایندکس (trash/delete).
	 *
	 * @param int $post_id شناسه.
	 * @return void
	 */
	function tara_search_unindex_post( $post_id ) {
		global $wpdb;
		$wpdb->delete( tara_search_table(), array( 'post_id' => (int) $post_id ), array( '%d' ) ); // phpcs:ignore
	}
}

/* ==========================================================================
   چرخهٔ عمر — هوک‌ها
   ========================================================================== */

if ( ! function_exists( 'tara_search_hooks' ) ) {
	/**
	 * اتصالِ هوک‌ها.
	 *
	 * چرا `save_post` و `transition_post_status` هر دو؟
	 *   • `save_post` برای تغییرِ محتوا (متنِ ترانه عوض شد).
	 *   • `transition_post_status` برای تغییرِ وضعیت (draft→publish،
	 *     publish→trash). بعضی مسیرها (quick edit، bulk edit) یکی را
	 *     صدا می‌زنند و نه دیگری.
	 * ایندکس‌کردن دوباره ارزان است (مقایسهٔ هش) پس تکرار ضرری ندارد.
	 *
	 * @return void
	 */
	function tara_search_hooks() {
		add_action( 'save_post', 'tara_search_on_save', 20, 3 );
		add_action( 'transition_post_status', 'tara_search_on_status', 10, 3 );
		add_action( 'deleted_post', 'tara_search_unindex_post' );
		add_action( 'trashed_post', 'tara_search_unindex_post' );
		add_action( 'untrashed_post', 'tara_search_index_post' );
	}
}
tara_search_hooks();

if ( ! function_exists( 'tara_search_on_save' ) ) {
	/**
	 * @param int     $post_id شناسه.
	 * @param WP_Post $post    نوشته.
	 * @param bool    $update  آیا به‌روزرسانی است.
	 * @return void
	 */
	function tara_search_on_save( $post_id, $post = null, $update = false ) {
		unset( $update );
		if ( ! $post instanceof WP_Post ) {
			return;
		}
		if ( wp_is_post_revision( $post_id ) || wp_is_post_autosave( $post_id ) ) {
			return;
		}
		/* فقط همان انواعی که در جست‌وجو می‌آیند. */
		if ( 'post' !== $post->post_type && 'page' !== $post->post_type ) {
			return;
		}
		tara_search_index_post( $post_id );
	}
}

if ( ! function_exists( 'tara_search_on_status' ) ) {
	/**
	 * @param string  $new_status وضعیتِ تازه.
	 * @param string  $old_status وضعیتِ قبلی.
	 * @param WP_Post $post       نوشته.
	 * @return void
	 */
	function tara_search_on_status( $new_status, $old_status, $post = null ) {
		unset( $old_status );
		if ( ! $post instanceof WP_Post ) {
			return;
		}
		if ( 'post' !== $post->post_type && 'page' !== $post->post_type ) {
			return;
		}
		if ( 'trash' === $new_status ) {
			tara_search_unindex_post( $post->ID );
			return;
		}
		tara_search_index_post( $post->ID );
	}
}

/* ==========================================================================
   ایندکس‌گذاریِ اولیه — دسته‌ای و قابلِ ادامه
   ========================================================================== */

if ( ! function_exists( 'tara_search_reindex_batch' ) ) {
	/**
	 * ایندکس‌کردنِ یک دسته.
	 *
	 * چرا دسته‌ای؟ روی ۶٬۰۰۰ آهنگ، ایندکس‌کردنِ همه در یک درخواست
	 * timeout می‌دهد. هر دسته ۱۰۰ تایی، و پیشرفت در option ذخیره
	 * می‌شود تا از همان‌جا ادامه دهد.
	 *
	 * @param int  $limit     چند نوشته در این دسته.
	 * @param int  $offset    از کجا.
	 * @param bool $force     بازنویسیِ همه.
	 * @return array{processed:int,total:int,done:bool}
	 */
	function tara_search_reindex_batch( $limit = 100, $offset = 0, $force = false ) {
		global $wpdb;
		$limit  = max( 1, min( 500, (int) $limit ) );
		$offset = max( 0, (int) $offset );

		$total = (int) $wpdb->get_var( // phpcs:ignore
			$wpdb->prepare(
				"SELECT COUNT(*) FROM {$wpdb->posts} WHERE post_type IN ('post','page') AND post_status NOT IN ('auto-draft','inherit','trash')"
			)
		);

		$ids = $wpdb->get_col( // phpcs:ignore
			$wpdb->prepare(
				"SELECT ID FROM {$wpdb->posts}
				 WHERE post_type IN ('post','page') AND post_status NOT IN ('auto-draft','inherit','trash')
				 ORDER BY ID ASC LIMIT %d OFFSET %d",
				$limit,
				$offset
			)
		);

		if ( ! is_array( $ids ) ) {
			return array( 'processed' => 0, 'total' => $total, 'done' => true );
		}

		$n = 0;
		foreach ( $ids as $id ) {
			if ( tara_search_index_post( (int) $id, $force ) ) {
				$n++;
			}
		}

		$done = ( $offset + count( $ids ) ) >= $total;
		update_option(
			'tara_search_reindex_progress',
			array(
				'offset' => $offset + count( $ids ),
				'total'  => $total,
				'done'   => $done,
				'time'   => time(),
			),
			false
		);
		if ( $done ) {
			update_option( 'tara_search_index_built', time(), false );
		}
		return array( 'processed' => $n, 'total' => $total, 'done' => $done );
	}
}

if ( ! function_exists( 'tara_search_index_count' ) ) {
	/**
	 * چند ردیف در ایندکس است (برای نمایشِ سلامت در ادمین).
	 *
	 * @return array{rows:int,with_lyrics:int}
	 */
	function tara_search_index_count() {
		global $wpdb;
		$table = tara_search_table();
		/* اگر جدول نبود، صفر برگردان — بدونِ خطای SQL در لاگ. */
		$exists = $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $table ) ); // phpcs:ignore
		if ( $exists !== $table ) {
			return array( 'rows' => 0, 'with_lyrics' => 0 );
		}
		$rows = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$table}" ); // phpcs:ignore
		$lyr  = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$table} WHERE is_lyrics = 1" ); // phpcs:ignore
		return array( 'rows' => $rows, 'with_lyrics' => $lyr );
	}
}
