<?php
/**
 * پنل مدیریت «ترانه یار» — نماها
 *
 * هر تابع یک صفحهٔ کامل داخل `<div class="wrap ty-panel" dir="rtl">` می‌سازد.
 * منطق و آمار در `inc/admin-panel.php` است؛ اینجا فقط چیدمان و متن.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * عدد فارسی برای نمایش در پیشخوان.
 *
 * @param int|float $number عدد.
 * @return string
 */
function taranehyar_panel_number( $number ) {
	if ( function_exists( 'tara_number_fa' ) ) {
		return tara_number_fa( $number );
	}

	return number_format_i18n( $number );
}

/**
 * لینک مستقیم به یک تب از صفحهٔ تنظیمات OptionTree.
 *
 * @param string $section شناسهٔ بخش.
 * @return string
 */
function taranehyar_panel_settings_url( $section = '' ) {
	$url = 'admin.php?page=ot-theme-options';

	/*
	 * دو نشانه با هم: `?section=` را پوستهٔ تازهٔ صفحهٔ تنظیمات می‌خواند
	 * (js/admin-settings.js) و `#section_` را خودِ jQuery UI می‌فهمد.
	 * اگر روزی پوسته خاموش شود، همان لینک قدیمی باز هم کار می‌کند.
	 */
	if ( '' !== $section ) {
		$url .= '&section=' . rawurlencode( $section ) . '#section_' . $section;
	}

	return esc_url( admin_url( $url ) );
}

/* -------------------------------------------------------------------------
 * پیشخوان
 * ---------------------------------------------------------------------- */
function taranehyar_render_dashboard() {
	if ( ! current_user_can( taranehyar_panel_capability() ) ) {
		return;
	}

	$stats    = taranehyar_panel_stats();
	$sections = taranehyar_panel_sections();
	$health   = taranehyar_panel_health();

	$ok_count = 0;
	foreach ( $health as $check ) {
		if ( ! empty( $check['ok'] ) ) {
			$ok_count++;
		}
	}
	?>
	<div class="wrap ty-panel" dir="rtl">

		<div class="ty-hero">
			<div class="ty-hero__main">
				<span class="ty-badge">نسخهٔ <?php echo esc_html( TARANEHYAR_VERSION ); ?></span>
				<h1>ترانه یار</h1>
				<p>پنل اختصاصی قالب. تنظیم‌ها همان‌جایی هستند که بودند — فقط از «نمایش» به منوی اصلی آمده‌اند و داده‌های سایت دست نخورده‌اند.</p>
				<div class="ty-hero__actions">
					<a class="ty-btn ty-btn--primary" href="<?php echo esc_url( taranehyar_panel_settings_url() ); ?>">
						<span class="dashicons dashicons-admin-generic"></span>
						بازکردن تنظیمات قالب
					</a>
					<a class="ty-btn" href="<?php echo esc_url( home_url( '/' ) ); ?>" target="_blank" rel="noopener">
						<span class="dashicons dashicons-visibility"></span>
						دیدن سایت
					</a>
					<a class="ty-btn" href="<?php echo esc_url( taranehyar_panel_url( 'taranehyar-tools' ) ); ?>">
						<span class="dashicons dashicons-performance"></span>
						گزارش سیستم
					</a>
				</div>
			</div>
			<div class="ty-hero__art" aria-hidden="true">
				<span class="dashicons dashicons-format-audio"></span>
			</div>
		</div>

		<?php
		/* v3.8.2 — لوگوی سایت: آپلود/آدرس/بازگردانی، همان‌جا در پیشخوان.
		   اگر فایلِ کارت نباشد (نسخهٔ قدیمی)، بی‌صدا رد می‌شود. */
		if ( function_exists( 'tara_logo_notice' ) ) {
			tara_logo_notice();
		}
		if ( function_exists( 'tara_logo_card' ) ) {
			tara_logo_card();
		}
		?>

		<div class="ty-stats">
			<div class="ty-stat">
				<span class="dashicons dashicons-format-audio"></span>
				<strong><?php echo esc_html( taranehyar_panel_number( $stats['posts'] ) ); ?></strong>
				<span>آهنگ منتشرشده</span>
			</div>
			<div class="ty-stat">
				<span class="dashicons dashicons-chart-bar"></span>
				<strong><?php echo esc_html( taranehyar_panel_number( $stats['views'] ) ); ?></strong>
				<span>بازدید کل</span>
			</div>
			<div class="ty-stat">
				<span class="dashicons dashicons-admin-comments"></span>
				<strong><?php echo esc_html( taranehyar_panel_number( $stats['comments'] ) ); ?></strong>
				<span>دیدگاه تأییدشده</span>
			</div>
			<div class="ty-stat">
				<span class="dashicons dashicons-groups"></span>
				<strong><?php echo esc_html( taranehyar_panel_number( $stats['users'] ) ); ?></strong>
				<span>کاربر سایت</span>
			</div>
		</div>

		<h2 class="ty-heading">
			تنظیمات، دسته‌بندی‌شده
			<span class="ty-heading__hint">هر کارت مستقیم همان تب را باز می‌کند</span>
		</h2>

		<div class="ty-grid">
			<?php foreach ( $sections as $section ) : ?>
				<a class="ty-card ty-card--link" href="<?php echo taranehyar_panel_settings_url( $section['id'] ); ?>">
					<span class="ty-card__icon dashicons <?php echo esc_attr( $section['icon'] ); ?>"></span>
					<span class="ty-card__body">
						<span class="ty-card__title"><?php echo esc_html( $section['title'] ); ?></span>
						<span class="ty-card__desc"><?php echo esc_html( $section['desc'] ); ?></span>
					</span>
					<span class="ty-card__meta"><?php echo esc_html( taranehyar_panel_number( $section['count'] ) ); ?> گزینه</span>
				</a>
			<?php endforeach; ?>
		</div>

		<?php $tara_taxonomies = function_exists( 'taranehyar_panel_taxonomies' ) ? taranehyar_panel_taxonomies() : array(); ?>
		<?php if ( ! empty( $tara_taxonomies ) ) : ?>
			<h2 class="ty-heading">
				تاکسونومی‌های موسیقی
				<span class="ty-heading__hint">ژانر، حال‌وهوا، ترانه‌سرا، آهنگساز، تنظیم</span>
			</h2>
			<div class="ty-taxgrid">
				<?php foreach ( $tara_taxonomies as $tara_tax ) : ?>
					<a class="ty-tax" href="<?php echo esc_url( $tara_tax['url'] ); ?>">
						<span class="dashicons <?php echo esc_attr( $tara_tax['icon'] ); ?>"></span>
						<span class="ty-tax__body">
							<strong><?php echo esc_html( $tara_tax['title'] ); ?></strong>
							<em><?php echo esc_html( taranehyar_panel_number( $tara_tax['count'] ) ); ?> مورد ثبت‌شده</em>
						</span>
					</a>
				<?php endforeach; ?>
			</div>
		<?php endif; ?>

		<div class="ty-columns">
			<section class="ty-card ty-card--wide">
				<h3>
					بررسی سلامت
					<span class="ty-pill <?php echo ( $ok_count === count( $health ) ) ? 'ty-pill--ok' : 'ty-pill--warn'; ?>">
						<?php echo esc_html( taranehyar_panel_number( $ok_count ) ); ?> از <?php echo esc_html( taranehyar_panel_number( count( $health ) ) ); ?>
					</span>
				</h3>
				<ul class="ty-checklist">
					<?php foreach ( $health as $check ) : ?>
						<li class="<?php echo ! empty( $check['ok'] ) ? 'is-ok' : 'is-warn'; ?>">
							<span class="dashicons <?php echo ! empty( $check['ok'] ) ? 'dashicons-yes-alt' : 'dashicons-warning'; ?>"></span>
							<span>
								<strong><?php echo esc_html( $check['label'] ); ?></strong>
								<em><?php echo esc_html( $check['note'] ); ?></em>
							</span>
						</li>
					<?php endforeach; ?>
				</ul>
			</section>

			<section class="ty-card ty-card--wide">
				<h3>میان‌بُرها</h3>
				<ul class="ty-links">
					<li><a href="<?php echo esc_url( admin_url( 'nav-menus.php' ) ); ?>"><span class="dashicons dashicons-menu"></span> منوها</a></li>
					<li><a href="<?php echo esc_url( admin_url( 'widgets.php' ) ); ?>"><span class="dashicons dashicons-screenoptions"></span> ابزارک‌ها</a></li>
					<li><a href="<?php echo esc_url( admin_url( 'customize.php' ) ); ?>"><span class="dashicons dashicons-admin-customizer"></span> سربرگ سایت</a></li>
					<li><a href="<?php echo esc_url( admin_url( 'upload.php' ) ); ?>"><span class="dashicons dashicons-format-image"></span> کتابخانهٔ رسانه</a></li>
					<li><a href="<?php echo esc_url( admin_url( 'edit-comments.php' ) ); ?>"><span class="dashicons dashicons-admin-comments"></span> دیدگاه‌ها</a></li>
					<li><a href="<?php echo esc_url( admin_url( 'plugins.php' ) ); ?>"><span class="dashicons dashicons-admin-plugins"></span> افزونه‌ها</a></li>
				</ul>
				<p class="ty-note">
					تنظیمات در کلید <code><?php echo esc_html( taranehyar_options_id() ); ?></code> ذخیره می‌شود — همان کلیدی که نسخه‌های ۳.۵.x استفاده می‌کردند؛ پس هیچ تنظیمی گم نمی‌شود.
				</p>
			</section>
		</div>
	</div>
	<?php
}

/* -------------------------------------------------------------------------
 * ابزارها و گزارش سیستم
 * ---------------------------------------------------------------------- */
/**
 * اندازهٔ جدول‌های دیتابیس — برای کاوشگرِ «حافظه تمام شد».
 *
 * v3.17.18 — چرا این تابع؟
 * ---------------------------------------------------------------------
 * خطای `class-wpdb.php on line 1277` یعنی `mysqli_store_result()` که
 * کلِ نتیجهٔ یک کوئری را در حافظهٔ PHP می‌ریزد. برای فهمیدنِ اینکه
 * کدام جدول می‌تواند ۲۲۴ مگابایت شود، باید اندازهٔ جدول‌ها را دید.
 *
 * نتیجه ۱۰ دقیقه کش می‌شود: `SHOW TABLE STATUS` روی سایتِ بزرگ خودش
 * سنگین است و نباید هر بار بازکردنِ صفحه اجرا شود.
 *
 * @return array<int, array{name:string,rows:int,data:int,index:int,risk:bool}>
 */
function taranehyar_qh_table_sizes() {
	$cache = get_transient( 'tara_qh_table_sizes' );
	if ( is_array( $cache ) ) {
		return $cache;
	}

	global $wpdb;
	if ( ! is_object( $wpdb ) || ! method_exists( $wpdb, 'get_results' ) ) {
		return array();
	}

	$rows = $wpdb->get_results( 'SHOW TABLE STATUS' ); // phpcs:ignore WordPress.DB
	if ( ! is_array( $rows ) ) {
		return array();
	}

	$out = array();
	foreach ( $rows as $r ) {
		$name = isset( $r->Name ) ? (string) $r->Name : '';
		if ( '' === $name || 0 !== strpos( $name, (string) $wpdb->prefix ) ) {
			continue;
		}

		$data  = isset( $r->Data_length ) ? (int) $r->Data_length : 0;
		$index = isset( $r->Index_length ) ? (int) $r->Index_length : 0;
		$n     = isset( $r->Rows ) ? (int) $r->Rows : 0;

		/* پرخطر = جدولی که تنها با خواندنش می‌تواند حافظه را پر کند.
		   آستانهٔ ۳۲ مگابایت: زیر آن، حتی خواندنِ کامل هم روی ۲۵۶M
		   جا می‌شود؛ بالای آن، با کوئریِ بدونِ LIMIT خطرناک است. */
		$out[] = array(
			'name'  => $name,
			'rows'  => $n,
			'data'  => $data,
			'index' => $index,
			'risk'  => ( $data + $index ) > 32 * 1024 * 1024,
		);
	}

	/* بزرگ‌ترین اول */
	usort(
		$out,
		function ( $a, $b ) {
			return ( $b['data'] + $b['index'] ) <=> ( $a['data'] + $a['index'] );
		}
	);

	set_transient( 'tara_qh_table_sizes', $out, 10 * MINUTE_IN_SECONDS );

	return $out;
}

function taranehyar_render_tools() {
	if ( ! current_user_can( taranehyar_panel_capability() ) ) {
		return;
	}

	$report = taranehyar_system_report();
	?>
	<div class="wrap ty-panel" dir="rtl">
		<div class="ty-hero ty-hero--slim">
			<div class="ty-hero__main">
				<h1>ابزارها</h1>
				<p>گزارش وضعیت سایت برای عیب‌یابی و پشتیبانی. هیچ داده‌ای تغییر نمی‌کند.</p>
			</div>
		</div>

		<?php if ( isset( $_GET['cleared'] ) ) : ?>
			<div class="notice notice-success is-dismissible">
				<p>حافظهٔ آمار پاک شد؛ دفعهٔ بعد اعداد از نو محاسبه می‌شوند.</p>
			</div>
		<?php endif; ?>

		<div class="ty-columns">
			<section class="ty-card ty-card--wide">
				<h3>گزارش سیستم</h3>
				<p class="ty-note">این متن را می‌توانید کپی کنید و در تیکت پشتیبانی بگذارید.</p>
				<textarea id="ty-report" class="ty-report" readonly rows="16"><?php echo esc_textarea( $report ); ?></textarea>
				<p>
					<button type="button" class="ty-btn ty-btn--primary" data-ty-copy="#ty-report">
						<span class="dashicons dashicons-clipboard"></span>
						کپی گزارش
					</button>
				</p>
			</section>

			<?php /* v3.17.18 — کاوشگرِ دیتابیس برای خطای OOM ۲۲۴ مگابایتی */
			if ( current_user_can( 'manage_options' ) ) :
				$qh_tables = taranehyar_qh_table_sizes();
				?>
			<section class="ty-card ty-card--wide">
				<h3>کاوشگرِ دیتابیس — منبعِ خطای «حافظه تمام شد»</h3>
				<p class="ty-note">
					اگر در لاگِ خطا این را دیدید:
					<code style="direction:ltr;display:inline-block">Allowed memory size ... exhausted ... in class-wpdb.php on line 1277</code>
					یعنی یک کوئری آن‌قدر ردیف برگردانده که حافظهٔ PHP پر شده. این جدول نشان می‌دهد کدام جدول می‌تواند مقصر باشد.
					<strong>هیچ داده‌ای تغییر نمی‌کند؛ فقط شمارش و اندازه‌گیری است.</strong>
				</p>

				<table class="widefat striped" style="direction:ltr;text-align:left;margin:12px 0">
					<thead>
						<tr>
							<th>جدول</th>
							<th>ردیف</th>
							<th>حجم داده</th>
							<th>ایندکس</th>
							<th>هشدار</th>
						</tr>
					</thead>
					<tbody>
					<?php if ( empty( $qh_tables ) ) : ?>
						<tr><td colspan="5">اطلاعاتی خوانده نشد.</td></tr>
					<?php else : ?>
						<?php foreach ( $qh_tables as $qh_t ) : ?>
							<tr>
								<td><code><?php echo esc_html( $qh_t['name'] ); ?></code></td>
								<td><?php echo esc_html( number_format_i18n( $qh_t['rows'] ) ); ?></td>
								<td><?php echo esc_html( size_format( $qh_t['data'], 1 ) ); ?></td>
								<td><?php echo esc_html( size_format( $qh_t['index'], 1 ) ); ?></td>
								<td>
									<?php if ( $qh_t['risk'] ) : ?>
										<span style="color:#b32d2e;font-weight:600">&#9888; پرخطر</span>
									<?php else : ?>
										<span style="color:#1a7f37">&#10003;</span>
									<?php endif; ?>
								</td>
							</tr>
						<?php endforeach; ?>
					<?php endif; ?>
					</tbody>
				</table>

				<p class="ty-note">
					<strong>چطور بخوانیم؟</strong>
					اگر <code>wp_postmeta</code> یا <code>wp_options</code> حجمش زیاد است، کوئریِ بدونِ <code>LIMIT</code> که همهٔ ردیف‌ها را می‌خواند مقصر است.
					برای شناساییِ دقیقِ همان کوئری، <code>taranehyar/tara-query-hunter.php</code> را در <code>wp-content/mu-plugins/</code> بگذارید و
					<code style="direction:ltr;display:inline-block">define( 'TARA_QUERY_WATCH', true );</code>
					را در <code>wp-config.php</code> اضافه کنید.
				</p>

				<p class="ty-note">
					<strong>راهِ سریعِ کم‌کردنِ فشار:</strong>
					<code>define( 'WP_MEMORY_LIMIT', '256M' );</code> و
					<code>define( 'WP_MAX_MEMORY_LIMIT', '512M' );</code> در <code>wp-config.php</code>
					(پیش‌فرضِ وردپرس برای پیشخوان ۲۵۶ مگابایت است؛ اگر هاست کمتر گذاشته، پیشخوان با همین خطا می‌افتد).
				</p>
			</section>
			<?php endif; ?>

			<section class="ty-card ty-card--wide">
				<h3>نگهداری</h3>
				<p class="ty-note">آمار بالای پیشخوان ۱۵ دقیقه در حافظه می‌ماند تا هر بار بازکردن پنل، دیتابیس را نگردد. اگر آمار تازه‌تری خواستید، اینجا پاکش کنید.</p>
				<form method="post" action="">
					<?php wp_nonce_field( 'taranehyar_clear_stats' ); ?>
					<button type="submit" name="taranehyar_clear_stats" value="1" class="ty-btn">
						<span class="dashicons dashicons-update"></span>
						پاک‌کردن حافظهٔ آمار
					</button>
				</form>
				<p class="ty-note">
					تنظیمات قالب در این صفحه نیست؛
					<a href="<?php echo esc_url( taranehyar_panel_settings_url() ); ?>">به تنظیمات بروید</a>.
					متن «دربارهٔ سایت» هم در تب
					<a href="<?php echo esc_url( taranehyar_panel_settings_url( 'about' ) ); ?>">دربارهٔ سایت</a> است.
				</p>
			</section>
		</div>
	</div>
	<?php
}

/* -------------------------------------------------------------------------
 * درباره
 * ---------------------------------------------------------------------- */
function taranehyar_render_about() {
	if ( ! current_user_can( taranehyar_panel_capability() ) ) {
		return;
	}

	$theme = wp_get_theme();
	?>
	<div class="wrap ty-panel" dir="rtl">
		<div class="ty-hero">
			<div class="ty-hero__main">
				<span class="ty-badge">نسخهٔ <?php echo esc_html( TARANEHYAR_VERSION ); ?></span>
				<h1>ترانه یار</h1>
				<p>قالب اختصاصی سایت موسیقی؛ راست‌چین، سبک و بدون وابستگی به هیچ سرویس لایسنس.</p>
			</div>
			<div class="ty-hero__art" aria-hidden="true">
				<span class="dashicons dashicons-format-audio"></span>
			</div>
		</div>

		<div class="ty-columns">
			<section class="ty-card ty-card--wide">
				<h3>در نسخهٔ <?php echo esc_html( TARANEHYAR_VERSION ); ?> چه شد؟</h3>
				<ul class="ty-bullets">
					<li><strong>تاریخ انتشار واقعی، از خودِ ویرایشگر (۳.۱۷.۰):</strong> در ویرایش هر نوشته، کادر «تاریخ انتشار واقعی آهنگ» تاریخ شمسی را می‌پذیرد (میلادی هم قبول است)، در دیتابیس به شکل میلادیِ استاندارد `YYYY-MM-DD` ذخیره می‌شود و همان‌جا به «تاریخ انتشار» کارت و صفحه و اسکیما می‌رسد. تاریخ انتشار وردپرس هرگز تغییر نمی‌کند و تاریخ نامعتبر ذخیره نمی‌شود.</li>
					<li><strong>پروفایل هنرمند:</strong> «آخرین انتشار» با تاریخِ صادقانه، شبکه‌های اجتماعیِ واقعاً ثبت‌شده (هیچ آدرسی حدس زده نمی‌شود)، «همکاری‌ها» از رابطهٔ واقعیِ مشترک، و بلوک «آخرین انتشارها» فقط وقتی هنرمند حداقل دو اثر دارد.</li>
					<li><strong>پلی‌لیست‌های منتخب:</strong> پوشش هوشمند (تصویر شاخص وگرنه کاور اولین آهنگ)، توضیح و شمارش واقعی، فهرست آهنگ با لینکِ هنرمند و «در این پلی‌لیست‌ها» روی صفحهٔ آهنگ. پلی‌لیستِ خالی هیچ‌جا لینک یا کارت نمی‌گیرد.</li>
					<li><strong>مرتبط‌های اولویت‌دار:</strong> بلوک تازهٔ «پیشنهادهای بیشتر» با ترتیب هنرمند ← ژانر ← حال‌وهوا، بدون تکرار و بدون تکمیل با محتوای بی‌ربط؛ اگر رابطه‌ای نبود، بلوک ساخته نمی‌شود.</li>
					<li><strong>APEX Ω — چهرهٔ تازهٔ کشف موسیقی (۳.۱۶.۰):</strong> بخش‌های تازهٔ «موزیک‌ویدیوهای تازه»، «آلبوم‌های تازه»، «حال‌وهوا» و «تازه‌ترین اخبار» در صفحهٔ اصلی، همه فقط با دادهٔ واقعی و قابل خاموش‌کردن از تنظیمات. هیرو دیگر خالی نمی‌ماند (fallback «تازه‌ترین آثار»).</li>
					<li><strong>تاریخ صادقانه:</strong> کارت و صفحهٔ آهنگ تاریخ را با برچسب درست نشان می‌دهند — «تاریخ انتشار» اگر متای معتبر ثبت شده باشد، وگرنه «انتشار در سایت». هیچ تاریخی ساخته نمی‌شود و اسکیما هم با همان هم‌سان است.</li>
					<li><strong>سایر آهنگ‌های هنرمند:</strong> چهار نسخهٔ موازی در صفحهٔ آهنگ به یک تابع واحد رسیدند (اولویت تاکسونومی هنرمند، بعد متا) — نتیجه یکسان و سبک‌تر.</li>
					<li><strong>جست‌وجوی امن‌تر و شفاف‌تر:</strong> nonce اجباری با پاسخ ۴۰۳، سقف طول عبارت، برچسب نوع اثر در نتایج و پیام «جست‌وجو ناموفق بود» با دکمهٔ تلاش دوباره به‌جای بسته‌شدن بی‌صدا. صفحات نتیجهٔ جست‌وجو noindex شدند (follow باز).</li>
					<li><strong>ناوبری:</strong> زیرمنوی هدر با صفحه‌کلید و روی تبلت باز می‌شود و H1 صفحهٔ اصلی هم برای «برگهٔ ثابت» درست چاپ می‌شود.</li>
					<li><strong>ورود با شمارهٔ موبایل (بدونِ رمز):</strong> کاربر شماره را می‌دهد، کدِ ۶رقمی پیامک می‌شود و با همان وارد می‌شود؛ حساب اگر نباشد در همان لحظه ساخته می‌شود. پیامک با «ملی‌پیامک» یا هر پنلِ دیگر (وب‌هوک)، و حالتِ آزمایشی برای تست بدونِ پیامک.</li>
					<li><strong>پنلِ کاربری:</strong> علاقه‌مندی‌ها (قلب روی هر آهنگ)، پلی‌لیست با لینکِ اشتراکی، خواننده‌های دنبال‌شده با فیدِ آهنگ‌های تازه، تاریخچهٔ شنیدن، پیام‌ها و مشخصات — همه از یک پنلِ یک‌صفحه‌ای.</li>
					<li><strong>دنبال‌کردنِ خواننده:</strong> دکمه روی صفحهٔ هر خواننده با شمارندهٔ واقعی؛ آهنگ‌های تازه‌اش خودکار در پنل و در فیدِ ربات می‌آید.</li>
					<li><strong>اتصال به رباتِ آهنگ‌بان:</strong> کدِ ۸حرفی در پنل ← ارسال در تلگرام ← وصل. ربات با همان توکنِ Bearer می‌تواند پروفایل، دنبال‌شده‌ها، فید، پسندها و پلی‌لیست‌ها را بخواند و بنویسد.</li>
					<li><strong>دی‌جیِ صفحهٔ اصلی، فقط «بخش ویژه»:</strong> صفحهٔ اصلی دیگر آهنگ تصادفی پخش نمی‌کند؛ صف از همان آهنگ‌هایی ساخته می‌شود که در اسلایدرِ ویژه دست‌چین کرده‌اید (قابل خاموش‌کردن). اگر ویژه‌ای نباشد، رادیو از کل آهنگ‌ها استفاده می‌کند تا خالی نمانَد.</li>
					<li><strong>کارتِ رادیو در موبایل جمع شد:</strong> کنترل‌های حرفه‌ای (طولِ میکس، شدتِ افکت، منبع، فهرستِ من، شافل، خروجی) رفتند داخل یک بخشِ بازشوِ «تنظیماتِ دی‌جی»؛ فقط پخش، صف و نوارِ زمان بیرون مانده.</li>
					<li><strong>نوارِ زمان برعکس شد:</strong> در چیدمانِ راست‌به‌چپ، خطِ پرشدن از راست شروع می‌شود و دسته هم با آن حرکت می‌کند.</li>
					<li><strong>میکسِ تمیزتر:</strong> داکینگِ نرمِ موسیقی زیرِ وکال، آماده‌سازیِ آهنگِ بعدی قبل از پایانِ آهنگِ فعلی، جابه‌جاییِ باس در کراس‌فید (bass swap) و دُمِ اکو، و پیچِ وینیل که سرعت را جبران می‌کند.</li>
					<li><strong>هیچ معرفی‌ای بی‌نامِ سایت نیست:</strong> نامِ سایت حالا در همهٔ جمله‌های معرفی، جملهٔ «آهنگِ بعدی» و نوای کوتاهِ ایستگاه (chime) می‌آید؛ متنِ معرفی روی کارت هم نوشته می‌شود تا اگر مرورگر وکال نداشت، خوانده شود.</li>
					<li><strong>ترتیبِ هوشمندِ صف:</strong> دو آهنگِ پشتِ‌سرِهم از یک خواننده تا حدِ امکان پخش نمی‌شود.</li>
					<li><strong>رادیو ترانه یار:</strong> یک ایستگاهِ همیشه‌روشن که آهنگ‌ها را با کراس‌فید، هم‌ترازیِ سرعت و باس‌سوپ به هم می‌چسباند و صفش خودش تازه می‌شود.</li>
					<li><strong>دی‌جی در صفحهٔ ژانر و حال‌وهوا:</strong> هر ژانر/حال‌وهوا سربرگِ تصویری، آمارِ واقعی، هنرمندانِ همان بخش و یک میکسِ زندهٔ همان دسته گرفت.</li>
					<li><strong>معرفیِ صوتیِ سایت:</strong> بین آهنگ‌ها یک جملهٔ کوتاه پخش می‌شود و موسیقی زیرش کم می‌شود؛ فایلِ ضبط‌شده یا گفتارِ مرورگر، هر دو از تنظیمات.</li>
					<li><strong>«فهرست من» و «افزودن به رادیو»:</strong> روی هر آهنگ یک دکمه؛ فهرست در مرورگرِ خودِ شنونده می‌ماند و اولِ صفِ رادیو می‌نشیند.</li>
					<li><strong>تنظیماتِ تازه:</strong> بخشِ «رادیو و دی‌جی» با ۱۹ گزینه و بخشِ «حساب کاربری» با ۳۵ گزینه — منبعِ آهنگ‌ها، طولِ میکس، وکال، فاصلهٔ تکرار و کم‌کردنِ موسیقی.</li>
					<li><strong>سئوی ترم‌ها:</strong> meta description یکتا برای ژانر/حال‌وهوا + داده‌ساختاریِ CollectionPage و MusicPlaylist.</li>
					<li><strong>صفحهٔ «رادیو»:</strong> قالبِ برگهٔ آماده و شورت‌کد <code>[tara_radio]</code> برای گذاشتنِ ایستگاه در هر جا.</li>
					<li><strong>لوگو در حالت روز و شب درست نمایش داده می‌شود:</strong> لوگوی شب دیگر زیرِ لوگوی روز نمی‌افتد و فقط در حالت شب دیده می‌شود.</li>
					<li><strong>کارتِ لوگو در «تنظیمات قالب» هم آمد:</strong> همان کارتِ پیشخوان، بالای صفحهٔ تنظیمات، واکنش‌گرا و با کادرِ اندازه‌ثابت.</li>
					<li><strong>لوگوی روز و شب:</strong> دو لوگوی جدا، از همین پیشخوان آپلود می‌شود؛ اگر لوگوی شب خالی بماند، همان لوگوی روز می‌ماند.</li>
					<li><strong>بنر اسلایدر ویژه ۱۹۲۰×۸۴۰:</strong> در صفحهٔ ویرایش نوشته یک جعبهٔ تازه با انتخاب‌گرِ رسانه و راهنمای اندازه.</li>
					<li><strong>آیکون استانداردِ تمام‌صفحهٔ ویدیو</strong> (چهار گوشه) + آیکونِ «خروج» در حالت تمام‌صفحه.</li>
					<li><strong>CSS فشرده:</strong> همان فایل‌ها با نسخهٔ کم‌حجم‌تر سرو می‌شوند (−۳۸٪)؛ هیچ فایلی ترکیب نشد.</li>
					<li><strong>جست‌وجوی زنده:</strong> ناوبری با کلید بالا/پایین و Enter، کشِ نتیجه و اسکلتِ لودینگ.</li>
					<li><strong>ادامهٔ پخش:</strong> آهنگ از همان ثانیه‌ای که رها کرده بودید ادامه می‌یابد.</li>
					<li><strong>دسترسی‌پذیری:</strong> احترام به «کاهش حرکت» و خوانایی بهترِ متن‌های کم‌رنگ در حالت شب.</li>
					<li>نام قالب به «ترانه یار» تغییر کرد و پوشه به <code>taranehyar</code> آمد.</li>
					<li>فایل لایسنس رمزگذاری‌شده و هستهٔ رمزگذاری‌شده حذف شدند؛ هیچ ارتباطی با سرور بیرونی نیست.</li>
					<li>هسته از نو و خوانا نوشته شد: راه‌اندازی، دارایی‌ها، شمارش بازدید، نمایش بازدید و صفحه‌بندی.</li>
					<li>پنل تنظیمات به منوی اصلی پیشخوان آمد؛ ذخیره‌سازی همان <code>option_tree</code> ماند.</li>
					<li>صفحهٔ تنظیمات ظاهر تازه گرفت: تب‌های قرصی، کارت هر بخش و جست‌وجوی فیلد.</li>
					<li>پلیر «رادیو» تازه: یک کارت بزرگ با فهرست پخش و نوار چسبانِ پایین صفحه.</li>
					<li>صفحهٔ هنرمند مثل یک ایستگاه رادیو از نو ساخته شد (سربرگ، رادیو، آلبوم/ویدیو، مشابه‌ها).</li>
					<li>اسلایدر صفحهٔ اصلی تک‌اسلاید و تمام‌عرض شد.</li>
					<li>پنج تاکسونومی تازه: ژانر، حال‌وهوا، ترانه‌سرا، آهنگساز، تنظیم.</li>
					<li>متن «دربارهٔ سایت» از تنظیمات قابل ویرایش شد (پانوشت + صفحهٔ هنرمند).</li>
				</ul>
			</section>

			<section class="ty-card ty-card--wide">
				<h3>نقشهٔ فایل‌ها</h3>
				<ul class="ty-bullets">
					<li><code>functions.php</code> — هستهٔ خوانا: ثابت‌ها، راه‌اندازی، دارایی‌ها، بازدید، صفحه‌بندی.</li>
					<li><code>myfunctions.php</code> و <code>inc/</code> — لایهٔ اصلی: ابزارک، سئو، دیدگاه‌ها و کنترل رابط.</li>
					<li><code>inc/tara-radio.php</code> و <code>inc/tara-radio-ui.php</code> — داده، صفِ AJAX و مارکاپِ رادیو/دی‌جی.</li>
					<li><code>inc/tara-tax-hero.php</code> — سربرگِ غنی، آمار، چیپ‌ها و داده‌ساختاریِ ژانر/حال‌وهوا.</li>
					<li><code>inc/theme-options.php</code> — فهرست فیلدهای OptionTree.</li>
					<li><code>inc/admin-panel.php</code> — همین پنل (منو، آمار، سلامت).</li>
					<li><code>inc/option-tree/</code> — موتور تنظیمات (GPLv3).</li>
				</ul>
				<p class="ty-note">
					قدردانی: OptionTree، IcoFont و Owl Carousel در این قالب استفاده شده‌اند و هر یک مجوز خودشان را دارند.
				</p>
			</section>
		</div>
	</div>
	<?php
}

/* -------------------------------------------------------------------------
 * ابزارک پیشخوان وردپرس
 * ---------------------------------------------------------------------- */
function taranehyar_render_dashboard_widget() {
	if ( ! current_user_can( taranehyar_panel_capability() ) ) {
		return;
	}

	$stats = taranehyar_panel_stats();
	?>
	<div class="ty-widget" dir="rtl">
		<ul class="ty-widget__stats">
			<li><strong><?php echo esc_html( taranehyar_panel_number( $stats['posts'] ) ); ?></strong> آهنگ</li>
			<li><strong><?php echo esc_html( taranehyar_panel_number( $stats['views'] ) ); ?></strong> بازدید</li>
			<li><strong><?php echo esc_html( taranehyar_panel_number( $stats['comments'] ) ); ?></strong> دیدگاه</li>
		</ul>
		<p class="ty-widget__links">
			<a href="<?php echo esc_url( taranehyar_panel_settings_url() ); ?>">تنظیمات قالب</a>
			<span aria-hidden="true">·</span>
			<a href="<?php echo esc_url( taranehyar_panel_url() ); ?>">پنل ترانه یار</a>
		</p>
	</div>
	<?php
}
