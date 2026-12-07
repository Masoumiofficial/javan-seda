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
				<span class="ty-icon-close" aria-hidden="true"></span>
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
						<span class="ty-icon-shuffle" aria-hidden="true"></span>
					</button>

					<button type="button" class="ty-fs__btn ty-fs__btn--prev" data-tara-fs-prev aria-label="قطعهٔ قبل">
						<span class="ty-icon-prev" aria-hidden="true"></span>
					</button>

					<button type="button" class="ty-fs__btn ty-fs__btn--main" data-tara-fs-toggle aria-label="پخش / توقف">
						<span class="ty-icon-play" aria-hidden="true"></span>
						<span class="ty-icon-pause" aria-hidden="true"></span>
					</button>

					<button type="button" class="ty-fs__btn ty-fs__btn--next" data-tara-fs-next aria-label="قطعهٔ بعد">
						<span class="ty-icon-next" aria-hidden="true"></span>
					</button>

					<button type="button" class="ty-fs__btn ty-fs__btn--mode" data-tara-fs-repeat aria-label="تکرار" aria-pressed="false">
						<span class="ty-icon-repeat" aria-hidden="true"></span>
						<span class="ty-icon-repeat1" aria-hidden="true"></span>
					</button>
				</div>

				<!-- ابزارها --------------------------------------------------- -->
				<div class="ty-fs__tools" role="group" aria-label="ابزارها">
					<button type="button" class="ty-fs__tool" data-tara-fs-like aria-pressed="false">
						<span class="ty-icon-heart" aria-hidden="true"></span>
						<span class="ty-fs__tool-label">ذخیره</span>
					</button>

					<button type="button" class="ty-fs__tool" data-tara-fs-fav aria-pressed="false">
						<span class="ty-icon-star" aria-hidden="true"></span>
						<span class="ty-fs__tool-label">علاقه‌مندی</span>
					</button>

					<button type="button" class="ty-fs__tool" data-tara-fs-queue>
						<span class="ty-icon-list" aria-hidden="true"></span>
						<span class="ty-fs__tool-label">صف</span>
					</button>

					<button type="button" class="ty-fs__tool" data-tara-fs-share>
						<span class="ty-icon-share" aria-hidden="true"></span>
						<span class="ty-fs__tool-label">اشتراک</span>
					</button>

					<button type="button" class="ty-fs__tool" data-tara-fs-lyrics>
						<span class="ty-icon-note" aria-hidden="true"></span>
						<span class="ty-fs__tool-label">شعر</span>
					</button>

					<!-- v4.1.0 — Mini Player: پنل را ببند و یک نوارِ شناور بساز.
					     چرا این‌جا؟ چون در dock جایی برای دکمهٔ تازه نمانده
					     (۱۲ ناحیه) و «کوچک‌کردن» طبیعی‌ترین جای ممکن بعد از
					     تمام‌صفحه است. -->
					<button type="button" class="ty-fs__tool" data-tara-fs-mini>
						<span class="ty-icon-expand" aria-hidden="true"></span>
						<span class="ty-fs__tool-label">کوچک</span>
					</button>
				</div>

				<!-- صدا ------------------------------------------------------- -->
				<div class="ty-fs__volume">
					<button type="button" class="ty-fs__vol-btn" data-tara-fs-mute aria-label="بی‌صدا / با صدا">
						<span class="ty-icon-vol" aria-hidden="true"></span>
						<span class="ty-icon-muted" aria-hidden="true"></span>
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
						<span class="ty-icon-close" aria-hidden="true"></span>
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
