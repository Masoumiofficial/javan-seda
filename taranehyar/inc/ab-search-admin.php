<?php
/**
 * ab-search-admin.php — مدیریتِ ایندکسِ جست‌وجو در پیشخوان
 * ==========================================================================
 * سه چیز:
 *   ۱) ساختِ جدول (خودکار در admin_init، یک‌بار)
 *   ۲) ایندکس‌گذاریِ اولیهٔ دسته‌ای با نوارِ پیشرفت — قابلِ ادامه،
 *      حتی اگر مرورگر بسته شود (offset در option ذخیره می‌شود)
 *   ۳) نمایشِ سلامت: چند ردیف، چند تا ترانه دارند، آخرین ساخت
 *
 * چرا AJAX و نه یک دکمهٔ «همه را ایندکس کن»؟
 *   روی ۶٬۰۰۰ آهنگ، یک درخواستِ تنها timeout می‌دهد. دسته‌های ۱۰۰تایی
 *   با AJAX هم امن‌ترند هم پیشرفتشان دیده می‌شود.
 *
 * @package Taranehyar
 * @since   4.2.0
 */

if ( ! defined( 'ABSPATH' ) && ! defined( 'TARA_TEST' ) ) {
	exit;
}

if ( ! function_exists( 'tara_search_admin_install' ) ) {
	/**
	 * ساختِ جدول در ورودِ ادمین — یک‌بار.
	 *
	 * @return void
	 */
	function tara_search_admin_install() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		tara_search_maybe_install();
	}
}
add_action( 'admin_init', 'tara_search_admin_install' );

if ( ! function_exists( 'tara_search_admin_menu' ) ) {
	/**
	 * صفحهٔ تنظیمات زیرِ «تنظیمات».
	 *
	 * @return void
	 */
	function tara_search_admin_menu() {
		add_options_page(
			'جست‌وجوی آهنگ بان',
			'جست‌وجوی آهنگ بان',
			'manage_options',
			'ab-search',
			'tara_search_admin_page'
		);
	}
}
add_action( 'admin_menu', 'tara_search_admin_menu' );

if ( ! function_exists( 'tara_search_admin_page' ) ) {
	/**
	 * رندرِ صفحه.
	 *
	 * @return void
	 */
	function tara_search_admin_page() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( 'دسترسی ندارید.' );
		}

		$table_ok = tara_search_maybe_install();
		$counts   = tara_search_index_count();
		$progress = get_option( 'tara_search_reindex_progress', array() );
		$built    = (int) get_option( 'tara_search_index_built', 0 );
		$total_p  = (int) get_option( 'posts_per_page', 10 );
		?>
		<div class="wrap" dir="rtl">
			<h1>جست‌وجوی آهنگ بان</h1>

			<?php if ( ! $table_ok ) : ?>
				<div class="notice notice-error">
					<p>
						<strong>جدولِ ایندکس ساخته نشد.</strong>
						دلیلِ محتمل: دسترسیِ نوشتن به دیتابیس نیست. جست‌وجوی ترانه کار نمی‌کند تا این حل شود.
						<?php
						$err = get_option( 'tara_search_schema_error' );
						if ( $err ) {
							echo ' <code>' . esc_html( (string) $err ) . '</code>';
						}
						?>
					</p>
				</div>
			<?php endif; ?>

			<h2 class="title">وضعیت</h2>
			<table class="widefat striped" style="max-width:720px">
				<tbody>
					<tr>
						<th style="width:220px">ردیف در ایندکس</th>
						<td><strong><?php echo esc_html( number_format_i18n( $counts['rows'] ) ); ?></strong></td>
					</tr>
					<tr>
						<th>از این تعداد، با متنِ ترانه</th>
						<td><strong><?php echo esc_html( number_format_i18n( $counts['with_lyrics'] ) ); ?></strong></td>
					</tr>
					<tr>
						<th>آخرین ایندکس‌گذاریِ کامل</th>
						<td>
							<?php
							echo $built
								? esc_html( sprintf( '%s پیش', human_time_diff( $built, time() ) ) )
								: 'هنوز کامل نشده';
							?>
						</td>
					</tr>
					<?php if ( ! empty( $progress['total'] ) ) : ?>
					<tr>
						<th>پیشرفتِ آخرین اجرا</th>
						<td>
							<?php
							printf(
								'%s از %s',
								esc_html( number_format_i18n( (int) $progress['offset'] ) ),
								esc_html( number_format_i18n( (int) $progress['total'] ) )
							);
							?>
						</td>
					</tr>
					<?php endif; ?>
				</tbody>
			</table>

			<h2 class="title">ایندکس‌گذاری</h2>
			<p>
				هر بار ۱۰۰ نوشته پردازش می‌شود. اگر مرورگر را بستید، بارِ بعد از همان‌جا ادامه می‌دهد.
				ایندکس‌گذاری **محتوا را تغییر نمی‌دهد** — فقط می‌خواند.
			</p>
			<p>
				<button type="button" class="button button-primary" id="ab-search-start">شروع / ادامه</button>
				<button type="button" class="button" id="ab-search-rebuild"
					onclick="return confirm('همهٔ ردیف‌ها از نو ساخته شوند؟ روی آرشیوِ بزرگ چند دقیقه طول می‌کشد.')">
					بازسازیِ کامل
				</button>
				<span id="ab-search-status" style="margin-inline-start:12px"></span>
			</p>

			<div style="max-width:720px;background:#f0f0f1;border-radius:4px;overflow:hidden;height:22px">
				<div id="ab-search-bar" style="height:100%;width:0;background:#195ADB;transition:width .2s"></div>
			</div>

			<h2 class="title">آزمونِ سریع</h2>
			<p>
				یک عبارت بدهید تا نتیجهٔ ایندکس را ببینید (بدونِ دست‌زدن به داده):
				<input type="text" id="ab-search-try" class="regular-text" placeholder="مثلاً: دلم گرفته" />
				<button type="button" class="button" id="ab-search-try-btn">جست‌وجو</button>
			</p>
			<div id="ab-search-try-out" style="max-width:720px"></div>
		</div>

		<script>
		( function () {
			var nonce  = <?php echo wp_json_encode( wp_create_nonce( 'tara_search_admin' ) ); ?>;
			var ajax   = <?php echo wp_json_encode( admin_url( 'admin-ajax.php' ) ); ?>;
			var offset = <?php echo (int) ( isset( $progress['offset'] ) ? $progress['offset'] : 0 ); ?>;
			var bar    = document.getElementById( 'ab-search-bar' );
			var status = document.getElementById( 'ab-search-status' );
			var running = false;

			function step( force, reset ) {
				if ( running ) { return; }
				running = true;
				if ( reset ) { offset = 0; }
				bar.style.width = '0';

				function once() {
					var body = new URLSearchParams();
					body.set( 'action', 'tara_search_index_batch' );
					body.set( 'nonce', nonce );
					body.set( 'offset', String( offset ) );
					body.set( 'force', force ? '1' : '0' );

					fetch( ajax, { method: 'POST', credentials: 'same-origin', body: body } )
						.then( function ( r ) { return r.json(); } )
						.then( function ( j ) {
							if ( ! j || ! j.success ) {
								status.textContent = 'خطا: ' + ( ( j && j.data && j.data.msg ) || 'پاسخ نامعتبر' );
								running = false;
								return;
							}
							var d = j.data;
							offset = d.offset;
							var pct = d.total ? Math.min( 100, Math.round( ( offset / d.total ) * 100 ) ) : 100;
							bar.style.width = pct + '%';
							status.textContent = offset + ' / ' + d.total + '  (' + pct + '%)';
							if ( d.done ) {
								status.textContent += ' — تمام شد. صفحه را دوباره بخوانید.';
								running = false;
								return;
							}
							once();
						} )
						.catch( function ( e ) {
							status.textContent = 'خطای شبکه: ' + e.message;
							running = false;
						} );
				}
				once();
			}

			document.getElementById( 'ab-search-start' ).addEventListener( 'click', function () {
				step( false, false );
			} );
			document.getElementById( 'ab-search-rebuild' ).addEventListener( 'click', function () {
				step( true, true );
			} );

			var tryBtn = document.getElementById( 'ab-search-try-btn' );
			if ( tryBtn ) {
				tryBtn.addEventListener( 'click', function () {
					var q = document.getElementById( 'ab-search-try' ).value;
					var out = document.getElementById( 'ab-search-try-out' );
					out.textContent = '…';
					var body = new URLSearchParams();
					body.set( 'action', 'tara_search_admin_try' );
					body.set( 'nonce', nonce );
					body.set( 'q', q );
					fetch( ajax, { method: 'POST', credentials: 'same-origin', body: body } )
						.then( function ( r ) { return r.json(); } )
						.then( function ( j ) {
							if ( ! j || ! j.success ) { out.textContent = 'خطا'; return; }
							var html = '<p>' + j.data.total + ' نتیجه</p><ol>';
							j.data.items.forEach( function ( it ) {
								html += '<li>' + it.title + ( it.from === 'lyrics' ? ' <em>(از ترانه)</em>' : '' ) + '</li>';
							} );
							out.innerHTML = html + '</ol>';
						} )
						.catch( function ( e ) { out.textContent = 'خطا: ' + e.message; } );
				} );
			}
		} )();
		</script>
		<?php
	}
}

/* ==========================================================================
   AJAX
   ========================================================================== */

if ( ! function_exists( 'tara_search_ajax_batch' ) ) {
	/**
	 * یک دستهٔ ایندکس.
	 *
	 * @return void
	 */
	function tara_search_ajax_batch() {
		check_ajax_referer( 'tara_search_admin', 'nonce' );
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_send_json_error( array( 'msg' => 'دسترسی ندارید.' ), 403 );
		}

		$offset = isset( $_POST['offset'] ) ? absint( wp_unslash( $_POST['offset'] ) ) : 0;
		$force  = ! empty( $_POST['force'] );

		if ( 0 === $offset ) {
			tara_search_maybe_install();
		}

		$res = tara_search_reindex_batch( 100, $offset, $force );

		wp_send_json_success(
			array(
				'offset' => $offset + (int) $res['processed'],
				'total'  => (int) $res['total'],
				'done'   => (bool) $res['done'],
			)
		);
	}
}
add_action( 'wp_ajax_tara_search_index_batch', 'tara_search_ajax_batch' );

if ( ! function_exists( 'tara_search_ajax_try' ) ) {
	/**
	 * آزمونِ زندهٔ جست‌وجو از پیشخوان.
	 *
	 * @return void
	 */
	function tara_search_ajax_try() {
		check_ajax_referer( 'tara_search_admin', 'nonce' );
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_send_json_error( array( 'msg' => 'دسترسی ندارید.' ), 403 );
		}

		$q   = isset( $_POST['q'] ) ? sanitize_text_field( wp_unslash( $_POST['q'] ) ) : '';
		$res = tara_search_cached( array( 's' => $q, 'mode' => 'all', 'per' => 10, 'paged' => 1 ) );

		$items = array();
		foreach ( array_slice( $res['ids'], 0, 10 ) as $id ) {
			$items[] = array(
				'title' => esc_html( get_the_title( $id ) ),
				'from'  => isset( $res['source'][ $id ] ) ? $res['source'][ $id ] : '',
				'link'  => esc_url( get_permalink( $id ) ),
			);
		}

		wp_send_json_success(
			array(
				'total' => (int) $res['total'],
				'items' => $items,
			)
		);
	}
}
add_action( 'wp_ajax_tara_search_admin_try', 'tara_search_ajax_try' );
