<?php
/**
 * ترانه یار ۳.۵.۲ — لایه داده هنرمند (تک‌منبع حقیقت)
 * ==========================================================================
 * چرا این فایل؟
 *   در نسخه مبنا (۳.۴.۸) قالب‌ها مقدارها را مستقیم با tara_get_field() می‌خواندند.
 *   نتیجه: تا وقتی Advanced Custom Fields فعال است همه‌چیز کار می‌کند، ولی
 *     • اگر ACF غیرفعال/حذف شود ⇒ تصویر و شبکه‌های اجتماعی هنرمند «خالی» می‌شوند
 *       (در tag.php و taxonomy-artist.php هیچ fallback ی وجود نداشت)،
 *     • و اگر گروه فیلد در دیتابیس نباشد، مدیر هیچ راه برای ثبت این مقدارها ندارد.
 *
 *   این فایل همان کلیدهای موجود را می‌خواند، ولی همیشه:
 *     ۱) اول tara_get_field() (اگر ACF هست)،
 *     ۲) بعد get_term_meta() با همان کلید (داده‌های ثبت‌شده با فرم خودمان یا
 *        داده‌هایی که ACF ذخیره کرده ولی دیگر گروه فیلدش نیست).
 *   هیچ کلید تازه‌ای جایگزین کلید قدیمی نمی‌شود؛ فقط خواندن یکدست و مقاوم شد.
 *
 * کلیدهای رسمی (همان کلیدهای نسخه مبنا):
 *   aimg2 · aimg2_id · artist_en · afacebook · atelegram · ainstagram · atwitter · ayoutube
 *   ab_bio_short · ab_bio_post
 *
 * این فایل هیچ هوکی برای ذخیره‌سازی ثبت نمی‌کند (ذخیره در inc/ab-terms-admin.php است)
 * و هیچ منطق شمارش بازدیدی نمی‌سازد؛ فقط «views» موجود را جمع می‌زند.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/* ==================================================================================
   ۱) کلیدها و خواندن مقدار
   ================================================================================== */

if ( ! function_exists( 'tara_artist_field_keys' ) ) {
	/**
	 * فهرست کلیدهای رسمی + برچسب فارسی + نوع پاک‌سازی.
	 * نوع‌ها: url | text | textarea | id
	 */
	function tara_artist_field_keys() {
		return apply_filters(
			'tara_artist_field_keys',
			array(
				'aimg2'       => array( 'label' => 'تصویر پروفایل', 'type' => 'url' ),
				'aimg2_id'    => array( 'label' => 'شناسه تصویر پروفایل', 'type' => 'id' ),
				'artist_en'   => array( 'label' => 'نام لاتین', 'type' => 'text' ),
				'afacebook'   => array( 'label' => 'فیسبوک', 'type' => 'url' ),
				'atelegram'   => array( 'label' => 'تلگرام', 'type' => 'url' ),
				'ainstagram'  => array( 'label' => 'اینستاگرام', 'type' => 'url' ),
				'atwitter'    => array( 'label' => 'توییتر / X', 'type' => 'url' ),
				'ayoutube'    => array( 'label' => 'یوتیوب', 'type' => 'url' ),
				'ab_bio_short' => array( 'label' => 'بیوگرافی کوتاه', 'type' => 'textarea' ),
				/* v3.7.8 — بنر اختیاری سربرگ صفحه هنرمند (ستون سوم).
				   استاندارد: ۱۲۰۰×۴۰۰ (نسبت ۱۶:۵)، حداکثر ۳۰۰KB، فرمت JPG/WebP.
				   خالی بماند ⇒ همان تصویر پروفایل مثل قبل نشان داده می‌شود. */
				'ab_artist_banner'    => array( 'label' => 'بنر صفحه هنرمند', 'type' => 'url' ),
				'ab_artist_banner_id' => array( 'label' => 'شناسه بنر صفحه هنرمند', 'type' => 'id' ),
				'ab_bio_post' => array( 'label' => 'نوشته بیوگرافی کامل', 'type' => 'id' ),
			)
		);
	}
}

if ( ! function_exists( 'tara_artist_social_keys' ) ) {
	/** شبکه‌های اجتماعی با آیکون IcoFont قالب (همان آیکون‌های نسخه مبنا) */
	function tara_artist_social_keys() {
		return apply_filters(
			'tara_artist_social_keys',
			array(
				'afacebook'  => array( 'label' => 'فیسبوک', 'icon' => 'icofont-facebook' ),
				'atelegram'  => array( 'label' => 'تلگرام', 'icon' => 'icofont-paper-plane' ),
				'ainstagram' => array( 'label' => 'اینستاگرام', 'icon' => 'icofont-instagram' ),
				'atwitter'   => array( 'label' => 'توییتر', 'icon' => 'icofont-twitter' ),
				'ayoutube'   => array( 'label' => 'یوتیوب', 'icon' => 'icofont-youtube-play' ),
			)
		);
	}
}

if ( ! function_exists( 'tara_term' ) ) {
	/** ورودی می‌تواند WP_Term، شناسه، slug یا هیچ‌کدام باشد. */
	function tara_term( $term, $taxonomy = '' ) {
		if ( $term instanceof WP_Term ) {
			return $term;
		}
		if ( is_numeric( $term ) ) {
			$t = get_term( (int) $term, $taxonomy ? $taxonomy : '' );
			return ( $t && ! is_wp_error( $t ) ) ? $t : null;
		}
		if ( is_string( $term ) && '' !== $term && $taxonomy ) {
			$t = get_term_by( 'slug', $term, $taxonomy );
			return ( $t && ! is_wp_error( $t ) ) ? $t : null;
		}
		return null;
	}
}

if ( ! function_exists( 'tara_artist_field' ) ) {
	/**
	 * خواندن یک فیلد هنرمند با ترتیب: ACF → term meta → پیش‌فرض.
	 * مقدار برگشتی همیشه اسکالر (رشته) است تا در قالب‌ها بی‌خطر باشد.
	 */
	function tara_artist_field( $term, $key, $default = '' ) {
		$term = tara_term( $term );
		if ( ! $term ) {
			return $default;
		}

		$value = '';

		/* ۱) ACF — اگر نصب و فعال است.
		   ------------------------------------------------------------------
		   v3.17.13 — رفع خطای کشنده با ACF Pro.

		   پیش از این اینجا `tara_get_field( $key, $term )` بود و یک شیء
		   WP_Term به ACF داده می‌شد. امضای رسمی ACF:

		       get_field( string $selector, int|string $post_id = false )

		   با ACF نسخه‌های قدیمی (بدون type declaration) این بی‌صدا رد
		   می‌شد و فقط مقدار برنمی‌گشت. اما ACF Pro 6.x نوع را بررسی
		   می‌کند و خطای کشنده می‌دهد:

		       TypeError: get_field(): Argument #2 ($post_id) must be of
		       type int|string, WP_Term given

		   و چون این تابع در سربرگ هر صفحه ترم (هنرمند/ژانر/حال‌وهوا)
		   صدا زده می‌شود، با فعال‌کردن ACF Pro آن صفحه‌ها سفید می‌شدند.

		   شکل درست برای ترم: رشته «{taxonomy}_{term_id}» — همان چیزی
		   که خود ACF در مستنداتش می‌گوید (`term_123` برای term_id، و
		   برای تاکسونومی سفارشی `{taxonomy}_{term_id}`). */
		if ( true ) {
			$acf_ref = ( isset( $term->term_id, $term->taxonomy ) )
				? (string) $term->taxonomy . '_' . (int) $term->term_id
				: 0;

			$acf = tara_get_field( $key, $acf_ref );

			/* سازگاری با ACF 5.4 و قدیمی‌تر که شکل `term_<id>` می‌خواست */
			if ( ( false === $acf || null === $acf || '' === $acf || array() === $acf ) && isset( $term->term_id ) ) {
				$acf2 = tara_get_field( $key, 'term_' . (int) $term->term_id );
				if ( false !== $acf2 && null !== $acf2 && '' !== $acf2 && array() !== $acf2 ) {
					$acf = $acf2;
				}
			}
			if ( is_array( $acf ) ) {
				if ( isset( $acf['url'] ) ) {
					$acf = $acf['url'];
				} elseif ( isset( $acf['ID'] ) ) {
					$acf = $acf['ID'];
				} else {
					$acf = '';
				}
			}
			if ( is_scalar( $acf ) && '' !== trim( (string) $acf ) ) {
				$value = (string) $acf;
			}
		}

		/* ۲) term meta — همان کلید. منبع داده‌های فرم خودمان و مقدارهای بی‌گروه. */
		if ( '' === $value ) {
			$meta = get_term_meta( $term->term_id, $key, true );
			if ( is_array( $meta ) ) {
				if ( isset( $meta['url'] ) ) {
					$meta = $meta['url'];
				} elseif ( isset( $meta['ID'] ) ) {
					$meta = $meta['ID'];
				} else {
					$meta = '';
				}
			}
			if ( is_scalar( $meta ) && '' !== trim( (string) $meta ) ) {
				$value = (string) $meta;
			}
		}

		if ( '' === $value ) {
			return $default;
		}

		$defs = tara_artist_field_keys();
		$type = isset( $defs[ $key ]['type'] ) ? $defs[ $key ]['type'] : 'text';
		switch ( $type ) {
			case 'url':
				$clean = esc_url_raw( trim( $value ) );
				/* اگر ACF فیلد را «تصویر» تعریف کرده باشد، مقدار = شناسه پیوست است.
				   اینجا نگه می‌داریم تا tara_image_url_from_value آن را به URL بدل کند. */
				if ( '' === $clean && ctype_digit( trim( $value ) ) ) {
					$clean = trim( $value );
				}
				$value = $clean;
				break;
			case 'id':
				$value = (string) absint( $value );
				break;
			case 'textarea':
				$value = trim( wp_strip_all_tags( $value ) );
				break;
			default:
				$value = trim( wp_strip_all_tags( $value ) );
		}

		return ( '' === $value ) ? $default : $value;
	}
}

/* ==================================================================================
   ۲) تصویر — یک منبع، چند نمایش
   ================================================================================== */

if ( ! function_exists( 'tara_image_url_from_value' ) ) {
	/**
	 * مقدارهای رایج فیلد تصویر را به URL تبدیل می‌کند:
	 * شناسه پیوست، آرایه ACF (url/ID/sizes)، رشته عددی، URL کامل یا مسیر نسبی.
	 */
	function tara_image_url_from_value( $value, $size = 'medium' ) {
		if ( is_array( $value ) ) {
			if ( ! empty( $value['sizes'][ $size ] ) ) {
				return esc_url_raw( $value['sizes'][ $size ] );
			}
			if ( ! empty( $value['url'] ) ) {
				return esc_url_raw( $value['url'] );
			}
			$value = isset( $value['ID'] ) ? $value['ID'] : ( isset( $value['id'] ) ? $value['id'] : '' );
		}

		if ( is_object( $value ) && isset( $value->ID ) ) {
			$value = $value->ID;
		}

		if ( ! is_scalar( $value ) ) {
			return '';
		}

		$value = trim( (string) $value );
		if ( '' === $value ) {
			return '';
		}

		if ( preg_match( '#^(https?:)?//#i', $value ) || 0 === strpos( $value, '/' ) ) {
			return esc_url_raw( $value );
		}

		if ( ctype_digit( $value ) && function_exists( 'wp_get_attachment_image_url' ) ) {
			$url = wp_get_attachment_image_url( (int) $value, $size );
			if ( $url ) {
				return esc_url_raw( $url );
			}
			$full = wp_get_attachment_url( (int) $value );
			return $full ? esc_url_raw( $full ) : '';
		}

		return '';
	}
}

if ( ! function_exists( 'tara_artist_default_image_url' ) ) {
	/** تصویر پیش‌فرض هنرمند — همان منطق نسخه مبنا (def-artist.webp، بعد def-singer.webp). */
	function tara_artist_default_image_url() {
		if ( function_exists( 'tara_artist_default_image' ) ) {
			return tara_artist_default_image();
		}
		$dir = function_exists( 'get_template_directory' ) ? get_template_directory() : '';
		$uri = function_exists( 'get_template_directory_uri' ) ? get_template_directory_uri() : '';
		if ( $dir && is_readable( trailingslashit( $dir ) . 'images/def-artist.webp' ) ) {
			return trailingslashit( $uri ) . 'images/def-artist.webp';
		}
		return trailingslashit( $uri ) . 'images/def-singer.webp';
	}
}

if ( ! function_exists( 'tara_artist_image_url' ) ) {
	/** URL تصویر هنرمند؛ اگر نبود، تصویر پیش‌فرض قالب. */
	function tara_artist_image_url( $term, $size = 'medium' ) {
		$term = tara_term( $term );
		$url  = '';
		if ( $term ) {
			$url = tara_image_url_from_value( tara_artist_field( $term, 'aimg2' ), $size );
			if ( '' === $url ) {
				$id  = absint( tara_artist_field( $term, 'aimg2_id' ) );
				$url = $id ? tara_image_url_from_value( $id, $size ) : '';
			}
		}
		return ( '' !== $url ) ? $url : tara_artist_default_image_url();
	}
}

if ( ! function_exists( 'tara_artist_has_image' ) ) {
	/** آیا هنرمند تصویر ثبت‌شده دارد؟ (برای پیام «تصویری ثبت نشده» در پیشخوان) */
	function tara_artist_has_image( $term ) {
		$term = tara_term( $term );
		if ( ! $term ) {
			return false;
		}
		if ( '' !== tara_image_url_from_value( tara_artist_field( $term, 'aimg2' ) ) ) {
			return true;
		}
		$id = absint( tara_artist_field( $term, 'aimg2_id' ) );
		return (bool) ( $id && tara_image_url_from_value( $id ) );
	}
}

/* ==================================================================================
   ۳) شبکه‌های اجتماعی
   ================================================================================== */

if ( ! function_exists( 'tara_artist_socials' ) ) {
	/** فهرست [key,label,icon,url] فقط برای مواردی که مقدار دارند. */
	function tara_artist_socials( $term ) {
		$term = tara_term( $term );
		$out  = array();
		if ( ! $term ) {
			return $out;
		}
		foreach ( tara_artist_social_keys() as $key => $meta ) {
			$url = tara_artist_field( $term, $key );
			if ( '' === $url ) {
				continue;
			}
			$out[ $key ] = array(
				'label' => $meta['label'],
				'icon'  => $meta['icon'],
				'url'   => $url,
			);
		}
		return $out;
	}
}

/* ==================================================================================
   ۴) بیوگرافی کوتاه و لینک بیوگرافی کامل
   ================================================================================== */

if ( ! function_exists( 'tara_artist_banner_url' ) ) {
	/**
	 * آدرس بنر سربرگ صفحه هنرمند (نسخه اصلی تصویر) یا رشته خالی.
	 *
	 * v3.7.8 — اگر مدیر بنر نگذاشته باشد، خروجی خالی است و قالب به همان
	 * حالت پیش‌فرض (تصویر پروفایل در ستون سوم) برمی‌گردد؛ پس ارتقا هیچ
	 * صفحه‌ای را «خالی» نمی‌کند.
	 *
	 * @param mixed  $term ترم/شناسه/slug.
	 * @param string $size اندازه تصویر وردپرس.
	 * @return string
	 */
	function tara_artist_banner_url( $term, $size = 'full' ) {
		$term = tara_term( $term );
		if ( ! $term ) {
			return '';
		}
		$url = tara_image_url_from_value( tara_artist_field( $term, 'ab_artist_banner' ), $size );
		if ( '' === $url ) {
			$id  = absint( tara_artist_field( $term, 'ab_artist_banner_id' ) );
			$url = $id ? tara_image_url_from_value( $id, $size ) : '';
		}
		return $url;
	}
}

if ( ! function_exists( 'tara_artist_bio_short' ) ) {
	/**
	 * بیوگرافی کوتاه. اگر خالی بود، به توضیح ترم (همان جایی که نسخه مبنا
	 * بیوگرافی را نشان می‌داد) برنمی‌گردیم؟ برمی‌گردیم — ولی فقط برای نمایش
	 * «معرفی»، نه برای ذخیره. این کار داده‌های قدیمی را از دست نمی‌دهد.
	 */
	function tara_artist_bio_short( $term, $fallback_description = true ) {
		$term = tara_term( $term );
		if ( ! $term ) {
			return '';
		}
		$bio = tara_artist_field( $term, 'ab_bio_short' );
		if ( '' === $bio && $fallback_description ) {
			$bio = trim( wp_strip_all_tags( (string) term_description( $term->term_id, $term->taxonomy ) ) );
		}
		return $bio;
	}
}

if ( ! function_exists( 'tara_artist_bio_post_id' ) ) {
	/** شناسه نوشته «بیوگرافی کامل» — فقط عدد معتبر. */
	function tara_artist_bio_post_id( $term ) {
		return absint( tara_artist_field( $term, 'ab_bio_post' ) );
	}
}

if ( ! function_exists( 'tara_artist_bio_link' ) ) {
	/**
	 * لینک «بیوگرافی کامل» فقط در این حالت‌ها برمی‌گردد:
	 *   • نوشته منتشر شده باشد،
	 *   • یا منتشر نشده باشد ولی کاربر فعلی اجازه خواندنش را داشته باشد
	 *     (پیش‌نویس/خصوصی برای مدیر و نویسنده — همان قاعده خود وردپرس).
	 * در غیر این صورت رشته خالی ⇒ دکمه‌ای چاپ نمی‌شود، پس لینک شکسته نداریم.
	 */
	function tara_artist_bio_link( $term ) {
		$id = tara_artist_bio_post_id( $term );
		if ( ! $id ) {
			return '';
		}
		$post = get_post( $id );
		if ( ! $post ) {
			return '';
		}
		if ( 'publish' === $post->post_status ) {
			$url = get_permalink( $post );
			return $url ? $url : '';
		}
		$readable = array( 'private', 'draft', 'pending', 'future' );
		if ( in_array( $post->post_status, $readable, true ) && function_exists( 'current_user_can' ) && current_user_can( 'read_post', $post->ID ) ) {
			$url = get_permalink( $post );
			return $url ? $url : '';
		}
		return '';
	}
}

/* ==================================================================================
   ۵) مجموع بازدید آثار هنرمند
   ----------------------------------------------------------------------------------
   منبع بازدید: همان متای «views» که افزونه شمارش بازدید روی سرور می‌نویسد.
   این لایه هیچ‌وقت «views» را نمی‌نویسد/زیاد نمی‌کند؛ فقط جمع می‌زند.
   رابطه اثر و هنرمند: تاکسونومی هنرمند (tara_artist_tax()).
   اگر هنرمند هیچ اثری در تاکسونومی نداشت (نوشته‌های قدیمی فقط با متای «artist»)،
   جمع از روی نام هنرمند در همان متا محاسبه می‌شود تا آمار صفر نادرست ندهیم.
   ================================================================================== */

if ( ! function_exists( 'tara_views_source_key' ) ) {
	/** کلید متای بازدید (همان کلید افزونه سرور؛ قابل تغییر با فیلتر). */
	function tara_views_source_key() {
		return (string) apply_filters( 'tara_views_source_key', 'views' );
	}
}

if ( ! function_exists( 'tara_artist_views_epoch' ) ) {
	/** شمارنده نسخه کش؛ با هر تغییر اثر/ترم یک واحد بالا می‌رود ⇒ همه کش‌ها بی‌اعتبار. */
	function tara_artist_views_epoch() {
		return (int) get_option( 'tara_views_epoch', 1 );
	}
}

if ( ! function_exists( 'tara_artist_views_flush' ) ) {
	function tara_artist_views_flush() {
		$next = tara_artist_views_epoch() + 1;
		update_option( 'tara_views_epoch', $next, false );
	}
}

if ( ! function_exists( 'tara_artist_total_views' ) ) {
	/**
	 * مجموع بازدید آثار منتشرشده هنرمند.
	 *
	 * @param int|WP_Term $term     هنرمند.
	 * @param bool        $use_cache پیش‌فرض true (کش ۱۵ دقیقه‌ای).
	 * @return int
	 */
	function tara_artist_total_views( $term, $use_cache = true ) {
		$term = tara_term( $term );
		if ( ! $term ) {
			return 0;
		}

		$ttl = (int) apply_filters( 'tara_artist_views_ttl', 15 * MINUTE_IN_SECONDS, $term );
		$key = 'jv_av_' . (int) $term->term_id . '_' . tara_artist_views_epoch();

		if ( $use_cache && $ttl > 0 ) {
			$cached = get_transient( $key );
			if ( false !== $cached && '' !== $cached && null !== $cached ) {
				return max( 0, (int) $cached );
			}
		}

		$total = tara_artist_views_compute( $term );

		if ( $use_cache && $ttl > 0 ) {
			set_transient( $key, $total, $ttl );
		}
		return $total;
	}
}

if ( ! function_exists( 'tara_artist_views_compute' ) ) {
	/** محاسبه واقعی (بدون کش) — دو مسیر: تاکسونومی، بعد نام متای قدیمی. */
	function tara_artist_views_compute( $term ) {
		global $wpdb;
		if ( ! isset( $wpdb ) || ! is_object( $wpdb ) ) {
			return 0;
		}

		$views_key = tara_views_source_key();
		$taxonomy  = isset( $term->taxonomy ) ? $term->taxonomy : ( function_exists( 'tara_artist_tax' ) ? tara_artist_tax() : 'artist' );

		/* ۱) مسیر دقیق: پیوند تاکسونومی
		   GREATEST(...,0) ⇒ مقدارهای منفی/ناخالص صفر حساب می‌شوند، نه عدد منفی. */
		$sql = $wpdb->prepare(
			"SELECT COALESCE(SUM(GREATEST(CAST(pm.meta_value AS SIGNED), 0)), 0)
			 FROM {$wpdb->postmeta} pm
			 INNER JOIN {$wpdb->posts} p ON p.ID = pm.post_id
			 INNER JOIN {$wpdb->term_relationships} tr ON tr.object_id = p.ID
			 INNER JOIN {$wpdb->term_taxonomy} tt ON tt.term_taxonomy_id = tr.term_taxonomy_id
			 WHERE pm.meta_key = %s
			   AND p.post_status = 'publish'
			   AND p.post_type = 'post'
			   AND tt.taxonomy = %s
			   AND tt.term_id = %d",
			$views_key,
			$taxonomy,
			(int) $term->term_id
		);
		$sum = max( 0, (int) $wpdb->get_var( $sql ) ); /* مقدار منفی/نامعتبر ⇒ صفر */
		if ( $sum > 0 ) {
			return $sum;
		}

		/* ۲) مسیر سازگاری: نوشته‌های قدیمی که فقط متای متنی artist دارند. */
		$name = isset( $term->name ) ? trim( (string) $term->name ) : '';
		if ( '' === $name ) {
			return 0;
		}
		$ids = $wpdb->get_col(
			$wpdb->prepare(
				"SELECT DISTINCT p.ID
				 FROM {$wpdb->posts} p
				 INNER JOIN {$wpdb->postmeta} pa ON pa.post_id = p.ID
				 WHERE pa.meta_key = 'artist'
				   AND pa.meta_value LIKE %s
				   AND p.post_status = 'publish'
				   AND p.post_type = 'post'
				 LIMIT 5000",
				'%' . $wpdb->esc_like( $name ) . '%'
			)
		);
		if ( empty( $ids ) ) {
			return 0;
		}
		$ids = array_map( 'absint', (array) $ids );
		$ids = array_values( array_filter( array_unique( $ids ) ) );
		if ( empty( $ids ) ) {
			return 0;
		}

		$total = 0;
		foreach ( array_chunk( $ids, 500 ) as $chunk ) {
			$in  = implode( ',', $chunk );
			$sql = $wpdb->prepare(
				"SELECT COALESCE(SUM(GREATEST(CAST(meta_value AS SIGNED), 0)), 0)
				 FROM {$wpdb->postmeta}
				 WHERE meta_key = %s AND post_id IN ({$in})",
				$views_key
			);
			$total += max( 0, (int) $wpdb->get_var( $sql ) );
		}
		return max( 0, $total );
	}
}


if ( ! function_exists( 'tara_strlen_utf8' ) ) {
	/** طول متن به نویسه (نه بایت) — مستقل از mbstring. */
	function tara_strlen_utf8( $text ) {
		if ( function_exists( 'mb_strlen' ) ) {
			return (int) mb_strlen( (string) $text, 'UTF-8' );
		}
		$count = preg_match_all( '/./us', (string) $text, $m );
		return (int) $count;
	}
}

if ( ! function_exists( 'tara_substr_utf8' ) ) {
	/** برش متن روی مرز نویسه (نه بایت) — مستقل از mbstring. */
	function tara_substr_utf8( $text, $start, $length = null ) {
		$text = (string) $text;
		if ( function_exists( 'mb_substr' ) ) {
			return mb_substr( $text, (int) $start, $length, 'UTF-8' );
		}
		$chars = preg_split( '//u', $text, -1, PREG_SPLIT_NO_EMPTY );
		if ( ! is_array( $chars ) ) {
			return (string) substr( $text, (int) $start, null === $length ? null : (int) $length );
		}
		$slice = array_slice( $chars, (int) $start, null === $length ? null : (int) $length );
		return implode( '', $slice );
	}
}

if ( ! function_exists( 'tara_digits' ) ) {
	/** رقم‌های لاتین → فارسی. (نسخه مستقل تا وابسته به فایل قالب نباشیم.) */
	function tara_digits( $text ) {
		return str_replace(
			array( '0', '1', '2', '3', '4', '5', '6', '7', '8', '9' ),
			array( '۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹' ),
			(string) $text
		);
	}
}

if ( ! function_exists( 'tara_number_fa' ) ) {
	/** عدد با جداکننده هزارگان وردپرس + رقم فارسی. */
	function tara_number_fa( $number ) {
		$number = max( 0, (int) $number );
		$text   = function_exists( 'number_format_i18n' ) ? number_format_i18n( $number ) : number_format( $number );
		return tara_digits( $text );
	}
}

if ( ! function_exists( 'tara_artist_views_html' ) ) {
	/**
	 * نشان «مجموع بازدید آثار» برای صفحه هنرمند.
	 * اگر هنوز آماری نیست، چیزی چاپ نمی‌شود (رابط برای داده ناموجود فضا نمی‌گیرد).
	 */
	function tara_artist_views_html( $term ) {
		$term = tara_term( $term );
		if ( ! $term ) {
			return '';
		}
		$total = tara_artist_total_views( $term );
		if ( $total < 1 ) {
			return '';
		}
		$label = apply_filters( 'tara_artist_views_label', 'مجموع بازدید آثار', $term );
		return '<li class="ab-resume__views"><span class="ab-resume__num">'
			. esc_html( tara_number_fa( $total ) )
			. '</span> ' . esc_html( $label ) . '</li>';
	}
}

/* ==================================================================================
   ۶) ابطال کش — با تغییر رابطه/انتشار/حذف
   ================================================================================== */

if ( ! function_exists( 'tara_artists_list_flush' ) ) {
	/**
	 * ابطالِ کشِ فهرستِ هنرمندان (v4.0.0).
	 *
	 * `artist-template.php` فهرست را ۱۰ دقیقه کش می‌کند. بدونِ این،
	 * هنرمندِ تازه تا ۱۰ دقیقه در فهرست دیده نمی‌شد و شمارشِ آهنگ‌ها
	 * کهنه می‌ماند.
	 *
	 * چرا epoch و نه delete_transient؟ چون نامِ transient با epoch
	 * عوض می‌شود، پس لازم نیست بدانیم چه کلیدهایی وجود دارند —
	 * همان الگویی که `tara_artist_views_flush` استفاده می‌کند.
	 */
	function tara_artists_list_flush() {
		$next = (int) get_option( 'tara_artists_epoch', 1 ) + 1;
		update_option( 'tara_artists_epoch', $next, false );
	}
}

if ( ! function_exists( 'tara_views_flush_on_terms' ) ) {
	function tara_views_flush_on_terms() {
		tara_artist_views_flush();
		tara_artists_list_flush();
	}
}
add_action( 'set_object_terms', 'tara_views_flush_on_terms' );
add_action( 'edited_term', 'tara_views_flush_on_terms' );
add_action( 'delete_term', 'tara_views_flush_on_terms' );
add_action( 'created_term', 'tara_views_flush_on_terms' );

if ( ! function_exists( 'tara_views_flush_on_post' ) ) {
	function tara_views_flush_on_post( $post_id ) {
		$post = get_post( $post_id );
		if ( $post && 'revision' !== $post->post_type ) {
			tara_artist_views_flush();
			/* v4.0.0 — شمارشِ آهنگِ هر هنرمند عوض شده، پس فهرستِ
			   کش‌شده باید باطل شود. بدونِ این، ستونِ «تعداد آهنگ»
			   تا ۱۰ دقیقه عددِ قدیمی نشان می‌داد. */
			tara_artists_list_flush();
		}
	}
}
add_action( 'save_post', 'tara_views_flush_on_post' );
add_action( 'deleted_post', 'tara_views_flush_on_post' );
add_action( 'transition_post_status', 'tara_views_flush_on_post' );

/* ==================================================================================
   ۷) دارایی‌های فرانت (CSS کوچک و مستقل؛ style.css دست‌نخورده می‌ماند)
   ================================================================================== */

if ( ! function_exists( 'tara_352_assets' ) ) {
	function tara_352_assets() {
		if ( ! function_exists( 'wp_enqueue_style' ) ) {
			return;
		}
		$dir = function_exists( 'get_template_directory' ) ? get_template_directory() : '';
		$uri = function_exists( 'get_template_directory_uri' ) ? get_template_directory_uri() : '';
		$ver = function_exists( 'wp_get_theme' ) ? wp_get_theme()->get( 'Version' ) : '3.5.2';

		if ( $dir && is_readable( trailingslashit( $dir ) . 'css/ab-352.css' ) ) {
			wp_enqueue_style( 'tara-352', trailingslashit( $uri ) . 'css/ab-352.css', array(), $ver );
		}

		/* v3.17.15 — اسکریپت «نمایش بیشتر / کمتر» فقط برای دسته بار می‌شد.
		   ------------------------------------------------------------------
		   از ۳.۱۷.۱۵ همان دکمه در صفحه ژانر و حال‌وهوا هم چاپ می‌شود
		   (tara_tax_about → tara_category_desc_full)، ولی این اسکریپت
		   آنجا بار نمی‌شد ⇒ دکمه ظاهر می‌شد و کاری نمی‌کرد.

		   حالا در هر صفحه‌ای که یکی از تاکسونومی‌های دارای سربرگ است
		   بار می‌شود. شرط با همان تابعی است که هیرو را می‌سازد
		   (tara_tax_is_music) تا اگر روزی تاکسونومی تازه‌ای اضافه شد،
		   این‌جا هم خودکار پوشش بگیرد. */
		$tara_desc_js_needed = false;
		if ( function_exists( 'is_category' ) && is_category() ) {
			$tara_desc_js_needed = true;
		} elseif ( function_exists( 'is_tax' ) && is_tax() && function_exists( 'tara_tax_is_music' ) ) {
			$tara_desc_js_needed = tara_tax_is_music( (string) get_query_var( 'taxonomy' ) );
		}
		$tara_desc_js_needed = (bool) apply_filters( 'tara_enqueue_desc_toggle', $tara_desc_js_needed );

		if ( $tara_desc_js_needed && $dir && is_readable( trailingslashit( $dir ) . 'js/ab-cat-desc.js' ) ) {
			wp_enqueue_script( 'tara-cat-desc', trailingslashit( $uri ) . 'js/ab-cat-desc.js', array(), $ver, true );
		}
		unset( $tara_desc_js_needed );
	}
	add_action( 'wp_enqueue_scripts', 'tara_352_assets', 30 );
}
