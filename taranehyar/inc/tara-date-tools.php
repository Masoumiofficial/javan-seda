<?php
/**
 * inc/tara-date-tools.php — ابزارِ «هم‌سان‌سازی تاریخِ انتشار»
 * ============================================================================
 * مرتب‌سازی و فیلترِ خواندنیِ فهرست‌ها، تاریخِ معتبرِ انتشار را مستقیم
 * از متا می‌گیرند و برای متای خالی/نامعتبر به تاریخِ WordPress برمی‌گردند؛
 * این کار مستقل از هم‌سان‌سازیِ نوشتنیِ `post_date` است. ابزارِ این فایل
 * فقط برای مصرف‌کننده‌هایی است که خودشان فیلترِ ترتیب را نمی‌شناسند.
 *
 * قاعده‌های نوشتن (به‌ترتیب اهمیت)
 *
 *   ۱) **پیش‌فرض هیچ چیزی نوشته نمی‌شود.** نوشتن فقط با تیکِ صریح + nonce + مجوز.
 *   ۲) **قابلِ بازگشت.** پیش از هر تغییر، مقدارِ قبلیِ `post_date` در متای
 *      `_tara_date_sync_backup` ذخیره می‌شود. دکمهٔ «بازگردانی» آن را برمی‌گرداند.
 *   ۳) **فقط نوشته‌های منتشرشده.** پیش‌نویس/زباله‌دان/بازبینی دست‌نخورده.
 *   ۴) **فقط جایی که فرق دارد.** اگر `post_date` با تاریخِ واقعی یکی است، ردیفی ساخته نمی‌شود.
 *   ۵) **ساعت حفظ می‌شود.** تاریخ عوض می‌شود، ساعت نه — تا ترتیبِ هم‌زمان‌های روز پایدار بماند.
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
				مرتب‌سازیِ فهرست‌های آهنگ، تاریخِ معتبرِ انتشار را مستقیم می‌خواند و برای موردِ بی‌تاریخ،
				تاریخِ وردپرس را به‌کار می‌برد؛ این رفتار به این ابزار وابسته نیست. این گزینه فقط
				برای هم‌سان‌کردنِ خودِ <code>post_date</code> است تا مصرف‌کننده‌های دیگرِ وردپرس
				که متای تاریخ را نمی‌خوانند هم ترتیبِ مشابهی ببینند.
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

/* ─────────────── تاریخِ واقعی برای ترتیب و بازه‌های زمانی ─────────────── */

if ( ! function_exists( 'tara_release_date_order_args' ) ) {
	/**
	 * علامت‌گذاریِ یک WP_Query/get_posts برای ترتیب بر اساس تاریخ اثر.
	 * `get_posts()` فیلترها را پیش‌فرض خاموش می‌کند؛ این helper آن را
	 * روشن می‌کند تا ترتیب در همان SQL اعمال شود، نه با مرتب‌سازیِ پرهزینه
	 * روی آرایهٔ کامل در PHP.
	 *
	 * @param array  $args  آرگومان‌ها.
	 * @param string $order ASC یا DESC.
	 * @return array
	 */
	function tara_release_date_order_args( $args = array(), $order = 'DESC' ) {
		$args           = (array) $args;
		$args['orderby'] = 'date';
		$args['order']   = ( 'ASC' === strtoupper( (string) $order ) ) ? 'ASC' : 'DESC';
		$args['tara_date_order'] = 1;
		$args['suppress_filters'] = false;
		return $args;
	}
}

if ( ! function_exists( 'tara_release_date_valid_iso' ) ) {
	/** اعتبارسنجیِ یک کرانِ تاریخِ میلادیِ YYYY-MM-DD. */
	function tara_release_date_valid_iso( $value ) {
		$value = trim( (string) $value );
		if ( ! preg_match( '/^(\d{4})-(\d{2})-(\d{2})$/', $value, $m ) ) {
			return '';
		}
		$year = (int) $m[1];
		$month = (int) $m[2];
		$day = (int) $m[3];
		if ( $year < 1900 || $year > 2100 || ! checkdate( $month, $day, $year ) ) {
			return '';
		}
		return $value;
	}
}

if ( ! function_exists( 'tara_release_date_valid_gmt_datetime' ) ) {
	/** اعتبارسنجیِ timestamp داخلیِ UTC به قالبِ YYYY-MM-DD HH:MM:SS. */
	function tara_release_date_valid_gmt_datetime( $value ) {
		$value = trim( (string) $value );
		if ( ! preg_match( '/^(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2}):(\d{2})$/', $value, $m ) || '' === tara_release_date_valid_iso( $m[1] ) ) {
			return '';
		}
		if ( (int) $m[2] > 23 || (int) $m[3] > 59 || (int) $m[4] > 59 ) {
			return '';
		}
		return $value;
	}
}

if ( ! function_exists( 'tara_release_date_range_args' ) ) {
	/**
	 * افزودنِ بازهٔ زمانی به WP_Query، با همان تاریخِ واقعی/پشتیبان.
	 *
	 * بازهٔ عمومی فقط روزِ ISO می‌پذیرد تا رشتهٔ ورودی هرگز وارد SQL نشود؛
	 * `after_gmt` فقط برای نشانگرِ داخلیِ فیدِ افزایشی است و روی fallback
	 * WordPress دقتِ ثانیه‌ای را نگه می‌دارد.
	 * نوشتهٔ بی‌متا از تاریخِ WordPress به‌عنوان fallback استفاده می‌کند؛
	 * نوشتهٔ دارای تاریخِ معتبر فقط با همان تاریخ سنجیده می‌شود.
	 *
	 * @param array $args  آرگومان‌های کوئری.
	 * @param array $range after/before/inclusive/column و after_gmt اختیاری.
	 * @return array
	 */
	function tara_release_date_range_args( $args, $range ) {
		$args      = (array) $args;
		$range     = (array) $range;
		$out       = array();
		$after_gmt = isset( $range['after_gmt'] ) ? tara_release_date_valid_gmt_datetime( $range['after_gmt'] ) : '';
		if ( '' !== $after_gmt && ( ! isset( $range['after'] ) || '' === tara_release_date_valid_iso( $range['after'] ) ) ) {
			$range['after'] = substr( $after_gmt, 0, 10 );
		}
		foreach ( array( 'after', 'before' ) as $bound ) {
			if ( isset( $range[ $bound ] ) ) {
				$date = tara_release_date_valid_iso( $range[ $bound ] );
				if ( '' !== $date ) {
					$out[ $bound ] = $date;
				}
			}
		}
		if ( ! $out ) {
			return $args;
		}
		$out['inclusive'] = ! empty( $range['inclusive'] );
		$column           = isset( $range['column'] ) ? (string) $range['column'] : 'post_date';
		$out['column']    = in_array( $column, array( 'post_date', 'post_date_gmt' ), true ) ? $column : 'post_date';
		if ( '' !== $after_gmt && isset( $out['after'] ) && $out['after'] === substr( $after_gmt, 0, 10 ) ) {
			$out['after_gmt'] = $after_gmt;
		}
		$args['tara_release_date_range'] = $out;
		$args['suppress_filters']       = false;
		return $args;
	}
}

if ( ! function_exists( 'tara_release_date_ago' ) ) {
	/**
	 * روزِ محلیِ سایت در فاصلهٔ نسبی (مثلاً «-1 month» یا «-180 days»).
	 *
	 * @param string $modifier عبارتِ DateTime::modify.
	 * @return string YYYY-MM-DD یا خالی در ورودی نامعتبر.
	 */
	function tara_release_date_ago( $modifier ) {
		try {
			$now = function_exists( 'current_datetime' )
				? current_datetime()
				: new DateTimeImmutable( 'now', function_exists( 'wp_timezone' ) ? wp_timezone() : new DateTimeZone( 'UTC' ) );
			$then = $now->modify( (string) $modifier );
		} catch ( Exception $e ) {
			return '';
		}
		return $then instanceof DateTimeImmutable ? $then->format( 'Y-m-d' ) : '';
	}
}

if ( ! function_exists( 'tara_date_sync_order' ) ) {
	/** مرتب‌سازیِ حلقهٔ اصلیِ خانه/آرشیو بر اساس تاریخِ اثر. */
	function tara_date_sync_order( $q ) {
		if ( ! $q instanceof WP_Query || ! $q->is_main_query() ) {
			return;
		}
		if ( is_admin() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) || $q->is_feed() ) {
			return;
		}
		if ( ! $q->is_home() && ! $q->is_archive() ) {
			return;
		}
		$post_type = $q->get( 'post_type' );
		if ( '' !== $post_type && 'post' !== $post_type && ! ( is_array( $post_type ) && in_array( 'post', $post_type, true ) ) ) {
			return;
		}
		if ( 'date' !== (string) $q->get( 'orderby' ) && '' !== (string) $q->get( 'orderby' ) ) {
			return;
		}
		$q->set( 'tara_date_order', 1 );
	}
	add_action( 'pre_get_posts', 'tara_date_sync_order' );
}

if ( ! function_exists( 'tara_date_sync_enabled_order' ) ) {
	/**
	 * سازگاری با فراخواننده‌های قدیمی؛ ترتیبِ فهرست‌های آهنگ دیگر از
	 * تنظیمِ قدیمیِ `release_order_by_date` خاموش نمی‌شود.
	 *
	 * @return bool
	 */
	function tara_date_sync_enabled_order() {
		return true;
	}
}

if ( ! function_exists( 'tara_date_sync_meta_keys' ) ) {
	/** کلیدهای مورد استفادهٔ خودِ خواندنِ تاریخ، با حفظ اولویت. */
	function tara_date_sync_meta_keys() {
		$keys = function_exists( 'tara_release_meta_keys' )
			? (array) tara_release_meta_keys()
			: array( '_tara_release_date', 'release_date', 'tara_release_date' );
		$out = array();
		foreach ( $keys as $key ) {
			$key = trim( (string) $key );
			if ( '' !== $key && ! in_array( $key, $out, true ) ) {
				$out[] = $key;
			}
		}
		return $out;
	}
}

if ( ! function_exists( 'tara_date_sync_meta_present' ) ) {
	/**
	 * وجودِ متای تاریخ را فقط یک‌بار در هر درخواست می‌سنجد؛ نتیجهٔ منفی هم
	 * کش می‌شود تا صفحهٔ خانه در چندین query تکراری SELECT نزند.
	 *
	 * @param string[] $keys کلیدها.
	 * @return bool
	 */
	function tara_date_sync_meta_present( $keys ) {
		global $wpdb;
		$signature = md5( implode( "\0", (array) $keys ) );
		if ( isset( $GLOBALS['tara_date_meta_presence_cache'][ $signature ] ) ) {
			return (bool) $GLOBALS['tara_date_meta_presence_cache'][ $signature ];
		}
		if ( empty( $keys ) ) {
			$GLOBALS['tara_date_meta_presence_cache'][ $signature ] = false;
			return false;
		}
		$placeholders = implode( ', ', array_fill( 0, count( $keys ), '%s' ) );
		$sql = "SELECT 1 FROM {$wpdb->postmeta} WHERE meta_key IN ({$placeholders}) LIMIT 1";
		$has = $wpdb->get_var( $wpdb->prepare( $sql, $keys ) );
		$GLOBALS['tara_date_meta_presence_cache'][ $signature ] = (bool) $has;
		return (bool) $has;
	}
}

if ( ! function_exists( 'tara_date_sync_invalidate_meta_presence' ) ) {
	/** کشِ وجودِ متا پس از تغییرِ یکی از کلیدهای تاریخ باطل می‌شود. */
	function tara_date_sync_invalidate_meta_presence( $meta_id, $object_id, $meta_key ) {
		if ( in_array( (string) $meta_key, tara_date_sync_meta_keys(), true ) ) {
			unset( $GLOBALS['tara_date_meta_presence_cache'] );
		}
	}
	add_action( 'added_post_meta', 'tara_date_sync_invalidate_meta_presence', 10, 3 );
	add_action( 'updated_post_meta', 'tara_date_sync_invalidate_meta_presence', 10, 3 );
	add_action( 'deleted_post_meta', 'tara_date_sync_invalidate_meta_presence', 10, 3 );
}

if ( ! function_exists( 'tara_date_sync_meta_date_key' ) ) {
	/**
	 * عبارت SQLِ یک تاریخِ متا را به کلید عددی YYYYMMDD تبدیل می‌کند.
	 *
	 * فقط همان صورت‌هایی پذیرفته می‌شوند که tara_release_meta_date() معتبر
	 * می‌شمارد: سال چهاررقمیِ ۱۹۰۰ تا ۲۱۰۰، جداکنندهٔ / یا -، ماه/روز یک یا
	 * دورقمی و روزِ واقعیِ تقویم. این اعتبارسنجی در SQL لازم است تا DATE()
	 * در SQLite/MySQL تاریخ‌هایی مثل ۲۰۲۴-۰۲-۳۱ را به‌اشتباه معتبر نکند.
	 *
	 * @param string $alias نامِ alias داخلیِ postmeta.
	 * @return string
	 */
	function tara_date_sync_meta_date_key( $alias ) {
		$value     = (string) $alias . '.meta_value';
		$year      = "CAST(SUBSTR({$value}, 1, 4) AS INTEGER)";
		$month_one = "(SUBSTR({$value}, 7, 1) IN ('-', '/'))";
		$month_len = "CASE WHEN {$month_one} THEN 1 ELSE 2 END";
		$month     = "CAST(SUBSTR({$value}, 6, {$month_len}) AS INTEGER)";
		$day_pos   = "CASE WHEN {$month_one} THEN 8 ELSE 9 END";
		$day_next  = "SUBSTR({$value}, ({$day_pos}) + 1, 1)";
		$day_len   = "CASE WHEN {$day_next} BETWEEN '0' AND '9' THEN 2 ELSE 1 END";
		$day       = "CAST(SUBSTR({$value}, {$day_pos}, {$day_len}) AS INTEGER)";

		$month_first_digit = "SUBSTR({$value}, 6, 1) BETWEEN '0' AND '9'";
		$month_valid = "(({$month_one} AND {$month_first_digit}) OR (NOT {$month_one} AND {$month_first_digit} AND SUBSTR({$value}, 7, 1) BETWEEN '0' AND '9' AND SUBSTR({$value}, 8, 1) IN ('-', '/')))";
		$month_days  = "CASE WHEN {$month} IN (1, 3, 5, 7, 8, 10, 12) THEN 31 WHEN {$month} IN (4, 6, 9, 11) THEN 30 WHEN {$month} = 2 THEN CASE WHEN ({$year} % 400 = 0 OR ({$year} % 4 = 0 AND {$year} % 100 <> 0)) THEN 29 ELSE 28 END ELSE 0 END";
		$valid       = "SUBSTR({$value}, 5, 1) IN ('-', '/')";
		$valid      .= " AND {$month_valid}";
		$valid      .= " AND {$year} BETWEEN 1900 AND 2100 AND {$month} BETWEEN 1 AND 12 AND {$day} BETWEEN 1 AND ({$month_days})";

		return "CASE WHEN {$valid} THEN ({$year} * 10000 + {$month} * 100 + {$day}) ELSE NULL END";
	}
}

if ( ! function_exists( 'tara_date_sync_day_key' ) ) {
	/** تبدیلِ تاریخِ استانداردِ ستونِ نوشته به کلیدِ عددیِ YYYYMMDD. */
	function tara_date_sync_day_key( $column ) {
		global $wpdb;
		$allowed = array( 'post_date', 'post_date_gmt' );
		$column  = in_array( (string) $column, $allowed, true ) ? (string) $column : 'post_date';
		$field   = "{$wpdb->posts}.{$column}";
		return '(CAST(SUBSTR(' . $field . ', 1, 4) AS INTEGER) * 10000 + CAST(SUBSTR(' . $field . ', 6, 2) AS INTEGER) * 100 + CAST(SUBSTR(' . $field . ', 9, 2) AS INTEGER))';
	}
}

if ( ! function_exists( 'tara_date_sync_clauses' ) ) {
	/**
	 * `posts_clauses`: JOINِ متاهای معتبر، ترتیب و بازه را در SQL اعمال می‌کند.
	 *
	 * تاریخِ واقعی مقدم است؛ اگر برای نوشته متای معتبر نباشد، تاریخِ
	 * WordPress fallback می‌شود (رفتار انتخاب‌شده). کلیدهای legacy هم
	 * مثل تابعِ `tara_release_meta_date()` رعایت می‌شوند.
	 *
	 * @param string[] $clauses بندها.
	 * @param WP_Query $q       کوئری.
	 * @return string[]
	 */
	function tara_date_sync_clauses( $clauses, $q ) {
		if ( ! $q instanceof WP_Query ) {
			return $clauses;
		}
		$needs_order = (bool) $q->get( 'tara_date_order' );
		$range       = $q->get( 'tara_release_date_range' );
		$required    = (bool) $q->get( 'tara_release_date_required' );
		if ( ! $needs_order && ! is_array( $range ) && ! $required ) {
			return $clauses;
		}

		global $wpdb;
		$keys       = tara_date_sync_meta_keys();
		$meta_dates = array();
		$has_meta   = tara_date_sync_meta_present( $keys );
		if ( $has_meta ) {
			foreach ( $keys as $index => $key ) {
				$index_alias = 'tara_rd_' . (int) $index . '_first';
				$value_alias = 'tara_rd_' . (int) $index;
				/* MIN(meta_id) گزینشِ پایدارِ همان ردیفی است که get_post_meta(..., true)
				   برمی‌گرداند؛ derived table از تکثیرِ نوشته در صورتِ متای تکراری جلوگیری می‌کند. */
				$clauses['join'] .= $wpdb->prepare(
					" LEFT JOIN ( SELECT post_id, MIN(meta_id) AS meta_id FROM {$wpdb->postmeta} WHERE meta_key = %s GROUP BY post_id ) AS {$index_alias} ON ( {$wpdb->posts}.ID = {$index_alias}.post_id ) LEFT JOIN {$wpdb->postmeta} AS {$value_alias} ON ( {$value_alias}.meta_id = {$index_alias}.meta_id ) ",
					$key
				);
				$meta_dates[] = tara_date_sync_meta_date_key( $value_alias );
			}
		}

		$meta_expr = $meta_dates ? 'COALESCE(' . implode( ', ', $meta_dates ) . ')' : '';
		if ( ! $has_meta && $needs_order && ! is_array( $range ) && ! $required ) {
			/* بدونِ هیچ متای تاریخ، orderby=date خودِ وردپرس همان fallback است. */
			return $clauses;
		}

		$sort_fallback = tara_date_sync_day_key( 'post_date' );
		$sort_expr     = $meta_expr ? "COALESCE({$meta_expr}, {$sort_fallback})" : $sort_fallback;
		$range_column = is_array( $range ) && isset( $range['column'] ) ? (string) $range['column'] : 'post_date';
		if ( ! in_array( $range_column, array( 'post_date', 'post_date_gmt' ), true ) ) {
			$range_column = 'post_date';
		}
		$range_fallback = tara_date_sync_day_key( $range_column );
		$range_expr     = $meta_expr ? "COALESCE({$meta_expr}, {$range_fallback})" : $range_fallback;

		if ( $needs_order ) {
			$order = ( 'ASC' === strtoupper( (string) $q->get( 'order' ) ) ) ? 'ASC' : 'DESC';
			$clauses['orderby'] = " {$sort_expr} {$order}, {$wpdb->posts}.post_date {$order}, {$wpdb->posts}.ID {$order} ";
		}

		if ( $required ) {
			/* بخش‌هایی که صریحاً فقط «تاریخ واقعی» می‌خواهند، از fallback مستثنا هستند. */
			$clauses['where'] .= $meta_expr ? " AND ({$meta_expr}) IS NOT NULL " : ' AND 1 = 0 ';
		}

		if ( is_array( $range ) ) {
			$inclusive = ! empty( $range['inclusive'] );
			foreach ( array( 'after', 'before' ) as $bound ) {
				if ( empty( $range[ $bound ] ) ) {
					continue;
				}
				$date = tara_release_date_valid_iso( $range[ $bound ] );
				if ( '' === $date ) {
					continue;
				}
				if ( 'after' === $bound ) {
					$operator = $inclusive ? '>=' : '>';
				} else {
					$operator = $inclusive ? '<=' : '<';
				}
				$date_key = (int) str_replace( '-', '', $date );
				if ( 'after' === $bound && isset( $range['after_gmt'] ) ) {
					$after_gmt = tara_release_date_valid_gmt_datetime( $range['after_gmt'] );
					if ( '' !== $after_gmt && substr( $after_gmt, 0, 10 ) === $date ) {
						if ( $meta_expr ) {
							$clauses['where'] .= $wpdb->prepare(
								" AND (({$meta_expr}) {$operator} %d OR (({$meta_expr}) IS NULL AND {$wpdb->posts}.{$range_column} {$operator} %s)) ",
								$date_key,
								$after_gmt
							);
						} else {
							$clauses['where'] .= $wpdb->prepare( " AND {$wpdb->posts}.{$range_column} {$operator} %s ", $after_gmt );
						}
						continue;
					}
				}
				$clauses['where'] .= $wpdb->prepare( " AND ({$range_expr}) {$operator} %d ", $date_key );
			}
		}

		return $clauses;
	}
	add_filter( 'posts_clauses', 'tara_date_sync_clauses', 20, 2 );
}
