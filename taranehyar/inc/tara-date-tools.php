<?php
/**
 * inc/tara-date-tools.php — ابزارِ «هم‌سان‌سازی تاریخِ انتشار»
 * ============================================================================
 * چه مشکلی را حل می‌کند؟
 *
 *   «جدیدترین آهنگ‌ها» همان حلقهٔ اصلیِ وردپرس است و فقط `post_date` را
 *   می‌بیند. آهنگِ سالِ ۱۳۹۹ که امروز ثبت شود، با تاریخِ امروز بالا
 *   می‌آید — هرچند روی کارت «انتشار در ۱۳۹۹» نوشته شود. از ۴.۱.۳ هنگامِ
 *   ذخیره این دو هم‌سان می‌شوند؛ ولی آهنگ‌های **قبلی** همچنان ناهم‌سان‌اند.
 *
 * قاعده‌ها (به‌ترتیب اهمیت)
 *
 *   ۱) **پیش‌فرض هیچ چیزی نوشته نمی‌شود.** صفحه اول فقط پیش‌نمایش است.
 *      نوشتن فقط با تیکِ صریح + nonce + مجوز.
 *   ۲) **قابلِ بازگشت.** پیش از هر تغییر، مقدارِ قبلیِ `post_date` در متای
 *      `_tara_date_sync_backup` ذخیره می‌شود. دکمهٔ «بازگردانی» آن را
 *      برمی‌گرداند.
 *   ۳) **فقط نوشته‌های منتشرشده.** پیش‌نویس/زباله‌دان/بازبینی دست‌نخورده.
 *   ۴) **فقط جایی که فرق دارد.** اگر `post_date` با تاریخِ واقعی یکی است،
 *      ردیفی ساخته نمی‌شود.
 *   ۵) **ساعت حفظ می‌شود.** `post_date` همیشه `Y-m-d H:i:s` است؛ تاریخ
 *      عوض می‌شود، ساعت نه — تا ترتیبِ آهنگ‌های یک‌روز پایدار بماند.
 *
 * @package Taranehyar
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! function_exists( 'tara_date_sync_scan' ) ) {
	/**
	 * آهنگ‌هایی که `post_date`شان با تاریخِ انتشارِ واقعی فرق دارد.
	 *
	 * @param int $limit حداکثر تعداد.
	 * @return array[] هر ردیف: id، title، from، to، from_human، to_human، time.
	 */
	function tara_date_sync_scan( $limit = 200 ) {
		$limit = max( 1, min( 1000, (int) $limit ) );
		if ( ! function_exists( 'get_posts' ) ) {
			return array();
		}

		$rows = array();
		$ids  = get_posts(
			array(
				'post_type'              => 'post',
				'post_status'            => array( 'publish', 'future' ),
				'posts_per_page'         => $limit,
				'fields'                 => 'ids',
				'no_found_rows'          => true,
				'ignore_sticky_posts'    => true,
				'update_post_term_cache' => false,
				'suppress_filters'       => false,
			)
		);

		foreach ( (array) $ids as $id ) {
			$id   = (int) $id;
			$date = function_exists( 'tara_release_meta_date' ) ? (string) tara_release_meta_date( $id ) : '';
			if ( '' === $date ) {
				continue;
			}
			$post = get_post( $id );
			if ( ! $post ) {
				continue;
			}
			$time = '12:00:00';
			if ( preg_match( '/(\d{2}:\d{2}:\d{2})/', (string) $post->post_date, $t ) ) {
				$time = $t[1];
			}
			$want = $date . ' ' . $time;
			if ( (string) $post->post_date === $want ) {
				continue;
			}

			$rows[] = array(
				'id'         => $id,
				'title'      => (string) get_the_title( $id ),
				'from'       => substr( (string) $post->post_date, 0, 10 ),
				'to'         => $date,
				'time'       => $time,
				'from_human' => function_exists( 'tara_p1_date_human' ) ? tara_p1_date_human( substr( (string) $post->post_date, 0, 10 ) ) : substr( (string) $post->post_date, 0, 10 ),
				'to_human'   => function_exists( 'tara_p1_date_human' ) ? tara_p1_date_human( $date ) : $date,
			);
		}

		return $rows;
	}
}

if ( ! function_exists( 'tara_date_sync_apply' ) ) {
	/**
	 * هم‌سان‌سازیِ دسته‌ای، با پشتیبانِ قابلِ بازگشت.
	 *
	 * @param int[] $ids شناسه‌های تاییدشده. اگر خالی باشد، همهٔ ناهم‌سان‌ها.
	 * @return array{changed:int,failed:int,skipped:int}
	 */
	function tara_date_sync_apply( $ids = array() ) {
		$out = array( 'changed' => 0, 'failed' => 0, 'skipped' => 0 );
		if ( ! function_exists( 'wp_update_post' ) ) {
			return $out;
		}

		$rows = tara_date_sync_scan( 1000 );
		$byId = array();
		foreach ( $rows as $row ) {
			$byId[ (int) $row['id'] ] = $row;
		}

		$wanted = array_map( 'intval', (array) $ids );
		if ( empty( $wanted ) ) {
			$wanted = array_keys( $byId );
		}

		foreach ( $wanted as $id ) {
			if ( ! isset( $byId[ $id ] ) ) {
				$out['skipped']++;
				continue;
			}
			$row = $byId[ $id ];
			$post = get_post( $id );
			if ( ! $post ) {
				$out['failed']++;
				continue;
			}

			/* پشتیبان فقط یک‌بار نوشته می‌شود؛ هم‌سان‌سازیِ دوباره آن را
			   با مقدارِ هم‌سان‌شده بازنویسی نمی‌کند وگرنه بازگشت بی‌معنی می‌شد. */
			if ( '' === (string) get_post_meta( $id, '_tara_date_sync_backup', true ) ) {
				update_post_meta( $id, '_tara_date_sync_backup', (string) $post->post_date );
			}

			$GLOBALS['tara_p1_syncing'] = true;
			$res = wp_update_post(
				array(
					'ID'            => $id,
					'post_date'     => $row['to'] . ' ' . $row['time'],
					'post_date_gmt' => get_gmt_from_date( $row['to'] . ' ' . $row['time'] ),
					'edit_date'     => true,
				),
				true
			);
			$GLOBALS['tara_p1_syncing'] = false;

			if ( is_wp_error( $res ) || ! $res ) {
				$out['failed']++;
			} else {
				$out['changed']++;
			}
		}

		return $out;
	}
}

if ( ! function_exists( 'tara_date_sync_restore' ) ) {
	/**
	 * بازگرداندنِ `post_date` از پشتیبان.
	 *
	 * @param int[] $ids اگر خالی باشد، همهٔ دارای پشتیبان.
	 * @return int تعدادِ بازگردانده‌شده.
	 */
	function tara_date_sync_restore( $ids = array() ) {
		$done = 0;
		$wanted = array_map( 'intval', (array) $ids );
		if ( empty( $wanted ) ) {
			$wanted = get_posts(
				array(
					'post_type'      => 'post',
					'post_status'    => 'any',
					'posts_per_page' => 1000,
					'fields'         => 'ids',
					'meta_key'       => '_tara_date_sync_backup', // phpcs:ignore WordPress.DB.SlowDBQuery
					'no_found_rows'  => true,
				)
			);
		}
		foreach ( (array) $wanted as $id ) {
			$id   = (int) $id;
			$back = (string) get_post_meta( $id, '_tara_date_sync_backup', true );
			if ( ! preg_match( '/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/', $back ) ) {
				continue;
			}
			$GLOBALS['tara_p1_syncing'] = true;
			$res = wp_update_post(
				array(
					'ID'            => $id,
					'post_date'     => $back,
					'post_date_gmt' => get_gmt_from_date( $back ),
					'edit_date'     => true,
				),
				true
			);
			$GLOBALS['tara_p1_syncing'] = false;
			if ( ! is_wp_error( $res ) && $res ) {
				delete_post_meta( $id, '_tara_date_sync_backup' );
				$done++;
			}
		}
		return $done;
	}
}

/* ─────────────── مدیریت ─────────────── */

if ( ! function_exists( 'tara_date_sync_handle' ) ) {
	/** پردازشِ فرمِ ابزار — با nonce، مجوز و تیکِ تایید. */
	function tara_date_sync_handle() {
		if ( empty( $_POST['tara_date_sync_do'] ) ) {
			return;
		}
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		check_admin_referer( 'tara_date_sync' );

		$action = sanitize_key( wp_unslash( (string) $_POST['tara_date_sync_do'] ) );

		if ( 'apply' === $action ) {
			/* تیکِ تایید اجباری است — بدونِ آن هیچ نوشتنی رخ نمی‌دهد. */
			if ( empty( $_POST['tara_date_sync_confirm'] ) ) {
				wp_safe_redirect( admin_url( 'admin.php?page=taranehyar-tools&tara_sync=needconfirm' ) );
				exit;
			}
			$ids = array();
			if ( isset( $_POST['tara_sync_ids'] ) && is_array( $_POST['tara_sync_ids'] ) ) {
				$ids = array_map( 'intval', wp_unslash( $_POST['tara_sync_ids'] ) );
			}
			$r = tara_date_sync_apply( $ids );
			wp_safe_redirect( admin_url( 'admin.php?page=taranehyar-tools&tara_sync=done&c=' . (int) $r['changed'] . '&f=' . (int) $r['failed'] ) );
			exit;
		}

		if ( 'restore' === $action ) {
			$n = tara_date_sync_restore();
			wp_safe_redirect( admin_url( 'admin.php?page=taranehyar-tools&tara_sync=restored&r=' . (int) $n ) );
			exit;
		}
	}
	add_action( 'admin_init', 'tara_date_sync_handle' );
}

/* ─────────────── نما ─────────────── */

if ( ! function_exists( 'tara_date_sync_render' ) ) {
	/** کارتِ ابزار در صفحهٔ «ابزارها». */
	function tara_date_sync_render() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}

		$rows    = tara_date_sync_scan( 200 );
		$pending = count( $rows );
		$status  = isset( $_GET['tara_sync'] ) ? sanitize_key( wp_unslash( (string) $_GET['tara_sync'] ) ) : '';

		$backed = function_exists( 'get_posts' ) ? get_posts(
			array(
				'post_type'      => 'post',
				'post_status'    => 'any',
				'posts_per_page' => 1,
				'fields'         => 'ids',
				'meta_key'       => '_tara_date_sync_backup', // phpcs:ignore WordPress.DB.SlowDBQuery
				'no_found_rows'  => true,
			)
		) : array();
		?>
		<section class="ty-card ty-card--wide" id="tara-date-sync">
			<h3>هم‌سان‌سازیِ تاریخِ انتشار</h3>
			<p class="ty-note">
				«جدیدترین آهنگ‌ها» بر اساسِ <strong>تاریخِ انتشارِ وردپرس</strong> مرتب می‌شود.
				اگر آهنگِ قدیمی را امروز ثبت کرده باشید، بالا می‌آید. این ابزار تاریخِ وردپرس را
				با «تاریخ انتشار»ِ خودِ آهنگ هم‌سان می‌کند.
			</p>

			<?php if ( 'done' === $status ) : ?>
				<div class="notice notice-success is-dismissible"><p>
					<?php
					echo esc_html(
						sprintf(
							'%s آهنگ هم‌سان شد؛ %s ناموفق. برای بازگشت، دکمهٔ «بازگردانی» را بزنید.',
							number_format_i18n( isset( $_GET['c'] ) ? (int) $_GET['c'] : 0 ),
							number_format_i18n( isset( $_GET['f'] ) ? (int) $_GET['f'] : 0 )
						)
					);
					?>
				</p></div>
			<?php elseif ( 'restored' === $status ) : ?>
				<div class="notice notice-success is-dismissible"><p>
					<?php echo esc_html( sprintf( '%s آهنگ به تاریخِ قبلی برگشت.', number_format_i18n( isset( $_GET['r'] ) ? (int) $_GET['r'] : 0 ) ) ); ?>
				</p></div>
			<?php elseif ( 'needconfirm' === $status ) : ?>
				<div class="notice notice-error"><p>تیکِ تایید را بزنید؛ بدونِ آن هیچ تغییری اعمال نمی‌شود.</p></div>
			<?php endif; ?>

			<?php if ( 0 === $pending ) : ?>
				<p class="ty-note"><strong>همه‌چیز هم‌سان است.</strong> هیچ آهنگی با تاریخِ متفاوت پیدا نشد.</p>
			<?php else : ?>
				<p class="ty-note">
					<strong><?php echo esc_html( number_format_i18n( $pending ) ); ?></strong>
					آهنگ تاریخِ متفاوت دارد (حداکثر ۲۰۰ مورد در هر اجرا نمایش داده می‌شود):
				</p>
				<div class="ty-scroll">
					<table class="widefat striped">
						<thead>
							<tr>
								<th>آهنگ</th>
								<th>تاریخِ وردپرس</th>
								<th>تاریخِ انتشارِ آهنگ</th>
								<th>تغییر</th>
							</tr>
						</thead>
						<tbody>
							<?php foreach ( $rows as $row ) : ?>
								<tr>
									<td><?php echo esc_html( $row['title'] ); ?></td>
									<td><?php echo esc_html( $row['from_human'] . ' (' . $row['from'] . ')' ); ?></td>
									<td><?php echo esc_html( $row['to_human'] . ' (' . $row['to'] . ')' ); ?></td>
									<td>
										<?php
										/* جهتِ تغییر برای چشم: قدیمی‌تر (پایین می‌رود) یا جدیدتر. */
										echo $row['to'] < $row['from']
											? '<span style="color:#b32d2e">↓ قدیمی‌تر</span>'
											: '<span style="color:#007017">↑ جدیدتر</span>';
										?>
									</td>
								</tr>
							<?php endforeach; ?>
						</tbody>
					</table>
				</div>

				<form method="post" style="margin-top:14px">
					<?php wp_nonce_field( 'tara_date_sync' ); ?>
					<input type="hidden" name="tara_date_sync_do" value="apply">
					<?php foreach ( $rows as $row ) : ?>
						<input type="hidden" name="tara_sync_ids[]" value="<?php echo esc_attr( (string) $row['id'] ); ?>">
					<?php endforeach; ?>
					<p>
						<label>
							<input type="checkbox" name="tara_date_sync_confirm" value="1" required>
							می‌دانم که تاریخِ انتشارِ وردپرسِ این آهنگ‌ها عوض می‌شود.
						</label>
					</p>
					<p>
						<button type="submit" class="ty-btn">هم‌سان کن</button>
					</p>
					<p class="ty-note">پیش از تغییر، تاریخِ فعلی ذخیره می‌شود و با «بازگردانی» برمی‌گردد.</p>
				</form>
			<?php endif; ?>

			<form method="post" style="margin-top:18px;border-top:1px solid #dcdcde;padding-top:14px">
				<?php wp_nonce_field( 'tara_date_sync' ); ?>
				<input type="hidden" name="tara_date_sync_do" value="restore">
				<button type="submit" class="button" <?php echo empty( $backed ) ? 'disabled' : ''; ?>>بازگردانی تاریخ‌های قبلی</button>
				<span class="ty-note" style="margin-inline-start:8px">فقط آهنگ‌هایی که با این ابزار تغییر کرده‌اند.</span>
			</form>
		</section>
		<?php
	}
}

/* ─────────────── ترتیب: تاریخِ واقعی هم دیده شود ─────────────── */

if ( ! function_exists( 'tara_date_sync_order' ) ) {
	/**
	 * «جدیدترین آهنگ‌ها» را بر اساسِ تاریخِ **واقعیِ** انتشار مرتب می‌کند.
	 *
	 * چرا هم‌سان‌سازی (که `post_date` را می‌نویسد) کافی نیست:
	 * هم‌سان‌سازی آینده را درست می‌کند و ابزارِ دسته‌ای گذشته را — ولی
	 * هر دو **نوشتن** لازم دارند. اگر مدیر نخواهد تاریخِ وردپرس عوض
	 * شود (تنظیمِ `release_sync_date` خاموش)، ترتیب باید از راهِ خواندن
	 * درست شود.
	 *
	 * سه نگهبان، چون این هوک روی **همهٔ** کوئری‌ها اجرا می‌شود:
	 *
	 *   ۱) فقط کوئریِ اصلیِ خانه/آرشیو (`is_main_query`, `! is_admin`,
	 *      `! is_feed`, `! REST`).
	 *   ۲) فقط وقتی تنظیم روشن است.
	 *   ۳) JOIN و ORDER BY فقط اگر **حداقل یک** نوشته متای تاریخ داشته
	 *      باشد وگرنه کوئریِ اضافیِ بی‌دلیل به هر صفحه‌ی خانه اضافه
	 *      می‌شود.
	 *
	 * @param WP_Query $q کوئری.
	 * @return void
	 */
	function tara_date_sync_order( $q ) {
		if ( ! $q instanceof WP_Query || ! $q->is_main_query() ) {
			return;
		}
		if ( is_admin() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) || $q->is_feed() ) {
			return;
		}
		/* فقط جایی که «تازه‌ترین‌ها» معنا دارد. */
		if ( ! $q->is_home() && ! $q->is_archive() ) {
			return;
		}
		if ( 'date' !== (string) $q->get( 'orderby' ) && '' !== (string) $q->get( 'orderby' ) ) {
			return;
		}
		if ( ! tara_date_sync_enabled_order() ) {
			return;
		}
		$q->set( 'tara_date_order', 1 );
	}
	add_action( 'pre_get_posts', 'tara_date_sync_order' );
}

if ( ! function_exists( 'tara_date_sync_enabled_order' ) ) {
	/**
	 * آیا مرتب‌سازی بر اساسِ تاریخِ واقعی روشن است؟ (پیش‌فرض: روشن)
	 *
	 * جدا از `release_sync_date` است: آن یکی **نوشتن** را کنترل می‌کند،
	 * این یکی **خواندن**. کسی که نمی‌خواهد `post_date` عوض شود، باز هم
	 * می‌تواند ترتیبِ درست بخواهد.
	 *
	 * @return bool
	 */
	function tara_date_sync_enabled_order() {
		$on = true;
		if ( function_exists( 'ot_get_option' ) ) {
			$on = ( 'off' !== (string) ot_get_option( 'release_order_by_date', 'on' ) );
		}
		return (bool) apply_filters( 'tara_date_order_enabled', $on );
	}
}

if ( ! function_exists( 'tara_date_sync_clauses' ) ) {
	/**
	 * `posts_clauses`: LEFT JOIN روی متای تاریخ و ORDER BY روی آن.
	 *
	 * چرا LEFT JOIN و نه INNER: با INNER، نوشته‌های **بدونِ** متای
	 * تاریخ از فهرست حذف می‌شوند — یعنی آهنگ‌هایی که تاریخِ واقعی
	 * ندارند ناپدید می‌شوند. `COALESCE(post_date, meta)` ترتیبِ درست
	 * می‌دهد و هیچ نوشته‌ای را حذف نمی‌کند.
	 *
	 * @param string[] $clauses بندها.
	 * @param WP_Query $q       کوئری.
	 * @return string[]
	 */
	function tara_date_sync_clauses( $clauses, $q ) {
		if ( ! $q instanceof WP_Query || ! $q->get( 'tara_date_order' ) ) {
			return $clauses;
		}
		global $wpdb;

		$key   = function_exists( 'tara_p1_date_meta_key' ) ? tara_p1_date_meta_key() : '_tara_release_date';
		$alias = 'tara_rd';

		/* اگر متا اصلاً وجود ندارد، کوئری را دست نمی‌زنیم. */
		$has = $wpdb->get_var(
			$wpdb->prepare(
				"SELECT 1 FROM {$wpdb->postmeta} WHERE meta_key = %s LIMIT 1",
				$key
			)
		);
		if ( ! $has ) {
			return $clauses;
		}

		$clauses['join'] .= $wpdb->prepare(
			" LEFT JOIN {$wpdb->postmeta} AS {$alias} ON ( {$wpdb->posts}.ID = {$alias}.post_id AND {$alias}.meta_key = %s ) ",
			$key
		);

		/* تاریخِ متا مقدم است؛ اگر نبود، تاریخِ وردپرس. هر دو DESC. */
		$clauses['orderby'] = " COALESCE( {$alias}.meta_value, {$wpdb->posts}.post_date ) DESC, {$wpdb->posts}.ID DESC ";

		return $clauses;
	}
	add_filter( 'posts_clauses', 'tara_date_sync_clauses', 20, 2 );
}
