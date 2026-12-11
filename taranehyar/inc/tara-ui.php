<?php
/**
 * عناصر مشترک رابط کاربری — آهنگ، هنرمند، چیپ‌ها و پلیر «رادیو»
 * ==========================================================================
 * چرا این فایل؟ قبلا مارکاپ آهنگ چهار جای مختلف (صفحه اصلی، صفحه هنرمند،
 * جست‌وجو، ابزارک‌ها) جداگانه نوشته می‌شد و هر جای دیگری شکل دیگری داشت. حالا
 * یک منبع دارد و همه جا یکسان است.
 *
 * اصولی که رعایت می‌شود:
 *   • هیچ چیز در دیتابیس نوشته نمی‌شود؛ فقط خواندن.
 *   • هر تابع با function_exists محافظت شده تا قالب فرزند بتواند جایگزینش کند.
 *   • همه خروجی‌ها escape می‌شوند؛ کلاس‌ها با پیشوند `ty-` تا با CSS قدیمی
 *     قالب (ab-*) تداخل نداشته باشند.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/* -------------------------------------------------------------------------
 * ۰) لوگو — یک منبع واحد برای سربرگ، کشوی موبایل و کارت پنل (v3.8.2)
 * ----------------------------------------------------------------------
 * پیش از این `ot_get_option('logo')` مستقیم در دو قالب چاپ می‌شد؛ اگر مقدار
 * خالی بود `src=""` تولید می‌شد (مرورگر همان صفحه را به‌جای تصویر می‌خواست).
 * حالا همیشه یک آدرس معتبر برمی‌گردد: تنظیمات → وگرنه لوگوی پیش‌فرض قالب.
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_logo_default' ) ) {
	/**
	 * لوگوی پیش‌فرض قالب.
	 *
	 * @return string
	 */
	function tara_logo_default() {
		return trailingslashit( get_template_directory_uri() ) . 'images/logo.png';
	}
}

if ( ! function_exists( 'tara_logo_raw' ) ) {
	/**
	 * مقدار خام یک گزینه لوگو (بدون پیش‌فرض) — برای تشخیص «سفارشی یا نه».
	 *
	 * @param string $key logo|logo_night.
	 * @return string
	 */
	function tara_logo_raw( $key ) {
		$value = function_exists( 'ot_get_option' ) ? ot_get_option( $key, '' ) : '';
		if ( function_exists( 'tara_media_url' ) ) {
			$value = tara_media_url( $value );
		} elseif ( is_array( $value ) ) {
			$value = isset( $value['url'] ) && is_string( $value['url'] ) ? $value['url'] : '';
		}

		return is_string( $value ) ? trim( $value ) : '';
	}
}

if ( ! function_exists( 'tara_logo_url' ) ) {
	/**
	 * آدرس لوگوی روز (هرگز خالی).
	 *
	 * @return string
	 */
	function tara_logo_url() {
		$value = tara_logo_raw( 'logo' );

		return '' !== $value ? $value : tara_logo_default();
	}
}

if ( ! function_exists( 'tara_logo_night_url' ) ) {
	/**
	 * آدرس لوگوی حالت شب. اگر تنظیم نشده باشد، همان لوگوی روز برمی‌گردد
	 * (هیچ سایتی با به‌روزرسانی این نسخه خالی/سفید نمی‌شود).
	 *
	 * @return string
	 */
	function tara_logo_night_url() {
		$value = tara_logo_raw( 'logo_night' );

		return '' !== $value ? $value : tara_logo_url();
	}
}

if ( ! function_exists( 'tara_logo_img' ) ) {
	/**
	 * مارک‌آپ لوگو: دو تصویر (روز و شب) که CSS یکی را نشان می‌دهد.
	 *
	 * چرا دو <img> و نه یک تصویر با تعویض src؟ چون تعویض src در جاوااسکریپت
	 * یک درخواست تازه در لحظه تغییر حالت می‌سازد و تا رسیدنش لوگو خالی
	 * می‌شود؛ این‌جا هر دو تصویر با هم می‌آیند و تعویض فقط یک قاعده CSS است.
	 * اگر لوگوی شب تنظیم نشده باشد، تصویر دوم چاپ نمی‌شود.
	 *
	 * @param array $args {
	 *     @type string $class   کلاس هر <img>.
	 *     @type string $alt     متن جانشین.
	 *     @type string $title   tooltip.
	 *     @type bool   $attr    چاپ width/height (برای کشوی گوشی لازم است).
	 * }
	 * @return string
	 */
	function tara_logo_img( $args = array() ) {
		$args = wp_parse_args(
			$args,
			array(
				'class' => 'ab-logo__img',
				'alt'   => '',
				'title' => '',
				'attr'  => true,
			)
		);

		$day   = tara_logo_url();
		$night = tara_logo_night_url();
		$dim   = $args['attr'] ? ' width="150" height="40"' : '';
		$alt   = ' alt="' . esc_attr( $args['alt'] ) . '"';
		$title = '' !== (string) $args['title'] ? ' title="' . esc_attr( $args['title'] ) . '"' : '';
		$base  = esc_attr( $args['class'] );

		$html = '<img class="' . $base . ' ab-logo__img--day" src="' . esc_url( $day ) . '"' . $dim . $alt . $title . ' decoding="async" fetchpriority="high">';

		if ( '' !== tara_logo_raw( 'logo_night' ) ) {
			/* v3.8.4 — عمدا lazy نیست: تصویر در حالت روز display:none است و
			   مرورگرها تصویر lazy پنهان را تا لحظه نمایش دانلود نمی‌کنند؛
			   نتیجه یک لحظه جای خالی هنگام روشن‌کردن حالت شب بود. لوگو
			   چند کیلوبایت است، پس eager درست‌تر است. */
			$html .= '<img class="' . $base . ' ab-logo__img--night" src="' . esc_url( $night ) . '"' . $dim . $alt . $title . ' decoding="async">';
		}

		return $html;
	}
}

/* -------------------------------------------------------------------------
 * ۱) خواندن داده‌های آهنگ — همیشه با fallback به متای ساده
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_music_field' ) ) {
	/**
	 * یک فیلد موسیقی را می‌خواند: ACF → متای نوشته → رشته خالی.
	 * (ACF ممکن است نصب نباشد؛ این تابع هیچ‌وقت خطای کشنده نمی‌دهد.)
	 *
	 * @param string   $key     نام فیلد.
	 * @param int|null $post_id شناسه نوشته.
	 * @return string
	 */
	function tara_music_field( $key, $post_id = null ) {
		$post_id = $post_id ? (int) $post_id : (int) get_the_ID();

		if ( true ) {
			$value = tara_get_field( $key, $post_id );
			if ( is_scalar( $value ) && '' !== trim( (string) $value ) ) {
				return trim( (string) $value );
			}
		}

		$value = get_post_meta( $post_id, $key, true );

		return is_scalar( $value ) ? trim( (string) $value ) : '';
	}
}

if ( ! function_exists( 'tara_media_fix_scheme' ) ) {
	/**
	 * اصلاح پروتکل آدرس فایل (v3.7.6)
	 *
	 * اگر سایت روی HTTPS باشد و آدرس فایل صوتی با `http://` ذخیره شده باشد،
	 * مرورگر آن را «محتوای ناامن» می‌داند و **پخش نمی‌کند**؛ همان چیزی که
	 * کاربر «کار نکردن پلیر» می‌دید. آدرس‌های `//host/...` هم به پروتکل فعلی
	 * تبدیل می‌شوند.
	 *
	 * @param string $url آدرس.
	 * @return string
	 */
	function tara_media_fix_scheme( $url ) {
		$url = trim( (string) $url );
		if ( '' === $url ) {
			return '';
		}
		if ( 0 === strpos( $url, '//' ) ) {
			return ( is_ssl() ? 'https:' : 'http:' ) . $url;
		}
		if ( is_ssl() && 0 === stripos( $url, 'http://' ) ) {
			return 'https://' . substr( $url, 7 );
		}
		return $url;
	}
}

if ( ! function_exists( 'tara_media_url' ) ) {
	/**
	 * هر چیزی که ACF/متا برای یک فایل برمی‌گرداند → آدرس واقعی فایل.
	 *
	 * چرا لازم است؟ فیلد «فایل» در ACF می‌تواند سه شکل برگرداند:
	 *   ۱) رشته آدرس            → همان
	 *   ۲) آرایه (url / ID)       → باید استخراج شود
	 *   ۳) شناسه پیوست (عدد)     → باید با wp_get_attachment_url تبدیل شود
	 * اگر شکل ۲ یا ۳ همین‌طور به `audio.src` برود، مرورگر «1234» را یک مسیر
	 * نسبی می‌فهمد، درخواست ۴۰۴ می‌شود و پلیر «کار نمی‌کند». این تابع همان
	 * باگ را می‌بندد و هیچ داده‌ای را عوض نمی‌کند.
	 *
	 * @param mixed $value مقدار خام.
	 * @return string
	 */
	function tara_media_url( $value, $preserve_scheme = false ) {
		if ( is_string( $value ) ) {
			$value = trim( $value );

			/* متای قدیمی گاه آرایه سریال‌شده است */
			if ( '' !== $value ) {
				$maybe = ( '{' === $value[0] || '[' === $value[0] ) ? json_decode( $value, true ) : ( 0 === strpos( $value, 'a:' ) && function_exists( 'maybe_unserialize' ) ? maybe_unserialize( $value ) : null );
				if ( is_array( $maybe ) ) {
					return tara_media_url( $maybe, $preserve_scheme );
				}
			}

			if ( '' === $value ) {
				return '';
			}

			/* عدد خالص = شناسه پیوست */
			if ( ctype_digit( $value ) && function_exists( 'wp_get_attachment_url' ) ) {
				$url = wp_get_attachment_url( (int) $value );
				return $url ? ( $preserve_scheme ? $url : tara_media_fix_scheme( $url ) ) : '';
			}

			return $preserve_scheme && 0 !== strpos( $value, '//' ) ? $value : tara_media_fix_scheme( $value );
		}

		if ( is_numeric( $value ) && function_exists( 'wp_get_attachment_url' ) ) {
			$url = wp_get_attachment_url( (int) $value );
			return $url ? ( $preserve_scheme ? $url : tara_media_fix_scheme( $url ) ) : '';
		}

		if ( is_array( $value ) ) {
			foreach ( array( 'url', 'src', 'link' ) as $key ) {
				if ( isset( $value[ $key ] ) && is_string( $value[ $key ] ) && '' !== trim( $value[ $key ] ) ) {
					return $preserve_scheme && 0 !== strpos( $value[ $key ], '//' ) ? $value[ $key ] : tara_media_fix_scheme( $value[ $key ] );
				}
			}
			foreach ( array( 'ID', 'id', 'attachment_id' ) as $key ) {
				if ( isset( $value[ $key ] ) && function_exists( 'wp_get_attachment_url' ) ) {
					$url = wp_get_attachment_url( (int) $value[ $key ] );
					if ( $url ) {
						return $preserve_scheme ? $url : tara_media_fix_scheme( $url );
					}
				}
			}
			if ( isset( $value[0] ) ) {
				return tara_media_url( $value[0], $preserve_scheme );
			}
		}

		return '';
	}
}

if ( ! function_exists( 'tara_safe_media_src' ) ) {
	/**
	 * آیا این آدرس را می‌توان به `src` پلیر/تصویر داد؟ (v3.17.0)
	 * ------------------------------------------------------------------
	 * فقط `http:`، `https:`، `//` و مسیرهای نسبی/بی‌پروتکل پذیرفته
	 * می‌شوند. `javascript:`، `data:`، `vbscript:` و هر پروتکل ناشناخته
	 * دیگری رشته خالی برمی‌گرداند تا هیچ‌گاه به `src` نرسد.
	 *
	 * @param string $url آدرس.
	 * @return string آدرس امن یا رشته خالی.
	 */
	function tara_safe_media_src( $url ) {
		$url = trim( (string) $url );
		if ( '' === $url ) {
			return '';
		}
		if ( 0 === strpos( $url, '//' ) ) {
			return $url;
		}
		if ( 0 === strpos( $url, '/' ) ) {
			return $url;
		}
		if ( preg_match( '/^(?:https?):/i', $url ) ) {
			return $url;
		}
		/* مسیر نسبی بدون پروتکل (مثل mp3/a.mp3 یا ../a.mp3) مجاز است. */
		if ( ! preg_match( '/^[a-z][a-z0-9+.\-]*:/i', $url ) ) {
			return $url;
		}
		return '';
	}
}

if ( ! function_exists( 'tara_track_src' ) ) {
	/**
	 * آدرس فایل صوتی یک آهنگ: ۳۲۰ ترجیح دارد، بعد ۱۲۸.
	 *
	 * v3.17.0 — تنها پروتکل‌های پخش‌پذیر (`http/https` و مسیر نسبی) عبور
	 * می‌کنند. پیش‌تر اگر متا مقدار `javascript:...` داشت، همان رشته به
	 * `src` پلیر می‌رسید. خروجی برای داده سالم بدون تغییر است.
	 *
	 * @param int $post_id شناسه نوشته.
	 * @return string
	 */
	function tara_track_src( $post_id = 0 ) {
		$post_id = (int) $post_id;

		foreach ( array( 'music320', 'music128', 'music' ) as $key ) {
			$src = tara_music_value( $key, $post_id );
			if ( '' !== $src ) {
				return ( function_exists( 'tara_safe_media_src' ) ) ? tara_safe_media_src( $src ) : $src;
			}
		}

		return '';
	}
}

if ( ! function_exists( 'tara_post_has_video' ) ) {
	/**
	 * آیا این اثر «موزیک ویدیو» دارد؟ (v3.7.9)
	 * ------------------------------------------------------------------
	 * تا امروز تنها راه فهمیدنش این بود که کاربر روی کارت کلیک کند و در
	 * صفحه آهنگ پلیر ویدیو را ببیند. حالا کارت‌ها یک نشانه کوچک ویدیو
	 * می‌گیرند تا از فهرست هم معلوم باشد.
	 *
	 * فقط `get_post_meta` خوانده می‌شود (بدون `get_field`) تا روی فهرست‌های
	 * ۲۰تایی صفحه هنرمند هم هزینه اضافه نداشته باشد؛ متای نوشته‌های داخل
	 * حلقه از قبل در کش وردپرس هست. نتیجه هم در همان درخواست memo می‌شود.
	 *
	 * @param int $post_id شناسه نوشته (۰ = نوشته جاری).
	 * @return bool
	 */
	function tara_post_has_video( $post_id = 0 ) {
		static $cache = array();

		$id = $post_id ? (int) $post_id : (int) get_the_ID();
		if ( ! $id ) {
			return false;
		}
		if ( isset( $cache[ $id ] ) ) {
			return $cache[ $id ];
		}

		$has = false;
		foreach ( array( 'video1080', 'video720', 'video480' ) as $key ) {
			$value = get_post_meta( $id, $key, true );
			if ( is_scalar( $value ) && '' !== trim( (string) $value ) ) {
				$has = true;
				break;
			}
		}

		/* فیلدها ممکن است فقط در ACF ذخیره شده باشند (نام فیلد متفاوت) */
		if ( ! $has ) {
			$value = tara_get_field( 'video720', $id );
			$has   = is_scalar( $value ) && '' !== trim( (string) $value );
		}

		$cache[ $id ] = (bool) apply_filters( 'tara_post_has_video', $has, $id );

		return $cache[ $id ];
	}
}

if ( ! function_exists( 'tara_post_has_audio' ) ) {
	/**
	 * آیا این اثر فایل صوتی دارد؟ (v3.8.0)
	 * ------------------------------------------------------------------
	 * قرینه `tara_post_has_video` برای نشانه «آهنگ». فقط متا خوانده
	 * می‌شود (بدون `get_field`) تا در فهرست‌های بلند هزینه‌ای نداشته باشد.
	 *
	 * @param int $post_id شناسه نوشته (۰ = نوشته جاری).
	 * @return bool
	 */
	function tara_post_has_audio( $post_id = 0 ) {
		static $cache = array();

		$id = $post_id ? (int) $post_id : (int) get_the_ID();
		if ( ! $id ) {
			return false;
		}
		if ( isset( $cache[ $id ] ) ) {
			return $cache[ $id ];
		}

		$has = false;
		foreach ( array( 'music320', 'music128', 'music' ) as $key ) {
			$value = get_post_meta( $id, $key, true );
			if ( is_scalar( $value ) && '' !== trim( (string) $value ) ) {
				$has = true;
				break;
			}
		}

		/* آلبوم‌ها فایل صوتی را در ردیف‌های تکرارشونده (ACF Repeater) نگه
		   می‌دارند؛ متای والد شمارنده است، پس عدد بزرگ‌تر از صفر کافی است. */
		if ( ! $has ) {
			$album = get_post_meta( $id, 'album', true );
			if ( is_array( $album ) ) {
				$has = ! empty( $album );
			} elseif ( is_scalar( $album ) && (int) $album > 0 ) {
				$has = true;
			}
		}

		$cache[ $id ] = (bool) apply_filters( 'tara_post_has_audio', $has, $id );

		return $cache[ $id ];
	}
}

if ( ! function_exists( 'tara_video_badge' ) ) {
	/**
	 * نشانه «موزیک ویدیو» روی کارت/ردیف. خروجی رشته خالی برای آثار صوتی.
	 *
	 * @param int    $post_id شناسه نوشته.
	 * @param string $variant 'card' (روی کاور) یا 'row' (کنار تیتر).
	 * @return string
	 */
	function tara_video_badge( $post_id = 0, $variant = 'card' ) {
		if ( ! tara_post_has_video( $post_id ) ) {
			return '';
		}

		if ( 'row' === $variant ) {
			return '<span class="ty-track__vid" aria-label="موزیک ویدیو" title="موزیک ویدیو"><i class="icofont-video" aria-hidden="true"></i></span>';
		}

		return '<span class="ab-card-video" aria-label="موزیک ویدیو" title="موزیک ویدیو">'
			. '<i class="icofont-video" aria-hidden="true"></i><em>ویدیو</em></span>';
	}
}

if ( ! function_exists( 'tara_media_badge' ) ) {
	/**
	 * نشانه نوع اثر روی کاور کارت (v3.8.0)
	 * ------------------------------------------------------------------
	 * در دور ۶۷ فقط «ویدیو» نشان داده می‌شد و بدتر از آن، در گوشه **چپ**
	 * می‌نشست (`inset-inline-end` در RTL = چپ). کاربر خواست همان نشانه به
	 * سمت راست بیاید و برای آثار صوتی هم قرینه‌اش ساخته شود.
	 *
	 *   • ویدیو → پیل تیره + مثلث پخش + «ویدیو»
	 *   • آهنگ  → پیل روشن‌تر + نت موسیقی + «آهنگ»
	 *   • هیچ‌کدام → رشته خالی (بدون کلاس و فاصله اضافه)
	 *
	 * در ردیف‌های فهرست فقط «ویدیو» برچسب می‌گیرد؛ ردیف‌های صوتی خودشان
	 * فهرست یک سایت موسیقی‌اند و آیکون «آهنگ» روی هر ۱۱۷ ردیف فقط شلوغی
	 * می‌سازد.
	 *
	 * @param int    $post_id شناسه نوشته.
	 * @param string $variant 'card' یا 'row'.
	 * @return string
	 */
	function tara_media_badge( $post_id = 0, $variant = 'card' ) {
		$id = $post_id ? (int) $post_id : (int) get_the_ID();

		if ( tara_post_has_video( $id ) ) {
			return tara_video_badge( $id, $variant );
		}

		if ( 'row' === $variant || ! tara_post_has_audio( $id ) ) {
			return '';
		}

		return '<span class="ab-card-audio" aria-label="نسخه صوتی" title="نسخه صوتی">'
			. '<i class="icofont-music-note" aria-hidden="true"></i><em>آهنگ</em></span>';
	}
}

if ( ! function_exists( 'tara_music_value' ) ) {
	/**
	 * مقدار خام یک فیلد موسیقی (ACF → متا) و بعد نرمال‌سازی به آدرس/رشته.
	 * برای فیلدهای متنی، همان `tara_music_field` کافی است.
	 *
	 * @param string $key     نام فیلد.
	 * @param int    $post_id شناسه نوشته.
	 * @return string
	 */
	function tara_music_value( $key, $post_id = 0, $preserve_scheme = false ) {
		$post_id = $post_id ? (int) $post_id : (int) get_the_ID();
		if ( ! $post_id ) {
			return '';
		}

		$raw = null;
		if ( true ) {
			$raw = tara_get_field( $key, $post_id );
		}
		/* get_field وقتی فیلد وجود ندارد، false هم برمی‌گرداند (نه فقط null). */
		if ( null === $raw || false === $raw || '' === $raw || array() === $raw ) {
			$raw = get_post_meta( $post_id, $key, true );
		}

		if ( is_string( $raw ) && '' !== trim( $raw ) && ! in_array( $key, array( 'music320', 'music128', 'music', 'album128', 'album320', 'video480', 'video720', 'video1080' ), true ) ) {
			return trim( $raw );
		}

		return tara_media_url( $raw, $preserve_scheme );
	}
}

if ( ! function_exists( 'tara_track_title' ) ) {
	/**
	 * نام آهنگ — «song» و اگر نبود، عنوان نوشته.
	 *
	 * @param int $post_id شناسه نوشته.
	 * @return string
	 */
	function tara_track_title( $post_id = 0 ) {
		$post_id = (int) $post_id;
		$song    = tara_music_field( 'song', $post_id );

		return '' !== $song ? $song : (string) get_the_title( $post_id );
	}
}

if ( ! function_exists( 'tara_track_artist' ) ) {
	/**
	 * نام هنرمند — فیلد «artist» و اگر نبود، اولین ترم تاکسونومی هنرمند.
	 *
	 * @param int $post_id شناسه نوشته.
	 * @return string
	 */
	function tara_track_artist( $post_id = 0 ) {
		$post_id = (int) $post_id;
		$artist  = tara_music_field( 'artist', $post_id );

		if ( '' === $artist && function_exists( 'get_the_terms' ) && function_exists( 'tara_artist_tax' ) ) {
			$terms = get_the_terms( $post_id, tara_artist_tax() );
			if ( is_array( $terms ) && isset( $terms[0] ) ) {
				$artist = $terms[0]->name;
			}
		}

		return $artist;
	}
}

if ( ! function_exists( 'tara_track_cover' ) ) {
	/**
	 * تصویر کاور (اندازه ۱۹۰×۱۹۰). اگر نبود، تصویر پیش‌فرض قالب.
	 *
	 * @param int    $post_id شناسه نوشته.
	 * @param string $size    اندازه تصویر.
	 * @return string
	 */
	function tara_track_cover( $post_id = 0, $size = 'thumb2' ) {
		$post_id = (int) $post_id;

		if ( $post_id && has_post_thumbnail( $post_id ) ) {
			$src = get_the_post_thumbnail_url( $post_id, $size );
			if ( $src ) {
				return $src;
			}
		}

		/* فیلدهای کاور اختیاری محتوا (اگر قالب یا افزونه‌ای داشته باشد) */
		if ( $post_id ) {
			foreach ( array( 'cover', 'poster', 'artwork' ) as $cover_key ) {
				$cover = tara_media_url( get_post_meta( $post_id, $cover_key, true ) );
				if ( '' !== $cover ) {
					return $cover;
				}
			}
		}

		return get_template_directory_uri() . '/images/nomusics.jpg';
	}
}

if ( ! function_exists( 'tara_track_playlist' ) ) {
	/**
	 * ساخت فهرست قابل‌پخش برای یک مجموعه نوشته. فقط آهنگ‌های دارای فایل صوتی.
	 *
	 * @param WP_Post[]|int[] $posts فهرست نوشته‌ها یا شناسه‌ها.
	 * @return array
	 */
	function tara_track_playlist( $posts ) {
		$tracks = array();

		foreach ( (array) $posts as $item ) {
			$post_id = is_object( $item ) ? (int) $item->ID : (int) $item;
			if ( ! $post_id ) {
				continue;
			}

			$src = tara_track_src( $post_id );
			if ( '' === $src ) {
				continue;
			}

			$tracks[] = array(
				'id'     => $post_id,
				'title'  => tara_track_title( $post_id ),
				'artist' => tara_track_artist( $post_id ),
				'src'    => $src,
				'cover'  => tara_track_cover( $post_id, 'thumb2' ),
				'link'   => get_permalink( $post_id ),
			);
		}

		return $tracks;
	}
}

/* -------------------------------------------------------------------------
 * ۲) ردیف آهنگ (فهرست‌ها)
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_track_row' ) ) {
	/**
	 * یک ردیف آهنگ با دکمه پخش. همان دکمه، پلیر صفحه را با ایندکس صدا می‌زند.
	 *
	 * @param int   $post_id شناسه نوشته.
	 * @param array $args    گزینه‌ها: index، show_cover، show_date، badge، current.
	 * @return string
	 */
	function tara_track_row( $post_id = 0, $args = array() ) {
		$post_id = (int) $post_id;
		$args    = wp_parse_args(
			$args,
			array(
				'index'      => -1,
				'show_cover' => true,
				'show_date'  => false,
				'badge'      => '',
				'current'    => false,
				'actions'    => '',
			)
		);

		$src    = tara_track_src( $post_id );
		$title  = tara_track_title( $post_id );
		$artist = tara_track_artist( $post_id );
		$cover  = tara_track_cover( $post_id, 'thumb3' );
		$link   = get_permalink( $post_id );

		$classes = 'ty-track';
		if ( $args['current'] ) {
			$classes .= ' is-current';
		}
		/* v3.9.1 — اگر دکمه «افزودن به رادیو» چاپ می‌شود، ستون ششم لازم
		   است؛ وگرنه دکمه به سطر دوم می‌افتد و ردیف دوخطی می‌شود. */
		if ( '' !== (string) $src && function_exists( 'tara_radio_add_button' ) && function_exists( 'tara_radio_on' ) && tara_radio_on() ) {
			$classes .= ' ty-track--radio';
		}
		/* v3.10.0 — دکمه‌های حساب کاربری (علاقه‌مندی/پلی‌لیست/برداشتن) */
		if ( '' !== (string) $args['actions'] ) {
			$classes .= ' ty-track--act';
		}

		ob_start();
		?>
		<div class="<?php echo esc_attr( $classes ); ?>"
			data-tara-row="<?php echo esc_attr( (int) $args['index'] ); ?>"
			data-tara-date="<?php echo esc_attr( (string) get_post_time( 'U', true, $post_id ) ); ?>"
			data-tara-name="<?php echo esc_attr( $title ); ?>"
			data-tara-artist="<?php echo esc_attr( $artist ); ?>">
			<?php if ( '' !== $src ) : ?>
				<button type="button" class="ty-track__play"
					data-tara-play="<?php echo esc_attr( (int) $args['index'] ); ?>"
					data-tara-track="<?php echo esc_attr( $post_id ); ?>"
					data-tara-src="<?php echo esc_url( $src ); ?>"
					data-tara-title="<?php echo esc_attr( $title ); ?>"
					data-tara-artist="<?php echo esc_attr( $artist ); ?>"
					data-tara-cover="<?php echo esc_url( $cover ); ?>"
					data-tara-link="<?php echo esc_url( $link ); ?>"
					aria-label="پخش <?php echo esc_attr( $title ); ?>">
					<span class="ty-icon-play" aria-hidden="true"></span>
					<span class="ty-icon-pause" aria-hidden="true"></span>
				</button>
			<?php else : ?>
				<span class="ty-track__play ty-track__play--none" aria-hidden="true"><span class="ty-icon-note"></span></span>
			<?php endif; ?>

			<?php if ( $args['show_cover'] ) : ?>
				<a class="ty-track__cover" href="<?php echo esc_url( $link ); ?>" tabindex="-1" aria-hidden="true">
					<img src="<?php echo esc_url( $cover ); ?>" width="48" height="48" alt="" loading="lazy">
				</a>
			<?php endif; ?>

			<div class="ty-track__body">
				<a class="ty-track__title" href="<?php echo esc_url( $link ); ?>"><?php echo esc_html( $title ); ?><?php echo tara_video_badge( $post_id, 'row' ); // خروجی escape شده در تابع ?></a>
				<span class="ty-track__artist"><?php echo esc_html( $artist ); ?><?php echo ( '' !== $artist && function_exists( 'tara_artist_marks_for_track' ) ) ? tara_artist_marks_for_track( $post_id, $artist, array( 'size' => 'sm' ) ) : ''; // phpcs:ignore WordPress.Security.EscapeOutput -- escape در تابع ?></span>
			</div>

			<?php if ( '' !== (string) $args['badge'] ) : ?>
				<span class="ty-track__badge"><?php echo esc_html( $args['badge'] ); ?></span>
			<?php endif; ?>

			<?php
			/* v3.19.0 — تاریخ ردیف باید «تاریخ انتشار اثر» باشد، نه تاریخ
			   ثبت آهنگ در سایت.
			   ------------------------------------------------------------------
			   پیش از این `get_the_date()` صدا زده می‌شد که تاریخ انتشار
			   **نوشته** («چند وقت پیش در سایت گذاشتیم») را می‌داد. اگر
			   آهنگ ۱۳۹۸ را دیروز در سایت ثبت کرده باشید، فهرست آرشیو
			   «دیروز» نشان می‌داد — که غلط و گمراه‌کننده است.

			   قالب از ۳.۱۷.۰ یک تابع آماده برای همین کار دارد:
			       tara_track_date_html()
			   که اول متای معتبر `_tara_release_date` (تاریخ انتشار
			   واقعی اثر، ثبت‌شده در ویرایشگر) را می‌خواند و فقط در
			   نبودش به تاریخ انتشار در سایت برمی‌گردد.

			   نکته: همان تابع در کارت‌های آرشیو (inc/songs_post.php) هم
			   استفاده می‌شود، پس هر دو نما یک تاریخ نشان می‌دهند. */
			if ( $args['show_date'] ) {
				$tara_row_date = function_exists( 'tara_track_date_html' )
					? tara_track_date_html( $post_id, array( 'class' => 'ty-track__date', 'label' => false ) )
					: '';
				if ( '' !== $tara_row_date ) {
					echo $tara_row_date; // phpcs:ignore WordPress.Security.EscapeOutput -- در تابع escape شده
				} else {
					echo '<span class="ty-track__date">' . esc_html( get_the_date( '', $post_id ) ) . '</span>';
				}
			}
			?>

			<?php
			/* v3.9.0 — «افزودن به رادیو» روی هر ردیف فهرست. اگر رادیو خاموش
			   باشد یا فایل صوتی نباشد، تابع خودش رشته خالی برمی‌گرداند. */
			if ( function_exists( 'tara_radio_add_button' ) && '' !== (string) $src ) {
				echo tara_radio_add_button( $post_id, array( 'class' => 'ty-radio-add ty-radio-add--row' ) ); // phpcs:ignore WordPress.Security.EscapeOutput -- خروجی escape شده
			}

			/* v3.10.0 — دکمه‌های حساب؛ مارکاپشان در inc/tara-account-ui.php
			   ساخته می‌شود و همین‌جا فقط چاپ می‌شود. */
			if ( '' !== (string) $args['actions'] ) {
				echo '<span class="ty-track__act">' . $args['actions'] . '</span>'; // phpcs:ignore WordPress.Security.EscapeOutput -- در همان تابع escape شده
			}
			?>
		</div>
		<?php

		return trim( (string) ob_get_clean() );
	}
}

/* -------------------------------------------------------------------------
 * ۳) چیپ‌های تاکسونومی (ژانر، حال‌وهوا، ترانه‌سرا…)
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_queue_attrs' ) ) {
	/**
	 * صف پخش یک بخش را روی ظرف فهرست می‌نویسد.
	 *
	 * @param array  $tracks خروجی tara_track_playlist().
	 * @param string $title  عنوان بخش (برای سربرگ پاپ‌آپ).
	 * @return string attribute های آماده چاپ.
	 */
	function tara_queue_attrs( $tracks, $title = '' ) {
		$tracks = array_values( array_filter( (array) $tracks ) );
		if ( empty( $tracks ) ) {
			return '';
		}
		$json = wp_json_encode( $tracks, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP );
		if ( ! is_string( $json ) ) {
			return '';
		}
		$GLOBALS['tara_has_queue'] = true;
		$out = ' data-tara-queue="' . esc_attr( $json ) . '"';
		if ( '' !== $title ) {
			$out .= ' data-tara-title="' . esc_attr( wp_strip_all_tags( $title ) ) . '"';
		}
		return $out;
	}
}

if ( ! function_exists( 'tara_card_play' ) ) {
	/**
	 * دکمه پخش کوچک روی کارت آهنگ. صف از نزدیک‌ترین `[data-tara-queue]`
	 * خوانده می‌شود؛ بدون صف، ردیف در کارت اصلی پیدا می‌شود.
	 *
	 * @param int $post_id شناسه نوشته.
	 * @return string
	 */
	function tara_card_play( $post_id = 0 ) {
		/* خاموشی: define( 'TARA_CARD_PLAY', false ) یا تنظیمات قالب «ab_card_play» */
		if ( ( defined( 'TARA_CARD_PLAY' ) && ! TARA_CARD_PLAY )
			|| ( function_exists( 'tara_ui_on' ) && ! tara_ui_on( 'ab_card_play', true, 'TARA_CARD_PLAY' ) ) ) {
			return '';
		}
		$post_id = $post_id ? (int) $post_id : (int) get_the_ID();
		if ( ! $post_id ) {
			return '';
		}
		$src = function_exists( 'tara_track_src' ) ? tara_track_src( $post_id ) : '';
		if ( '' === $src ) {
			return '';
		}
		/* v3.7.8 — دکمه پخش خودش داده کافی را با خود می‌برد؛ اگر صف پیدا نشد
		   (مثل فهرست صفحه هنرمند)، JS یک صف تک‌قطعه‌ای می‌سازد و پخش می‌کند. */
		return '<button type="button" class="ty-cardplay" data-tara-track="' . esc_attr( $post_id ) . '"'
			. ' data-tara-src="' . esc_url( $src ) . '"'
			. ' data-tara-title="' . esc_attr( tara_track_title( $post_id ) ) . '"'
			. ' data-tara-artist="' . esc_attr( tara_track_artist( $post_id ) ) . '"'
			. ' data-tara-cover="' . esc_url( tara_track_cover( $post_id, 'thumb2' ) ) . '"'
			. ' data-tara-link="' . esc_url( get_permalink( $post_id ) ) . '"'
			. ' aria-label="پخش ' . esc_attr( tara_track_title( $post_id ) ) . '">'
			. '<span class="ty-icon-play" aria-hidden="true"></span>'
			. '<span class="ty-icon-pause" aria-hidden="true"></span>'
			. '</button>';
	}
}

if ( ! function_exists( 'tara_track_list' ) ) {
	/**
	 * فهرست آهنگ‌ها با «صف پخش» مخصوص خودش.
	 *
	 * چرا صف روی خود <ul>؟ چون در یک صفحه چند فهرست داریم (آهنگ‌ها، آلبوم‌ها،
	 * آرشیو) و شماره ردیف در هر کدام از صفر شروع می‌شود. با
	 * `data-tara-queue` هر فهرست صف خودش را دارد و پلیر چسبان همان را پخش
	 * می‌کند — بدون هیچ کوئری یا AJAX اضافه.
	 *
	 * @param array $posts فهرست نوشته‌ها یا شناسه‌ها.
	 * @param array $args  title/badge/show_date/class/context.
	 * @return string
	 */
	function tara_track_list( $posts, $args = array() ) {
		$args = wp_parse_args(
			$args,
			array(
				'title'     => '',
				'badge'     => '',
				'show_date' => false,
				'class'     => 'ty-tracklist',
				'context'   => '',
			)
		);

		$posts = (array) $posts;
		if ( empty( $posts ) ) {
			return '';
		}

		$queue = array();
		$rows  = array();

		foreach ( $posts as $item ) {
			$post_id = is_object( $item ) ? (int) $item->ID : (int) $item;
			if ( ! $post_id ) {
				continue;
			}

			$src   = function_exists( 'tara_track_src' ) ? tara_track_src( $post_id ) : '';
			$index = -1;

			if ( '' !== $src ) {
				$index   = count( $queue );
				$queue[] = array(
					'id'     => $post_id,
					'title'  => tara_track_title( $post_id ),
					'artist' => tara_track_artist( $post_id ),
					'src'    => $src,
					'cover'  => tara_track_cover( $post_id, 'thumb2' ),
					'link'   => get_permalink( $post_id ),
				);
			}

			$rows[] = tara_track_row(
				$post_id,
				array(
					'index'     => $index,
					'badge'     => $args['badge'],
					'show_date' => (bool) $args['show_date'],
				)
			);
		}

		if ( empty( $rows ) ) {
			return '';
		}

		$attrs = '';
		if ( ! empty( $queue ) ) {
			$json = wp_json_encode( $queue, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
			if ( is_string( $json ) ) {
				$attrs .= ' data-tara-queue="' . esc_attr( $json ) . '"';
			}
			if ( '' !== $args['title'] ) {
				$attrs .= ' data-tara-title="' . esc_attr( $args['title'] ) . '"';
			}
			$attrs .= ' data-tara-context="' . esc_attr( $args['context'] ) . '"';
		}

		$html = '<ul class="' . esc_attr( $args['class'] ) . '"' . $attrs . '>';
		foreach ( $rows as $row ) {
			$html .= '<li>' . $row . '</li>';
		}
		$html .= '</ul>';

		return $html;
	}
}

if ( ! function_exists( 'tara_term_chips' ) ) {
	/**
	 * فهرست ترم‌های یک نوشته به‌شکل چیپ لینک‌دار.
	 *
	 * @param string $taxonomy نامک تاکسونومی.
	 * @param int    $post_id  شناسه نوشته (۰ = نوشته جاری).
	 * @param string $label    برچسب اختیاری قبل از چیپ‌ها.
	 * @return string
	 */
	function tara_term_chips( $taxonomy, $post_id = 0, $label = '' ) {
		$post_id = $post_id ? (int) $post_id : (int) get_the_ID();
		if ( ! $post_id || ! taxonomy_exists( $taxonomy ) ) {
			return '';
		}

		$terms = get_the_terms( $post_id, $taxonomy );
		if ( ! is_array( $terms ) || empty( $terms ) ) {
			return '';
		}

		$out = '<span class="ty-chips ty-chips--' . esc_attr( $taxonomy ) . '">';
		if ( '' !== $label ) {
			$out .= '<span class="ty-chips__label">' . esc_html( $label ) . '</span>';
		}
		foreach ( $terms as $term ) {
			$link = get_term_link( $term );
			if ( is_wp_error( $link ) ) {
				continue;
			}
			$out .= '<a class="ty-chip" href="' . esc_url( $link ) . '">' . esc_html( $term->name ) . '</a>';
		}
		$out .= '</span>';

		return $out;
	}
}

/* -------------------------------------------------------------------------
 * ۴) پلیر — مارکاپ مشترک
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_dock_markup' ) ) {
	/**
	 * نوار چسبان پایین صفحه. یک‌بار در هر صفحه رندر می‌شود و همان صدای
	 * پلیر اصلی را کنترل می‌کند (همگام‌سازی در js/tara-player.js).
	 *
	 * @param array $first قطعه اول (برای مقدار شروع).
	 * @return string
	 */
	function tara_dock_markup( $first ) {
		$first = wp_parse_args(
			(array) $first,
			array(
				'title'  => 'در حال پخش',
				'artist' => '',
				'cover'  => '',
				'link'   => '',
			)
		);

		/* آدرس خالی = درخواست به خود صفحه؛ پس یک تصویر جانشین می‌گذاریم */
		if ( '' === (string) $first['cover'] ) {
			$first['cover'] = get_template_directory_uri() . '/images/nomusics.jpg';
		}
		if ( '' === (string) $first['link'] ) {
			$first['link'] = home_url( '/' );
		}

		/* v3.7.5 — اگر همین حالا روی صفحه همان آهنگ هستیم، لینک «صفحه آهنگ»
		   بی‌معناست (به همان صفحه برمی‌گردد). پس نشان داده نمی‌شود. */
		$tara_same_page = is_singular() && ! empty( $first['id'] ) && (int) get_the_ID() === (int) $first['id'];

		ob_start();
		?>
		<div class="ty-dock" data-tara-dock hidden dir="rtl">
			<?php
			/* v4.1.0 — Mini Player: دکمهٔ بازگرداندن به حالتِ چسبیده.
			   فقط در حالتِ شناور دیده می‌شود (CSS). چرا لازم است؟ کاربر
			   می‌تواند نوار را هر جا بگذارد؛ بدونِ راهِ بازگشت، خودش
			   دامِ خودساخته است. */
			?>
			<button type="button" class="ty-dock__restore" data-tara-dock-restore aria-label="بازگرداندنِ پلیر به پایین" title="چسباندن به پایین">
				<span class="ty-icon-close" aria-hidden="true" style="transform: rotate(45deg); width: 14px; height: 14px;"></span>
			</button>
			<span class="ty-dock__bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
			<?php
			/* v4.1.0 — Mini Player.
			   کاور دیگر aria-hidden نیست: تا ۴.۰.۱ یک تصویرِ تزئینی بود،
			   ولی حالا دکمه‌ای است که پنلِ تمام‌صفحه را باز می‌کند — برای
			   کاربرِ صفحه‌خوان باید وجود داشته باشد. لینک به صفحهٔ آهنگ
			   در متنِ کنارش (ty-dock__title) هست، پس این‌جا دکمه است.
			   title پر می‌شود تا ابزارِ راهنما هم معنا داشته باشد. */
			?>
			<button type="button" class="ty-dock__art" data-tara-dock-art-btn aria-label="بازکردنِ پنلِ تمام‌صفحه" title="تمام‌صفحه">
				<img class="ty-dock__img" src="<?php echo esc_url( $first['cover'] ); ?>" width="44" height="44" alt="" data-tara-dock-art>
			</button>
			<div class="ty-dock__meta">
				<a class="ty-dock__title" href="<?php echo esc_url( $first['link'] ); ?>" data-tara-dock-link data-tara-dock-title><?php echo esc_html( $first['title'] ); ?></a>
				<span class="ty-dock__artist" data-tara-dock-artist><?php echo esc_html( $first['artist'] ); ?></span>
				<div class="ty-dock__rail"><span class="ty-dock__fill" data-tara-dock-fill></span></div>
			</div>
			<button type="button" class="ty-dock__btn ty-dock__btn--mode" data-tara-dock-shuffle aria-label="پخش تصادفی" aria-pressed="false" title="پخش تصادفی">
				<span class="ty-icon-shuffle" aria-hidden="true"></span>
			</button>
			<button type="button" class="ty-dock__btn ty-dock__btn--mode" data-tara-dock-repeat aria-label="تکرار" aria-pressed="false" title="تکرار: خاموش">
				<span class="ty-icon-repeat" aria-hidden="true"></span>
				<span class="ty-icon-repeat1" aria-hidden="true"></span>
			</button>
			<button type="button" class="ty-dock__btn" data-tara-dock-prev aria-label="قطعه قبل"><span class="ty-icon-prev" aria-hidden="true"></span></button>
			<button type="button" class="ty-dock__btn ty-dock__btn--main" data-tara-dock-toggle aria-label="پخش / توقف">
				<span class="ty-icon-play" aria-hidden="true"></span><span class="ty-icon-pause" aria-hidden="true"></span>
			</button>
			<button type="button" class="ty-dock__btn" data-tara-dock-next aria-label="قطعه بعد"><span class="ty-icon-next" aria-hidden="true"></span></button>
			<div class="ty-dock__vol" data-tara-dock-volbox>
				<button type="button" class="ty-dock__btn ty-dock__btn--vol" data-tara-dock-mute aria-label="بی‌صدا / با صدا">
					<span class="ty-icon-vol" aria-hidden="true"></span>
					<span class="ty-icon-muted" aria-hidden="true"></span>
				</button>
				<input type="range" class="ty-dock__volrange" data-tara-dock-vol min="0" max="100" value="100" step="1" aria-label="بلندی صدا" dir="ltr">
			</div>
			<button type="button" class="ty-dock__btn ty-dock__btn--expand" data-tara-dock-expand aria-label="پخش تمام‌صفحه" aria-keyshortcuts="F">
				<span class="ty-icon-expand" aria-hidden="true"></span>
			</button>

			<button type="button" class="ty-dock__btn ty-dock__btn--list" data-tara-dock-list aria-label="فهرست پخش" aria-haspopup="dialog"<?php echo ( (int) ( isset( $first['total'] ) ? $first['total'] : 0 ) < 2 ) ? ' hidden' : ''; ?>>
				<span class="ty-icon-list" aria-hidden="true"></span>
			</button>

			<button type="button" class="ty-dock__btn ty-dock__btn--close" data-tara-dock-close aria-label="بستن پلیر">
				<span class="ty-icon-close" aria-hidden="true"></span>
			</button>
		</div>
		<?php
		return trim( (string) ob_get_clean() );
	}
}

if ( ! function_exists( 'tara_playlist_modal' ) ) {
	/**
	 * کادر (پاپ‌آپ) فهرست پخش — یک‌بار در هر صفحه.
	 * محتوای ردیف‌ها را جاوااسکریپت از صف همان پلیر می‌سازد، پس یک کادر
	 * برای همه پلیرهای صفحه کافی است و صفحه با لیست‌های تکراری سنگین نمی‌شود.
	 *
	 * @return string
	 */
	function tara_playlist_modal() {
		ob_start();
		?>
		<div class="ty-modal" id="tara-playlist-modal" data-tara-modal hidden>
			<div class="ty-modal__backdrop" data-tara-modal-close></div>
			<div class="ty-modal__panel" role="dialog" aria-modal="true" aria-labelledby="tara-modal-title">
				<header class="ty-modal__head">
					<div class="ty-modal__heading">
						<span class="ty-modal__eyebrow">در حال پخش از</span>
						<h2 class="ty-modal__title" id="tara-modal-title" data-tara-modal-title>فهرست پخش</h2>
					</div>
					<span class="ty-modal__count" data-tara-modal-count></span>
					<button type="button" class="ty-modal__close" data-tara-modal-close aria-label="بستن فهرست">
						<span class="ty-icon-close" aria-hidden="true"></span>
					</button>
				</header>

				<div class="ty-modal__search">
					<span class="ty-icon-search" aria-hidden="true"></span>
					<input type="search" data-tara-modal-search placeholder="جست‌وجو در نام آهنگ یا خواننده…" aria-label="جست‌وجو در فهرست پخش" autocomplete="off">
				</div>

				<ol class="ty-modal__list" data-tara-modal-list></ol>
				<p class="ty-modal__empty" data-tara-modal-empty hidden>چیزی با این نام در فهرست نیست.</p>

				<footer class="ty-modal__foot">
					<span data-tara-modal-meta></span>
					<span class="ty-modal__hint">کلید <kbd>Esc</kbd> کادر را می‌بندد</span>
				</footer>
			</div>
		</div>
		<?php
		return trim( (string) ob_get_clean() );
	}
}

if ( ! function_exists( 'tara_video' ) ) {
	/**
	 * پلیر ویدیو با کنترل کیفیت، سرعت پخش و تصویر شاخص.
	 *
	 * @param array $args {
	 *     @type array  $sources کیفیت => آدرس (مثلا array( '1080' => '...', '720' => '...' )).
	 *     @type string $poster  تصویر شاخص.
	 *     @type string $title   عنوان.
	 * }
	 * @return string
	 */
	function tara_video( $args = array() ) {
		$args = wp_parse_args(
			$args,
			array(
				'sources' => array(),
				'poster'  => '',
				'title'   => '',
			)
		);

		/* v3.18.0 — نرمال‌سازی پوستر
		   ------------------------------------------------------------------
		   `get_the_post_thumbnail_url()` وقتی نوشته تصویر شاخص ندارد
		   **false** برمی‌گرداند، نه رشته خالی. کد قبلی `'' !== $poster`
		   را می‌سنجید؛ `'' !== false` در PHP درست است ⇒ با poster false
		   وارد شاخه می‌شد و `poster=""` + `<img src="">` چاپ می‌کرد.
		   نتیجه: یک درخواست بی‌مصرف به همان صفحه و تصویر شکسته روی
		   کارت. حالا هر چیز غیر رشته‌ای یا رشته خالی ⇒ '' می‌شود. */
		$args['poster'] = is_string( $args['poster'] ) ? trim( $args['poster'] ) : '';
		$args['title']  = is_scalar( $args['title'] ) ? trim( (string) $args['title'] ) : '';

		$sources = array();
		foreach ( (array) $args['sources'] as $quality => $src ) {
			$url = tara_media_url( $src );
			if ( '' !== $url ) {
				$sources[ (string) $quality ] = $url;
			}
		}

		if ( empty( $sources ) ) {
			return '';
		}

		/* بالاترین کیفیت، منبع پیش‌فرض */
		$qualities = array_keys( $sources );
		usort(
			$qualities,
			static function ( $a, $b ) {
				return (int) $b - (int) $a;
			}
		);
		$default = $qualities[0];

		ob_start();
		?>
		<section class="ty-video" data-tara-video dir="rtl">
			<div class="ty-video__stage">
				<?php
				/* v3.18.0 — کنترل‌های بومی مرورگر به‌عنوان Fallback.
				   ------------------------------------------------------------------
				   تا پیش از این `<video>` هیچ `controls` نداشت؛ اگر جاوااسکریپت
				   اجرا نمی‌شد (خرید فیلتر، خطای اسکریپت، حالت Reader)، ویدیو
				   **هرگز** قابل پخش نبود چون دکمه سفارشی هم بی‌اثر می‌ماند.
				   حالا `controls` هست و اسکریپت پس از راه‌اندازی موفق پلیر
				   سفارشی آن را برمی‌دارد — پس هم Fallback داریم هم ظاهر تمیز. */
				?>
				<?php
				/* v3.18.1 — `src` مستقیم روی <video>، نه <source> فرزند.
				   ------------------------------------------------------------------
				   این تفاوت کوچک یک تفاوت رفتاری بزرگ دارد که فقط در
				   مرورگر واقعی دیده می‌شود:
				     • با <source> فرزند، کروم خطای بارگذاری را روی عنصر
				       <source> می‌فرستد و `video.error` مقدار null می‌ماند
				       ⇒ پلیر هرگز نمی‌فهمد فایل ۴۰۴/۵۰۰/خراب است و تا ابد
				       «در حال بافرینگ…» نشان می‌دهد.
				     • با `src` روی خود <video>، `video.error.code === 4`
				       تضمین‌شده پر می‌شود و مسیر خطای کد کار می‌کند.
				   در Chromium 158 هر دو حالت آزموده شد؛ نتیجه در
				   `tests/README-3.18.1-acceptance.md` ثبت شده است.
				   تغییر کیفیت هم همچنان با `src` کار می‌کند. */
				?>
				<video class="ty-video__el" data-tara-video-el playsinline preload="metadata" controls
					src="<?php echo esc_url( $sources[ $default ] ); ?>"
					<?php if ( '' !== $args['poster'] ) : ?>poster="<?php echo esc_url( $args['poster'] ); ?>"<?php endif; ?>
					aria-label="<?php echo esc_attr( '' !== $args['title'] ? $args['title'] : 'پخش ویدیو' ); ?>">
					<?php
					/* اگر مرورگر هیچ‌کدام از منابع را نتواند بخواند، این متن
					   به‌جای تصویر سیاه دیده می‌شود. */
					?>
					مرورگر شما از پخش این ویدیو پشتیبانی نمی‌کند.
					<a href="<?php echo esc_url( $sources[ $default ] ); ?>" download>دریافت فایل ویدیو</a>
				</video>

				<?php
				/* ناحیه وضعیت: بارگذاری، بافرینگ، خطا، اینترنت ضعیف.
				   `aria-live="polite"` تا صفحه‌خوان تغییر را اعلام کند ولی
				   وسط خواندن متن صفحه حرف نزند. */
				?>
				<div class="ty-video__status" data-tara-video-status hidden role="status" aria-live="polite">
					<span class="ty-video__spinner" data-tara-video-spinner hidden aria-hidden="true"></span>
					<span class="ty-video__status-text" data-tara-video-status-text></span>
					<button type="button" class="ty-video__retry" data-tara-video-retry hidden>تلاش دوباره</button>
				</div>

				<button type="button" class="ty-video__cover" data-tara-video-toggle aria-label="پخش ویدیو">
					<?php if ( '' !== $args['poster'] ) : ?>
						<img class="ty-video__poster" src="<?php echo esc_url( $args['poster'] ); ?>" alt="" loading="lazy">
					<?php endif; ?>
					<span class="ty-video__bigplay" aria-hidden="true"><span class="ty-icon-play"></span></span>
					<?php if ( '' !== $args['title'] ) : ?>
						<span class="ty-video__caption"><?php echo esc_html( $args['title'] ); ?></span>
					<?php endif; ?>
				</button>
			</div>

			<div class="ty-video__bar">
				<button type="button" class="ty-video__btn" data-tara-video-play aria-label="پخش / توقف">
					<span class="ty-icon-play" aria-hidden="true"></span><span class="ty-icon-pause" aria-hidden="true"></span>
				</button>

				<div class="ty-video__rail">
					<span class="ty-video__loaded" data-tara-video-loaded></span>
					<span class="ty-video__played" data-tara-video-played></span>
					<input type="range" class="ty-video__seek" data-tara-video-seek min="0" max="100" value="0" step="0.1" aria-label="جای پخش ویدیو">
				</div>

				<span class="ty-video__time" data-tara-video-time>۰۰:۰۰ / ۰۰:۰۰</span>

				<div class="ty-video__menu">
					<button type="button" class="ty-video__btn ty-video__btn--text" data-tara-video-settings aria-haspopup="true" aria-expanded="false">
						<span data-tara-video-quality><?php echo esc_html( $default ); ?>p</span>
						<span class="ty-icon-caret" aria-hidden="true"></span>
					</button>
					<div class="ty-video__pop" data-tara-video-pop hidden>
						<span class="ty-video__pop-title">کیفیت</span>
						<div class="ty-video__qualities">
							<?php foreach ( $qualities as $quality ) : ?>
								<button type="button" class="ty-video__quality<?php echo $quality === $default ? ' is-active' : ''; ?>" data-tara-video-src="<?php echo esc_url( $sources[ $quality ] ); ?>" data-tara-video-q="<?php echo esc_attr( $quality ); ?>"><?php echo esc_html( $quality ); ?>p</button>
							<?php endforeach; ?>
						</div>
						<span class="ty-video__pop-title">سرعت پخش</span>
						<div class="ty-video__rates">
							<?php foreach ( array( '0.75', '1', '1.25', '1.5', '2' ) as $rate ) : ?>
								<button type="button" class="ty-video__rate<?php echo '1' === $rate ? ' is-active' : ''; ?>" data-tara-video-rate="<?php echo esc_attr( $rate ); ?>"><?php echo esc_html( '1' === $rate ? 'عادی' : $rate . '×' ); ?></button>
							<?php endforeach; ?>
						</div>
						<button type="button" class="ty-video__pip" data-tara-video-pip><span class="ty-icon-pip" aria-hidden="true"></span> تصویر در تصویر</button>
					</div>
				</div>

				<button type="button" class="ty-video__btn" data-tara-video-mute aria-label="بی‌صدا / با صدا" aria-pressed="false">
					<span class="ty-icon-vol" aria-hidden="true"></span>
					<span class="ty-icon-muted" aria-hidden="true"></span>
				</button>
				<?php
				/* v3.8.3 — آیکون استاندارد تمام‌صفحه (چهار گوشه رو‌به‌بیرون) و
				   آیکون «خروج» (چهار گوشه رو‌به‌داخل) که وقتی پلیر تمام‌صفحه است
				   جای آن را می‌گیرد. SVG درون‌خطی است تا رنگش از `currentColor`
				   بیاید و به فونت آیکون وابسته نباشد. */
				?>
				<button type="button" class="ty-video__btn ty-video__btn--fs" data-tara-video-fs aria-label="تمام‌صفحه" aria-pressed="false">
					<svg class="ty-video__ico ty-video__ico--expand" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>
					<svg class="ty-video__ico ty-video__ico--collapse" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>
				</button>
			</div>
		</section>
		<?php
		return trim( (string) ob_get_clean() );
	}
}

if ( ! function_exists( 'tara_player' ) ) {
	/**
	 * پلیر «رادیو»: یک کارت بزرگ با کنترل‌های کامل + فهرست پخش + نوار چسبان.
	 *
	 * @param array $args {
	 *     @type array  $tracks      فهرست آهنگ‌ها (خروجی tara_track_playlist).
	 *     @type string $title       عنوان کارت.
	 *     @type string $subtitle    زیرعنوان.
	 *     @type string $cover       تصویر بزرگ کارت.
	 *     @type string $zoom        نسخه اصلی تصویر (دکمه دوربین + پاپ‌آپ).
	 *     @type int    $start       ایندکس شروع.
	 *     @type string $context     شناسه زمینه (artist/home/single) برای داده‌ساختاریافته.
	 * }
	 * @return string
	 */
	function tara_player( $args = array() ) {
		/* نوار چسبان و کادر فهرست فقط یک‌بار در هر صفحه رندر می‌شوند. */
		static $tara_dock_done = false;
		static $tara_audio_done = false;

		$args = wp_parse_args(
			$args,
			array(
				'tracks'   => array(),
				'title'    => '',
				'subtitle' => '',
				'cover'    => '',
				'zoom'     => '', /* v3.7.8 — آدرس نسخه اصلی تصویر برای پاپ‌آپ دوربین */
				'start'    => 0,
				'context'  => 'page',
			)
		);

		$tracks = array_values( array_filter( (array) $args['tracks'] ) );
		if ( empty( $tracks ) ) {
			return '';
		}

		$uid   = 'tara-player-' . wp_unique_id();
		$first = isset( $tracks[ $args['start'] ] ) ? $tracks[ $args['start'] ] : $tracks[0];
		$json  = wp_json_encode( $tracks, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP );

		/* v3.7.5 — سه حالت «بی‌مصرف» پنهان می‌شود:
		   • یک قطعه ⇒ «فهرست پخش» معنا ندارد
		   • روی صفحه همان آهنگ ⇒ «صفحه آهنگ» به همین صفحه برمی‌گردد
		   همچنین تعداد قطعه‌ها به dock داده می‌شود تا دکمه فهرستش هم پنهان شود. */
		$tara_total     = count( $tracks );
		$tara_same_page = is_singular() && ! empty( $first['id'] ) && (int) get_the_ID() === (int) $first['id'];

		ob_start();
		?>
		<section class="ty-player" id="<?php echo esc_attr( $uid ); ?>" data-tara-player="<?php echo esc_attr( $args['context'] ); ?>" dir="rtl">
			<script type="application/json" class="ty-player__data"><?php echo $json; // phpcs:ignore WordPress.Security.EscapeOutput -- JSON ساخته خودمان است ?></script>

			<div class="ty-player__art">
				<?php $tara_zoom_src = isset( $args['zoom'] ) && is_scalar( $args['zoom'] ) ? (string) $args['zoom'] : ''; ?>
				<?php if ( '' !== $tara_zoom_src ) : ?>
					<button type="button" class="ty-player__zoom" data-tara-zoom="<?php echo esc_url( $tara_zoom_src ); ?>" aria-label="نمایش کاور در اندازه بزرگ" title="نمایش کاور در اندازه بزرگ">
						<i class="icofont-camera" aria-hidden="true"></i>
					</button>
				<?php endif; ?>
				<img class="ty-player__img" src="<?php echo esc_url( $args['cover'] ? $args['cover'] : $first['cover'] ); ?>" width="180" height="180" alt="" data-tara-art>
				<span class="ty-player__pulse" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
			</div>

			<div class="ty-player__main">
				<div class="ty-player__head">
					<div class="ty-player__labels">
						<span class="ty-player__eyebrow"><?php echo esc_html( '' !== $args['title'] ? $args['title'] : 'پخش آنلاین' ); ?></span>
						<a class="ty-player__song" href="<?php echo esc_url( $first['link'] ); ?>" data-tara-title-link>
							<span data-tara-title><?php echo esc_html( $first['title'] ); ?></span>
						</a>
						<span class="ty-player__artist" data-tara-artist><?php echo esc_html( $first['artist'] ); ?></span>
					</div>

					<div class="ty-player__tools">
						<span class="ty-player__count" data-tara-count><?php echo esc_html( tara_fa_number( count( $tracks ) ) ); ?> قطعه</span>
						<?php if ( $tara_total > 1 ) : ?>
						<button type="button" class="ty-player__tool" data-tara-list aria-haspopup="dialog" aria-expanded="false" aria-controls="tara-playlist-modal" aria-label="فهرست پخش">
							<span class="ty-icon-list" aria-hidden="true"></span>
							<span class="ty-player__tool-label">فهرست پخش</span>
						</button>
						<?php endif; ?>
						<?php if ( ! $tara_same_page ) : ?>
						<a class="ty-player__tool" href="<?php echo esc_url( $first['link'] ); ?>" data-tara-title-link aria-label="رفتن به صفحه این آهنگ">
							<span class="ty-icon-note" aria-hidden="true"></span>
							<span class="ty-player__tool-label">صفحه آهنگ</span>
						</a>
						<?php endif; ?>
					</div>
				</div>

				<div class="ty-player__transport">
					<button type="button" class="ty-player__btn ty-player__btn--skip" data-tara-prev aria-label="قطعه قبل">
						<span class="ty-icon-prev" aria-hidden="true"></span>
					</button>
					<button type="button" class="ty-player__btn ty-player__btn--main" data-tara-toggle aria-label="پخش / توقف">
						<span class="ty-icon-play" aria-hidden="true"></span>
						<span class="ty-icon-pause" aria-hidden="true"></span>
						<span class="ty-player__spinner" aria-hidden="true"></span>
					</button>
					<button type="button" class="ty-player__btn ty-player__btn--skip" data-tara-next aria-label="قطعه بعد">
						<span class="ty-icon-next" aria-hidden="true"></span>
					</button>

					<div class="ty-player__timeline">
						<div class="ty-player__buffer" data-tara-buffer></div>
						<div class="ty-player__fill" data-tara-fill></div>
						<input type="range" class="ty-player__seek" data-tara-seek min="0" max="100" value="0" step="0.1" aria-label="جای پخش">
					</div>

					<span class="ty-player__time" data-tara-time>۰۰:۰۰ / ۰۰:۰۰</span>

					<div class="ty-player__vol">
						<button type="button" class="ty-player__vol-btn" data-tara-mute aria-label="بی‌صدا / با صدا" aria-pressed="false">
							<span class="ty-icon-vol" aria-hidden="true"></span>
							<span class="ty-icon-muted" aria-hidden="true"></span>
						</button>
						<input type="range" data-tara-volume min="0" max="1" step="0.01" value="1" aria-label="صدا">
					</div>
				</div>

				<p class="ty-player__error" data-tara-error hidden>فایل صوتی این قطعه در دسترس نیست. قطعه بعدی را امتحان کنید.</p>
			</div>

			<?php if ( ! $tara_audio_done ) : ?>
				<?php $tara_audio_done = true; ?>
				<audio class="ty-player__audio" preload="none" data-tara-audio playsinline></audio>
			<?php endif; ?>
		</section>

		<?php if ( ! $tara_dock_done ) : ?>
		<?php $tara_dock_done = true; ?>
		<?php $GLOBALS['tara_dock_printed'] = true; ?>
		<?php $GLOBALS['tara_modal_printed'] = true; ?>
		<?php
		$first['total'] = $tara_total;
		echo tara_dock_markup( $first ); // phpcs:ignore WordPress.Security.EscapeOutput -- escape شده در تابع
		?>
		<?php echo tara_playlist_modal(); // phpcs:ignore WordPress.Security.EscapeOutput -- escape شده در تابع ?>
		<?php endif; ?>
		<?php

		return trim( (string) ob_get_clean() );
	}
}

if ( ! function_exists( 'tara_album_tracks_section' ) ) {
	/**
	 * فهرست قطعه‌های آلبوم، روی خود صفحه — نسخه ۳.۱۷.۲۱
	 * ==================================================================
	 * چرا این تابع؟
	 * ------------------------------------------------------------------
	 * تا پیش از این، نام قطعه‌های یک آلبوم فقط داخل پاپ‌آپ «فهرست پخش»
	 * دیده می‌شد؛ آن هم به شرطی که JS اجرا شود و کاربر خودش دکمه را بزند.
	 * کاربر می‌خواست نگاه اول صفحه، خود آلبوم را نشان دهد: ۱۰ ردیف با
	 * نام آهنگ و هر دو کیفیت (۱۲۸ و ۳۲۰)، قابل کلیک، بدون باز کردن
	 * هیچ کادری. این تابع همان است و *هیچ* داده تازه‌ای نمی‌سازد —
	 * همان آرایه `$tracks` را که پلیر می‌گیرد، به نشانه‌گذاری تبدیل می‌کند.
	 *
	 * چرا ساختارش این‌گونه است؟
	 *   • «پخش» یک <button> است، نه <a>: هیچ آدرسی برای پخش نیست؛ باید به
	 *     موتور همان پلیر (js/tara-player.js) وصل شود. اتصال از راه
	 *     `data-tara-track-section` + رویداد `tara:play-index` انجام
	 *     می‌شود؛ پس این بخش به هیچ API داخلی وابسته نیست و اگر JS نبود،
	 *     دکمه پخش به‌سادگی کاری نمی‌کند ولی دانلودها سالم می‌مانند.
	 *   • دانلود ۳۲۰ و ۱۲۸ دو <a download> واقعی‌اند. همان کلاس‌های
	 *     `dl_link_128`/`dl_links_320` را دارند تا «MP3 · 128» و
	 *     «MP3 · 320» از همان قاعده CSS جعبه دانلود بیاید و ظاهرشان
	 *     با باکس‌های موجود یک خانواده باشد.
	 *   • شماره ردیف عددی است که با JS هم‌گام می‌شود (وضعیت «در حال
	 *     پخش»)؛ بدون JS هم عدد فارسی درست را نشان می‌دهد.
	 *   • هیچ رنگ پس‌زمینه تازه‌ای تعریف نمی‌شود: همه‌چیز از توکن‌های
	 *     `--ab-*` می‌آید (همان‌هایی که باکس دانلود و پلیر استفاده
	 *     می‌کنند)، بنابراین در تم روشن/شب و با هر رنگ‌بندی قالب
	 *     هم‌خوان است و «زمینه متناقض» نمی‌سازد.
	 *
	 * @param array $tracks صف قطعه‌ها (id/title/artist/src/cover/link).
	 * @param array $args   { title, album } — عنوان سکشن و نام آلبوم.
	 * @return string
	 */
	function tara_album_tracks_section( $tracks = array(), $args = array() ) {
		$tracks = array_values( array_filter( (array) $tracks, 'is_array' ) );
		if ( count( $tracks ) < 2 ) {
			return ''; /* یک قطعه «آلبوم» نیست؛ پلیر خودش کافی است */
		}

		$args = wp_parse_args(
			$args,
			array(
				'title' => 'فهرست قطعه‌های آلبوم',
				'album' => '',
			)
		);

		$uid = 'tara-album-' . wp_unique_id();

		/* ------------------------------------------------------------------
		 * v3.17.21 — پاک‌سازی پیش از رندر، نه هنگام رندر.
		 * ------------------------------------------------------------------
		 * در نسخه اول، ردیف نامعتبر هنگام چاپ <li> با `continue` رد
		 * می‌شد ولی همان ردیف در JSON صف باقی می‌ماند. یعنی یک آدرس
		 * `javascript:` می‌توانست از راه JSON به موتور برسد (حتی اگر
		 * هرگز به `href` نرسیده باشد). حالا صف و ردیف‌های نمایشی از یک
		 * لیست **اعتبارسنجی‌شده** ساخته می‌شوند؛ چیزی که پاک نشده،
		 * نه رندر می‌شود و نه در JSON می‌نشیند.
		 * ------------------------------------------------------------------ */
		$valid = array();
		foreach ( $tracks as $track ) {
			$src = isset( $track['src'] ) && is_scalar( $track['src'] ) ? trim( (string) $track['src'] ) : '';
			if ( '' === $src ) {
				continue;
			}
			$safe = function_exists( 'tara_safe_media_src' ) ? tara_safe_media_src( $src ) : '';
			if ( '' === $safe ) {
				continue;
			}

			$src_320 = isset( $track['src_320'] ) && is_scalar( $track['src_320'] ) ? trim( (string) $track['src_320'] ) : '';
			$src_128 = isset( $track['src_128'] ) && is_scalar( $track['src_128'] ) ? trim( (string) $track['src_128'] ) : '';

			/* هر کیفیت هم از همان صافی می‌گذرد */
			$src_320 = '' !== $src_320 && tara_safe_media_src( $src_320 ) ? $src_320 : '';
			$src_128 = '' !== $src_128 && tara_safe_media_src( $src_128 ) ? $src_128 : '';

			/* اگر هیچ کیفیتی نماند، خود `src` کیفیت ۳۲۰ حساب می‌شود */
			if ( '' === $src_320 && '' === $src_128 ) {
				$src_320 = $safe;
			}

			$valid[] = array(
				'id'      => isset( $track['id'] ) && is_scalar( $track['id'] ) ? (string) $track['id'] : '',
				'title'   => isset( $track['title'] ) && is_scalar( $track['title'] ) ? (string) $track['title'] : '',
				'artist'  => isset( $track['artist'] ) && is_scalar( $track['artist'] ) ? (string) $track['artist'] : '',
				'src'     => $safe,
				'src_320' => $src_320,
				'src_128' => $src_128,
				'cover'   => isset( $track['cover'] ) && is_scalar( $track['cover'] ) ? (string) $track['cover'] : '',
				'link'    => isset( $track['link'] ) && is_scalar( $track['link'] ) ? (string) $track['link'] : '',
				'duration' => isset( $track['duration'] ) && is_scalar( $track['duration'] ) ? (string) $track['duration'] : '',
			);
		}

		$total = count( $valid );
		if ( $total < 2 ) {
			return ''; /* آلبوم یعنی بیش از یک قطعه */
		}

		/* صف سبک برای JS: فقط همان چیزی که برای «پخش این ردیف» لازم است.
		   عمدا همان شکلی است که پلیر می‌سازد تا موتور، بی‌ترجمه بپذیردش. */
		$queue_json = wp_json_encode( $valid, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP );

		ob_start();
		?>
		<style class="ty-album__style">
		/* ==================================================================
		   v3.17.21 — جدول قطعه‌های آلبوم
		   ------------------------------------------------------------------
		   چرا استایل **داخل خود مارکاپ** است و نه در tara-ui.css؟
		   چون روی سایت واقعی مشاهده شد که HTML تازه می‌آمد ولی فایل
		   CSS استاتیک از کش سرو می‌شد؛ نتیجه: جدول بدون هیچ استایلی،
		   عمودی و وسط‌چین، با دکمه‌های خاکستری پیش‌فرض مرورگر. استایل
		   درون‌خطی همراه همان HTML می‌آید که کاربر دریافت می‌کند، پس
		   هیچ کش یا مینیفایری نمی‌تواند آن را از او بگیرد.

		   قاعده‌ها با پیشوند `.ty-album` و با specificity بالا نوشته
		   شده‌اند تا استایل `.single_content_box li/table` قالب مادر
		   نتواند بر آن‌ها غلبه کند.
		   ================================================================== */
		.ty-album.ty-album {
			--ta-accent: var(--ab-blue, #185adb);
			--ta-soft: var(--ab-blue-soft, #eaf1fe);
			--ta-ink: var(--ab-ink, #111111);
			--ta-text: var(--ab-text, #2a2a2a);
			--ta-muted: var(--ab-muted, #6b7280);
			--ta-line: var(--ab-line, #e6e8ee);
			--ta-surface: var(--ab-surface, #ffffff);

			display: block;
			position: relative;
			direction: rtl;
			text-align: start;
			margin: 22px 0;
			padding: 0;
			border: 1px solid var(--ta-line);
			border-radius: 16px;
			background: var(--ta-surface);
			color: var(--ta-text);
			overflow: hidden;
		}

		/* ---------- سربرگ ---------- */
		.ty-album.ty-album .ty-album__head {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			justify-content: space-between;
			gap: 10px 14px;
			margin: 0;
			padding: 14px 16px;
			border-bottom: 1px solid var(--ta-line);
		}

		/* عنوان نباید زیر دکمه‌ها برود: هر دو ستون هم‌تراز و قابل شکستن‌اند */
		.ty-album.ty-album .ty-album__heading {
			flex: 1 1 190px;
		}

		.ty-album.ty-album .ty-album__tools {
			flex: 0 1 auto;
		}

		.ty-album.ty-album .ty-album__heading {
			display: flex;
			flex-direction: column;
			gap: 3px;
			min-width: 0;
		}

		.ty-album.ty-album .ty-album__eyebrow {
			display: block;
			font-size: 11px;
			font-weight: 700;
			line-height: 1.7;
			color: var(--ta-accent);
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}

		.ty-album.ty-album .ty-album__title {
			display: block;
			margin: 0;
			padding: 0;
			font-size: 16px;
			font-weight: 700;
			line-height: 1.6;
			color: var(--ta-ink);
		}

		.ty-album.ty-album .ty-album__tools {
			display: flex;
			align-items: center;
			gap: 8px;
			flex: 0 0 auto;
		}

		.ty-album.ty-album .ty-album__count {
			display: inline-block;
			padding: 3px 11px;
			border-radius: 999px;
			background: var(--ta-soft);
			color: var(--ta-accent);
			font-size: 11px;
			font-weight: 700;
			line-height: 1.9;
			white-space: nowrap;
		}

		.ty-album.ty-album .ty-album__playall {
			appearance: none;
			display: inline-flex;
			align-items: center;
			gap: 6px;
			padding: 6px 14px;
			border: 0;
			border-radius: 999px;
			background: linear-gradient(135deg, #2aabee, var(--ta-accent));
			color: #fff;
			font-family: inherit;
			font-size: 12px;
			font-weight: 700;
			line-height: 1.8;
			white-space: nowrap;
			cursor: pointer;
			box-shadow: 0 12px 24px -16px rgba(24, 90, 219, 0.95);
		}

		.ty-album.ty-album .ty-album__playall:hover,
		.ty-album.ty-album .ty-album__playall:focus-visible {
			filter: brightness(1.07);
			outline: none;
		}

		/* ---------- جدول ----------
		   ساختار واقعی <table> چون خواسته صریح «بصورت جدولی» بود و
		   از نظر دسترس‌پذیری هم سربرگ ستون‌ها را به صفحه‌خوان می‌دهد. */
		.ty-album.ty-album table.ty-album__table {
			width: 100%;
			table-layout: fixed;
			border-collapse: collapse;
			border-spacing: 0;
			margin: 0;
			font-size: 13px;
		}

		.ty-album.ty-album .ty-album__table th,
		.ty-album.ty-album .ty-album__table td {
			padding: 0;
			border: 0;
			vertical-align: middle;
			text-align: start;
		}

		.ty-album.ty-album .ty-album__table thead th {
			padding: 9px 12px;
			font-size: 10.5px;
			font-weight: 700;
			line-height: 1.7;
			color: var(--ta-muted);
			background: rgba(17, 24, 39, 0.03);
			border-bottom: 1px solid var(--ta-line);
			white-space: nowrap;
		}

		/* قالب مادر به `li` مقدار `list-style: inherit` می‌دهد و والدش
		   `decimal` است؛ روی <tr> هم اگر همین‌طور رها شود مارکر لیست
		   می‌نشیند. جدول هیچ‌گاه مارکر لیست نمی‌خواهد. */
		.ty-album.ty-album table.ty-album__table,
		.ty-album.ty-album table.ty-album__table thead,
		.ty-album.ty-album table.ty-album__table tbody,
		.ty-album.ty-album table.ty-album__table tr,
		.ty-album.ty-album table.ty-album__table th,
		.ty-album.ty-album table.ty-album__table td {
			list-style: none;
		}

		.ty-album.ty-album .ty-album__table tbody tr + tr td {
			border-top: 1px solid var(--ta-line);
		}

		.ty-album.ty-album .ty-album__table tbody tr:hover td {
			background: var(--ta-soft);
		}

		.ty-album.ty-album .ty-album__table tbody tr.is-current td {
			background: var(--ta-soft);
		}

		/* ستون‌ها: پخش | نام | ۱۲۸ | ۳۲۰ */
		.ty-album.ty-album .ty-album__col-play { width: 58px; }
		.ty-album.ty-album .ty-album__col-dl { width: 82px; }

		/* ⚠️ این قاعده‌ها عمدا `td.` دارند.
		   قاعده عمومی `.ty-album__table td { padding: 0 }` سه کلاس +
		   یک تگ است (0,3,1). قاعده `.ty-album__cell-name` فقط سه کلاس
		   است (0,3,0) — یعنی **کمتر**، و padding ۹px را می‌بلعید.
		   همین اتفاق روی سایت افتاد: سلول‌ها بی‌فاصله به هم چسبیده
		   بودند. با افزودن `td.` هر دو برابر می‌شوند (0,3,1) و ترتیب
		   فایل برنده را تعیین می‌کند — که این‌جا به نفع ماست. */
		.ty-album.ty-album td.ty-album__cell-play {
			text-align: center;
			padding: 6px 4px;
		}

		.ty-album.ty-album td.ty-album__cell-name {
			padding: 9px 12px;
			min-width: 0;
		}

		.ty-album.ty-album td.ty-album__cell-dl {
			text-align: center;
			padding: 6px 6px;
		}

		.ty-album.ty-album .ty-album__no {
			display: inline-block;
			min-width: 17px;
			margin-inline-end: 5px;
			font-size: 11px;
			font-weight: 700;
			color: var(--ta-muted);
			font-variant-numeric: tabular-nums;
		}

		.ty-album.ty-album .ty-album__name {
			display: inline-block;
			max-width: calc(100% - 26px);
			vertical-align: middle;
			font-size: 13px;
			font-weight: 600;
			line-height: 1.8;
			color: var(--ta-ink);
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}

		.ty-album.ty-album .ty-album__table tbody tr.is-current .ty-album__name {
			color: var(--ta-accent);
			font-weight: 700;
		}

		/* ---------- دکمه پخش ---------- */
		.ty-album.ty-album .ty-album__play {
			appearance: none;
			display: inline-grid;
			place-items: center;
			width: 34px;
			height: 34px;
			padding: 0;
			margin: 0;
			border-radius: 50%;
			border: 1px solid var(--ta-line);
			background: transparent;
			color: var(--ta-accent);
			cursor: pointer;
			line-height: 0;
		}

		.ty-album.ty-album .ty-album__play-icon {
			display: block;
			width: 0;
			height: 0;
			margin-inline-start: 2px;
			border-style: solid;
			border-width: 6px 0 6px 9px;
			border-color: transparent transparent transparent currentColor;
		}

		.ty-album.ty-album .ty-album__play:hover,
		.ty-album.ty-album .ty-album__play:focus-visible,
		.ty-album.ty-album .ty-album__table tbody tr.is-current .ty-album__play {
			background: var(--ta-accent);
			border-color: var(--ta-accent);
			color: #fff;
			outline: none;
		}

		/* ---------- دکمه دانلود ---------- */
		.ty-album.ty-album .ty-album__dl {
			display: inline-flex;
			align-items: center;
			gap: 4px;
			padding: 4px 8px;
			border-radius: 8px;
			border: 1px solid var(--ta-line);
			background: transparent;
			color: var(--ta-text);
			font-size: 10.5px;
			font-weight: 700;
			line-height: 1.7;
			text-decoration: none;
			white-space: nowrap;
			font-variant-numeric: tabular-nums;
		}

		.ty-album.ty-album .ty-album__dl--320 {
			border-color: rgba(24, 90, 219, 0.30);
			background: var(--ta-soft);
			color: var(--ta-accent);
		}

		.ty-album.ty-album .ty-album__dl--128 { color: var(--ta-muted); }

		.ty-album.ty-album .ty-album__dl:hover,
		.ty-album.ty-album .ty-album__dl:focus-visible {
			border-color: var(--ta-accent);
			background: var(--ta-accent);
			color: #fff;
			text-decoration: none;
			outline: none;
		}

		/* جای خالی کیفیت: ستون حذف نمی‌شود (که چیدمان نشکند)،
		   فقط یک خط کم‌رنگ می‌نشیند. */
		.ty-album.ty-album .ty-album__na {
			display: inline-block;
			color: var(--ta-muted);
			opacity: 0.5;
			font-size: 12px;
		}

		/* فلش دانلود، تمام با CSS — وابسته به فونت آیکون نیست */
		.ty-album.ty-album .ty-album__dl-icon {
			position: relative;
			display: inline-block;
			width: 9px;
			height: 10px;
			flex: 0 0 auto;
			opacity: 0.8;
		}

		.ty-album.ty-album .ty-album__dl-icon::before {
			content: "";
			position: absolute;
			inset-inline-start: 4px;
			top: 0;
			width: 1.5px;
			height: 7px;
			border-radius: 2px;
			background: currentColor;
		}

		.ty-album.ty-album .ty-album__dl-icon::after {
			content: "";
			position: absolute;
			inset-inline-start: 1.5px;
			top: 3px;
			width: 5.5px;
			height: 5.5px;
			border-inline-end: 1.5px solid currentColor;
			border-block-end: 1.5px solid currentColor;
			transform: rotate(45deg);
			border-radius: 1px;
		}

		/* ---------- شب ---------- */
		.night .ty-album.ty-album,
		html[data-tara-night="1"] .ty-album.ty-album {
			--ta-surface: var(--ab-charcoal, #222222);
			--ta-ink: #f4f4f5;
			--ta-text: #d9d9de;
			--ta-muted: #b7bcc6;
			--ta-line: #34343c;
			--ta-soft: rgba(24, 90, 219, 0.22);
		}

		.night .ty-album.ty-album .ty-album__table thead th,
		html[data-tara-night="1"] .ty-album.ty-album .ty-album__table thead th {
			background: rgba(255, 255, 255, 0.04);
		}

		.night .ty-album.ty-album .ty-album__dl--320,
		html[data-tara-night="1"] .ty-album.ty-album .ty-album__dl--320 {
			border-color: rgba(126, 170, 255, 0.34);
			color: #bcd4ff;
		}

		/* ---------- موبایل ----------
		   ستون نام با `table-layout: fixed` کوچک می‌شود و متن با
		   ellipsis کوتاه می‌ماند؛ ستون‌های دکمه عرض ثابت کم دارند. */
		@media (max-width: 560px) {
			.ty-album.ty-album .ty-album__head { padding: 12px; gap: 8px; }
			.ty-album.ty-album .ty-album__table thead th { padding: 7px 4px; font-size: 9.5px; }
			/* ستون‌های دکمه به حداقل کارکردی می‌رسند تا سهم «نام اثر»
			   بیشتر شود — در ۳۲۰px نام فارسی به فضا نیاز دارد. */
			.ty-album.ty-album .ty-album__col-play { width: 40px; }
			.ty-album.ty-album .ty-album__col-dl { width: 54px; }
			.ty-album.ty-album td.ty-album__cell-name { padding: 8px 6px; }
			.ty-album.ty-album td.ty-album__cell-play { padding: 5px 2px; }
			.ty-album.ty-album td.ty-album__cell-dl { padding: 5px 2px; }
			.ty-album.ty-album .ty-album__name { font-size: 12px; }
			.ty-album.ty-album .ty-album__no { display: none; }
			.ty-album.ty-album .ty-album__play { width: 28px; height: 28px; }
			.ty-album.ty-album .ty-album__play-icon { border-width: 5px 0 5px 8px; }
			.ty-album.ty-album .ty-album__dl { padding: 4px 5px; font-size: 10px; }
			.ty-album.ty-album .ty-album__dl-icon { display: none; }
		}
		</style>

		<section class="ty-album" id="<?php echo esc_attr( $uid ); ?>" dir="rtl"
			data-tara-track-section
			data-tara-section-total="<?php echo esc_attr( (string) $total ); ?>">
			<script type="application/json" class="ty-album__data"><?php echo $queue_json; // phpcs:ignore WordPress.Security.EscapeOutput -- JSON ساخته خودمان ?></script>

			<header class="ty-album__head">
				<div class="ty-album__heading">
					<span class="ty-album__eyebrow"><?php echo esc_html( '' !== $args['album'] ? $args['album'] : 'آلبوم' ); ?></span>
					<h2 class="ty-album__title"><?php echo esc_html( $args['title'] ); ?></h2>
				</div>

				<div class="ty-album__tools">
					<span class="ty-album__count"><?php echo esc_html( tara_fa_number( $total ) ); ?> قطعه</span>
					<button type="button" class="ty-album__playall" data-tara-track-play="0">
						<span class="ty-album__play-icon" aria-hidden="true"></span>
						<span>پخش همه</span>
					</button>
				</div>
			</header>

			<table class="ty-album__table">
				<colgroup>
					<col class="ty-album__col-play">
					<col>
					<col class="ty-album__col-dl">
					<col class="ty-album__col-dl">
				</colgroup>
				<thead>
					<tr>
						<th scope="col">پخش</th>
						<th scope="col">نام اثر</th>
						<th scope="col">دانلود ۱۲۸</th>
						<th scope="col">دانلود ۳۲۰</th>
					</tr>
				</thead>
				<tbody>
					<?php foreach ( $valid as $tara_index => $tara_track ) : ?>
						<?php
						$tara_128  = $tara_track['src_128'];
						$tara_320  = $tara_track['src_320'];
						$tara_name = $tara_track['title'];
						if ( '' === $tara_name ) {
							$tara_name = 'قطعه ' . tara_fa_number( $tara_index + 1 );
						}
						?>
						<tr class="ty-album__row" data-tara-track-index="<?php echo esc_attr( (string) $tara_index ); ?>">
							<td class="ty-album__cell-play">
								<button type="button" class="ty-album__play"
									data-tara-track-play="<?php echo esc_attr( (string) $tara_index ); ?>"
									aria-label="<?php echo esc_attr( 'پخش ' . $tara_name ); ?>"
									title="<?php echo esc_attr( 'پخش ' . $tara_name ); ?>">
									<span class="ty-album__play-icon" aria-hidden="true"></span>
								</button>
							</td>
							<td class="ty-album__cell-name">
								<span class="ty-album__no"><?php echo esc_html( tara_fa_number( $tara_index + 1 ) ); ?></span><span class="ty-album__name"><?php echo esc_html( $tara_name ); ?></span>
							</td>
							<td class="ty-album__cell-dl">
								<?php if ( '' !== $tara_128 ) : ?>
									<a class="ty-album__dl ty-album__dl--128" href="<?php echo esc_url( $tara_128 ); ?>" download rel="noopener nofollow" data-tara-download="audio"
										aria-label="<?php echo esc_attr( 'دانلود ' . $tara_name . ' با کیفیت ۱۲۸' ); ?>">
										<span class="ty-album__dl-icon" aria-hidden="true"></span>
										<span>۱۲۸</span>
									</a>
								<?php else : ?>
									<span class="ty-album__na" aria-hidden="true">—</span>
								<?php endif; ?>
							</td>
							<td class="ty-album__cell-dl">
								<?php if ( '' !== $tara_320 ) : ?>
									<a class="ty-album__dl ty-album__dl--320" href="<?php echo esc_url( $tara_320 ); ?>" download rel="noopener nofollow" data-tara-download="audio"
										aria-label="<?php echo esc_attr( 'دانلود ' . $tara_name . ' با کیفیت ۳۲۰' ); ?>">
										<span class="ty-album__dl-icon" aria-hidden="true"></span>
										<span>۳۲۰</span>
									</a>
								<?php else : ?>
									<span class="ty-album__na" aria-hidden="true">—</span>
								<?php endif; ?>
							</td>
						</tr>
					<?php endforeach; ?>
				</tbody>
			</table>
		</section>
		<?php

		return trim( (string) ob_get_clean() );
	}
}

if ( ! function_exists( 'tara_fa_number' ) ) {
	/**
	 * عدد فارسی. اگر هسته قالب تابع خودش را دارد، همان استفاده می‌شود.
	 *
	 * @param int|float $number عدد.
	 * @return string
	 */
	function tara_fa_number( $number ) {
		if ( function_exists( 'tara_number_fa' ) ) {
			return tara_number_fa( $number );
		}

		return strtr( (string) $number, array( '0' => '۰', '1' => '۱', '2' => '۲', '3' => '۳', '4' => '۴', '5' => '۵', '6' => '۶', '7' => '۷', '8' => '۸', '9' => '۹' ) );
	}
}

if ( ! function_exists( 'tara_runtime_footer' ) ) {
	/**
	 * تضمین وجود نوار چسبان و پاپ‌آپ فهرست در صفحه.
	 *
	 * چرا لازم است؟ در صفحه اصلی، صف‌ها از فهرست بخش‌ها می‌آیند
	 * (`data-tara-queue`). اگر کارت پلیر خاموش باشد یا آهنگی برای آن پیدا
	 * نشود، هیچ‌جا `tara_player()` صدا زده نمی‌شود؛ در نتیجه پاپ‌آپ و نوار
	 * چسبان هم ساخته نمی‌شدند و دکمه «فهرست پخش» روی کارت‌ها بی‌اثر بود.
	 *
	 * این تابع در `wp_footer` و فقط وقتی صفی در صفحه هست، آن دو را (مخفی)
	 * چاپ می‌کند. هیچ خروجی اضافه‌ای روی صفحه‌های بی‌صف ندارد.
	 */
	function tara_runtime_footer() {
		if ( empty( $GLOBALS['tara_has_queue'] ) ) {
			return;
		}

		$dock  = empty( $GLOBALS['tara_dock_printed'] );
		$modal = empty( $GLOBALS['tara_modal_printed'] );

		if ( ! $dock && ! $modal ) {
			return;
		}

		$placeholder = array(
			'id'     => 0,
			'title'  => '',
			'artist' => '',
			'src'    => '',
			'cover'  => '',
			'link'   => '',
		);

		if ( $dock && function_exists( 'tara_dock_markup' ) ) {
			echo tara_dock_markup( $placeholder ); // phpcs:ignore WordPress.Security.EscapeOutput -- escape شده در تابع
			$GLOBALS['tara_dock_printed'] = true;
		}
		if ( $modal && function_exists( 'tara_playlist_modal' ) ) {
			echo tara_playlist_modal(); // phpcs:ignore WordPress.Security.EscapeOutput -- escape شده در تابع
			$GLOBALS['tara_modal_printed'] = true;
		}
	}
	add_action( 'wp_footer', 'tara_runtime_footer', 30 );
}

if ( ! function_exists( 'tara_runtime_inline_js' ) ) {
	/**
	 * اسکریپت کوچک درون‌خطی (v3.7.5)
	 * =====================================================================
	 * چرا درون‌خطی؟ چون در سایت کاربر، دکمه «بالا» و کلید شب/روز اصلا کار
	 * نمی‌کردند؛ این دو تا فقط به JS وابسته بودند. فایل بیرونی می‌تواند
	 * ۴۰۴ شود، توسط افزونه کش ترکیب یا حذف شود، یا پیش از jQuery شکسته
	 * باشد. اسکریپت درون‌خطی هیچ‌کدام از این ریسک‌ها را ندارد.
	 *
	 * همچنین اگر `js/tara-player.js` به هر دلیلی اجرا نشده باشد (نشانه:
	 * نبودن data-tara-ready روی <html>)، همین اسکریپت دوباره آن را با
	 * نسخه تازه بارگذاری می‌کند تا پخش و پاپ‌آپ فهرست کار کند.
	 */
	function tara_runtime_inline_js() {
		$player = esc_url( TARANEHYAR_URI . '/js/tara-player.js' );
		$ver    = defined( 'TARANEHYAR_VERSION' ) ? TARANEHYAR_VERSION : '0';
		?>
		<script id="tara-runtime-inline">
		(function () {
			var doc = document, root = doc.documentElement;
			root.setAttribute('data-tara-chrome', '1');
			var KEY = 'tara-night';

			function store(v) { try { window.localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) {} }
			function paint(on) {
				doc.body.classList.toggle('night', on);
				var keys = doc.querySelectorAll('.dark_light_mode');
				for (var i = 0; i < keys.length; i++) {
					keys[i].classList.toggle('dark_active', on);
					/* v3.8.0 — وضعیت کلید برای صفحه‌خوان */
					keys[i].setAttribute('aria-checked', on ? 'true' : 'false');
				}
				var knobs = doc.querySelectorAll('.toggle_modes');
				for (var j = 0; j < knobs.length; j++) { knobs[j].classList.toggle('active', on); }
				root.setAttribute('data-tara-night', on ? '1' : '0');
			}

			try {
				var saved = window.localStorage.getItem(KEY);
				if (saved === '1' || saved === '0') { paint(saved === '1'); }
			} catch (e) {}

			/* کلید شب/روز: کل محدوده کلید کلیک‌پذیر است، نه فقط نقطه وسط */
			doc.addEventListener('click', function (ev) {
				var el = ev.target;
				while (el && el !== doc.body) {
					if (el.classList && (el.classList.contains('dark_light_mode') || el.classList.contains('toggle_modes'))) {
						ev.preventDefault();
						ev.stopPropagation();
						var next = !doc.body.classList.contains('night');
						paint(next);
						store(next);
						return;
					}
					el = el.parentNode;
				}
			}, true);

			/* v3.8.0 — دکمه «بالا» با صفحه‌کلید */
			doc.addEventListener('keydown', function (ev) {
				var el = ev.target;
				if (!el || !el.classList || !el.classList.contains('top_page')) { return; }
				if (ev.key !== 'Enter' && ev.key !== ' ' && ev.key !== 'Spacebar') { return; }
				ev.preventDefault();
				try { window.scrollTo({ top: 0, behavior: 'smooth' }); }
				catch (e) { window.scrollTo(0, 0); }
			});

			/* v3.8.0 — کلید شب/روز با صفحه‌کلید: Enter و Space */
			doc.addEventListener('keydown', function (ev) {
				var el = ev.target;
				if (!el || !el.classList || !el.classList.contains('dark_light_mode')) { return; }
				if (ev.key !== 'Enter' && ev.key !== ' ' && ev.key !== 'Spacebar') { return; }
				ev.preventDefault();
				var next = !doc.body.classList.contains('night');
				paint(next);
				store(next);
			});

			/* v3.8.0 — کشوی منوی موبایل: aria-expanded روی دکمه، aria-hidden روی
			   کشو، بستن با Escape و برگشت فوکوس به دکمه. باز/بستن بصری همان
			   انیمیشن jQuery قبلی است؛ این‌جا فقط وضعیت معنایی هم‌گام می‌شود. */
			(function () {
				var nav = doc.querySelector('#mobiles_header .navicon');
				var drawer = doc.querySelector('#ab-mobile-drawer');
				if (!nav || !drawer) { return; }

				function setOpen(open) {
					nav.setAttribute('aria-expanded', open ? 'true' : 'false');
					nav.setAttribute('aria-label', open ? 'بستن منو' : 'منوی سایت');
					var panel = drawer.querySelector('.mobiles_menu');
					if (panel) { panel.setAttribute('aria-hidden', open ? 'false' : 'true'); }
				}

				nav.addEventListener('click', function () {
					setOpen(nav.getAttribute('aria-expanded') !== 'true');
				});

				/* بستن کشو با Escape: همان مسیر بستن لمس (پرده) را صدا می‌زنیم
				   تا انیمیشن و رفتار قبلی دست‌نخورده بماند. */
				doc.addEventListener('keydown', function (ev) {
					if (ev.key !== 'Escape' && ev.key !== 'Esc') { return; }
					if (nav.getAttribute('aria-expanded') !== 'true') { return; }
					var veil = drawer.querySelector('.bodydeactive');
					if (veil) { veil.click(); }
					setOpen(false);
					try { nav.focus(); } catch (e) {}
				});
			})();

			/* دکمه «بالا» */
			var topBtn = doc.querySelector('.top_page');
			function onScroll() {
				if (!topBtn) { return; }
				var y = window.pageYOffset || doc.documentElement.scrollTop || 0;
				topBtn.classList.toggle('is-shown', y > 420);
			}
			window.addEventListener('scroll', onScroll, { passive: true });
			doc.addEventListener('DOMContentLoaded', onScroll);
			onScroll();

			doc.addEventListener('click', function (ev) {
				var el = ev.target;
				while (el && el !== doc.body) {
					if (el.classList && el.classList.contains('top_page')) {
						ev.preventDefault();
						ev.stopPropagation();
						try { window.scrollTo({ top: 0, behavior: 'smooth' }); }
						catch (e) { window.scrollTo(0, 0); }
						return;
					}
					el = el.parentNode;
				}
			}, true);

			/* خودترمیمی پلیر: اگر فایلش اجرا نشده باشد، دوباره بارگذاری می‌شود */
			window.addEventListener('load', function () {
				if (root.getAttribute('data-tara-ready')) { return; }
				if (!doc.querySelector('[data-tara-player], [data-tara-queue], [data-tara-track]')) { return; }
				var s = doc.createElement('script');
				s.src = '<?php echo $player; ?>?v=<?php echo esc_js( $ver ); ?>-' + Date.now();
				s.async = false;
				doc.body.appendChild(s);
			});
		})();
		</script>
		<?php
	}
	add_action( 'wp_footer', 'tara_runtime_inline_js', 99 );
}
