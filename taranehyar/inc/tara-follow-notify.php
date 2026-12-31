<?php
/**
 * اعلانِ «اثرِ تازه» برای دنبال‌کننده‌ها — v4.1.0، فاز ۳
 * ==========================================================================
 * صورتِ مسئله:
 *   کاربر خواننده‌ای را دنبال می‌کند و انتظار دارد وقتی اثر تازه‌ای
 *   منتشر شد باخبر شود. اگر این را با hook روی `save_post` بسازیم:
 *
 *   - هنگامِ انتشارِ یک آلبومِ ۱۵ آهنگه، ۱۵ اعلان پشتِ سر هم می‌آید؛
 *     برای ۵۰۰ دنبال‌کننده یعنی ۷٬۵۰۰ ردیف usermeta در یک ثانیه.
 *   - هنگامِ ویرایشِ فقط تیتر، اعلانِ تکراری می‌رود.
 *   - هنگامِ importِ انبوه، هر ردیف یک query می‌شود.
 *
 *   پس این کار **cron** است، نه hook. و با «کلیدِ dedupe» محافظت می‌شود.
 *
 * طراحی:
 *   هر ۱۵ دقیقه، حداکثر ۲۰ آهنگِ تازه‌منتشرشده بررسی می‌شود.
 *   برای هر آهنگ، دنبال‌کننده‌های هنرمندش (با متای `tara_follows`)
 *   یک‌جا واکشی می‌شوند — نه با `meta_query`ِ سنگین.
 *
 * چرا «بدونِ تکرار»:
 *   کلیدِ `tara_nf_{post_id}` در آپشن‌ها. یک‌بار نوشته شود → تا ابد
 *   دیگر برای آن آهنگ اعلان نمی‌رود. حتی اگر cron دوباره اجرا شود،
 *   یا کاربر unfollow/follow کند و برگردد.
 *
 * چرا سقفِ ۲۰:
 *   اگر سایت ۵۰۰۰ آهنگِ منتشرنشده داشته باشد و cron اول اجرا شود،
 *   نباید ۵۰۰۰ آهنگ را با هم پردازش کند. ۲۰ تا در هر اجرا کافی است و
 *   بقیه در اجرای بعدی. هیچ اعلانی گم نمی‌شود، فقط صف می‌شود.
 *
 * چرا این «سیستمِ اجتماعیِ سنگین» نیست:
 *   هیچ جدولِ تازه، هیچ صفِ اختصاصی، هیچ سرویسِ بیرونی.
 *   یک hookِ cron + یک آپشنِ counter + خودِ `tara_acc_notify`.
 * ==========================================================================
 *
 * @package Taranehyar
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/* -------------------------------------------------------------------------
 * ۱) زمان‌بندی
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_nf_schedule' ) ) {
	/**
	 * ثبتِ رویدادِ cron (یک‌بار).
	 *
	 * @return void
	 */
	function tara_nf_schedule() {
		if ( ! function_exists( 'wp_next_scheduled' ) || ! function_exists( 'wp_schedule_event' ) ) {
			return;
		}
		if ( wp_next_scheduled( 'tara_nf_cron' ) ) {
			return;
		}
		/* ۱۵ دقیقه — نه بیشتر (بیش از حد بی‌درنگ نیست) و نه کمتر
		   (روی هاستِ اشتراکی بارِ اضافی است). */
		wp_schedule_event( time() + 300, 'tara_nf_15min', 'tara_nf_cron' );
	}
}

if ( function_exists( 'add_filter' ) ) {
	/**
	 * افزودنِ بازهٔ ۱۵ دقیقه‌ای به زمان‌بندِ WordPress.
	 *
	 * @param array $schedules بازه‌های موجود.
	 * @return array
	 */
	function tara_nf_schedules( $schedules ) {
		if ( ! isset( $schedules['tara_nf_15min'] ) ) {
			$schedules['tara_nf_15min'] = array(
				'interval' => 900,
				'display'  => 'هر ۱۵ دقیقه (ترانه‌یار)',
			);
		}

		return $schedules;
	}
	add_filter( 'cron_schedules', 'tara_nf_schedules' );
}

if ( function_exists( 'add_action' ) ) {
	add_action( 'init', 'tara_nf_schedule', 20 );
	add_action( 'tara_nf_cron', 'tara_nf_run' );
}

/* -------------------------------------------------------------------------
 * ۲) اجرا
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_nf_run' ) ) {
	/**
	 * پردازشِ آهنگ‌های تازه و ارسالِ اعلان.
	 *
	 * @return int تعدادِ اعلان‌های ارسال‌شده.
	 */
	function tara_nf_run() {
		if ( ! function_exists( 'tara_acc_notify' ) || ! function_exists( 'tara_acc_feature' ) ) {
			/* ماژولِ حساب خاموش است — کاری نیست. */
			return 0;
		}
		if ( ! tara_acc_feature( 'notifications' ) ) {
			return 0;
		}

		/* نشانگرِ «تا کجا پردازش شد» */
		$since = function_exists( 'get_option' ) ? (int) get_option( 'tara_nf_since', 0 ) : 0;
		if ( $since <= 0 ) {
			/* اولین اجرا: از همین حالا شروع کن، نه از ابتدای تاریخ.
			   وگرنه روی سایتِ قدیمی، هزاران اعلانِ آرشیوی می‌رود. */
			if ( function_exists( 'update_option' ) ) {
				update_option( 'tara_nf_since', time(), false );
			}

			return 0;
		}

		$posts = tara_nf_recent_posts( $since );
		if ( empty( $posts ) ) {
			return 0;
		}

		$sent   = 0;
		$max_ts = $since;

		foreach ( $posts as $post ) {
			$post_id       = (int) $post->ID;
			$modified_gmt  = isset( $post->post_modified_gmt ) ? trim( (string) $post->post_modified_gmt ) : '';
			$modified_time = '' !== $modified_gmt ? strtotime( $modified_gmt . ' UTC' ) : false;
			if ( false !== $modified_time ) {
				/* WP_Post::post_modified_gmt رشتهٔ UTC است؛ نشانگرِ option عددی است. */
				$max_ts = max( $max_ts, (int) $modified_time );
			}

			/* dedupe — اگر قبلاً برای این آهنگ رفته، رد کن */
			if ( function_exists( 'get_option' ) && get_option( 'tara_nf_' . $post_id, false ) ) {
				continue;
			}

			$sent += tara_nf_notify_post( $post );
		}

		if ( function_exists( 'update_option' ) ) {
			update_option( 'tara_nf_since', $max_ts, false );
		}

		return $sent;
	}
}

if ( ! function_exists( 'tara_nf_recent_posts' ) ) {
	/**
	 * آهنگ‌های تازه (حداکثر ۲۰ تا).
	 *
	 * چرا `posts_per_page` ۲۰:
	 *   این سقفِ واقعیِ پردازش است، نه یک عددِ دلبخواه. با ۲۰، بدترین
	 *   حالت (۲۰ آهنگ × ۵۰۰ دنبال‌کننده) در یک اجرا ۲۰ query برای
	 *   دنبال‌کننده‌ها و ۲۰ آپشن است — کم و قابلِ پیش‌بینی.
	 *
	 * @param int $since timestamp.
	 * @return array
	 */
	function tara_nf_recent_posts( $since ) {
		if ( ! function_exists( 'get_posts' ) ) {
			return array();
		}

		$args = array(
			'post_type'        => function_exists( 'tara_music_post_type' ) ? tara_music_post_type() : 'post',
			'post_status'      => 'publish',
			'posts_per_page'   => 20,
			'orderby'          => 'modified',
			'order'            => 'ASC',
			'fields'           => 'all',
			'suppress_filters' => false,
		);

		/* فیلترِ زمانی — فقط چیزهایی که بعد از نشانگر تغییر کرده‌اند. */
		$args['date_query'] = array(
			array(
				'column'    => 'post_modified_gmt',
				'after'     => gmdate( 'Y-m-d H:i:s', $since ),
				'inclusive' => false,
			),
		);

		return get_posts( $args );
	}
}

if ( ! function_exists( 'tara_nf_notify_post' ) ) {
	/**
	 * ارسالِ اعلان برای یک آهنگ به دنبال‌کننده‌های هنرمندش.
	 *
	 * @param WP_Post $post آهنگ.
	 * @return int تعدادِ ارسال.
	 */
	function tara_nf_notify_post( $post ) {
		$post_id = isset( $post->ID ) ? (int) $post->ID : 0;
		if ( $post_id <= 0 ) {
			return 0;
		}

		$title = function_exists( 'get_the_title' ) ? get_the_title( $post_id ) : '';
		$url   = function_exists( 'get_permalink' ) ? get_permalink( $post_id ) : '';
		if ( '' === $title ) {
			return 0;
		}

		$followers = tara_nf_followers( $post_id );
		if ( empty( $followers ) ) {
			/* حتی اگر دنبال‌کننده نبود، علامت بزن تا دوباره بررسی نشود. */
			if ( function_exists( 'update_option' ) ) {
				update_option( 'tara_nf_' . $post_id, time(), false );
			}

			return 0;
		}

		$sent = 0;
		foreach ( $followers as $uid ) {
			$ok = tara_acc_notify(
				$uid,
				array(
					'k'     => 'new-' . $post_id,
					'title' => sprintf( 'اثرِ تازه: %s', $title ),
					'url'   => $url,
				)
			);
			if ( $ok ) {
				$sent++;
			}
		}

		if ( function_exists( 'update_option' ) ) {
			update_option( 'tara_nf_' . $post_id, time(), false );
		}

		/* پاک‌سازیِ دوره‌ای — هر ۲۰۰ آهنگ یک‌بار.
		   بدونِ این، هزاران آپشنِ `tara_nf_*` در `wp_options` جمع می‌شود
		   و هر `alloptions` را سنگین می‌کند (با autoload=false کمتر، ولی
		   باز هم). */
		$n = function_exists( 'get_option' ) ? (int) get_option( 'tara_nf_count', 0 ) : 0;
		$n++;
		if ( function_exists( 'update_option' ) ) {
			update_option( 'tara_nf_count', $n, false );
		}
		if ( 0 === $n % 200 && function_exists( 'tara_nf_gc' ) ) {
			tara_nf_gc();
		}

		return $sent;
	}
}

if ( ! function_exists( 'tara_nf_followers' ) ) {
	/**
	 * شناسهٔ کاربرانی که هنرمندِ این آهنگ را دنبال می‌کنند.
	 *
	 * چرا `get_users` با `meta_key` و نه `WP_Query`:
	 *   `tara_follows` یک آرایهٔ سریالایز است؛ «شاملِ X» را نمی‌شود با
	 *   مقایسهٔ ساده گرفت. ولی یک `meta_key` با `fields => 'ids'` و
	 *   `number => 500` ارزان است و در حافظه فیلتر می‌شود.
	 *
	 * سقفِ ۵۰۰:
	 *   بالاتر از این، `get_users` خودش سنگین می‌شود. اگر سایتی
	 *   ۵۰۰+ دنبال‌کننده دارد، این تابع باید به صف منتقل شود — که
	 *   خارج از دامنهٔ ۴.۱.۰ است و در مستندات ثبت می‌شود.
	 *
	 * @param int $post_id آهنگ.
	 * @return array
	 */
	function tara_nf_followers( $post_id ) {
		$term_ids = tara_nf_post_terms( $post_id );
		if ( empty( $term_ids ) || ! function_exists( 'get_users' ) ) {
			return array();
		}

		$users = get_users(
			array(
				'meta_key' => 'tara_follows', // phpcs:ignore WordPress.DB.SlowDBQuery
				'fields'   => 'ids',
				'number'   => 500,
			)
		);

		$out = array();
		foreach ( (array) $users as $uid ) {
			$list = function_exists( 'tara_acc_follows' ) ? tara_acc_follows( (int) $uid ) : array();
			foreach ( (array) $list as $tid ) {
				if ( in_array( (int) $tid, $term_ids, true ) ) {
					$out[] = (int) $uid;
					break;
				}
			}
		}

		return $out;
	}
}

if ( ! function_exists( 'tara_nf_post_terms' ) ) {
	/**
	 * شناسهٔ ترم‌های هنرمندِ یک آهنگ.
	 *
	 * @param int $post_id آهنگ.
	 * @return array
	 */
	function tara_nf_post_terms( $post_id ) {
		if ( ! function_exists( 'get_the_terms' ) ) {
			return array();
		}
		$tax  = function_exists( 'tara_artist_tax' ) ? tara_artist_tax() : 'artist';
		$list = get_the_terms( $post_id, $tax );
		if ( ! is_array( $list ) ) {
			return array();
		}

		return array_map(
			function ( $t ) {
				return isset( $t->term_id ) ? (int) $t->term_id : 0;
			},
			$list
		);
	}
}

if ( ! function_exists( 'tara_nf_gc' ) ) {
	/**
	 * پاک‌سازیِ کلیدهای قدیمیِ dedupe.
	 *
	 * چرا پاک می‌کنیم:
	 *   بعد از ۲۰۰ آهنگ، کلیدهای قدیمی دیگر کاربرد ندارند — آهنگی که
	 *   ۶ ماه پیش منتشر شده دیگر «تازه» نیست. نگه‌داشتنشان یعنی رشدِ
	 *   بی‌پایانِ `wp_options`.
	 *
	 * چرا ۹۰ روز:
	 *   کوتاه‌تر = خطرِ اعلانِ تکراری اگر آهنگی دوباره ویرایش شود.
	 *   بلندتر = آپشن‌های بیشتر. ۹۰ روز تعادل است.
	 *
	 * @return int تعدادِ پاک‌شده.
	 */
	function tara_nf_gc() {
		if ( ! function_exists( 'get_option' ) || ! function_exists( 'delete_option' ) ) {
			return 0;
		}
		$rows = function_exists( 'tara_nf_keys' ) ? tara_nf_keys() : array();
		if ( empty( $rows ) ) {
			return 0;
		}
		$cut  = time() - ( 90 * DAY_IN_SECONDS );
		$gone = 0;
		foreach ( (array) $rows as $key ) {
			$ts = (int) get_option( $key, 0 );
			if ( $ts > 0 && $ts < $cut ) {
				delete_option( $key );
				$gone++;
			}
		}

		return $gone;
	}
}

if ( ! function_exists( 'tara_nf_keys' ) ) {
	/**
	 * فهرستِ کلیدهای dedupe.
	 *
	 * @return array
	 */
	function tara_nf_keys() {
		global $wpdb;
		if ( ! isset( $wpdb ) || ! is_object( $wpdb ) ) {
			return array();
		}

		return (array) $wpdb->get_col( // phpcs:ignore WordPress.DB.DirectDatabaseQuery
			"SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE 'tara_nf_%' AND option_name NOT LIKE 'tara_nf__%'"
		);
	}
}
