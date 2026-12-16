<?php
/**
 * پنلِ تمام‌صفحهٔ پلیر — v4.1.0، فاز ۱
 * ==========================================================================
 * صورتِ مسئله:
 *   روی موبایل، dock فقط یک نوارِ باریک است. کاربر نمی‌تواند کاور را
 *   ببیند، زمانِ گذشته/باقی‌مانده را دقیق بخواند، یا شعر را همراهِ
 *   پخش دنبال کند. Fullscreen دقیقاً همین است.
 *
 * تصمیم‌های معماری:
 *
 *   ۱) یک پنلِ مشترک، نه یکی برای هر کارت.
 *      اگر هر کارت پنلِ خودش را می‌ساخت، با ۲۰ آهنگ در صفحه ۲۰ پنل
 *      (و ۲۰ کاورِ بزرگ) در DOM بود. یک پنل، محتوایش از Engine پر
 *      می‌شود.
 *
 *   ۲) مارک‌آپ از PHP می‌آید، نه JS.
 *      بدونِ JS هم یک کادرِ معنادار وجود دارد (اگرچه دکمه‌ها کار
 *      نمی‌کنند). با JS، همان کادر جان می‌گیرد.
 *
 *   ۳) هیچ `<audio>` در این فایل نیست.
 *      تنها مالکِ صدا Engine است. اگر این‌جا یک عنصرِ صوتی دوم باشد،
 *      دو صدا هم‌زمان پخش می‌شوند — باگِ کلاسیکِ پلیرها.
 *
 *   ۴) هیچ داده‌ای در مارک‌آپ نیست.
 *      عنوان/کاور/هنرمند از `Engine.state()` می‌آید. اگر این‌جا
 *      می‌نوشتیم، برای هر آهنگ باید پنل بازسازی می‌شد.
 * ==========================================================================
 *
 * @package Taranehyar
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! function_exists( 'tara_fullscreen_enabled' ) ) {
	/**
	 * آیا پنلِ تمام‌صفحه فعال است؟
	 *
	 * چرا `ot_get_option` و نه یک `tara_feature` تازه؟
	 * ------------------------------------------------------------------
	 * اول نوشتم `tara_feature('fullscreen_player', true)` — یک تابع
	 * که **وجود ندارد**. پیامدش این بود که کلیدِ خاموش‌کردن هرگز
	 * کار نمی‌کرد: تابعِ ناموجود، شرطِ `function_exists` را رد
	 * می‌کرد و همیشه `true` برمی‌گشت. یک سوئیچِ قلابی.
	 *
	 * قالب از قبل `ot_get_option` دارد (Options Tree) و همان
	 * الگوی جاافتاده است. اگر Options Tree نبود، `function_exists`
	 * محافظت می‌کند و پیش‌فرض «روشن» می‌ماند — چون نبودِ یک
	 * افزونه نباید قابلیت را خاموش کند.
	 *
	 * کلید: `player_fullscreen` — خاموش‌کردنش پنل را کامل برمی‌دارد
	 * (مارک‌آپ چاپ نمی‌شود، پس JS هم چیزی برای باز کردن ندارد).
	 *
	 * @return bool
	 */
	function tara_fullscreen_enabled() {
		if ( function_exists( 'ot_get_option' ) ) {
			$value = ot_get_option( 'player_fullscreen', 'on' );
			/* Options Tree مقادیرِ 'on'/'off' می‌دهد؛ رشتهٔ خالی هم
			   «خاموش» نیست — یعنی کاربر انتخاب نکرده، پس پیش‌فرض. */
			if ( 'off' === $value ) {
				return false;
			}
		}

		/**
		 * فیلترِ عمومی — تا کدی بیرون از قالب هم بتواند خاموشش کند.
		 *
		 * @param bool $enabled
		 */
		return (bool) apply_filters( 'tara_fullscreen_enabled', true );
	}
}

if ( ! function_exists( 'tara_fullscreen_markup' ) ) {
	/**
	 * مارک‌آپِ پنلِ تمام‌صفحه.
	 *
	 * @return string
	 */
	function tara_fullscreen_markup() {
		if ( ! tara_fullscreen_enabled() ) {
			return '';
		}

		ob_start();
		?>
		<div
			class="ty-fs"
			id="tara-fullscreen"
			data-tara-fs
			hidden
			dir="rtl"
			role="dialog"
			aria-modal="true"
			aria-labelledby="tara-fs-title"
			aria-describedby="tara-fs-desc"
		>
			<!-- بستن ------------------------------------------------------ -->
			<button type="button" class="ty-fs__close" data-tara-fs-close aria-label="بستنِ پخشِ تمام‌صفحه">
				<svg class="ty-fs__svg ty-fs__svg--close" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M18 6 6 18M6 6l12 12"/></svg>
			</button>

			<p class="ty-fs__sr" id="tara-fs-desc">پخشِ تمام‌صفحه. با دکمهٔ Escape ببندید.</p>

			<!-- کاور ------------------------------------------------------ -->
			<div class="ty-fs__stage">
				<div class="ty-fs__art-wrap">
					<img class="ty-fs__art" src="" alt="" width="640" height="640" data-tara-fs-art decoding="async">
					<span class="ty-fs__art-glow" aria-hidden="true"></span>
				</div>

				<div class="ty-fs__meta">
					<h2 class="ty-fs__title" id="tara-fs-title" data-tara-fs-title>—</h2>
					<p class="ty-fs__artist" data-tara-fs-artist></p>
					<a class="ty-fs__link" href="#" data-tara-fs-link hidden>صفحهٔ آهنگ</a>
				</div>

				<!-- موجِ صدا -------------------------------------------------
				     v4.1.0 — پشتِ همان input[type=range] می‌نشیند.
				     چرا پشتِ range و نه جایگزینش؟
				       range خودش LTR با کشیدن، صفحه‌کلید، و دسترس‌پذیریِ
				       کامل است. اگر آن را با div عوض می‌کردیم، باید همهٔ
				       آن را از نو می‌نوشتیم و در نهایت چیزی کمتر
				       دسترس‌پذیر می‌ساختیم. موج فقط *نمایش* است؛
				       تعامل مالِ range می‌ماند.
				     اگر Web Audio نبود، این عنصر پنهان می‌ماند و
				     همان نوارِ خطی کار می‌کند. -->
				<div class="ty-fs__wave" data-tara-fs-wave aria-hidden="true"></div>

				<!-- نوارِ پیشرفت --------------------------------------------- -->
				<div class="ty-fs__progress">
					<label class="ty-fs__sr" for="tara-fs-seek">موقعیتِ پخش</label>
					<input
						type="range"
						class="ty-fs__seek"
						id="tara-fs-seek"
						data-tara-fs-seek
						min="0"
						max="1000"
						value="0"
						step="1"
						dir="ltr"
						aria-valuetext="۰:۰۰ از ۰:۰۰"
					>
					<div class="ty-fs__times">
						<span class="ty-fs__time ty-fs__time--now" data-tara-fs-now>۰:۰۰</span>
						<span class="ty-fs__time ty-fs__time--left" data-tara-fs-left>−۰:۰۰</span>
					</div>
				</div>

				<!-- کنترل‌ها ------------------------------------------------- -->
				<div class="ty-fs__controls" role="group" aria-label="کنترلِ پخش">
					<button type="button" class="ty-fs__btn ty-fs__btn--mode" data-tara-fs-shuffle aria-label="پخش تصادفی" aria-pressed="false">
						<svg class="ty-fs__svg ty-fs__svg--shuffle" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>
					</button>

					<button type="button" class="ty-fs__btn ty-fs__btn--prev" data-tara-fs-prev aria-label="قطعهٔ قبل">
						<svg class="ty-fs__svg ty-fs__svg--prev" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 5v14"/><path d="M19 6 9 12l10 6z" fill="currentColor" stroke="none"/></svg>
					</button>

					<button type="button" class="ty-fs__btn ty-fs__btn--main" data-tara-fs-toggle data-playback-state="paused" aria-label="پخش">
						<svg class="ty-fs__svg ty-fs__svg--play" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 5.5v13L19 12z"/></svg>
						<svg class="ty-fs__svg ty-fs__svg--pause" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>
					</button>

					<button type="button" class="ty-fs__btn ty-fs__btn--next" data-tara-fs-next aria-label="قطعهٔ بعد">
						<svg class="ty-fs__svg ty-fs__svg--next" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M18 5v14"/><path d="m5 6 10 6-10 6z" fill="currentColor" stroke="none"/></svg>
					</button>

					<button type="button" class="ty-fs__btn ty-fs__btn--mode" data-tara-fs-repeat aria-label="تکرار" aria-pressed="false">
						<svg class="ty-fs__svg ty-fs__svg--repeat" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m17 2 4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3"/></svg>
						<svg class="ty-fs__svg ty-fs__svg--repeat1" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m17 2 4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3M12 11v7m-2-2h4"/></svg>
					</button>
				</div>

				<!-- ابزارها --------------------------------------------------- -->
				<div class="ty-fs__tools" role="group" aria-label="ابزارها">
					<button type="button" class="ty-fs__tool" data-tara-fs-like aria-pressed="false">
						<svg class="ty-fs__svg ty-fs__svg--heart" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20.8 8.6c0 5.2-8.8 10.4-8.8 10.4S3.2 13.8 3.2 8.6a4.4 4.4 0 0 1 8.8-1.4 4.4 4.4 0 0 1 8.8 1.4Z"/></svg>
						<span class="ty-fs__tool-label">ذخیره</span>
					</button>

					<button type="button" class="ty-fs__tool" data-tara-fs-fav aria-pressed="false">
						<svg class="ty-fs__svg ty-fs__svg--star" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m12 3 2.8 5.7 6.3.9-4.5 4.4 1.1 6.2-5.7-3-5.7 3 1.1-6.2-4.5-4.4 6.3-.9z"/></svg>
						<span class="ty-fs__tool-label">علاقه‌مندی</span>
					</button>

					<button type="button" class="ty-fs__tool" data-tara-fs-queue>
						<svg class="ty-fs__svg ty-fs__svg--list" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>
						<span class="ty-fs__tool-label">صف</span>
					</button>

					<button type="button" class="ty-fs__tool" data-tara-fs-lyrics>
						<svg class="ty-fs__svg ty-fs__svg--note" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 18V5l12-2v13"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="18" cy="16" rx="3" ry="2.5"/></svg>
						<span class="ty-fs__tool-label">شعر</span>
					</button>

					<!-- Mini Player: پنل را ببند و نوار شناور بساز. -->
					<button type="button" class="ty-fs__tool" data-tara-fs-mini>
						<svg class="ty-fs__svg ty-fs__svg--minimize" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 3v5H3m13-5v5h5M3 16h5v5m13-5h-5v5"/></svg>
						<span class="ty-fs__tool-label">کوچک</span>
					</button>
				</div>

				<!-- صدا ------------------------------------------------------- -->
				<div class="ty-fs__volume">
					<button type="button" class="ty-fs__vol-btn" data-tara-fs-mute aria-label="بی‌صدا / با صدا">
						<svg class="ty-fs__svg ty-fs__svg--volume" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>
						<svg class="ty-fs__svg ty-fs__svg--muted" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M11 5 6 9H3v6h3l5 4zM16 9l5 6m0-6-5 6"/></svg>
					</button>
					<label class="ty-fs__sr" for="tara-fs-vol">بلندی صدا</label>
					<input
						type="range"
						class="ty-fs__vol"
						id="tara-fs-vol"
						data-tara-fs-vol
						min="0"
						max="100"
						value="100"
						step="1"
						dir="ltr"
					>
				</div>
			</div>

			<!-- اعلانِ زنده -------------------------------------------------- -->
			<p class="ty-fs__sr" role="status" aria-live="polite" data-tara-fs-status></p>

			<!-- پنلِ شعر (خالی؛ با JS پر می‌شود) ------------------------------
			     ⚠ v4.1.0 — این پنل *بیرونِ* `.ty-fs__stage` است، عمداً.
			     اول داخلش بود و `position: absolute; inset: 0` فقط
			     ستونِ ۵۶۰pxِ مرحله را می‌پوشاند: در ۱۲۸۰px، دو طرفِ
			     صفحه شفاف می‌ماند و کاور و موج و اسلایدر از پشتِ متن
			     دیده می‌شدند. `position: fixed` هم حلش نکرد، چون
			     `.ty-fs__stage` هنگامِ باز شدن انیمیشنِ transform دارد
			     و هر `fixed` داخلِ یک والدِ transform‌دار نسبت به
			     همان والد حساب می‌شود، نه viewport.
			     تنها راهِ درست: از والدِ transform‌دار بیرون آمدن. -->
			<div class="ty-fs__lyrics" data-tara-fs-lyrics-panel hidden>
				<div class="ty-fs__lyrics-head">
					<h3 class="ty-fs__lyrics-title">متن آهنگ</h3>
					<button type="button" class="ty-fs__lyrics-close" data-tara-fs-lyrics-close aria-label="بستنِ متن">
						<svg class="ty-fs__svg ty-fs__svg--close" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M18 6 6 18M6 6l12 12"/></svg>
					</button>
				</div>
				<p class="ty-fs__lyrics-note" data-tara-fs-lyrics-note hidden>
					زمان‌بندی تخمینی است — متن با مدتِ آهنگ تخمین زده شده.
				</p>
				<div class="ty-fs__lyrics-body" data-tara-fs-lyrics-body></div>
			</div>
		</div>
		<?php
		return trim( (string) ob_get_clean() );
	}
}

if ( ! function_exists( 'tara_fullscreen_print' ) ) {
	/**
	 * چاپِ پنل در پاصفحه.
	 *
	 * @return void
	 */
	function tara_fullscreen_print() {
		/* فقط یک‌بار — حتی اگر چند بخش صفحه تابع را صدا بزنند. */
		static $done = false;
		if ( $done ) {
			return;
		}
		$done = true;

		$html = tara_fullscreen_markup();
		if ( '' === $html ) {
			return;
		}

		echo $html; // phpcs:ignore WordPress.Security.EscapeOutput -- escape در تابع
	}
}

if ( function_exists( 'add_action' ) ) {
	add_action( 'wp_footer', 'tara_fullscreen_print', 26 );
}
