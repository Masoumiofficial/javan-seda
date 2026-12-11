<?php
/* v3.3.7 — آمار اثر روی کاور: «تعداد بازدید» (متای views) و «میانگین رای» (kksr_avg /
   kksr_ratings ÷ kksr_casts). چرا این‌جا؟ چون همین فایل کارت همه ریل‌هاست (خانه سایت،
   دسته‌ها، جست‌وجو، صفحه هنرمند) ⇒ با یک نقطه افزودن، همه یکسان می‌شوند.
   خاموشی کامل:  define( 'TARA_CARD_STATS', false );   یا   add_filter( 'tara_card_stats', '__return_false' );
   بدون JS، بدون کوئری اضافه (get_post_meta از کش متای همان درخواست می‌خواند). */
if ( ! function_exists( 'tara_card_stats' ) ) {
	function tara_card_stats( $ab_post_id = 0, $return = false ) {
		static $on = null;
		if ( null === $on ) {
			$on = ( ! defined( 'TARA_CARD_STATS' ) || TARA_CARD_STATS )
				&& ( ! function_exists( 'tara_ui_on' ) || tara_ui_on( 'ab_card_stats', true, 'TARA_CARD_STATS' ) ) /* v3.4.1 — تنظیمات قالب */
				&& apply_filters( 'tara_card_stats', true );
		}
		if ( ! $on ) {
			return '';
		}
		$id    = $ab_post_id ? (int) $ab_post_id : (int) get_the_ID();
		$views = (int) get_post_meta( $id, 'views', true );
		$casts = (int) get_post_meta( $id, 'kksr_casts', true );
		$avg   = (float) get_post_meta( $id, 'kksr_avg', true );
		if ( $avg <= 0 ) {
			$sum = (float) get_post_meta( $id, 'kksr_ratings', true );
			$avg = ( $casts > 0 && $sum > 0 ) ? $sum / $casts : 0.0;
		}
		$avg = max( 0.0, min( 5.0, (float) $avg ) );
		if ( $views < 1 && $avg < 0.05 ) {
			return ''; /* هیچ عددی ثبت نشده ⇒ کاره خالی نسازیم */
		}
		$out  = '<div class="ab-card-stats"><div class="ab-card-stats__in">';
		if ( $views > 0 ) {
			$out .= '<span class="ab-cs-num"><i class="icofont-eye-alt" aria-hidden="true"></i>' . esc_html( number_format_i18n( $views ) )
			      . '<span class="screen-reader-text">بازدید این اثر</span></span>';
		}
		if ( $avg > 0 ) {
			$pct = round( $avg / 5 * 100, 1 );
			$out .= '<span class="ab-cs-num ab-cs-num--rate"><span class="ab-cs-stars" aria-hidden="true"><span>' . str_repeat( '☆', 5 )
			      . '</span><b style="width:' . esc_attr( $pct ) . '%">' . str_repeat( '★', 5 ) . '</b></span><i>'
			      . esc_html( number_format_i18n( $avg, 1 ) )
			      . '<span class="screen-reader-text"> از ۵</span></i>';
			if ( $casts > 0 ) {
				$out .= '<em>' . esc_html( number_format_i18n( $casts ) ) . '<span class="screen-reader-text"> رای</span></em>';
			}
			$out .= '</span>';
		}
		$out .= '</div></div>';

		if ( $return ) {
			return $out;
		}
		echo $out; // phpcs:ignore WordPress.Security.EscapeOutput -- اجزای رشته در بالا escape شده‌اند
		return '';
	}
}

if ( ! function_exists( 'tara_post_card' ) ) {
	/**
	 * کارت آهنگ به‌صورت رشته (نسخه ۳.۱۶.۰).
	 *
	 * همان مارک‌آپ فایل است، ولی بدون وابستگی به حلقه اصلی؛ بخش‌های تازه
	 * صفحه اصلی باید کارت نوشته‌های دلخواه را چاپ کنند و `the_post()` دوباره
	 * صدا زدن، حلقه صفحه را می‌شکست.
	 *
	 * @param int $post_id شناسه نوشته (۰ = نوشته جاری).
	 * @return string
	 */
	function tara_post_card( $post_id = 0 ) {
		$post_id = $post_id ? (int) $post_id : (int) get_the_ID();
		if ( ! $post_id ) {
			return '';
		}

		$title = get_the_title( $post_id );
		if ( has_post_thumbnail( $post_id ) ) {
			$thumb = get_the_post_thumbnail(
				$post_id,
				array( 'thumb2', 'thumb2x' ),
				array( 'alt' => $title, 'title' => $title, 'loading' => 'lazy', 'decoding' => 'async' )
			);
		} else {
			$thumb = '<img src="' . esc_url( get_template_directory_uri() . '/images/nomusics.jpg' ) . '" width="190" height="190" alt="'
				. esc_attr( $title ) . '" loading="lazy" decoding="async">';
		}

		$badge = ( function_exists( 'tara_media_badge' ) ) ? tara_media_badge( $post_id, 'card' ) : '';
		$play  = ( ! empty( $GLOBALS['tara_card_play'] ) && function_exists( 'tara_card_play' ) ) ? tara_card_play( $post_id ) : '';
		$stats = ( function_exists( 'tara_card_stats' ) ) ? (string) tara_card_stats( $post_id, true ) : '';

		$artist = function_exists( 'tara_music_field' ) ? tara_music_field( 'artist', $post_id ) : (string) get_post_meta( $post_id, 'artist', true );
		$song   = function_exists( 'tara_music_field' ) ? tara_music_field( 'song', $post_id ) : (string) get_post_meta( $post_id, 'song', true );

		if ( '' !== $artist || '' !== $song ) {
			/* v4.3.1 — نشانِ تاییدِ خواننده کنارِ نامش. اگر نام به هیچ ترمِ
			   تاییدشده‌ای جور نشود، رشتهٔ خالی برمی‌گردد و هیچ بایتی اضافه
			   نمی‌شود. پیش از این نام فقط متن بود و جایی برای نشان نداشت. */
			$mark  = ( '' !== $artist && function_exists( 'tara_artist_marks_for_track' ) ) ? tara_artist_marks_for_track( $post_id, $artist, array( 'size' => 'sm' ) ) : '';
			$inner = esc_html( $artist ) . $mark . ( '' !== $song ? '<span>' . esc_html( $song ) . '</span>' : '' );
		} else {
			$inner = esc_html( $title );
		}

		/* تاریخ فقط وقتی چاپ می‌شود که داده واقعی باشد؛ برچسب هم صادق است */
		$date = function_exists( 'tara_track_date_html' )
			? tara_track_date_html( $post_id, array( 'class' => 'tara-date tara-date--card', 'label' => false ) )
			: '';

		return '<article class="songs_post"><header>'
			. '<figure><a href="' . esc_url( get_permalink( $post_id ) ) . '">' . $thumb . $badge . $play . $stats . '</figure>'
			. '<h2><a href="' . esc_url( get_permalink( $post_id ) ) . '">' . $inner . '</a></h2>'
			. $date
			. '</header></article>';
	}
}
?>
<article class="songs_post">
<header>
<figure><a href="<?php the_permalink(); ?>">
<?php /* v3.1.4 — یک سایز برای همه دستگاه‌ها (thumb2 = 190×190) + lazy/async؛ دیگر wp_is_mobile() تصمیم نمی‌گیرد
      (تصمیم UA‌محور با کش می‌جنگید و در موبایل تصویر ۱۵۰px در کادر ۱۹۰px تار می‌شد).
      rel="nofollow" هم از لینک داخلی برداشته شد؛ این ویژگی فقط برای لینک خروجی لازم است. */
$ab_img_attr = array( 'alt' => get_the_title(), 'title' => get_the_title(), 'loading' => 'lazy', 'decoding' => 'async' );
if ( has_post_thumbnail() ) { /* v3.3.8 — دو سایز به WP بدهید تا خودکار srcset/sizes بسازد (۱۹۰ و ۳۸۰ ⇒ شارپ روی DPR2) */ the_post_thumbnail( array( 'thumb2', 'thumb2x' ), $ab_img_attr ); } else { ?>
<img src="<?php echo esc_url( get_template_directory_uri() . '/images/nomusics.jpg' ); ?>" width="190" height="190" alt="<?php echo esc_attr( get_the_title() ); ?>" title="<?php echo esc_attr( get_the_title() ); ?>" loading="lazy" decoding="async"><?php } ?></a><?php
/* v3.7.9 — نشانه «موزیک ویدیو» روی کاور: تا از فهرست هم معلوم باشد این اثر
   ویدیو دارد و کاربر لازم نباشد اول وارد صفحه شود. خروجی برای آثار صوتی
   رشته خالی است، پس هیچ کلاس/فاصله اضافه‌ای ساخته نمی‌شود. */
if ( function_exists( 'tara_media_badge' ) ) { echo tara_media_badge( get_the_ID(), 'card' ); }
?><?php if ( ! empty( $GLOBALS['tara_card_play'] ) && function_exists( 'tara_card_play' ) ) { echo tara_card_play(); /* escape شده در تابع */ } ?><?php tara_card_stats(); ?></figure>
<?php
/* v3.8.1 — تیتر کارت دیگر چهار بار `tara_get_field()` خام صدا نمی‌زند:
   بدون ACF کل صفحه با خطای کشنده می‌افتاد و در هر کارت هم چهار فراخوانی
   جدا بود. `tara_music_field()` هم ACF و هم متای خام را می‌خواند و رشته
   امن برمی‌گرداند؛ اگر «آهنگ» خالی باشد، <span> خالی هم چاپ نمی‌شود. */
$ab_card_artist = function_exists( 'tara_music_field' ) ? tara_music_field( 'artist' ) : '';
$ab_card_song   = function_exists( 'tara_music_field' ) ? tara_music_field( 'song' ) : '';
?>
<h2><a href="<?php echo esc_url( get_permalink() ); ?>"><?php if ( '' !== $ab_card_artist || '' !== $ab_card_song ) { ?> <?php echo esc_html( $ab_card_artist ); ?><?php
/* v4.3.1 — نشانِ تایید فقط اگر نام واقعاً به یک ترمِ تاییدشده برسد. */
echo ( '' !== $ab_card_artist && function_exists( 'tara_artist_marks_for_track' ) ) ? tara_artist_marks_for_track( get_the_ID(), $ab_card_artist, array( 'size' => 'sm' ) ) : ''; // phpcs:ignore WordPress.Security.EscapeOutput -- escape در تابع
?><?php if ( '' !== $ab_card_song ) { ?><span><?php echo esc_html( $ab_card_song ); ?></span><?php } ?><?php } else { the_title( '' ); } ?></a></h2>
<?php
/* v3.16.0 — تاریخ روی کارت (درخواست APEX): فقط اگر داده واقعی باشد.
   برای آثار عادی همان تاریخ انتشار در سایت با آیکون و بدون برچسب چاپ
   می‌شود؛ اگر متای تاریخ انتشار (`_tara_release_date`) موجود باشد، همان
   تاریخ واقعی نمایش داده می‌شود. هیچ تاریخی ساخته نمی‌شود. */
if ( function_exists( 'tara_track_date_html' ) ) {
	echo tara_track_date_html( get_the_ID(), array( 'class' => 'tara-date tara-date--card', 'label' => false ) ); // phpcs:ignore WordPress.Security.EscapeOutput -- در تابع escape شده
}
?>
</header>
<?php
/* v3.7.8 — «mp3/mp4» روی کارت‌ها حذف شد (درخواست صریح) و خود <footer> هم
   برداشته شد: با خالی‌ماندنش فقط ۱۲px فاصله بی‌دلیل زیر هر کارت می‌ساخت.
   همان اطلاعات در تیتر صفحه آهنگ هست («آهنگ»/«آلبوم»/«موزیک‌ویدیو»).
   اگر روزی لازم شد: یک <footer> تازه با همان span برچسب و مقدار
   get_field_object( 'musics_type' ) برگردانید. */
?>
</article>
