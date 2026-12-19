<?php
/**
 * رادیو ترانه یار — داده، تنظیمات و نقطه پایانی AJAX (نسخه ۳.۹.۰)
 * =========================================================================
 * چه می‌کند؟
 *   • یک «ایستگاه» می‌سازد که آهنگ‌ها را پشت سر هم و **با میکس** پخش می‌کند.
 *   • منبع آهنگ‌ها را از قواعد روشن می‌گیرد:
 *       جدیدترین‌ها | پربازدیدترین‌ها | تصادفی | ترکیبی هوشمند
 *     و می‌تواند به یک ژانر/حال‌وهوا محدود شود.
 *   • همان صف با AJAX هم قابل گرفتن است (برای «بعدی»، «شافل» و بزرگ‌کردن
 *     صف وقتی به آخرش رسیدیم).
 *
 * چرا جدا از پلیر اصلی؟
 *   پلیر «رادیو» در inc/tara-ui.php یک کارت تک‌قطعه‌ای است و موتور آن
 *   (js/tara-player.js) برای پخش خطی یک فهرست نوشته شده. «میکس زنده»
 *   به دو المان صوتی هم‌زمان، کراس‌فید زمان‌دار و صف خودتجدیدشونده نیاز
 *   دارد؛ پس موتور مستقل (js/tara-radio.js) دارد و کنار پلیر اصلی
 *   می‌نشیند، نه روی آن. هیچ کلاس یا شناسه پلیر قبلی عوض نشده است.
 *
 * BPM اختیاری در متای نوشته ذخیره می‌شود؛ جدول جدیدی ساخته نمی‌شود و ورودی‌های AJAX اعتبارسنجی می‌شوند.
 *
 * @package Taranehyar
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/* -------------------------------------------------------------------------
 * ۰) پیش‌فرض‌ها و خواندن تنظیمات
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_radio_defaults' ) ) {
	/**
	 * پیش‌فرض همه تنظیم‌های رادیو در یک جا.
	 *
	 * عدد‌ها عمدا ملایم انتخاب شده‌اند: کراس‌فید ۶ ثانیه‌ای برای بیشتر
	 * آهنگ‌های فارسی (که معمولا ۳ تا ۴ دقیقه‌اند) حس «دی‌جی» می‌دهد ولی
	 * آهنگ را خفه نمی‌کند.
	 *
	 * @return array
	 */
	function tara_radio_defaults() {
		$defaults = array(
			'on'             => 'on',      // کلید اصلی
			'mode'           => 'mixed',   // منبع پیش‌فرض: mixed|new|views|random|hot
			'xfade'          => 6,         // ثانیه کراس‌فید
			'tempo'          => 'on',      // هم‌ترازی نرم سرعت (دی‌جی)
			'fx'             => 'on',      // افکت فیلتر/اکو در گذر (اگر CORS اجازه بدهد)
			'cue'            => 0,         // پرش از ابتدای قطعه (ثانیه)
			'limit'          => 20,        // طول صف هر نوبت
			'duck'           => 35,        // صدای موسیقی هنگام وکال ایستگاه (درصد)
			'station'        => 'on',      // وکال معرفی سایت
			'station_every'  => 3,         // هر چند آهنگ یک‌بار
			'station_text'   => 'رادیو {site}؛ پخش پیوسته آهنگ‌های فارسی. گوش کنید.',
			'station_file'   => '',        // فایل صوتی آماده وکال (اختیاری)
			'station_names'  => 'on',      // نامیدن آهنگ بعدی
			'station_next'   => 'بعدی: {title} از {artist}؛ رادیو {site}.',
			'chime'          => 'on',      // نوای کوتاه ایستگاه پیش از وکال
			'autostart'      => '',        // پخش خودکار در صفحه رادیو (مرورگرها اغلب می‌بندند)
			'home'           => 'on',      // کارت رادیو در صفحه اصلی
			'artist'         => 'on',      // دی‌جی اختصاصی هنرمند
			'playlist_curated' => 'on',
			'playlist_personal' => 'on',
			'artist_player'  => 'on',      // پلیر مستقل فهرست آثار هنرمند
			'home_featured'  => 'on',      // فقط آهنگ‌های «بخش ویژه» در صفحه اصلی
			'archives'       => 'on',      // دی‌جی‌باکس در آرشیو ژانر/حال‌وهوا
			'user_add'       => 'off',     // دکمه «افزودن به رادیو» برای کاربران
		);

		return apply_filters( 'tara_radio_defaults', $defaults );
	}
}

if ( ! function_exists( 'tara_radio_option' ) ) {
	/**
	 * یک تنظیم رادیو با پیش‌فرض.
	 *
	 * @param string $key     شناسه.
	 * @param mixed  $default پیش‌فرض دلخواه (اختیاری).
	 * @return mixed
	 */
	function tara_radio_option( $key, $default = null ) {
		$defaults = tara_radio_defaults();
		if ( null === $default ) {
			$default = isset( $defaults[ $key ] ) ? $defaults[ $key ] : '';
		}

		$value = function_exists( 'ot_get_option' ) ? ot_get_option( 'radio_' . $key, $default ) : $default;
		if ( is_array( $value ) ) {
			$value = '';
		}
		if ( '' === $value || null === $value ) {
			return $default;
		}

		return $value;
	}
}

if ( ! function_exists( 'tara_radio_user_add_on' ) ) {
	/**
	 * آیا دکمه «افزودن به رادیو» به کاربر نشان داده شود؟
	 *
	 * از نسخه ۳.۱۰.۱ پیش‌فرض **خاموش** است: دکمه در صفحه آهنگ و روی ردیف‌های
	 * فهرست دیده نمی‌شود تا صفحه آهنگ شلوغ نشود. رادیو خودش سر جایش کار
	 * می‌کند و صف را از قواعد تنظیمات می‌سازد. اگر مدیر خواست، از تنظیمات
	 * قالب → «رادیو و دی‌جی» روشنش می‌کند.
	 *
	 * @return bool
	 */
	function tara_radio_user_add_on() {
		$value = tara_radio_option( 'user_add', 'off' );
		if ( function_exists( 'tara_opt_on' ) ) {
			return (bool) tara_opt_on( 'radio_user_add', false );
		}

		return in_array( strtolower( (string) $value ), array( 'on', '1', 'true', 'yes' ), true );
	}
}

if ( ! function_exists( 'tara_radio_on' ) ) {
	/**
	 * آیا رادیو روشن است؟ (کلید on/off را مثل بقیه قالب می‌فهمد)
	 *
	 * @return bool
	 */
	function tara_radio_on() {
		$value = tara_radio_option( 'on', 'on' );
		if ( function_exists( 'tara_opt_on' ) ) {
			return (bool) tara_opt_on( 'radio_on', true );
		}

		return ! in_array( strtolower( (string) $value ), array( 'off', '0', 'false', 'no' ), true );
	}
}

if ( ! function_exists( 'tara_radio_modes' ) ) {
	/**
	 * نام فارسی منبع‌ها — هم برای رادیو و هم برای پنل.
	 *
	 * @return array<string,string>
	 */
	function tara_radio_modes() {
		return array(
			'mixed'  => 'ترکیبی هوشمند',
			'new'    => 'جدیدترین‌ها',
			'views'  => 'پربازدیدترین‌ها',
			'random' => 'تصادفی',
			'hot'    => 'داغ این فصل',
		);
	}
}

if ( ! function_exists( 'tara_radio_settings' ) ) {
	/**
	 * تنظیم‌های موثر رادیو برای مرورگر (JSON).
	 *
	 * @return array
	 */
	function tara_radio_settings() {
		$modes = tara_radio_modes();
		$mode  = (string) tara_radio_option( 'mode', 'mixed' );
		if ( ! isset( $modes[ $mode ] ) ) {
			$mode = 'mixed';
		}

		$xfade = max( 0, min( 20, (int) tara_radio_option( 'xfade', 6 ) ) );
		$limit = max( 4, min( 40, (int) tara_radio_option( 'limit', 20 ) ) );

		$station_files = array();
		foreach ( array( 'station_file', 'station_file_2', 'station_file_3', 'station_file_4', 'station_file_5' ) as $file_key ) {
			$file = esc_url_raw( (string) tara_radio_option( $file_key, '' ) );
			if ( '' !== $file && ! in_array( $file, $station_files, true ) ) { $station_files[] = $file; }
		}

		$settings = array(
			'mode'      => $mode,
			'xfade'     => $xfade,
			'tempo'     => ( 'on' === (string) tara_radio_option( 'tempo', 'on' ) ),
			'fx'        => ( 'on' === (string) tara_radio_option( 'fx', 'on' ) ),
			'cue'       => max( 0, min( 30, (int) tara_radio_option( 'cue', 0 ) ) ),
			'limit'     => $limit,
			'duck'      => max( 0, min( 90, (int) tara_radio_option( 'duck', 35 ) ) ) / 100,
			'chime'     => ( 'on' === (string) tara_radio_option( 'chime', 'on' ) ),
			'autostart' => ( 'on' === (string) tara_radio_option( 'autostart', '' ) ),
			'site'      => (string) get_bloginfo( 'name' ),
			'station'   => array(
				'on'    => ( 'on' === (string) tara_radio_option( 'station', 'on' ) ),
				'every' => max( 1, min( 12, (int) tara_radio_option( 'station_every', 3 ) ) ),
				'text'  => (string) tara_radio_option( 'station_text' ),
				'next'  => (string) tara_radio_option( 'station_next' ),
				'names' => ( 'on' === (string) tara_radio_option( 'station_names', 'on' ) ),
				'file'  => esc_url_raw( (string) tara_radio_option( 'station_file', '' ) ),
				'files' => $station_files,
			),
			'labels'    => array(
				'play'   => 'پخش رادیو',
				'pause'  => 'توقف',
				'buffer' => 'در حال آماده‌سازی…',
				'empty'  => 'آهنگی برای این بخش پیدا نشد.',
				'added'  => 'به رادیو اضافه شد.',
				'inMine' => 'از قبل در فهرست شما بود.',
				'mine'   => 'فهرست من',
				'station' => 'رادیو ترانه یار',
			),
		);

		return apply_filters( 'tara_radio_settings', $settings );
	}
}

/* -------------------------------------------------------------------------
 * ۱) استخراج آهنگ‌ها
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_radio_duration' ) ) {
	/**
	 * مدت آهنگ به ثانیه (۰ = نامعلوم).
	 *
	 * @param int $post_id شناسه.
	 * @return int
	 */
	function tara_radio_duration( $post_id ) {
		$post_id = (int) $post_id;
		if ( ! $post_id ) {
			return 0;
		}

		foreach ( array( 'duration', 'music_duration', 'song_duration' ) as $key ) {
			$raw = get_post_meta( $post_id, $key, true );
			if ( is_numeric( $raw ) ) {
				return max( 0, (int) $raw );
			}
			if ( is_string( $raw ) && preg_match( '/^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/', trim( $raw ), $m ) ) {
				$parts = array_reverse( array_slice( $m, 1 ) );
				$sec   = 0;
				foreach ( $parts as $i => $piece ) {
					$sec += (int) $piece * pow( 60, $i );
				}
				return $sec;
			}
		}

		return 0;
	}
}

/* BPM دستی و اختیاری: بدون داده، هیچ ادعای تشخیص خودکار ضرب نمی‌کنیم. */
if ( ! function_exists( 'tara_radio_bpm' ) ) {
	function tara_radio_bpm( $value ) {
		if ( ! is_scalar( $value ) || ! is_numeric( $value ) ) { return 0; }
		$value = (float) $value;
		return $value >= 60 && $value <= 200 ? round( $value, 1 ) : 0;
	}
}
if ( ! function_exists( 'tara_radio_bpm_box' ) ) {
	function tara_radio_bpm_box( $post ) {
		wp_nonce_field( 'tara_radio_bpm_save', 'tara_radio_bpm_nonce' );
		$value = tara_radio_bpm( get_post_meta( $post->ID, '_tara_radio_bpm', true ) );
		echo '<label for="tara-radio-bpm">سرعت آهنگ (BPM، اختیاری)</label> <input id="tara-radio-bpm" name="tara_radio_bpm" type="number" min="60" max="200" step="0.1" value="' . esc_attr( $value ? $value : '' ) . '">';
		echo '<p>اگر BPM معتبر هر دو آهنگ ثبت شده باشد، سرعت ورودی هنگام گذر به صورت محدود تنظیم می‌شود؛ در غیر این صورت سرعت اصلی حفظ می‌شود. این تنظیم ضرب‌ها یا وکال را خودکار تشخیص نمی‌دهد.</p>';
	}
	function tara_radio_bpm_register() { add_meta_box( 'tara-radio-bpm-box', 'میکس رادیو', 'tara_radio_bpm_box', 'post', 'side', 'default' ); }
	function tara_radio_bpm_save( $id ) {
		if ( ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) || ( function_exists( 'wp_is_post_revision' ) && wp_is_post_revision( $id ) ) || ! isset( $_POST['tara_radio_bpm_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['tara_radio_bpm_nonce'] ) ), 'tara_radio_bpm_save' ) || ! current_user_can( 'edit_post', $id ) || ! isset( $_POST['tara_radio_bpm'] ) ) { return; }
		$value = tara_radio_bpm( wp_unslash( $_POST['tara_radio_bpm'] ) );
		if ( $value ) { update_post_meta( $id, '_tara_radio_bpm', $value ); } else { delete_post_meta( $id, '_tara_radio_bpm' ); }
	}
	add_action( 'add_meta_boxes', 'tara_radio_bpm_register' );
	add_action( 'save_post_post', 'tara_radio_bpm_save' );
}

if ( ! function_exists( 'tara_radio_track' ) ) {
	/**
	 * یک آهنگ به شکل آماده JSON.
	 *
	 * @param int $post_id شناسه.
	 * @return array|null
	 */
	function tara_radio_track( $post_id ) {
		$post_id = (int) $post_id;
		if ( ! $post_id || ! function_exists( 'tara_track_src' ) ) {
			return null;
		}

		$src = tara_track_src( $post_id );
		if ( '' === $src ) {
			return null;
		}

		/* اگر آهنگ کاور نداشت، به‌جای <img> شکسته همان تصویر جانشین
		   خود قالب می‌آید؛ این‌طور کارت هیچ‌وقت جای خالی/آیکون شکسته ندارد. */
		$cover = (string) tara_track_cover( $post_id, 'thumb2' );
		if ( '' === trim( $cover ) ) {
			$cover = get_template_directory_uri() . '/images/nomusics.jpg';
		}

		return array(
			'id'       => $post_id,
			'title'    => (string) tara_track_title( $post_id ),
			'artist'   => (string) tara_track_artist( $post_id ),
			'src'      => (string) $src,
			'cover'    => $cover,
			'link'     => (string) get_permalink( $post_id ),
			'duration' => (int) tara_radio_duration( $post_id ),
			'bpm'      => tara_radio_bpm( get_post_meta( $post_id, '_tara_radio_bpm', true ) ),
		);
	}
}

if ( ! function_exists( 'tara_radio_query_ids' ) ) {
	/**
	 * شناسه‌های یک «منبع» را برمی‌گرداند (بدون فیلتر فایل صوتی).
	 *
	 * @param string $mode    new|views|random|hot.
	 * @param array  $args    taxonomy/term_id/exclude/limit.
	 * @return int[]
	 */
	function tara_radio_query_ids( $mode, $args ) {
		$args = wp_parse_args(
			$args,
			array(
				'taxonomy' => '',
				'term_id'  => 0,
				'exclude'  => array(),
				'limit'    => 20,
				'pool'     => '',
			)
		);

		/* آرشیو نامعتبر هرگز به صف عمومی تبدیل نشود. */
		if ( '' !== $args['taxonomy'] || (int) $args['term_id'] > 0 ) {
			if ( '' === $args['taxonomy'] || (int) $args['term_id'] < 1 || ! taxonomy_exists( $args['taxonomy'] ) ) { return array(); }
			$term = get_term( (int) $args['term_id'], $args['taxonomy'] );
			if ( ! $term || is_wp_error( $term ) || $term->taxonomy !== $args['taxonomy'] ) { return array(); }
		}
		$artist_tax = function_exists( 'tara_artist_tax' ) ? tara_artist_tax() : 'artist';
		$is_artist = '' !== $args['taxonomy'] && $args['taxonomy'] === $artist_tax;
		$limit = max( 1, min( 60, (int) $args['limit'] ) );
		$query = array(
			'post_type'              => 'post',
			'post_status'            => 'publish',
			'posts_per_page'         => $limit,
			'no_found_rows'          => true,
			'ignore_sticky_posts'    => true,
			'update_post_term_cache' => false,
			'fields'                 => 'ids',
			'suppress_filters'       => false,
			'post__not_in'           => array_map( 'absint', (array) $args['exclude'] ),
		);

		/* «بخش ویژه» = همان آهنگ‌هایی که با تیک vip_song در اسلایدر ویژه
		   گذاشته شده‌اند. رادیوی صفحه اصلی پیش‌فرض فقط از همین‌ها ساخته
		   می‌شود تا خانه دقیقا همان چیزی باشد که مدیر انتخاب کرده است. */
		if ( 'featured' === $args['pool'] ) {
			$query['meta_query'] = array( // phpcs:ignore WordPress.DB.SlowDBQuery -- لازم است
				array(
					'key'     => 'vip_song',
					'value'   => '1',
					'compare' => 'LIKE',
				),
			);
		}

		if ( $is_artist ) {
			/* همان نگاشت صفحه هنرمند؛ اخبار، بیوگرافی و ویدیو وارد رادیو نشوند. */
			$type_map = apply_filters( 'tara_artist_type_map', array( 'mp3' => 'audio', 'audio' => 'audio', 'ahang' => 'audio', 'آهنگ' => 'audio', 'آهنگ جدید' => 'audio', 'song' => 'audio', 'mp4' => 'video', 'video' => 'video', 'musicvideo' => 'video', 'music-video' => 'video', 'موزیک ویدیو' => 'video', 'موزیک‌ویدیو' => 'video', 'کلیپ' => 'video', 'album' => 'album', 'آلبوم' => 'album' ) );
			$audio_types = array_keys( array_filter( (array) $type_map, function ( $type ) { return 'audio' === $type; } ) );
			if ( empty( $audio_types ) ) { return array(); }
			$query['meta_query'][] = array( 'key' => 'musics_type', 'value' => $audio_types, 'compare' => 'IN' );
		}

		if ( '' !== $args['taxonomy'] && (int) $args['term_id'] > 0 && taxonomy_exists( $args['taxonomy'] ) ) {
			$query['tax_query'] = array( // phpcs:ignore WordPress.DB.SlowDBQuery -- لازم است
				array(
					'taxonomy' => $args['taxonomy'],
					'field'    => 'term_id',
					'terms'    => (int) $args['term_id'],
					'include_children' => ! $is_artist,
				),
			);
		}

		switch ( $mode ) {
			case 'views':
				$query['meta_key'] = 'views'; // phpcs:ignore WordPress.DB.SlowDBQuery
				$query['orderby']  = 'meta_value_num';
				$query['order']    = 'DESC';
				break;

			case 'random':
				$query['orderby'] = 'rand';
				break;

			case 'hot':
				/* «داغ این فصل» = پربازدید در ۱۸۰ روز گذشته، بر اساسِ
				   تاریخ واقعی انتشار (تاریخ WordPress فقط fallback است). */
				$query['meta_key'] = 'views'; // phpcs:ignore WordPress.DB.SlowDBQuery
				$query['orderby']  = 'meta_value_num';
				$query['order']    = 'DESC';
				if ( function_exists( 'tara_release_date_range_args' ) ) {
					$query = tara_release_date_range_args(
						$query,
						array(
							'after'     => tara_release_date_ago( '-180 days' ),
							'inclusive' => true,
						)
					);
				} else {
					$query['date_query'] = array( array( 'after' => '180 days ago', 'inclusive' => true ) );
				}
				break;

			case 'new':
			default:
				$query = function_exists( 'tara_release_date_order_args' )
					? tara_release_date_order_args( $query, 'DESC' )
					: array_merge( $query, array( 'orderby' => 'date', 'order' => 'DESC' ) );
				break;
		}

		$ids = get_posts( $query );

		return array_values( array_map( 'absint', (array) $ids ) );
	}
}

if ( ! function_exists( 'tara_radio_cache_key' ) ) {
	/** کلید کش سبک نتایج (فقط برای منبع‌های غیر تصادفی). */
	function tara_radio_cache_key( $args ) {
		ksort( $args );
		return 'tara_radio_' . md5( (string) wp_json_encode( $args ) );
	}
}

if ( ! function_exists( 'tara_radio_ids' ) ) {
	/**
	 * صف نهایی شناسه‌ها با ترکیب منابع.
	 *
	 * @param array $args taxonomy/term_id/mode/limit/exclude.
	 * @return int[]
	 */
	function tara_radio_ids( $args ) {
		$args = wp_parse_args(
			$args,
			array(
				'taxonomy' => '',
				'term_id'  => 0,
				'mode'     => 'mixed',
				'limit'    => 20,
				'exclude'  => array(),
				'pool'     => '',
			)
		);

		if ( '' !== $args['taxonomy'] || (int) $args['term_id'] > 0 ) {
			if ( '' === $args['taxonomy'] || (int) $args['term_id'] < 1 || ! taxonomy_exists( $args['taxonomy'] ) ) { return array(); }
			$term = get_term( (int) $args['term_id'], $args['taxonomy'] );
			if ( ! $term || is_wp_error( $term ) || $term->taxonomy !== $args['taxonomy'] ) { return array(); }
		}

		$modes = tara_radio_modes();
		if ( ! isset( $modes[ $args['mode'] ] ) ) {
			$args['mode'] = 'mixed';
		}

		$limit   = max( 1, min( 40, (int) $args['limit'] ) );
		$exclude = array_map( 'absint', (array) $args['exclude'] );
		$cache   = ( 'random' !== $args['mode'] );

		$cache_args = array(
			'tax'     => (string) $args['taxonomy'],
			'term'    => (int) $args['term_id'],
			'mode'    => (string) $args['mode'],
			'limit'   => $limit,
			'exclude' => $exclude,
			'pool'    => (string) $args['pool'],
		);

		if ( $cache ) {
			$cached = get_transient( tara_radio_cache_key( $cache_args ) );
			if ( is_array( $cached ) ) {
				return array_map( 'absint', $cached );
			}
		}

		/* سه برابر می‌گیریم، چون آهنگ‌های بدون فایل صوتی حذف می‌شوند و
		   باید صف نهایی همچنان پر باشد. */
		$fetch = min( 60, $limit * 3 );

		$pick = array();
		if ( 'mixed' === $args['mode'] ) {
			$half = (int) ceil( $fetch / 2 );
			$new  = tara_radio_query_ids( 'new', array_merge( $args, array( 'limit' => $half ) ) );
			$top  = tara_radio_query_ids( 'views', array_merge( $args, array( 'limit' => $half ) ) );
			/* چیدمان یک‌درمیان: نو / پربازدید / نو / پربازدید… تنوع صدا
			   بالا می‌رود و دو آهنگ هم‌زمان از یک خواننده پشت هم نمی‌آید. */
			$max = max( count( $new ), count( $top ) );
			for ( $i = 0; $i < $max; $i++ ) {
				if ( isset( $new[ $i ] ) ) {
					$pick[] = $new[ $i ];
				}
				if ( isset( $top[ $i ] ) ) {
					$pick[] = $top[ $i ];
				}
			}
		} else {
			$pick = tara_radio_query_ids( $args['mode'], array_merge( $args, array( 'limit' => $fetch ) ) );
		}

		$pick = array_values( array_unique( array_map( 'absint', $pick ) ) );

		/* اگر «داغ» یا منبع انتخابی کم آورد، با جدیدترین‌ها پر می‌کنیم. */
		if ( count( $pick ) < $fetch && ( ! function_exists( 'tara_artist_tax' ) || $args['taxonomy'] !== tara_artist_tax() ) ) {
			$fill = tara_radio_query_ids(
				'new',
				array_merge(
					$args,
					array(
						'limit'   => $fetch - count( $pick ),
						'exclude' => array_merge( $exclude, $pick ),
					)
				)
			);
			$pick = array_values( array_unique( array_merge( $pick, $fill ) ) );
		}

		/* فقط آهنگ‌هایی که واقعا فایل صوتی دارند، تا سقف خواسته‌شده. */
		$ids = array();
		foreach ( $pick as $post_id ) {
			if ( count( $ids ) >= $limit ) {
				break;
			}
			if ( function_exists( 'tara_track_src' ) && '' !== tara_track_src( $post_id ) ) {
				$ids[] = (int) $post_id;
			}
		}

		if ( count( $ids ) > 2 && ( ! function_exists( 'tara_artist_tax' ) || $args['taxonomy'] !== tara_artist_tax() ) ) {
			$ids = tara_radio_interleave( $ids );
		}

		/* اگر «بخش ویژه» خالی بود، رادیو نباید خاموش شود؛ همان منبع
		   عمومی جایگزین می‌شود (یک‌بار، بدون حلقه). */
		if ( empty( $ids ) && 'featured' === $args['pool'] ) {
			return tara_radio_ids( array_merge( $args, array( 'pool' => '' ) ) );
		}

		if ( $cache ) {
			set_transient( tara_radio_cache_key( $cache_args ), $ids, 3 * MINUTE_IN_SECONDS );
		}

		return $ids;
	}
}

if ( ! function_exists( 'tara_radio_artist_id' ) ) {
	/**
	 * شناسه خواننده یک آهنگ (۰ = نامعلوم).
	 *
	 * @param int $post_id شناسه.
	 * @return int
	 */
	function tara_radio_artist_id( $post_id ) {
		$tax = function_exists( 'tara_artist_tax' ) ? tara_artist_tax() : 'artist';
		if ( ! function_exists( 'get_the_terms' ) ) {
			return 0;
		}
		$terms = get_the_terms( (int) $post_id, $tax );
		if ( is_array( $terms ) && ! empty( $terms ) && isset( $terms[0]->term_id ) ) {
			return (int) $terms[0]->term_id;
		}
		return 0;
	}
}

if ( ! function_exists( 'tara_radio_interleave' ) ) {
	/**
	 * چیدمان هوشمند صف: تا جای ممکن دو آهنگ پشت‌سرهم از یک خواننده نیاید.
	 *
	 * چرا؟ شنونده رادیو بعد از دو دقیقه اگر دو قطعه متوالی از یک هنرمند
	 * بشنود، حس می‌کند صف دستی چیده شده. این تابع با یک انتخاب حریصانه
	 * (O(n²) روی حداکثر ۴۰ آهنگ) ترتیب را بازمی‌چیند و ترتیب اصلی را
	 * تا جایی که ممکن است نگه می‌دارد.
	 *
	 * @param int[] $ids شناسه‌ها.
	 * @return int[]
	 */
	function tara_radio_interleave( $ids ) {
		$pool = array_values( array_map( 'absint', (array) $ids ) );
		if ( count( $pool ) < 3 ) {
			return $pool;
		}

		if ( function_exists( 'update_object_term_cache' ) ) {
			update_object_term_cache( $pool, 'post' );
		}

		$artist = array();
		foreach ( $pool as $post_id ) {
			$artist[ $post_id ] = tara_radio_artist_id( $post_id );
		}

		$out     = array();
		$last    = 0;
		$has_last = false;

		while ( ! empty( $pool ) ) {
			$pick     = null;
			$pick_idx = 0;

			foreach ( $pool as $i => $post_id ) {
				$a = $artist[ $post_id ];
				if ( ! $has_last || 0 === $a || $a !== $last ) {
					$pick     = $post_id;
					$pick_idx = $i;
					break;
				}
			}

			if ( null === $pick ) {
				$pick     = $pool[0];
				$pick_idx = 0;
			}

			$out[]    = $pick;
			$last     = $artist[ $pick ];
			$has_last = true;
			array_splice( $pool, $pick_idx, 1 );
		}

		return $out;
	}
}

if ( ! function_exists( 'tara_radio_tracks' ) ) {
	/**
	 * صف آماده پخش (آرایه آهنگ‌ها).
	 *
	 * @param array $args taxonomy/term_id/mode/limit/exclude.
	 * @return array
	 */
	function tara_radio_tracks( $args = array() ) {
		$args   = wp_parse_args(
			$args,
			array(
				'taxonomy' => '',
				'term_id'  => 0,
				'mode'     => (string) tara_radio_option( 'mode', 'mixed' ),
				'limit'    => (int) tara_radio_option( 'limit', 20 ),
				'exclude'  => array(),
				'pool'     => '',
			)
		);
		$tracks = array();

		foreach ( tara_radio_ids( $args ) as $post_id ) {
			$track = tara_radio_track( $post_id );
			if ( $track ) {
				$tracks[] = $track;
			}
		}

		return $tracks;
	}
}

/* -------------------------------------------------------------------------
 * ۲) نقطه پایانی AJAX (برای بعدی/شافل/بزرگ‌کردن صف)
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_radio_ajax' ) ) {
	/**
	 * خروجی JSON: صف تازه برای همین بخش/منبع.
	 *
	 * ورودی‌ها همه اعتبارسنجی می‌شوند: نامک تاکسونومی فقط از فهرست خود
	 * قالب پذیرفته می‌شود، شناسه ترم باید واقعا وجود داشته باشد، منبع از
	 * پنج مقدار مجاز و سقف تعداد ۴۰ است.
	 */
	function tara_radio_ajax() {
		if ( ! check_ajax_referer( 'tara_radio', 'nonce', false ) ) {
			wp_send_json_error( array( 'message' => 'نشست منقضی شده است. صفحه را دوباره باز کنید.' ), 403 );
		}

		$taxonomy = tara_get( 'tax', 'key', '' );
		$allowed  = function_exists( 'tara_music_taxonomy_ids' ) ? tara_music_taxonomy_ids() : array();
		if ( function_exists( 'tara_artist_tax' ) ) { $allowed[] = tara_artist_tax(); }
		$term_id = tara_get( 'term', 'absint', 0 );
		if ( isset( $_GET['tax'] ) || isset( $_GET['term'] ) ) {
			if ( '' === $taxonomy || ! in_array( $taxonomy, $allowed, true ) || ! $term_id || ! taxonomy_exists( $taxonomy ) ) {
				wp_send_json_error( array( 'message' => 'آرشیو رادیو نامعتبر است.' ), 400 );
			}
			$term = get_term( $term_id, $taxonomy );
			if ( ! $term || is_wp_error( $term ) || $term->taxonomy !== $taxonomy ) {
				wp_send_json_error( array( 'message' => 'هنرمند یا آرشیو پیدا نشد.' ), 400 );
			}
		}

		/* v4.0.0 — لیستِ مجاز از همان منبعی می‌آید که قبلاً for-check
		   می‌شد، ولی حالا اعتبارسنجی داخلِ tara_get() است. */
		$modes  = tara_radio_modes();
		$mode   = tara_get( 'mode', 'enum', 'mixed', array_keys( is_array( $modes ) ? $modes : array() ) );
		if ( ! isset( $modes[ $mode ] ) ) {
			$mode = 'mixed';
		}

		$limit = isset( $_GET['limit'] ) ? absint( $_GET['limit'] ) : (int) tara_radio_option( 'limit', 20 );
		$limit = max( 4, min( 40, $limit ) );

		$exclude = array();
		if ( isset( $_GET['exclude'] ) ) {
			$raw = wp_unslash( $_GET['exclude'] ); // phpcs:ignore WordPress.Security -- پاک‌سازی پایین‌تر
			if ( is_array( $raw ) ) {
				$exclude = array_slice( array_map( 'absint', $raw ), 0, 120 );
			} elseif ( is_string( $raw ) && '' !== $raw ) {
				$exclude = array_slice( array_map( 'absint', explode( ',', $raw ) ), 0, 120 );
			}
		}

		$featured = ! empty( $_GET['featured'] ) && '1' === (string) wp_unslash( $_GET['featured'] );

		$tracks = tara_radio_tracks(
			array(
				'taxonomy' => $taxonomy,
				'term_id'  => $term_id,
				'mode'     => $mode,
				'limit'    => $limit,
				'exclude'  => $exclude,
				'pool'     => $featured ? 'featured' : '',
			)
		);

		wp_send_json_success(
			array(
				'tracks' => $tracks,
				'mode'   => $mode,
				'tax'    => $taxonomy,
				'term'   => $term_id,
				'featured' => $featured,
				'empty'  => empty( $tracks ),
			)
		);
	}
}
if ( function_exists( 'add_action' ) ) {
	add_action( 'wp_ajax_tara_radio', 'tara_radio_ajax' );
	add_action( 'wp_ajax_nopriv_tara_radio', 'tara_radio_ajax' );
}

/* -------------------------------------------------------------------------
 * ۳) آیا این صفحه رادیو دارد؟ + بارگذاری دارایی‌ها
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_radio_is_tax_page' ) ) {
	/** آرشیو ژانر یا حال‌وهوا؟ */
	function tara_radio_is_tax_page() {
		if ( ! function_exists( 'is_tax' ) ) {
			return false;
		}

		/* v3.17.15 — دسته‌بندی هم صفحه تاکسونومی دارای سربرگ است.
		   ------------------------------------------------------------------
		   از ۳.۱۷.۱۴ صفحه دسته همان چیدمان ژانر را اجرا می‌کند
		   (inc/tax-listing.php → tara_tax_hero/tara_tax_about)، ولی این
		   تابع فقط ژانر و حال‌وهوا را می‌شناخت. نتیجه: css/tara-tax.css
		   در صفحه دسته بارگذاری نمی‌شد و سربرگ، چیپ‌ها، آمار و بلوک
		   «درباره» **بدون استایل** رندر می‌شدند — همان «بد نمایش داده
		   می‌شود» که کاربر گزارش کرد.

		   حالا هر تاکسونومی‌ای که tara_tax_is_music آن را می‌شناسد
		   (ژانر، حال‌وهوا، دسته) اینجا هم پذیرفته می‌شود؛ اگر روزی
		   تاکسونومی تازه‌ای اضافه شد، خودکار پوشش می‌گیرد. */
		if ( function_exists( 'is_category' ) && is_category() && function_exists( 'tara_tax_is_music' ) ) {
			return tara_tax_is_music( 'category' );
		}

		if ( function_exists( 'tara_tax_is_music' ) ) {
			foreach ( array( 'tara_genre', 'tara_mood' ) as $tara_rt ) {
				if ( is_tax( $tara_rt ) ) {
					return tara_tax_is_music( $tara_rt );
				}
			}
			return false;
		}

		return is_tax( 'tara_genre' ) || is_tax( 'tara_mood' );
	}
}

if ( ! function_exists( 'tara_radio_page_wanted' ) ) {
	/** آیا در این صفحه دی‌جی‌باکس/رادیو نمایش داده می‌شود؟ */
	function tara_radio_page_wanted() {
		if ( ! tara_radio_on() ) {
			return false;
		}

		if ( function_exists( 'is_tax' ) && function_exists( 'tara_artist_tax' ) && is_tax( tara_artist_tax() ) && 'on' === (string) tara_radio_option( 'artist', 'on' ) ) {
			return true;
		}

		if ( tara_radio_is_tax_page() && 'on' === (string) tara_radio_option( 'archives', 'on' ) ) {
			return true;
		}

		if ( function_exists( 'is_page_template' ) && ( is_page_template( 'page-playlists.php' ) || is_page_template( 'page-account.php' ) ) ) { return true; }

		if ( function_exists( 'is_page_template' ) && is_page_template( 'page-radio.php' ) ) {
			return true;
		}

		if ( function_exists( 'tara_page_is_home' ) && tara_page_is_home() && 'on' === (string) tara_radio_option( 'home', 'on' ) ) {
			return true;
		}

		if ( function_exists( 'is_singular' ) && is_singular() && function_exists( 'has_shortcode' ) ) {
			/* `get_queried_object_id()` در صفحه نوشته همان نوشته را می‌دهد و
			   در جای دیگر صفر است؛ پس این‌جا هیچ‌وقت به «نوشته جاری حلقه»
			   (که در آرشیوها معنای دیگری دارد) تکیه نمی‌کنیم. */
			$post_id = function_exists( 'get_queried_object_id' ) ? (int) get_queried_object_id() : 0;
			$post    = $post_id ? get_post( $post_id ) : null;
			if ( $post && has_shortcode( (string) $post->post_content, 'tara_radio' ) ) {
				return true;
			}
		}

		return false;
	}
}

if ( ! function_exists( 'tara_radio_assets' ) ) {
	/** CSS/JS رادیو — فقط در صفحه‌هایی که واقعا لازم است. */
	function tara_radio_assets() {
		if ( ! tara_radio_page_wanted() ) {
			return;
		}

		$css = TARANEHYAR_DIR . '/css/tara-radio.css';
		if ( file_exists( $css ) ) {
			$rel = function_exists( 'tara_css_rel' ) ? tara_css_rel( '/css/tara-radio.css' ) : '/css/tara-radio.css';
			$ver = function_exists( 'taranehyar_asset_ver' ) ? taranehyar_asset_ver( $rel ) : ( defined( 'TARANEHYAR_VERSION' ) ? TARANEHYAR_VERSION : '0' );
			wp_enqueue_style(
				'taranehyar-radio',
				TARANEHYAR_URI . $rel,
				array( 'taranehyar-ui' ),
				$ver
			);
		}

		$js = TARANEHYAR_DIR . '/js/tara-radio.js';
		if ( ! file_exists( $js ) ) {
			return;
		}

		wp_enqueue_script(
			'taranehyar-radio',
			TARANEHYAR_URI . '/js/tara-radio.js',
			array(),
			function_exists( 'taranehyar_asset_ver' ) ? taranehyar_asset_ver( '/js/tara-radio.js' ) : ( defined( 'TARANEHYAR_VERSION' ) ? TARANEHYAR_VERSION : '0' ),
			true
		);

		wp_localize_script(
			'taranehyar-radio',
			'TaraRadio',
			array(
				'api'    => admin_url( 'admin-ajax.php' ),
				'nonce'  => wp_create_nonce( 'tara_radio' ),
				'config' => tara_radio_settings(),
			)
		);
	}
}
if ( function_exists( 'add_action' ) ) {
	add_action( 'wp_enqueue_scripts', 'tara_radio_assets', 30 );
}

/* -------------------------------------------------------------------------
 * ۴) «افزودن به رادیو» — دکمه‌ای روی صفحه آهنگ
 * ----------------------------------------------------------------------
 * فهرست شخصی در localStorage مرورگر خود کاربر می‌ماند (بدون حساب
 * کاربری، بدون دیتابیس). رادیو اول همین فهرست را می‌خواند و بعد ادامه
 * ایستگاه را.
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_radio_add_button' ) ) {
	/**
	 * دکمه «افزودن به رادیو» برای یک آهنگ.
	 *
	 * @param int   $post_id شناسه.
	 * @param array $args    class/label.
	 * @return string
	 */
	function tara_radio_add_button( $post_id = 0, $args = array() ) {
		if ( ! tara_radio_on() || ! tara_radio_user_add_on() ) {
			return '';
		}

		$track = tara_radio_track( $post_id ? (int) $post_id : (int) get_the_ID() );
		if ( ! $track ) {
			return '';
		}

		$args = wp_parse_args(
			$args,
			array(
				'class' => 'ty-radio-add',
				'label' => 'افزودن به رادیو',
			)
		);

		$json = wp_json_encode( $track, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP );
		if ( ! is_string( $json ) ) {
			return '';
		}

		return '<button type="button" class="' . esc_attr( $args['class'] ) . '" data-tara-radio-add data-radio-track="'
			. esc_attr( $json ) . '" aria-label="' . esc_attr( $args['label'] . ' — ' . $track['title'] ) . '">'
			. '<span class="ty-radio-add__ico" aria-hidden="true"></span>'
			. '<span class="ty-radio-add__txt">' . esc_html( $args['label'] ) . '</span>'
			. '</button>';
	}
}
