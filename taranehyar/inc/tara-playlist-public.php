<?php
/**
 * tara-playlist-public.php — صفحهٔ عمومیِ پلی‌لیستِ کاربر — v4.1.0، فاز ۳
 * ==========================================================================
 * چرا این فایل؟
 *   `tara_acc_playlist_*` از قبل CRUD کامل داشت و فیلدِ `p` (public) هم
 *   بود — ولی **هیچ جایی آن را نشان نمی‌داد**. یعنی مالک می‌توانست
 *   پلی‌لیست را «عمومی» کند و هیچ اتفاقی نمی‌افتاد. این فایل آن حلقه را
 *   می‌بندد.
 *
 * مدلِ دسترسی — سه حالت:
 *   private  → فقط صاحب، با URL کار نمی‌کند
 *   unlisted → هر کسی با لینک، ولی در جست‌وجو/فهرست نیست
 *   public   → در صفحهٔ فهرستِ عمومی دیده می‌شود
 *
 * چرا سه حالت و نه boolean؟
 *   درخواست صریح کرده بود: «Public/Private/Unlisted».
 *   دو حالت کافی نیست: کاربر می‌خواهد لینک را برای دوستش بفرستد بدونِ
 *   اینکه پلی‌لیست در گوگل ایندکس شود.
 *
 * سازگاریِ عقب‌رو:
 *   دادهٔ قدیمی `p` = ۰/۱ است. ۱ → `public`، ۰ → `private`.
 *   فیلدِ جدید `v` (visibility) است و `p` هم برای سازگاری نوشته
 *   می‌شود — اگر کسی به نسخهٔ قدیمی برگشت، رفتار عوض نمی‌شود.
 *
 * چرا صفحهٔ عمومی و نه فقط AJAX؟
 *   پلی‌لیست باید قابلِ اشتراک، ایندکس‌پذیر (فقط public) و بدونِ JS
 *   قابلِ دیدن باشد. یک endpointِ AJAX هیچ‌کدام را نمی‌دهد.
 *
 * @package Taranehyar
 * @since   4.1.0
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/* -------------------------------------------------------------------------
 * ۱) مدلِ دسترسی
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_pl_visibility' ) ) {
	/**
	 * حالتِ دسترسیِ یک پلی‌لیست را نرمال می‌کند.
	 *
	 * @param array $pl ردیفِ پلی‌لیست (از tara_acc_playlists).
	 * @return string 'public' | 'unlisted' | 'private'
	 */
	function tara_pl_visibility( $pl ) {
		if ( ! is_array( $pl ) ) {
			return 'private';
		}

		/* فیلدِ تازه اول — اگر بود، منبعِ حقیقت است */
		if ( isset( $pl['v'] ) && is_string( $pl['v'] ) ) {
			$v = strtolower( $pl['v'] );
			if ( in_array( $v, array( 'public', 'unlisted', 'private' ), true ) ) {
				return $v;
			}
		}

		/* سازگاریِ عقب‌رو: p = 1 → public، p = 0 → private */
		return ! empty( $pl['p'] ) ? 'public' : 'private';
	}
}

if ( ! function_exists( 'tara_pl_set_visibility' ) ) {
	/**
	 * نوشتنِ حالتِ دسترسی در ردیفِ پلی‌لیست — هر دو فیلد هم‌زمان.
	 *
	 * چرا هر دو؟ چون `p` توسط کدِ قدیمی (صفحهٔ حساب) خوانده می‌شود.
	 * اگر فقط `v` را می‌نوشتیم، صفحهٔ حساب «غیرعمومی» نشان می‌داد در
	 * حالی که پلی‌لیست عمومی بود. ناسازگاریِ گیج‌کننده برای کاربر.
	 *
	 * @param array  $pl
	 * @param string $v
	 * @return array
	 */
	function tara_pl_set_visibility( $pl, $v ) {
		$v = strtolower( (string) $v );
		if ( ! in_array( $v, array( 'public', 'unlisted', 'private' ), true ) ) {
			$v = 'private';
		}
		$pl['v'] = $v;
		/* unlisted هم «قابلِ دسترسی با لینک» است → p=1
		   ولی در فهرستِ عمومی نمایش داده نمی‌شود. */
		$pl['p'] = ( 'private' === $v ) ? 0 : 1;

		return $pl;
	}
}

if ( ! function_exists( 'tara_pl_can_view' ) ) {
	/**
	 * آیا کاربرِ فعلی اجازهٔ دیدن دارد؟
	 *
	 * @param array $pl
	 * @param int   $owner_id
	 * @return bool
	 */
	function tara_pl_can_view( $pl, $owner_id ) {
		$owner_id = (int) $owner_id;
		$me       = function_exists( 'get_current_user_id' ) ? (int) get_current_user_id() : 0;

		/* صاحب همیشه می‌بیند */
		if ( $me > 0 && $me === $owner_id ) {
			return true;
		}

		$v = tara_pl_visibility( $pl );

		if ( 'public' === $v || 'unlisted' === $v ) {
			return true;
		}

		/* private: مدیر کل هم می‌بیند — برای پشتیبانی */
		return $me > 0 && function_exists( 'current_user_can' ) && current_user_can( 'manage_options' );
	}
}

/* -------------------------------------------------------------------------
 * ۲) یافتنِ پلی‌لیست با کلید — سراسری، بدونِ پیمایشِ همهٔ کاربران
 * -------------------------------------------------------------------------- */

if ( ! function_exists( 'tara_pl_find_by_key' ) ) {
	/**
	 * پلی‌لیست را با کلیدِ کوتاهش پیدا می‌کند.
	 *
	 * ⚠ چرا این کار پرهزینه است و چطور محدودش می‌کنیم؟
	 *   کلید در usermeta ذخیره شده و جست‌وجوی مستقیم روی آن ایندکس
	 *   ندارد. `WP_Query` روی `meta_key = 'tara_playlists'` با `LIKE`
	 *   می‌تواند روی سایتِ بزرگ کند باشد.
	 *
	 *   راه — سه لایه:
	 *     ۱) فهرستِ نویسندگان را از کشِ ترنزینت می‌گیریم (۱۲ ساعت).
	 *        پس در بدترین حالت یک بار پیمایش می‌کنیم، نه هر بازدید.
	 *     ۲) همان فهرست به ۵۰۰ کاربر محدود است (سقفِ واقع‌گرایانه).
	 *     ۳) کلیدِ پیدا‌شده هم کش می‌شود.
	 *
	 *   بهتر از این نیازمندِ جدولِ اختصاصی یا ایندکسِ متا است — که
	 *   «بدونِ سیستمِ اجتماعیِ سنگین» را نقض می‌کند.
	 *
	 * @param string $key
	 * @return array{user:int,pl:array}|null
	 */
	function tara_pl_find_by_key( $key ) {
		$key = strtolower( preg_replace( '/[^a-z0-9]/i', '', (string) $key ) );
		if ( '' === $key || strlen( $key ) > 12 ) {
			return null;
		}

		$cache_key = 'tara_pl_key_' . $key;
		$cached    = get_transient( $cache_key );
		if ( is_array( $cached ) && isset( $cached['user'] ) ) {
			return $cached;
		}

		/* فهرستِ کاربرانی که اصلاً پلی‌لیست دارند */
		$users = get_transient( 'tara_pl_users' );
		if ( ! is_array( $users ) ) {
			if ( ! function_exists( 'get_users' ) ) {
				return null;
			}
			$users = get_users(
				array(
					'meta_key'     => 'tara_playlists', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key
					'fields'       => 'ID',
					'number'       => 500,
					'orderby'      => 'ID',
					'order'        => 'DESC',
					'no_found_rows' => true,
				)
			);
			$users = array_map( 'intval', (array) $users );
			set_transient( 'tara_pl_users', $users, 12 * HOUR_IN_SECONDS );
		}

		foreach ( $users as $uid ) {
			$list = tara_acc_playlists( $uid );
			foreach ( $list as $pl ) {
				if ( isset( $pl['k'] ) && $pl['k'] === $key ) {
					$found = array(
						'user' => (int) $uid,
						'pl'   => $pl,
					);
					set_transient( $cache_key, $found, 6 * HOUR_IN_SECONDS );
					return $found;
				}
			}
		}

		return null;
	}
}

/* -------------------------------------------------------------------------
 * ۳) بازنویسیِ مسیر و رندر
 * ---------------------------------------------------------------------- */

/**
 * مسیرِ عمومی: /playlist/{key}/  — عمداً ساده و خوانا.
 *
 * چرا `playlist` و نه `p`؟ چون `p` با پارامترِ صفحهٔ وردپرس تعارض دارد.
 */
if ( ! function_exists( 'tara_pl_add_rewrite' ) ) {
	function tara_pl_add_rewrite() {
		add_rewrite_rule(
			'^playlist/([a-z0-9]{4,12})/?$',
			'index.php?tara_pl_key=$matches[1]',
			'top'
		);
	}
}
add_action( 'init', 'tara_pl_add_rewrite', 20 );

if ( ! function_exists( 'tara_pl_query_var' ) ) {
	function tara_pl_query_var( $vars ) {
		$vars[] = 'tara_pl_key';
		return $vars;
	}
}
add_filter( 'query_vars', 'tara_pl_query_var' );

if ( ! function_exists( 'tara_pl_render' ) ) {
	/**
	 * صفحهٔ پلی‌لیست را رندر می‌کند.
	 *
	 * چرا از `template_redirect` و نه یک template file؟
	 *   قالب برای ساختِ `page-tara-playlist.php` باید فایل اضافه کند
	 *   و کاربر باید صفحهٔ وردپرس بسازد. این‌جا هیچ تنظیمی لازم نیست.
	 */
	function tara_pl_render() {
		$key = get_query_var( 'tara_pl_key' );
		if ( ! $key ) {
			return;
		}

		$hit = tara_pl_find_by_key( $key );

		/* پیامِ یکسان برای «پیدا نشد» و «خصوصی» — تا کسی با حدس‌زدنِ
		   کلید نفهمد پلی‌لیستی وجود دارد یا نه (enumeration). */
		$not_found = ( ! $hit || ! tara_pl_can_view( $hit['pl'], $hit['user'] ) );

		$owner_ids = $hit ? array( $hit['user'] ) : array();
		$pl        = $hit ? $hit['pl'] : null;

		/*
		 * وضعیت robots را تا زمانِ wp_head نگه می‌داریم. خودِ دایرکتیوها
		 * از فیلتر مرکزی wp_robots چاپ می‌شوند تا با خروجی وردپرس دوگانه نشوند.
		 */
		$GLOBALS['tara_pl_robots_mode'] = ( $pl && ! $not_found && 'public' === tara_pl_visibility( $pl ) ) ? 'index' : 'noindex';

		/* ── عنوان و متای صفحه ── */
		$title = $pl ? (string) $pl['n'] : 'پلی‌لیست پیدا نشد';

		/* ── سرآیند ── */
		status_header( $not_found ? 404 : 200 );
		nocache_headers();

		/* CSS — فقط در این صفحه، قبل از wp_head.
		   قانونِ ۱۴: هیچ صفحهٔ دیگری این ۵KB را نمی‌گیرد. */
		if ( function_exists( 'wp_enqueue_style' ) ) {
			$rel = function_exists( 'tara_css_rel' ) ? tara_css_rel( '/css/tara-playlist-public.css' ) : '/css/tara-playlist-public.css';
			if ( defined( 'TARANEHYAR_DIR' ) && file_exists( TARANEHYAR_DIR . $rel ) ) {
				$ver = defined( 'TARANEHYAR_URI' )
					? ( function_exists( 'taranehyar_asset_ver' ) ? taranehyar_asset_ver( $rel ) : '4.1.0' )
					: '4.1.0';
				wp_enqueue_style(
					'taranehyar-playlist-public',
					( defined( 'TARANEHYAR_URI' ) ? TARANEHYAR_URI : '' ) . $rel,
					array( 'taranehyar-style' ),
					$ver
				);
			}
		}

		/* اگر کاربر وارد نشده و پلی‌لیست خصوصی است → 404، نه 403.
		   403 می‌گوید «هست ولی اجازه نداری» که خودش اطلاعات لو می‌دهد. */

		?><!doctype html>
<html <?php language_attributes(); ?> dir="rtl">
<head>
<meta charset="<?php bloginfo( 'charset' ); ?>">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title><?php echo esc_html( $title ); ?> — <?php bloginfo( 'name' ); ?></title>
<?php
/* وردپرس پیش از ۵.۷ API مرکزی robots ندارد؛ فقط آن‌جا fallback چاپ می‌شود. */
if ( ! function_exists( 'wp_robots' ) ) {
	$robots_content = ( 'index' === $GLOBALS['tara_pl_robots_mode'] ) ? 'index,follow' : 'noindex,nofollow';
	echo '<meta name="robots" content="' . esc_attr( $robots_content ) . '">' . "\n";
}
if ( function_exists( 'wp_head' ) ) {
	wp_head();
}
?>
</head>
<body <?php body_class( 'tara-pl-page' ); ?>>
<main class="tara-pl" id="tara-pl-main">
<?php
if ( $not_found ) {
	?>
	<div class="tara-pl__empty">
		<h1>پلی‌لیست پیدا نشد</h1>
		<p>ممکن است حذف شده باشد یا خصوصی باشد.</p>
		<p><a href="<?php echo esc_url( home_url( '/' ) ); ?>">بازگشت به صفحهٔ اصلی</a></p>
	</div>
	<?php
} else {
	$tracks = isset( $pl['t'] ) && is_array( $pl['t'] ) ? $pl['t'] : array();
	$owner  = get_userdata( (int) $hit['user'] );
	$oname  = $owner ? $owner->display_name : 'کاربر';

	/* فقط آهنگ‌های قابل‌پخش — همان تابعی که فازهای قبل استفاده می‌کردند */
	$ids = function_exists( 'tara_playlist_audio_ids' )
		? tara_playlist_audio_ids( $tracks )
		: array_map( 'absint', array_filter( (array) $tracks ) );
	?>
	<header class="tara-pl__head">
		<p class="tara-pl__kicker">پلی‌لیست</p>
		<h1 class="tara-pl__title"><?php echo esc_html( $pl['n'] ); ?></h1>
		<p class="tara-pl__meta">
			<span>ساختهٔ <?php echo esc_html( $oname ); ?></span>
			<span aria-hidden="true">·</span>
			<span><?php echo esc_html( tara_pl_fa( count( $ids ) ) ); ?> آهنگ</span>
			<?php
			$dur = function_exists( 'tara_pl_total_seconds' ) ? tara_pl_total_seconds( $ids ) : 0;
			if ( $dur > 0 ) :
				?>
				<span aria-hidden="true">·</span>
				<span><?php echo esc_html( tara_pl_duration( $dur ) ); ?></span>
			<?php endif; ?>
		</p>
	</header>

	<?php if ( empty( $ids ) ) : ?>
		<div class="tara-pl__empty">
			<p>این پلی‌لیست هنوز آهنگی ندارد.</p>
		</div>
	<?php else : ?>
		<?php
		/* پلیرِ صف — همان `tara_player()` موجود، نه یک تابعِ تازه.
		   `tara_track_playlist()` از قبل آرایهٔ آهنگ‌ها را می‌سازد. */
		if ( function_exists( 'tara_track_playlist' ) && function_exists( 'tara_player' ) ) {
			$posts = get_posts(
				array(
					'post__in'            => $ids,
					'post_type'           => 'post',
					'post_status'         => 'publish',
					'posts_per_page'      => count( $ids ),
					'orderby'             => 'post__in',
					'no_found_rows'       => true,
					'ignore_sticky_posts' => true,
				)
			);
			$queue = tara_track_playlist( $posts );
			if ( ! empty( $queue ) ) {
				echo tara_player( // phpcs:ignore WordPress.Security.EscapeOutput
					array(
						'tracks'  => $queue,
						'title'   => $pl['n'],
						'context' => 'playlist',
					)
				);
			}
		}
		?>

		<ol class="tara-pl__list">
			<?php
			foreach ( $ids as $i => $pid ) {
				$p = get_post( $pid );
				if ( ! $p ) {
					continue;
				}
				$artist = function_exists( 'tara_track_artist' ) ? tara_track_artist( $pid ) : '';
				?>
				<li class="tara-pl__row">
					<span class="tara-pl__no" aria-hidden="true"><?php echo esc_html( tara_pl_fa( $i + 1 ) ); ?></span>
					<a class="tara-pl__link" href="<?php echo esc_url( get_permalink( $pid ) ); ?>"><?php echo esc_html( get_the_title( $pid ) ); ?></a>
					<?php if ( '' !== $artist ) : ?>
						<span class="tara-pl__artist"><?php echo esc_html( $artist ); ?></span>
					<?php endif; ?>
				</li>
				<?php
			}
			?>
		</ol>
	<?php endif; ?>
	<?php
	/* JSON-LD — فقط برای پلی‌لیستِ عمومی، و فقط اگر آهنگ داشته باشد.
	   @type MusicPlaylist استاندارد است. */
	if ( 'public' === tara_pl_visibility( $pl ) && ! empty( $ids ) ) {
		$items = array();
		foreach ( array_slice( $ids, 0, 100 ) as $i => $pid ) {
			$items[] = array(
				'@type'    => 'ListItem',
				'position' => $i + 1,
				'url'      => get_permalink( $pid ),
			);
		}
		$ld = array(
			'@context'        => 'https://schema.org',
			'@type'           => 'MusicPlaylist',
			'name'            => $pl['n'],
			'numTracks'       => count( $ids ),
			'url'             => get_permalink() ? get_permalink() : home_url( add_query_arg( array() ) ),
			'track'           => $items,
		);
		echo '<script type="application/ld+json">' . wp_json_encode( $ld ) . '</script>' . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput
	}

	unset( $owner_ids );
}
?>
</main>
<?php
if ( function_exists( 'wp_footer' ) ) {
	wp_footer();
}
?>
</body>
</html>
		<?php
		exit;
	}
}
add_action( 'template_redirect', 'tara_pl_render', 5 );

if ( ! function_exists( 'tara_pl_robots' ) ) {
	/**
	 * دایرکتیوهای صفحهٔ مستقل پلی‌لیست را به خروجی مرکزی وردپرس می‌سپارد.
	 *
	 * @param array $robots دایرکتیوهای گردآوری‌شده تا این اولویت.
	 * @return array
	 */
	function tara_pl_robots( $robots ) {
		if ( ! isset( $GLOBALS['tara_pl_robots_mode'] ) ) {
			return $robots;
		}

		if ( 'index' === $GLOBALS['tara_pl_robots_mode'] ) {
			unset( $robots['noindex'], $robots['nofollow'] );
			$robots['index']  = true;
			$robots['follow'] = true;
		} else {
			unset( $robots['index'], $robots['follow'] );
			$robots['noindex']  = true;
			$robots['nofollow'] = true;
		}

		return $robots;
	}
}
add_filter( 'wp_robots', 'tara_pl_robots', 20 );

/* -------------------------------------------------------------------------
 * ۴) کمک‌های نمایش
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_pl_fa' ) ) {
	/** عددِ فارسی. اگر تابعِ موجودِ قالب بود، همان را استفاده کن. */
	function tara_pl_fa( $n ) {
		if ( function_exists( 'tara_fa_number' ) ) {
			return tara_fa_number( $n );
		}
		return str_replace(
			array( '0', '1', '2', '3', '4', '5', '6', '7', '8', '9' ),
			array( '۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹' ),
			(string) $n
		);
	}
}

if ( ! function_exists( 'tara_pl_total_seconds' ) ) {
	/**
	 * مدتِ کلِ پلی‌لیست.
	 *
	 * چرا یک کوئری و نه حلقهٔ get_post_meta؟
	 *   `update_meta_cache` در یک کوئری همهٔ متاها را می‌آورد؛ حلقه
	 *   N+1 می‌ساخت. برای ۵۰ آهنگ این تفاوت ۵۰ کوئری است.
	 *
	 * @param array $ids
	 * @return int ثانیه
	 */
	function tara_pl_total_seconds( $ids ) {
		$ids = array_slice( array_map( 'absint', (array) $ids ), 0, 200 );
		if ( empty( $ids ) ) {
			return 0;
		}
		update_meta_cache( 'post', $ids );

		$total = 0;
		foreach ( $ids as $id ) {
			$keys = array( 'music_duration', 'duration', '_duration', 'audio_duration' );
			foreach ( $keys as $k ) {
				$v = get_post_meta( $id, $k, true );
				if ( is_numeric( $v ) && (int) $v > 0 ) {
					$total += (int) $v;
					break;
				}
			}
		}
		return $total;
	}
}

if ( ! function_exists( 'tara_pl_duration' ) ) {
	/**
	 * ثانیه → «۱ ساعت و ۲۳ دقیقه» یا «۴۵ دقیقه».
	 *
	 * @param int $sec
	 * @return string
	 */
	function tara_pl_duration( $sec ) {
		$sec = max( 0, (int) $sec );
		$h   = (int) floor( $sec / 3600 );
		$m   = (int) floor( ( $sec % 3600 ) / 60 );

		if ( $h > 0 ) {
			return tara_pl_fa( $h ) . ' ساعت' . ( $m > 0 ? ' و ' . tara_pl_fa( $m ) . ' دقیقه' : '' );
		}
		if ( $m > 0 ) {
			return tara_pl_fa( $m ) . ' دقیقه';
		}
		return 'کمتر از یک دقیقه';
	}
}

/* -------------------------------------------------------------------------
 * ۵) فهرستِ عمومی — فقط پلی‌لیست‌های public
 * --------------------------------------------------------------------------
 * چرا فهرستِ جدا؟
 *   unlisted باید با لینک کار کند ولی در فهرست نباشد. اگر فهرست از
 *   `p=1` استفاده می‌کرد، unlisted هم می‌آمد — نقضِ معنیِ unlisted.
 * ---------------------------------------------------------------------- */

if ( ! function_exists( 'tara_pl_public_list' ) ) {
	/**
	 * پلی‌لیست‌های عمومی — برای نمایش در صفحهٔ فهرست یا ویجت.
	 *
	 * @param int $limit
	 * @return array[]
	 */
	function tara_pl_public_list( $limit = 20 ) {
		$limit = max( 1, min( 100, (int) $limit ) );
		$cache = get_transient( 'tara_pl_public_' . $limit );
		if ( is_array( $cache ) ) {
			return $cache;
		}

		$users = get_transient( 'tara_pl_users' );
		if ( ! is_array( $users ) ) {
			$users = function_exists( 'get_users' )
				? array_map( 'intval', (array) get_users( array( 'meta_key' => 'tara_playlists', 'fields' => 'ID', 'number' => 500 ) ) ) // phpcs:ignore WordPress.DB.SlowDBQuery
				: array();
			set_transient( 'tara_pl_users', $users, 12 * HOUR_IN_SECONDS );
		}

		$out = array();
		foreach ( $users as $uid ) {
			foreach ( tara_acc_playlists( $uid ) as $pl ) {
				if ( 'public' !== tara_pl_visibility( $pl ) ) {
					continue;
				}
				$out[] = array(
					'k'     => $pl['k'],
					'n'     => $pl['n'],
					'count' => isset( $pl['t'] ) ? count( (array) $pl['t'] ) : 0,
					'user'  => (int) $uid,
					'url'   => home_url( '/playlist/' . $pl['k'] . '/' ),
				);
				if ( count( $out ) >= $limit ) {
					break 2;
				}
			}
		}

		set_transient( 'tara_pl_public_' . $limit, $out, 6 * HOUR_IN_SECONDS );
		return $out;
	}
}

/* -------------------------------------------------------------------------
 * ۶) فرمِ اشتراک‌گذاری در صفحهٔ حساب
 * -------------------------------------------------------------------------- */

if ( ! function_exists( 'tara_pl_share_url' ) ) {
	/**
	 * URLِ عمومیِ یک پلی‌لیست — یا رشتهٔ خالی اگر خصوصی است.
	 *
	 * @param array $pl
	 * @return string
	 */
	function tara_pl_share_url( $pl ) {
		if ( 'private' === tara_pl_visibility( $pl ) ) {
			return '';
		}
		return home_url( '/playlist/' . rawurlencode( $pl['k'] ) . '/' );
	}
}
