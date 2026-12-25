<?php
/**
 * ترانه‌یار — محبوب‌ترین آهنگ‌ها در بازه‌های زمانی.
 *
 * بازه‌های روز/هفته/ماه/سال از زمان نصب این لایه به‌بعد ثبت می‌شوند؛
 * شمارنده «همه زمان‌ها» از متای قدیمی `views` استفاده می‌کند.
 * بازدیدِ فرانت با درخواست AJAX ثبت می‌شود تا کش کامل صفحه (مانند WP Rocket)
 * باعث از دست‌رفتن بازدیدهای بعدی نشود.
 *
 * @package Taranehyar
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! function_exists( 'tara_popular_periods' ) ) {
	/**
	 * کلیدها، نام متاها و برچسب‌های دوره؛ ترتیب همین آرایه ترتیب تب‌هاست.
	 *
	 * @return array<string,array<string,string>>
	 */
	function tara_popular_periods() {
		return array(
			'day'   => array( 'label' => 'امروز', 'meta_key' => '_tara_popular_day', 'bucket_key' => '_tara_popular_day_bucket', 'format' => 'Y-m-d' ),
			'week'  => array( 'label' => 'این هفته', 'meta_key' => '_tara_popular_week', 'bucket_key' => '_tara_popular_week_bucket', 'format' => 'o-W' ),
			'month' => array( 'label' => 'این ماه', 'meta_key' => '_tara_popular_month', 'bucket_key' => '_tara_popular_month_bucket', 'format' => 'Y-m' ),
			'year'  => array( 'label' => 'امسال', 'meta_key' => '_tara_popular_year', 'bucket_key' => '_tara_popular_year_bucket', 'format' => 'Y' ),
			'all'   => array( 'label' => 'همه زمان‌ها', 'meta_key' => 'views', 'bucket_key' => '', 'format' => '' ),
		);
	}
}

if ( ! function_exists( 'tara_popular_normalize_periods' ) ) {
	/** فقط کلیدهای شناخته‌شده را، با ترتیب ثابت قالب، برمی‌گرداند. */
	function tara_popular_normalize_periods( $periods ) {
		$periods = is_array( $periods ) ? $periods : array();
		$wanted  = array();
		foreach ( $periods as $period ) {
			if ( ! is_scalar( $period ) ) {
				continue;
			}
			$wanted[] = function_exists( 'sanitize_key' ) ? sanitize_key( $period ) : strtolower( preg_replace( '/[^a-z0-9_-]/', '', (string) $period ) );
		}

		$out = array();
		foreach ( tara_popular_periods() as $key => $config ) {
			if ( in_array( $key, $wanted, true ) ) {
				$out[] = $key;
			}
		}
		return $out;
	}
}

if ( ! function_exists( 'tara_popular_normalize_limit' ) ) {
	/** تعداد را در بازه ۱ تا ۶۰ نگه می‌دارد، سازگار با کنترل قدیمی صفحه اصلی. */
	function tara_popular_normalize_limit( $limit, $default = 8 ) {
		if ( ! is_scalar( $limit ) ) {
			$limit = $default;
		}
		$limit = function_exists( 'absint' ) ? absint( $limit ) : abs( (int) $limit );
		if ( $limit < 1 ) {
			$limit = (int) $default;
		}
		return min( 60, max( 1, $limit ) );
	}
}

if ( ! function_exists( 'tara_popular_period_bucket' ) ) {
	/** شناسه بازه بر اساس منطقه زمانی تنظیم‌شده در وردپرس. */
	function tara_popular_period_bucket( $period, $timestamp = null ) {
		$periods = tara_popular_periods();
		if ( ! isset( $periods[ $period ] ) || 'all' === $period ) {
			return '';
		}

		$format = $periods[ $period ]['format'];
		if ( null !== $timestamp ) {
			if ( function_exists( 'wp_date' ) ) {
				return (string) wp_date( $format, (int) $timestamp );
			}
			if ( function_exists( 'date_i18n' ) ) {
				return (string) date_i18n( $format, (int) $timestamp );
			}
			return gmdate( $format, (int) $timestamp );
		}

		if ( function_exists( 'wp_date' ) ) {
			return (string) wp_date( $format );
		}
		if ( function_exists( 'current_time' ) ) {
			return (string) current_time( $format );
		}
		return gmdate( $format );
	}
}

if ( ! function_exists( 'tara_popular_increment_period' ) ) {
	/** افزایش شمارنده یک دوره؛ با عوض‌شدن bucket شمارش از یک شروع می‌شود. */
	function tara_popular_increment_period( $post_id, $period, $bucket = null ) {
		$post_id = function_exists( 'absint' ) ? absint( $post_id ) : abs( (int) $post_id );
		$config  = tara_popular_periods();
		if ( $post_id < 1 || ! isset( $config[ $period ] ) || 'all' === $period ) {
			return false;
		}

		if ( null === $bucket ) {
			$bucket = tara_popular_period_bucket( $period );
		}
		$bucket = (string) $bucket;
		if ( '' === $bucket ) {
			return false;
		}

		$meta_key   = $config[ $period ]['meta_key'];
		$bucket_key = $config[ $period ]['bucket_key'];
		$old_bucket = (string) get_post_meta( $post_id, $bucket_key, true );

		if ( $old_bucket !== $bucket ) {
			update_post_meta( $post_id, $meta_key, 1 );
			update_post_meta( $post_id, $bucket_key, $bucket );
			return 1;
		}

		$count = max( 0, (int) get_post_meta( $post_id, $meta_key, true ) ) + 1;
		update_post_meta( $post_id, $meta_key, $count );
		return $count;
	}
}

if ( ! function_exists( 'tara_popular_track_periods' ) ) {
	/** هر بازدید معتبر را در چهار دوره تقویمی ثبت می‌کند. */
	function tara_popular_track_periods( $post_id ) {
		$out = array();
		foreach ( array( 'day', 'week', 'month', 'year' ) as $period ) {
			$out[ $period ] = tara_popular_increment_period( $post_id, $period );
		}
		return $out;
	}
}

if ( ! function_exists( 'tara_popular_view_signature' ) ) {
	/** توکن عمومی وابسته به نوشته؛ اعتبارسنجی قالب درخواست است، نه احراز هویت. */
	function tara_popular_view_signature( $post_id ) {
		$post_id = (int) $post_id;
		if ( $post_id < 1 || ! function_exists( 'wp_salt' ) || ! function_exists( 'hash_hmac' ) ) {
			return '';
		}
		$blog_id = function_exists( 'get_current_blog_id' ) ? (int) get_current_blog_id() : 1;
		return hash_hmac( 'sha256', 'tara-popular-view-v1|' . $blog_id . '|' . $post_id, (string) wp_salt( 'auth' ) );
	}
}

if ( ! function_exists( 'tara_popular_set_view_cookie' ) ) {
	/** همان سیاستِ شش‌ساعته شمارنده قدیمی، با کوکی HttpOnly. */
	function tara_popular_set_view_cookie( $cookie ) {
		if ( headers_sent() ) {
			return false;
		}
		$path   = defined( 'COOKIEPATH' ) && COOKIEPATH ? COOKIEPATH : '/';
		$domain = defined( 'COOKIE_DOMAIN' ) && COOKIE_DOMAIN ? COOKIE_DOMAIN : '';
		$secure = function_exists( 'is_ssl' ) && is_ssl();
		setcookie( $cookie, '1', time() + ( defined( 'HOUR_IN_SECONDS' ) ? 6 * HOUR_IN_SECONDS : 21600 ), $path, $domain, $secure, true );
		$_COOKIE[ $cookie ] = '1';
		return true;
	}
}

if ( ! function_exists( 'tara_popular_record_period_view' ) ) {
	/** ثبت یک بازدید دوره‌ای در هر شش ساعت، با رفتار مشابه بازدید کل. */
	function tara_popular_record_period_view( $post_id ) {
		$post_id = function_exists( 'absint' ) ? absint( $post_id ) : abs( (int) $post_id );
		if ( $post_id < 1 ) {
			return false;
		}
		$cookie = 'tara_pv_seen_' . $post_id;
		if ( ! empty( $_COOKIE[ $cookie ] ) ) {
			return false;
		}
		if ( function_exists( 'tara_acc_view_ip_allowed' ) && ! tara_acc_view_ip_allowed( 'period', $post_id ) ) {
			tara_popular_set_view_cookie( $cookie );
			return false;
		}
		tara_popular_track_periods( $post_id );
		tara_popular_set_view_cookie( $cookie );
		return true;
	}
}

if ( ! function_exists( 'tara_popular_ajax_track_view' ) ) {
	/** AJAX beacon: ثبت بازدید حتی وقتی HTML از کش صفحه تحویل می‌شود. */
	function tara_popular_ajax_track_view() {
		$method = isset( $_SERVER['REQUEST_METHOD'] ) ? strtoupper( (string) $_SERVER['REQUEST_METHOD'] ) : '';
		if ( 'POST' !== $method ) {
			wp_send_json_error( array( 'message' => 'method' ), 405 );
		}

		$post_id = isset( $_POST['post_id'] ) && is_scalar( $_POST['post_id'] ) ? absint( wp_unslash( $_POST['post_id'] ) ) : 0;
		$token   = isset( $_POST['signature'] ) && is_scalar( $_POST['signature'] ) ? sanitize_text_field( wp_unslash( $_POST['signature'] ) ) : '';
		$post    = $post_id > 0 ? get_post( $post_id ) : null;
		if ( ! $post || 'post' !== $post->post_type || 'publish' !== $post->post_status ) {
			wp_send_json_error( array( 'message' => 'not_found' ), 404 );
		}

		$expected = tara_popular_view_signature( $post_id );
		if ( '' === $expected || '' === $token || ! hash_equals( $expected, $token ) ) {
			wp_send_json_error( array( 'message' => 'signature' ), 403 );
		}

		if ( function_exists( 'taranehyar_is_bot' ) && taranehyar_is_bot() ) {
			wp_send_json_success( array( 'ignored' => true ) );
		}

		$counting_enabled = function_exists( 'apply_filters' ) ? (bool) apply_filters( 'taranehyar_count_views', true, $post_id ) : true;
		$period_counted = $counting_enabled ? tara_popular_record_period_view( $post_id ) : false;

		/* فقط متای دوره‌ای نوشته می‌شود؛ `views` همچنان دستِ شمارنده اصلی است. */
		wp_send_json_success( array( 'periods_counted' => $period_counted ) );
	}
}
add_action( 'wp_ajax_tara_popular_track_view', 'tara_popular_ajax_track_view' );
add_action( 'wp_ajax_nopriv_tara_popular_track_view', 'tara_popular_ajax_track_view' );

if ( ! function_exists( 'tara_popular_query_args' ) ) {
	/** آرگومان‌های محدود و whitelistشده WP_Query برای یک دوره. */
	function tara_popular_query_args( $period, $limit = 8 ) {
		$periods = tara_popular_periods();
		if ( ! isset( $periods[ $period ] ) ) {
			return array();
		}
		$limit  = tara_popular_normalize_limit( $limit );
		$config = $periods[ $period ];
		$args   = array(
			'post_type'              => 'post',
			'post_status'            => 'publish',
			'posts_per_page'          => $limit,
			'ignore_sticky_posts'     => true,
			'no_found_rows'           => true,
			'orderby'                 => array( 'meta_value_num' => 'DESC', 'date' => 'DESC' ),
			'order'                   => 'DESC',
			'meta_key'                => $config['meta_key'],
			'update_post_meta_cache'  => true,
			'update_post_term_cache'  => true,
		);
		if ( 'all' !== $period ) {
			$args['meta_query'] = array(
				array(
					'key'     => $config['bucket_key'],
					'value'   => tara_popular_period_bucket( $period ),
					'compare' => '=',
				),
			);
		}
		return $args;
	}
}

if ( ! function_exists( 'tara_popular_query' ) ) {
	/**
	 * فهرستِ نوشته‌ها را با transient پنج‌دقیقه‌ای نگه می‌دارد؛ نتیجه cached
	 * با post__in بازچینی می‌شود تا ترتیب امتیاز حفظ بماند.
	 *
	 * @return WP_Query|null
	 */
	function tara_popular_query( $period, $limit = 8 ) {
		if ( ! class_exists( 'WP_Query' ) ) {
			return null;
		}
		$args = tara_popular_query_args( $period, $limit );
		if ( empty( $args ) ) {
			return null;
		}

		$bucket   = 'all' === $period ? 'all' : tara_popular_period_bucket( $period );
		$cache_id = 'tara_pop_ids_v1_' . $period . '_' . md5( $bucket . '|' . (int) $args['posts_per_page'] );
		$ids      = function_exists( 'get_transient' ) ? get_transient( $cache_id ) : false;
		if ( false === $ids || ! is_array( $ids ) ) {
			$query = new WP_Query( $args );
			$ids   = array();
			foreach ( (array) $query->posts as $post ) {
				$id = is_object( $post ) && isset( $post->ID ) ? (int) $post->ID : ( is_numeric( $post ) ? (int) $post : 0 );
				if ( $id > 0 ) {
					$ids[] = $id;
				}
			}
			if ( function_exists( 'set_transient' ) ) {
				$ttl = defined( 'MINUTE_IN_SECONDS' ) ? 5 * MINUTE_IN_SECONDS : 300;
				set_transient( $cache_id, $ids, $ttl );
			}
			return $query;
		}

		$ids = array_values( array_unique( array_filter( array_map( 'intval', $ids ) ) ) );
		if ( empty( $ids ) ) {
			return null;
		}
		return new WP_Query(
			array(
				'post_type'          => 'post',
				'post_status'        => 'publish',
				'post__in'           => $ids,
				'orderby'            => 'post__in',
				'posts_per_page'     => count( $ids ),
				'ignore_sticky_posts' => true,
				'no_found_rows'      => true,
			)
		);
	}
}

if ( ! function_exists( 'tara_popular_render_home_items' ) ) {
	/** کارت‌های پخشِ صفحه اصلی. */
	function tara_popular_render_home_items( $period, $limit = 8 ) {
		$query = tara_popular_query( $period, $limit );
		if ( ! $query || empty( $query->posts ) ) {
			return '<p class="tara-popular__empty">هنوز بازدیدی در این بازه ثبت نشده است.</p>';
		}

		$periods = tara_popular_periods();
		$title   = isset( $periods[ $period ]['label'] ) ? $periods[ $period ]['label'] : '';
		$tracks = function_exists( 'tara_track_playlist' ) ? tara_track_playlist( $query->posts ) : array();
		$queue  = function_exists( 'tara_queue_attrs' ) ? tara_queue_attrs( $tracks, 'محبوب‌ترین آهنگ‌ها — ' . $title ) : '';
		$before = isset( $GLOBALS['tara_card_play'] ) ? $GLOBALS['tara_card_play'] : null;

		ob_start();
		?>
<div class="song_boxs_posts tara-popular__home-posts">
<ul class="tara-popular__home-list"<?php echo $queue; // phpcs:ignore WordPress.Security.EscapeOutput -- ویژگی صف توسط تابع قالب escape می‌شود. ?>>
<?php
		$GLOBALS['tara_card_play'] = true;
		while ( $query->have_posts() ) {
			$query->the_post();
			?>
	<li><?php get_template_part( 'inc/songs_post' ); ?></li>
			<?php
		}
		if ( null === $before ) {
			unset( $GLOBALS['tara_card_play'] );
		} else {
			$GLOBALS['tara_card_play'] = $before;
		}
		wp_reset_postdata();
		?>
</ul>
</div>
		<?php
		return (string) ob_get_clean();
	}
}

if ( ! function_exists( 'tara_popular_render_sidebar_items' ) ) {
	/** فهرست فشرده سایدبار، بدون کارت/پلیر سنگین. */
	function tara_popular_render_sidebar_items( $period, $limit = 7, $new_tab = false ) {
		$query = tara_popular_query( $period, $limit );
		if ( ! $query || empty( $query->posts ) ) {
			return '<p class="tara-popular__empty">هنوز بازدیدی در این بازه ثبت نشده است.</p>';
		}

		$link_target = $new_tab ? ' target="_blank" rel="noopener noreferrer"' : '';
		ob_start();
		?>
<ul class="tara-popular__sidebar-list">
<?php while ( $query->have_posts() ) : $query->the_post(); $post_id = (int) get_the_ID(); ?>
	<li class="tara-popular__sidebar-item">
		<a href="<?php echo esc_url( get_permalink( $post_id ) ); ?>"<?php echo $link_target; // phpcs:ignore WordPress.Security.EscapeOutput -- مقدار ثابت و فقط حالت پنجره تازه است. ?>>
			<span class="tara-popular__sidebar-thumb">
			<?php
			$label = get_the_title( $post_id );
			if ( has_post_thumbnail( $post_id ) ) {
				echo get_the_post_thumbnail( $post_id, 'thumb3', array( 'alt' => $label, 'title' => $label, 'loading' => 'lazy', 'decoding' => 'async' ) ); // phpcs:ignore WordPress.Security.EscapeOutput -- HTML تصویر توسط هسته escape می‌شود.
			} else {
				?>
				<img src="<?php echo esc_url( get_template_directory_uri() . '/images/nomusics.jpg' ); ?>" width="60" height="60" alt="<?php echo esc_attr( $label ); ?>" loading="lazy" decoding="async">
				<?php
			}
			?>
			</span>
			<span class="tara-popular__sidebar-text">
			<?php
			$artist = function_exists( 'tara_music_field' ) ? (string) tara_music_field( 'artist', $post_id ) : (string) get_post_meta( $post_id, 'artist', true );
			$song   = function_exists( 'tara_music_field' ) ? (string) tara_music_field( 'song', $post_id ) : (string) get_post_meta( $post_id, 'song', true );
			if ( '' !== $artist || '' !== $song ) {
				if ( '' !== $artist ) {
					echo '<span class="song_artists">' . esc_html( $artist ) . '</span>';
				}
				if ( '' !== $song ) {
					echo '<span>' . esc_html( $song ) . '</span>';
				}
			} else {
				echo '<span>' . esc_html( $label ) . '</span>';
			}
			?>
			</span>
		</a>
	</li>
<?php endwhile; wp_reset_postdata(); ?>
</ul>
		<?php
		return (string) ob_get_clean();
	}
}

if ( ! function_exists( 'tara_popular_render_items' ) ) {
	/** خروجیِ دوره برای درخواست اولیه یا endpoint تب‌ها. */
	function tara_popular_render_items( $period, $limit, $context = 'home', $new_tab = false ) {
		$periods = tara_popular_periods();
		if ( ! isset( $periods[ $period ] ) ) {
			return '<p class="tara-popular__empty">این بازه معتبر نیست.</p>';
		}
		$limit = tara_popular_normalize_limit( $limit );
		return 'sidebar' === $context
			? tara_popular_render_sidebar_items( $period, $limit, (bool) $new_tab )
			: tara_popular_render_home_items( $period, $limit );
	}
}

if ( ! function_exists( 'tara_popular_ajax_period' ) ) {
	/** endpoint فقط خواندنی؛ دوره، تعداد و context همگی whitelist می‌شوند. */
	function tara_popular_ajax_period() {
		$period  = isset( $_POST['period'] ) && is_scalar( $_POST['period'] ) ? sanitize_key( wp_unslash( $_POST['period'] ) ) : '';
		$context = isset( $_POST['context'] ) && is_scalar( $_POST['context'] ) ? sanitize_key( wp_unslash( $_POST['context'] ) ) : 'home';
		$limit   = isset( $_POST['limit'] ) && is_scalar( $_POST['limit'] ) ? absint( wp_unslash( $_POST['limit'] ) ) : 8;
		$new_tab = isset( $_POST['new_tab'] ) && is_scalar( $_POST['new_tab'] ) && '1' === (string) wp_unslash( $_POST['new_tab'] );
		$periods = tara_popular_periods();
		if ( ! isset( $periods[ $period ] ) ) {
			wp_send_json_error( array( 'message' => 'period' ), 400 );
		}
		if ( ! in_array( $context, array( 'home', 'sidebar' ), true ) ) {
			$context = 'home';
		}
		$html = tara_popular_render_items( $period, tara_popular_normalize_limit( $limit ), $context, $new_tab );
		wp_send_json_success( array( 'period' => $period, 'html' => $html ) );
	}
}
add_action( 'wp_ajax_tara_popular_period', 'tara_popular_ajax_period' );
add_action( 'wp_ajax_nopriv_tara_popular_period', 'tara_popular_ajax_period' );

if ( ! function_exists( 'tara_popular_home_enabled' ) ) {
	function tara_popular_home_enabled() {
		return function_exists( 'tara_opt_on' ) ? tara_opt_on( 'index_pv', true ) : ( 'off' !== ot_get_option( 'index_pv', 'on' ) );
	}
}

if ( ! function_exists( 'tara_popular_home_periods' ) ) {
	/** بازه‌های فعالِ صفحه اصلی، قابل کنترل از تنظیمات قالب. */
	function tara_popular_home_periods() {
		$out = array();
		$setting_keys = array(
			'day'   => 'index_pv_day',
			'week'  => 'index_pv_week',
			'month' => 'index_pv_month',
			'year'  => 'index_pv_year',
			'all'   => 'index_pv_all',
		);
		foreach ( tara_popular_periods() as $period => $config ) {
			$key = isset( $setting_keys[ $period ] ) ? $setting_keys[ $period ] : '';
			if ( '' === $key ) {
				continue;
			}
			$on  = function_exists( 'tara_opt_on' ) ? tara_opt_on( $key, true ) : ( 'off' !== ot_get_option( $key, 'on' ) );
			if ( $on ) {
				$out[] = $period;
			}
		}
		return $out;
	}
}

if ( ! function_exists( 'tara_popular_home_position_choices' ) ) {
	/** جایگاه‌های مجاز بخش محبوب‌ترین‌ها در صفحه اصلی. */
	function tara_popular_home_position_choices() {
		return array(
			array( 'value' => 'before_new', 'label' => 'پیش از تازه‌ترین‌ها' ),
			array( 'value' => 'after_new', 'label' => 'پس از تازه‌ترین‌ها (جای فعلی)' ),
			array( 'value' => 'bottom', 'label' => 'پایین صفحه، پیش از فهرست هنرمندان' ),
		);
	}
}

if ( ! function_exists( 'tara_popular_home_position' ) ) {
	/** جای انتخاب‌شده را محدود می‌کند؛ مقدار پیش‌فرض همان جای فعلی است. */
	function tara_popular_home_position() {
		$raw = function_exists( 'ot_get_option' ) ? ot_get_option( 'index_pv_position', 'after_new' ) : 'after_new';
		if ( ! is_scalar( $raw ) ) {
			return 'after_new';
		}

		$position = function_exists( 'sanitize_key' )
			? sanitize_key( $raw )
			: strtolower( preg_replace( '/[^a-z0-9_-]/', '', (string) $raw ) );
		foreach ( tara_popular_home_position_choices() as $choice ) {
			if ( isset( $choice['value'] ) && (string) $choice['value'] === $position ) {
				return $position;
			}
		}
		return 'after_new';
	}
}

if ( ! function_exists( 'tara_popular_home_section' ) ) {
	/** بلوک محبوب‌ترین‌ها در خانه. */
	function tara_popular_home_section() {
		if ( ! tara_popular_home_enabled() ) {
			return '';
		}
		$periods = tara_popular_home_periods();
		if ( empty( $periods ) ) {
			return '';
		}
		$title = function_exists( 'ot_get_option' ) ? (string) ot_get_option( 'index_pt', 'محبوب‌ترین آهنگ‌ها' ) : 'محبوب‌ترین آهنگ‌ها';
		if ( '' === trim( $title ) ) {
			$title = 'محبوب‌ترین آهنگ‌ها';
		}
		$limit = function_exists( 'ot_get_option' ) ? ot_get_option( 'index_nm', 8 ) : 8;
		$active_raw = function_exists( 'ot_get_option' ) ? ot_get_option( 'index_pv_default', 'day' ) : 'day';
		$active = is_scalar( $active_raw ) ? sanitize_key( $active_raw ) : 'day';
		if ( ! in_array( $active, $periods, true ) ) {
			$active = in_array( 'day', $periods, true ) ? 'day' : reset( $periods );
		}
		$attrs = array(
			'periods' => $periods,
			'active'  => $active,
			'limit'   => tara_popular_normalize_limit( $limit ),
			'context' => 'home',
		);

		ob_start();
		?>
<!-- محبوب‌ترین‌ها بر پایه بازدید واقعی در بازه‌های تقویمی -->
<div class="song_boxs tara-popular-home">
	<div class="songs_title_box">
		<h3><?php echo esc_html( $title ); ?></h3>
		<div class="clear"></div>
		<div class="liner"></div>
	</div>
	<?php echo tara_popular_render_switcher( $attrs ); // phpcs:ignore WordPress.Security.EscapeOutput -- ساختار داخلی با مقادیر escapeشده است. ?>
	<div class="clear"></div>
</div>
		<?php
		return (string) ob_get_clean();
	}
}

if ( ! function_exists( 'tara_popular_home_render_at' ) ) {
	/** بخش و پیوند پرش را تنها در جای انتخاب‌شده و فقط یک بار چاپ می‌کند. */
	function tara_popular_home_render_at( $position ) {
		static $rendered = false;
		if ( $rendered || ! is_scalar( $position ) ) {
			return '';
		}

		$position = function_exists( 'sanitize_key' )
			? sanitize_key( $position )
			: strtolower( preg_replace( '/[^a-z0-9_-]/', '', (string) $position ) );
		$valid = false;
		foreach ( tara_popular_home_position_choices() as $choice ) {
			if ( isset( $choice['value'] ) && (string) $choice['value'] === $position ) {
				$valid = true;
				break;
			}
		}
		if ( ! $valid || tara_popular_home_position() !== $position ) {
			return '';
		}

		$rendered = true;
		return '<div id="popular-songs" class="ab-section-anchor"></div>' . tara_popular_home_section();
	}
}

if ( ! function_exists( 'tara_popular_render_switcher' ) ) {
	/** تب‌های دسترس‌پذیر؛ تنها فهرست فعال ابتدا از سرور می‌آید. */
	function tara_popular_render_switcher( $args = array() ) {
		$all      = tara_popular_periods();
		$periods  = isset( $args['periods'] ) ? tara_popular_normalize_periods( $args['periods'] ) : array_keys( $all );
		$context  = isset( $args['context'] ) && 'sidebar' === $args['context'] ? 'sidebar' : 'home';
		$limit    = isset( $args['limit'] ) ? tara_popular_normalize_limit( $args['limit'] ) : 8;
		$new_tab  = ! empty( $args['new_tab'] );
		$active   = isset( $args['active'] ) && in_array( $args['active'], $periods, true ) ? $args['active'] : ( isset( $periods[0] ) ? $periods[0] : 'day' );
		if ( empty( $periods ) ) {
			return '';
		}

		static $instance = 0;
		$instance++;
		$uid = function_exists( 'wp_unique_id' ) ? wp_unique_id( 'tara-popular-' ) : 'tara-popular-' . $instance;
		$label = 'sidebar' === $context ? 'محبوب‌ترین‌های سایدبار' : 'محبوب‌ترین‌های صفحه اصلی';

		ob_start();
		?>
<div class="tara-popular__switcher tara-popular__switcher--<?php echo esc_attr( $context ); ?>" data-tara-popular data-context="<?php echo esc_attr( $context ); ?>" data-limit="<?php echo esc_attr( $limit ); ?>" data-new-tab="<?php echo $new_tab ? '1' : '0'; ?>" data-active-period="<?php echo esc_attr( $active ); ?>">
	<div class="tara-popular__tabs" role="tablist" aria-label="<?php echo esc_attr( $label ); ?>">
		<?php foreach ( $periods as $period ) { $tab_id = $uid . '-tab-' . $period; $panel_id = $uid . '-panel-' . $period; ?>
		<button type="button" class="tara-popular__tab" role="tab" id="<?php echo esc_attr( $tab_id ); ?>" aria-controls="<?php echo esc_attr( $panel_id ); ?>" aria-selected="<?php echo $active === $period ? 'true' : 'false'; ?>" tabindex="<?php echo $active === $period ? '0' : '-1'; ?>" data-tara-popular-tab data-period="<?php echo esc_attr( $period ); ?>"><?php echo esc_html( $all[ $period ]['label'] ); ?></button>
		<?php } ?>
	</div>
	<div class="tara-popular__panels">
		<?php foreach ( $periods as $period ) { $tab_id = $uid . '-tab-' . $period; $panel_id = $uid . '-panel-' . $period; $is_active = ( $active === $period ); ?>
		<div class="tara-popular__panel" role="tabpanel" id="<?php echo esc_attr( $panel_id ); ?>" aria-labelledby="<?php echo esc_attr( $tab_id ); ?>" data-tara-popular-panel data-period="<?php echo esc_attr( $period ); ?>" data-loaded="0" aria-live="polite"<?php echo $is_active ? '' : ' hidden'; ?>>
			<?php echo $is_active ? tara_popular_render_items( $period, $limit, $context, $new_tab ) : ''; // phpcs:ignore WordPress.Security.EscapeOutput -- HTML کارت‌ها توسط قالب escape شده است. ?>
		</div>
		<?php } ?>
	</div>
</div>
		<?php
		return (string) ob_get_clean();
	}
}

if ( ! function_exists( 'tara_popular_home_is_active' ) ) {
	function tara_popular_home_is_active() {
		return function_exists( 'tara_page_is_home' ) && tara_page_is_home() && tara_popular_home_enabled() && ! empty( tara_popular_home_periods() );
	}
}

if ( ! function_exists( 'tara_popular_sidebar_is_active' ) ) {
	function tara_popular_sidebar_is_active() {
		return function_exists( 'is_active_widget' ) && is_active_widget( false, false, 'tarlanweb_ir_popular', true );
	}
}

if ( ! function_exists( 'tara_popular_should_load_styles' ) ) {
	function tara_popular_should_load_styles() {
		return tara_popular_home_is_active() || tara_popular_sidebar_is_active();
	}
}

if ( ! function_exists( 'tara_popular_enqueue_assets' ) ) {
	function tara_popular_enqueue_assets() {
		$has_switcher = tara_popular_should_load_styles();
		$has_tracker  = function_exists( 'is_singular' ) && is_singular( 'post' );
		if ( ! $has_switcher && ! $has_tracker ) {
			return;
		}

		$theme_uri = defined( 'TARANEHYAR_URI' ) ? TARANEHYAR_URI : get_template_directory_uri();
		$js_rel    = '/js/tara-popular.js';
		$ver       = function_exists( 'taranehyar_asset_ver' ) ? taranehyar_asset_ver( $js_rel ) : ( defined( 'TARANEHYAR_VERSION' ) ? TARANEHYAR_VERSION : '1' );
		wp_enqueue_script( 'taranehyar-popular', $theme_uri . $js_rel, array(), $ver, true );
		wp_localize_script(
			'taranehyar-popular',
			'TaraPopularConfig',
			array(
				'ajaxUrl'    => admin_url( 'admin-ajax.php' ),
				'periodAction' => 'tara_popular_period',
				'trackAction'  => 'tara_popular_track_view',
			)
		);

		if ( $has_tracker ) {
			$post_id = (int) get_queried_object_id();
			$post    = $post_id ? get_post( $post_id ) : null;
			if ( $post && 'post' === $post->post_type && 'publish' === $post->post_status ) {
				wp_localize_script(
					'taranehyar-popular',
					'TaraPopularTracker',
					array(
						'postId'    => $post_id,
						'signature' => tara_popular_view_signature( $post_id ),
					)
				);
			}
		}
	}
}
add_action( 'wp_enqueue_scripts', 'tara_popular_enqueue_assets', 20 );
