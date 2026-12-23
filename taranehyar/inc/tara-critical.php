<?php
/**
 * inc/tara-critical.php — «لایه تضمینی» ظاهر و جست‌وجوی زنده (v3.7.6)
 * ==========================================================================
 * چرا این فایل؟ در سایت کاربر، فایل‌های `css/tara-ui.css` و `js/tara-player.js`
 * به صفحه نمی‌رسیدند (کش/ترکیب/فیلتر دارایی‌ها) و در نتیجه: کادر جست‌وجو بد
 * دیده می‌شد، شناسنامه همان کادر سفید قبلی بود، چیپ‌های ژانر/حال‌وهوا استایل
 * نداشتند، مود شب ظاهر صفحه را عوض نمی‌کرد و پلیر کار نمی‌کرد. در همه این‌ها
 * فقط کد **درون‌خطی** اثر می‌گذاشت.
 *
 * این فایل سه کار می‌کند:
 *   ۱) یک بلوک CSS کوچک و ضروری را در `wp_head` چاپ می‌کند (همیشه اثر دارد).
 *   ۲) اگر فایل‌های CSS/JS قالب چاپ نشده باشند، خودش تگ <link>/<script> را
 *      مستقیم می‌نویسد (بدون تکرار اگر قبلا چاپ شده باشند).
 *   ۳) جست‌وجوی زنده AJAX را (بدون نیاز به افزونه) راه می‌اندازد؛ اگر افزونه
 *      SearchWP فعال باشد، دست به کارش نمی‌شود.
 *
 * همه این‌ها فقط در بخش عمومی سایت اجرا می‌شوند.
 *
 * @package Taranehyar
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/* -------------------------------------------------------------------------
 * ۱) CSS ضروری — درون‌خطی
 * ---------------------------------------------------------------------- */

/*
 * بوتِ مود شب — v4.0.1 (بازنویسی)
 * ----------------------------------------------------------------------
 * ⚠ در ۴.۰.۰ این‌جا یک `document.location.reload()` بود. اگر کوکی
 * ذخیره نمی‌شد (مرورگرِ خصوصی، مسدودبودنِ کوکی، کشِ CDN)، **هر
 * بارگذاری یک رفرشِ اضافه** می‌شد. کاربر گزارش داد «باید یک‌بار
 * رفرش کنی تا کامل بیاید» و «سایت کند شده» — هر دو یک ریشه داشتند.
 *
 * معماریِ تازه — چرا این‌طور:
 *   CSSِ مود شب حالا **همیشه** در صفحه هست (نه شرطی با کوکی). فقط
 *   فعال‌سازی‌اش با attribute روی <html> است که این اسکریپت می‌گذارد.
 *   یعنی:
 *     • هیچ رفرشی لازم نیست
 *     • هیچ فلشی نیست (attribute قبل از رندرِ بدنه ست می‌شود)
 *     • کوکی هیچ نقشی در رندر ندارد، پس مسدودبودنش بی‌اثر است
 *
 *   هزینه: ~۴٬۵۹۵ بایت CSS که پس از gzip ~۷۰۰ بایت است. در عوض یک
 *   رفرشِ کاملِ صفحه (~۲۰۰KB) حذف می‌شود.
 *
 * نکته: تابعِ `tara_night_mode_on()` در همین نسخه حذف شد — بعد از
 * همیشه‌چاپ‌شدنِ CSS، هیچ‌جا استفاده‌ای نداشت.
 */
if ( ! function_exists( 'tara_night_boot' ) ) {
	function tara_night_boot() {
		if ( is_admin() ) {
			return;
		}
		?>
		<script id="tara-night-boot">
		(function () {
			var d = document.documentElement;
			var on = false;
			try {
				var ls = window.localStorage.getItem('tara-night');
				if (ls === '1') {
					on = true;
				} else if (ls !== '0') {
					/* بدونِ مقدار در localStorage: کوکی را هم ببین
					   (کاربرِ نسخهٔ قبل یا دستگاهِ دیگر) */
					on = /(?:^|;\s*)tara_night=1(?:;|$)/.test(document.cookie);
				}
			} catch (e) {
				/* localStorage در حالتِ خصوصی می‌تواند throw کند */
				try { on = /(?:^|;\s*)tara_night=1(?:;|$)/.test(document.cookie); } catch (e2) {}
			}
			if (on) {
				/* همان لحظه، قبل از رندرِ <body> — بدونِ هیچ رفرشی */
				d.setAttribute('data-tara-night', '1');
			} else {
				/* اگر از قبل ست شده بود (مثلاً کشِ صفحه)، پاکش کن */
				d.removeAttribute('data-tara-night');
			}
		})();
		</script>
		<?php
	}
	add_action( 'wp_head', 'tara_night_boot', 1 );
}

if ( ! function_exists( 'tara_critical_css' ) ) {
	function tara_critical_css() {
		$ui = defined( 'TARANEHYAR_URI' ) ? TARANEHYAR_URI : get_template_directory_uri();
		?>
		<style id="tara-critical-css">
		/* ---------- کادر جست‌وجوی سربرگ + نتایج زنده ---------- */
		/* v3.7.7 — کادر جست‌وجو: ساده‌تر و «خاص‌تر»، و هم‌رنگ با مود روشن/تاریک.
		   قبلا کادر سفید ثابت با دکمه بنفش تمام‌قد بود؛ در مود شب سفید
		   می‌ماند و با سربرگ تیره تضاد داشت. حالا یک کپسول نرم است با دکمه
		   دایره‌ای کوچک و حالت‌های رنگ جدا برای روز و شب. */
		#searches { position: relative !important; display: flex !important; align-items: center;
			gap: 2px; width: 224px; height: 36px; margin: 3px 12px 0 0; padding: 0 3px 0 0;
			border-radius: 999px; border: 1px solid rgba(17, 24, 39, .10);
			background: #f2f1f7; overflow: visible !important;
			box-shadow: inset 0 1px 0 rgba(255, 255, 255, .7);
			transition: border-color .16s ease, background .16s ease, box-shadow .16s ease; }
		#searches:focus-within { background: #fff; border-color: rgba(109, 40, 217, .55);
			box-shadow: 0 0 0 3px rgba(109, 40, 217, .13); }
		#searches #lsds, #searches .searchfield { position: static !important; flex: 1 1 auto;
			width: auto !important; min-width: 0; height: 34px; padding: 0 14px !important;
			border: 0 !important; border-radius: 0; background: transparent !important;
			color: #16121f !important; font-size: 12.5px; text-indent: 0 !important;
			text-align: right; direction: rtl; box-shadow: none !important; }
		#searches #lsds::placeholder, #searches .searchfield::placeholder {
			color: #8b8899 !important; opacity: 1; font-weight: 500; }
		#searches button { flex: 0 0 30px; width: 30px; height: 30px; line-height: 30px;
			float: none; border: 0; border-radius: 50%;
			background: linear-gradient(135deg, #4c1d95, #6d28d9) !important; color: #fff !important;
			font-size: 13px; cursor: pointer; box-shadow: 0 4px 10px -6px rgba(76, 29, 149, .9); }
		#searches button:hover { background: #4c1d95 !important; }
		@media (max-width: 600px) { #searches { width: 176px; } }

		#tara-search-results { position: absolute; z-index: 100000; top: calc(100% + 10px);
			left: 0; right: auto; width: 330px; max-width: calc(100vw - 16px); box-sizing: border-box;
			max-height: min(65vh, 520px); overflow-x: hidden; overflow-y: auto; overflow-wrap: anywhere;
			display: none; border: 1px solid #e6e4ef;
			border-radius: 16px; background: #fff; box-shadow: 0 24px 44px -22px rgba(17, 16, 28, .55);
			direction: rtl; text-align: right; }
		#tara-search-results.is-open { display: block; }
		#tara-search-results .tara-sr__head { padding: 8px 12px; border-bottom: 1px solid #f1eff8;
			font-size: 11px; font-weight: 700; color: #6b6a7b; }
		#tara-search-results a.tara-sr__row { display: flex; gap: 9px; align-items: center;
			padding: 8px 10px; text-decoration: none; color: #1d1b29; }
		#tara-search-results a.tara-sr__row:hover { background: #faf8ff; }
		#tara-search-results .tara-sr__row img { width: 40px; height: 40px; border-radius: 10px;
			object-fit: cover; flex: 0 0 40px; background: #f1ecff; }
		#tara-search-results .tara-sr__t { display: block; font-size: 12.5px; font-weight: 700;
			line-height: 1.6; }
		#tara-search-results .tara-sr__a { display: block; font-size: 11px; color: #7a7790; }
		#tara-search-results .tara-sr__row > span:last-child { min-width: 0; }
		#tara-search-results .tara-sr__empty { padding: 12px; font-size: 12px; color: #56536b; }
		/* v3.16.0 — برچسب نوع اثر و دکمه تلاش دوباره در حالت خطا */
		#tara-search-results .tara-sr__type { display: inline-block; margin-top: 3px; padding: 1px 8px;
			border-radius: 999px; background: #eef3ff; color: #195adb; font-size: 10.5px; font-weight: 700; }
		#tara-search-results .tara-sr__empty--err { color: #7a2c2c; }
		#tara-search-results .tara-sr__retry { margin-inline-start: 6px; padding: 3px 10px; border: 1px solid currentColor;
			border-radius: 999px; background: transparent; color: inherit; font: inherit; font-weight: 700; cursor: pointer; }
		#tara-search-results a.tara-sr__row.is-active,
		#tara-search-results a.tara-sr__row:hover { background: #f4f1ff; }
		#tara-search-results .tara-sr__a { color: #615e78; }

		/* v3.8.3 — اسکلت لودینگ: تا رسیدن پاسخ، ردیف‌های خاکستری متحرک
		   با همان ارتفاع نتیجه واقعی، تا کادر نپرد و کاربر بداند چیزی در راه است.
		   با prefers-reduced-motion انیمیشن خاموش می‌شود. */
		#tara-search-results .tara-sr__row.is-skeleton { pointer-events: none; }
		#tara-search-results .tara-sr__sk-lines { display: grid; gap: 7px; flex: 1 1 auto; }
		#tara-search-results .tara-sr__sk { display: block; height: 11px; border-radius: 6px;
			background: linear-gradient(90deg, #eeeaf6 0%, #f7f5fc 40%, #eeeaf6 80%);
			background-size: 220% 100%; animation: tara-sk 1.15s linear infinite; }
		#tara-search-results .tara-sr__sk--img { width: 40px; height: 40px; flex: 0 0 40px; border-radius: 10px; }
		#tara-search-results .tara-sr__sk--sm { width: 55%; height: 9px; }
		@keyframes tara-sk { from { background-position: 120% 0; } to { background-position: -120% 0; } }
		@media (prefers-reduced-motion: reduce) {
			#tara-search-results .tara-sr__sk { animation: none !important; }
		}
		/* ---------- متنِ ترانه: تا رسیدنِ CSS کامل باز نماند ----------
		   ⚠ v4.1.6 — این تنها قاعده‌ای است که از دورِ ۴.۱.۵ می‌ماند،
		   و دلیلش هنوز معتبر است: اگر `max-height` تا رسیدنِ
		   `style.css` نباشد، جعبه **کامل باز** است، پس
		   `scrollHeight == clientHeight` می‌شود. اسکریپت نتیجه می‌گیرد
		   «متن کوتاه است» و دکمهٔ «بیشتر بخوانید» را پنهان می‌کند. بعد
		   CSS می‌رسد و متن جمع می‌شود، ولی دیگر اندازه‌گیری نمی‌شود.

		   بقیهٔ قاعده‌های آن دور (چیپ/شبکه/نوار) حذف شدند — آن‌ها بر
		   پایهٔ تشخیصِ غلطِ FOUC نوشته شده بودند و خودشان چیدمان را
		   خراب می‌کردند. چیدمانِ فهرستِ هنرمندان حالا در style.css
		   است و با `check-artist-grid.mjs` سنجیده می‌شود. */
		.music_lyrics_text.is-folded {
			max-height: calc(4em * 2.15 + 18px); overflow: hidden;
		}

		/* ---------- شناسنامه آهنگ: بدون کادر سفید ---------- */
		.ab-credits.ab-credits { border: 0 !important; border-radius: 0 !important;
			background: transparent !important; box-shadow: none !important; padding: 0 !important; }
		.ab-credits.ab-credits .ab-credit { background: transparent !important; }
		.ab-credits.ab-credits .ab-credit__k { color: #6b7280; font-size: 11px; }
		.ab-credits.ab-credits .ab-credit__v { color: #16121f; }
		/* ---------- چیپ‌های ژانر/حال‌وهوا و ردیف شناسه ---------- */
		.ty-single-meta { display: flex !important; flex-wrap: wrap; gap: 10px 18px;
			align-items: center; margin: 10px 0 2px; padding: 0 !important;
			border: 0 !important; background: transparent !important; }
		.ty-chips { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 6px; }
		.ty-chip { display: inline-flex; align-items: center; gap: 5px; padding: 4px 11px;
			border-radius: 999px; border: 1px solid #e3dcf7; background: #f7f5ff;
			color: #4c1d95 !important; font-size: 11.5px; font-weight: 700;
			line-height: 1.7; text-decoration: none !important; }
		.ty-chip:hover { background: #efe9ff; }
		.ty-single-meta .ty-chip { font-size: 12px; padding: 5px 13px; }
		.tarlanweb_post_ft { float: none !important; display: inline-flex; align-items: center;
			gap: 5px; height: auto; line-height: 1.9; margin: 0 0 0 16px; font-size: 12px; }
		header .tarlanweb_post_ft i { font-size: 14px; color: #6d28d9; }
		/* ---------- دکمه «بالا» ---------- */
		.top_page { display: flex !important; align-items: center; justify-content: center;
			opacity: 0; visibility: hidden; transform: translateY(6px);
			transition: opacity .2s ease, transform .2s ease, visibility .2s; }
		.top_page.is-shown { opacity: 1; visibility: visible; transform: none; }
		/* ---------- پلیر: پیام خطای خوانا ---------- */
		.ty-player__error { color: #b91c1c; font-size: 12px; }
		/* ---------- مود شب (مستقل از متغیرهای پوسته) ----------
		   v4.0.1 — همیشه چاپ می‌شود، نه فقط با کوکی.
		   دلیل: نسخهٔ ۴.۰.۰ این بلوک را شرطی کرده بود و برای هم‌گام‌کردنِ
		   رندر با انتخابِ کاربر، در wp_head یک location.reload() گذاشته
		   بود. اگر کوکی ذخیره نمی‌شد، هر بارگذاری یک رفرشِ اضافه می‌شد.
		   کاربر: «باید یک‌بار رفرش کنی تا کامل بیاید» + «سایت کند شده».
		   حالا CSS همیشه هست و فقط attribute روی <html> تعیین می‌کند
		   کدام قاعده فعال باشد. هیچ رفرشی لازم نیست.
		   هزینه: ~۴٬۵۹۵ B خام · ~۷۰۰ B با gzip — در برابر یک رفرشِ
		   ~۲۰۰KB. معامله سود دارد. */
		body.night, html[data-tara-night="1"] body { background: #101014 !important; color: #ecebf3 !important; }
		body.night #header, html[data-tara-night="1"] #header { background: #17171d !important; }
		body.night #footer, html[data-tara-night="1"] #footer { background: #0b0b0e !important; }
		body.night a, html[data-tara-night="1"] a { color: #d9d6ee; }
		body.night .single_posts, body.night .songs_post, body.night .artist_box_tarlanweb,
		body.night .related_posts, body.night .single_content_box, body.night .music_box_player,
		body.night .tarlanweb_side_box, body.night .song_boxs,
		html[data-tara-night="1"] .single_posts, html[data-tara-night="1"] .songs_post,
		html[data-tara-night="1"] .artist_box_tarlanweb, html[data-tara-night="1"] .single_content_box,
		html[data-tara-night="1"] .tarlanweb_side_box, html[data-tara-night="1"] .song_boxs {
			background: #191920 !important; color: #ecebf3 !important; box-shadow: none !important;
		}
		body.night .liner, html[data-tara-night="1"] .liner { border-color: rgba(255, 255, 255, .12) !important; }
		body.night h1, body.night h2, body.night h3, body.night .songs_title_box a,
		html[data-tara-night="1"] h1, html[data-tara-night="1"] h2, html[data-tara-night="1"] h3 {
			color: #f4f2ff !important;
		}
		/* ---------- کادر جست‌وجوی سربرگ + نتایج زنده ---------- */
		/* مود شب: شیشه نیمه‌شفاف روی سربرگ تیره */
		body.night #searches, html[data-tara-night="1"] #searches {
			border-color: rgba(255, 255, 255, .14) !important;
			background: rgba(255, 255, 255, .07) !important;
			box-shadow: inset 0 1px 0 rgba(255, 255, 255, .05); }
		body.night #searches:focus-within, html[data-tara-night="1"] #searches:focus-within {
			background: rgba(255, 255, 255, .12) !important;
			border-color: rgba(196, 181, 253, .6) !important;
			box-shadow: 0 0 0 3px rgba(167, 139, 250, .16); }
		body.night #searches #lsds, body.night #searches .searchfield,
		html[data-tara-night="1"] #searches #lsds, html[data-tara-night="1"] #searches .searchfield {
			background: transparent !important; color: #f4f2ff !important; }
		body.night #searches #lsds::placeholder, body.night #searches .searchfield::placeholder,
		html[data-tara-night="1"] #searches #lsds::placeholder,
		html[data-tara-night="1"] #searches .searchfield::placeholder {
			color: rgba(255, 255, 255, .55) !important; }
		body.night #tara-search-results, html[data-tara-night="1"] #tara-search-results {
			border-color: rgba(255, 255, 255, .12); background: #1c1b24;
			box-shadow: 0 24px 44px -22px rgba(0, 0, 0, .8); }
		body.night #tara-search-results .tara-sr__head,
		html[data-tara-night="1"] #tara-search-results .tara-sr__head {
			border-color: rgba(255, 255, 255, .08); color: rgba(255, 255, 255, .6); }
		body.night #tara-search-results a.tara-sr__row,
		html[data-tara-night="1"] #tara-search-results a.tara-sr__row { color: #eee9ff; }
		body.night #tara-search-results a.tara-sr__row:hover,
		html[data-tara-night="1"] #tara-search-results a.tara-sr__row:hover {
			background: rgba(255, 255, 255, .06); }
		body.night #tara-search-results .tara-sr__type,
		html[data-tara-night="1"] #tara-search-results .tara-sr__type { background: rgba(25,90,219,.28); color: #c9d8ff; }
		body.night #tara-search-results .tara-sr__empty--err,
		html[data-tara-night="1"] #tara-search-results .tara-sr__empty--err { color: #ffbdbd; }
		body.night #tara-search-results a.tara-sr__row.is-active,
		html[data-tara-night="1"] #tara-search-results a.tara-sr__row.is-active { background: rgba(255, 255, 255, .10); }
		body.night #tara-search-results .tara-sr__a,
		body.night #tara-search-results .tara-sr__empty,
		html[data-tara-night="1"] #tara-search-results .tara-sr__a,
		html[data-tara-night="1"] #tara-search-results .tara-sr__empty { color: #b9b6cd; }
		body.night #tara-search-results .tara-sr__sk,
		html[data-tara-night="1"] #tara-search-results .tara-sr__sk {
			background: linear-gradient(90deg, rgba(255,255,255,.08) 0%, rgba(255,255,255,.16) 40%, rgba(255,255,255,.08) 80%);
			background-size: 220% 100%; }
		/* ---------- شناسنامه آهنگ: بدون کادر سفید ---------- */
		.ab-credits.ab-credits { border: 0 !important; border-radius: 0 !important;
			background: transparent !important; box-shadow: none !important; padding: 0 !important; }
		.ab-credits.ab-credits .ab-credit { background: transparent !important; }
		.ab-credits.ab-credits .ab-credit__k { color: #6b7280; font-size: 11px; }
		.ab-credits.ab-credits .ab-credit__v { color: #16121f; }
		/* ---------- چیپ‌های ژانر/حال‌وهوا و ردیف شناسه ---------- */
		.ty-single-meta { display: flex !important; flex-wrap: wrap; gap: 10px 18px;
			align-items: center; margin: 10px 0 2px; padding: 0 !important;
			border: 0 !important; background: transparent !important; }
		.ty-chips { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 6px; }
		.ty-chip { display: inline-flex; align-items: center; gap: 5px; padding: 4px 11px;
			border-radius: 999px; border: 1px solid #e3dcf7; background: #f7f5ff;
			color: #4c1d95 !important; font-size: 11.5px; font-weight: 700;
			line-height: 1.7; text-decoration: none !important; }
		.ty-chip:hover { background: #efe9ff; }
		.ty-single-meta .ty-chip { font-size: 12px; padding: 5px 13px; }
		.tarlanweb_post_ft { float: none !important; display: inline-flex; align-items: center;
			gap: 5px; height: auto; line-height: 1.9; margin: 0 0 0 16px; font-size: 12px; }
		header .tarlanweb_post_ft i { font-size: 14px; color: #6d28d9; }
		/* ---------- دکمه «بالا» ---------- */
		.top_page { display: flex !important; align-items: center; justify-content: center;
			opacity: 0; visibility: hidden; transform: translateY(6px);
			transition: opacity .2s ease, transform .2s ease, visibility .2s; }
		.top_page.is-shown { opacity: 1; visibility: visible; transform: none; }
		/* ---------- پلیر: پیام خطای خوانا ---------- */
		.ty-player__error { color: #b91c1c; font-size: 12px; }
		/* ---------- مود شب (مستقل از متغیرهای پوسته) ----------
		   v4.0.1 — همیشه چاپ می‌شود، نه فقط با کوکی.
		   دلیل: نسخهٔ ۴.۰.۰ این بلوک را شرطی کرده بود و برای هم‌گام‌کردنِ
		   رندر با انتخابِ کاربر، در wp_head یک location.reload() گذاشته
		   بود. اگر کوکی ذخیره نمی‌شد، هر بارگذاری یک رفرشِ اضافه می‌شد.
		   کاربر: «باید یک‌بار رفرش کنی تا کامل بیاید» + «سایت کند شده».
		   حالا CSS همیشه هست و فقط attribute روی <html> تعیین می‌کند
		   کدام قاعده فعال باشد. هیچ رفرشی لازم نیست.
		   هزینه: ~۴٬۵۹۵ B خام · ~۷۰۰ B با gzip — در برابر یک رفرشِ
		   ~۲۰۰KB. معامله سود دارد. */
		body.night, html[data-tara-night="1"] body { background: #101014 !important; color: #ecebf3 !important; }
		body.night #header, html[data-tara-night="1"] #header { background: #17171d !important; }
		body.night #footer, html[data-tara-night="1"] #footer { background: #0b0b0e !important; }
		body.night a, html[data-tara-night="1"] a { color: #d9d6ee; }
		body.night .single_posts, body.night .songs_post, body.night .artist_box_tarlanweb,
		body.night .related_posts, body.night .single_content_box, body.night .music_box_player,
		body.night .tarlanweb_side_box, body.night .song_boxs,
		html[data-tara-night="1"] .single_posts, html[data-tara-night="1"] .songs_post,
		html[data-tara-night="1"] .artist_box_tarlanweb, html[data-tara-night="1"] .single_content_box,
		html[data-tara-night="1"] .tarlanweb_side_box, html[data-tara-night="1"] .song_boxs {
			background: #191920 !important; color: #ecebf3 !important; box-shadow: none !important;
		}
		body.night .liner, html[data-tara-night="1"] .liner { border-color: rgba(255, 255, 255, .12) !important; }
		body.night h1, body.night h2, body.night h3, body.night .songs_title_box a,
		html[data-tara-night="1"] h1, html[data-tara-night="1"] h2, html[data-tara-night="1"] h3 {
			color: #f4f2ff !important;
		}
		/* ---------- کادر جست‌وجوی سربرگ + نتایج زنده ---------- */
		/* مود شب: شیشه نیمه‌شفاف روی سربرگ تیره */
		body.night #searches, html[data-tara-night="1"] #searches {
			border-color: rgba(255, 255, 255, .14) !important;
			background: rgba(255, 255, 255, .07) !important;
			box-shadow: inset 0 1px 0 rgba(255, 255, 255, .05); }
		body.night #searches:focus-within, html[data-tara-night="1"] #searches:focus-within {
			background: rgba(255, 255, 255, .12) !important;
			border-color: rgba(196, 181, 253, .6) !important;
			box-shadow: 0 0 0 3px rgba(167, 139, 250, .16); }
		body.night #searches #lsds, body.night #searches .searchfield,
		html[data-tara-night="1"] #searches #lsds, html[data-tara-night="1"] #searches .searchfield {
			background: transparent !important; color: #f4f2ff !important; }
		body.night #searches #lsds::placeholder, body.night #searches .searchfield::placeholder,
		html[data-tara-night="1"] #searches #lsds::placeholder,
		html[data-tara-night="1"] #searches .searchfield::placeholder {
			color: rgba(255, 255, 255, .55) !important; }
		body.night #tara-search-results, html[data-tara-night="1"] #tara-search-results {
			border-color: rgba(255, 255, 255, .12); background: #1c1b24;
			box-shadow: 0 24px 44px -22px rgba(0, 0, 0, .8); }
		body.night #tara-search-results .tara-sr__head,
		html[data-tara-night="1"] #tara-search-results .tara-sr__head {
			border-color: rgba(255, 255, 255, .08); color: rgba(255, 255, 255, .6); }
		body.night #tara-search-results a.tara-sr__row,
		html[data-tara-night="1"] #tara-search-results a.tara-sr__row { color: #eee9ff; }
		body.night #tara-search-results a.tara-sr__row:hover,
		html[data-tara-night="1"] #tara-search-results a.tara-sr__row:hover {
			background: rgba(255, 255, 255, .06); }
		body.night #tara-search-results .tara-sr__type,
		html[data-tara-night="1"] #tara-search-results .tara-sr__type { background: rgba(25,90,219,.28); color: #c9d8ff; }
		body.night #tara-search-results .tara-sr__empty--err,
		html[data-tara-night="1"] #tara-search-results .tara-sr__empty--err { color: #ffbdbd; }
		body.night #tara-search-results a.tara-sr__row.is-active,
		html[data-tara-night="1"] #tara-search-results a.tara-sr__row.is-active { background: rgba(255, 255, 255, .10); }
		body.night #tara-search-results .tara-sr__a,
		body.night #tara-search-results .tara-sr__empty,
		html[data-tara-night="1"] #tara-search-results .tara-sr__a,
		html[data-tara-night="1"] #tara-search-results .tara-sr__empty { color: #b9b6cd; }
		body.night #tara-search-results .tara-sr__sk,
		html[data-tara-night="1"] #tara-search-results .tara-sr__sk {
			background: linear-gradient(90deg, rgba(255,255,255,.08) 0%, rgba(255,255,255,.16) 40%, rgba(255,255,255,.08) 80%);
			background-size: 220% 100%; }
		/* ---------- شناسنامه آهنگ: بدون کادر سفید ---------- */
		body.night .ab-credits.ab-credits .ab-credit__v { color: #f2f0ff; }
		body.night .ab-credits.ab-credits .ab-credit__k { color: rgba(255, 255, 255, .62); }
		/* ---------- چیپ‌های ژانر/حال‌وهوا و ردیف شناسه ---------- */
		body.night .ty-chip { border-color: #3a3550; background: rgba(255, 255, 255, .07); color: #d9d3ff !important; }
		/* ---------- دکمه «بالا» ---------- */
		/* ---------- پلیر: پیام خطای خوانا ---------- */
		</style>
		<?php
	}
	add_action( 'wp_head', 'tara_critical_css', 100 );
}

/* -------------------------------------------------------------------------
 * ۲) نگهبان دارایی‌ها — اگر enqueue چاپ نشد، مستقیم می‌نویسیم
 * ---------------------------------------------------------------------- */
if ( ! function_exists( 'tara_assets_guard_css' ) ) {
	function tara_assets_guard_css() {
		if ( is_admin() ) {
			return;
		}

		/* v3.7.8 — همان فهرست وابسته‌به‌صفحه `tara_asset_styles()` تا نگهبان با
		   enqueue هم‌گام بماند؛ وگرنه CSSهایی که عمدا بار نمی‌شوند، همین‌جا
		   دوباره چاپ می‌شدند و بهینه‌سازی بی‌اثر می‌ماند. */
		$css = function_exists( 'tara_asset_styles' )
			? tara_asset_styles()
			: array(
				'taranehyar-ui'     => '/css/tara-ui.css',
				'taranehyar-home'   => '/css/tara-home.css',
				'taranehyar-artist' => '/css/tara-artist.css',
			);

		foreach ( $css as $handle => $rel ) {
			if ( wp_style_is( $handle, 'done' ) ) {
				continue;
			}
			$file = TARANEHYAR_DIR . $rel;
			if ( ! file_exists( $file ) ) {
				continue;
			}
			$ver = TARANEHYAR_VERSION . '.' . filemtime( $file );
			echo '<link rel="stylesheet" id="' . esc_attr( $handle . '-direct' ) . '" href="'
				. esc_url( TARANEHYAR_URI . $rel . '?ver=' . $ver ) . '" media="all" />' . "\n";
		}
	}
	add_action( 'wp_head', 'tara_assets_guard_css', 98 );
}

if ( ! function_exists( 'tara_assets_guard_js' ) ) {
	function tara_assets_guard_js() {
		if ( is_admin() || wp_script_is( 'taranehyar-player', 'done' ) ) {
			return;
		}
		/* همان شرط enqueue را در fallback هم اعمال می‌کنیم؛ بدون این بررسی،
		   پلیر در همهٔ صفحه‌های عمومی، حتی جست‌وجو و ۴۰۴، چاپ می‌شد. */
		if ( function_exists( 'tara_page_needs_player' ) && ! tara_page_needs_player() ) {
			return;
		}
		$file = TARANEHYAR_DIR . '/js/tara-player.js';
		if ( ! file_exists( $file ) ) {
			return;
		}
		$ver = TARANEHYAR_VERSION . '.' . filemtime( $file );
		echo '<script id="taranehyar-player-direct" src="'
			. esc_url( TARANEHYAR_URI . '/js/tara-player.js?ver=' . $ver ) . '"></script>' . "\n";
	}
	add_action( 'wp_footer', 'tara_assets_guard_js', 97 );
}

/* -------------------------------------------------------------------------
 * ۳) جست‌وجوی زنده AJAX (بدون افزونه)
 * ---------------------------------------------------------------------- */
if ( ! function_exists( 'tara_search_text_slice' ) ) {
	/** برش تعداد نویسه‌های UTF-8 مشخص، مستقل از افزونهٔ mbstring. */
	function tara_search_text_slice( $text, $length ) {
		$text   = (string) $text;
		$length = max( 0, (int) $length );
		if ( 0 === $length ) {
			return '';
		}

		$matched = preg_match( '/^.{0,' . $length . '}/us', $text, $match );
		return false !== $matched ? $match[0] : substr( $text, 0, $length );
	}
}

if ( ! function_exists( 'tara_search_text_length' ) ) {
	/** شمارش نویسه‌های UTF-8 مستقل از وجود یا پیاده‌سازی mbstring. */
	function tara_search_text_length( $text ) {
		$length = preg_match_all( '/./us', (string) $text );
		return false !== $length ? $length : strlen( (string) $text );
	}
}

if ( ! function_exists( 'tara_ajax_search' ) ) {
	/**
	 * خروجی JSON جست‌وجو برای دراپ‌داون سربرگ.
	 */
	function tara_ajax_search() {
		/* v3.16.0 — اعتبارسنجی **قاطع** nonce.
		   پیش از این آرگومان سوم `false` بود: nonce نامعتبر فقط «هشدار» می‌داد و
		   درخواست ادامه می‌یافت. حالا درخواست بدون nonce معتبر با خطای 403 و
		   پیام JSON رد می‌شود. این endpoint فقط‌خواندنی است، ولی پرهزینه است
		   (کوئری جست‌وجو) و باید مثل بقیه endpointها محافظت شود. */
		if ( ! check_ajax_referer( 'tara_search', 'nonce', false ) ) {
			wp_send_json_error( array( 'message' => 'نشست شما منقضی شده است؛ صفحه را دوباره بارگذاری کنید.' ), 403 );
		}

		$term = isset( $_GET['q'] ) ? sanitize_text_field( wp_unslash( $_GET['q'] ) ) : '';
		$term = trim( $term );

		/* سقف طول: کوئری‌های بسیار بلند فقط هزینه سرور دارند */
		$term = tara_search_text_slice( $term, 80 );

		if ( tara_search_text_length( $term ) < 2 ) {
			wp_send_json_success( array( 'items' => array(), 'more' => '' ) );
		}

		$query = new WP_Query(
			array(
				'post_type'           => 'post',
				'post_status'         => 'publish',
				's'                   => $term,
				'posts_per_page'      => 8,
				'no_found_rows'       => false,
				'ignore_sticky_posts' => true,
			)
		);

		$items = array();
		foreach ( (array) $query->posts as $post ) {
			$cover  = function_exists( 'tara_track_cover' ) ? tara_track_cover( $post->ID, 'thumb3' ) : '';
			$artist = '';
			$song   = '';
			$type   = '';
			if ( function_exists( 'tara_music_field' ) ) {
				$artist = (string) tara_music_field( 'artist', $post->ID );
				$song   = (string) tara_music_field( 'song', $post->ID );
			}
			$raw_type = get_post_meta( $post->ID, 'musics_type', true );
			if ( is_scalar( $raw_type ) && '' !== trim( (string) $raw_type ) ) {
				$type = trim( (string) $raw_type );
			} elseif ( function_exists( 'tara_post_has_video' ) && tara_post_has_video( $post->ID ) ) {
				$type = 'موزیک‌ویدیو';
			} elseif ( function_exists( 'tara_post_has_audio' ) && tara_post_has_audio( $post->ID ) ) {
				$type = 'آهنگ';
			}

			/* v3.16.0 — تیتر جداشده: عنوان نوشته‌ها معمولا «دانلود آهنگ …» است و
			   در فهرست کوتاه بد می‌نشیند؛ اگر نام هنرمند/آهنگ ثبت شده باشد همان
			   خوانا‌تر است. */
			$title = get_the_title( $post );
			if ( '' !== $artist || '' !== $song ) {
				$title = trim( $artist . ( '' !== $song ? ' — ' . $song : '' ) );
			}

			$items[] = array(
				'title'  => $title,
				'url'    => get_permalink( $post ),
				'artist' => $artist,
				'cover'  => $cover,
				'type'   => $type,
			);
		}

		wp_send_json_success(
			array(
				'items' => $items,
				'more'  => get_search_link( $term ),
				'count' => (int) $query->found_posts,
			)
		);
	}
	add_action( 'wp_ajax_tara_search', 'tara_ajax_search' );
	add_action( 'wp_ajax_nopriv_tara_search', 'tara_ajax_search' );
}

if ( ! function_exists( 'tara_search_inline_js' ) ) {
	/**
	 * اسکریپت درون‌خطی جست‌وجوی زنده.
	 *
	 * اگر افزونه SearchWP Live Ajax Search فعال باشد (window.SearchWP)، این
	 * اسکریپت هیچ کاری نمی‌کند تا دو دراپ‌داون هم‌زمان باز نشود.
	 */
	function tara_search_inline_js() {
		if ( is_admin() ) {
			return;
		}

		/* v3.17.14 — چاپ هوشمندتر اسکریپت جست‌وجوی زنده.
		   ------------------------------------------------------------------
		   دو حالت که این اسکریپت هیچ کاری نمی‌کند و فقط ~۱۲KB به HTML
		   اضافه می‌کند:

		     ۱) خود SearchWP نصب است ⇒ خط اول اسکریپت با
		        `if (window.SearchWP …) return;` بیرون می‌زد، ولی متنش
		        هنوز دانلود و پارس می‌شد. اگر SearchWP فعال باشد این
		        اسکریپت اصلا لازم نیست.
		     ۲) اگر هدر قالب خاموش شده باشد (TARA_HEADER_SEARCH=false)
		        هیچ `#lsds` ساخته نمی‌شود.

		   در حالت عادی (بدون SearchWP، با هدر پیش‌فرض) رفتار
		   دقیقا مثل قبل است — چیزی از دست نمی‌رود. با فیلتر
		   `tara_search_inline_needed` می‌توان اجبار کرد. */
		$tara_search_needed = true;

		/* اگر SearchWP هست، کار این اسکریپت را آن انجام می‌دهد. */
		if ( defined( 'SEARCHWP_VERSION' ) || class_exists( 'SearchWP' ) ) {
			$tara_search_needed = false;
		}

		/* فیلتر صریح برای خاموش/روشن کردن. */
		$tara_search_needed = (bool) apply_filters( 'tara_search_inline_needed', $tara_search_needed );
		if ( ! $tara_search_needed ) {
			return;
		}

		$endpoint = admin_url( 'admin-ajax.php' );
		$nonce    = wp_create_nonce( 'tara_search' );
		?>
		<script id="tara-search-inline">
		(function () {
			if (window.SearchWP || window.SearchWP_Live_Search) { return; }
			var inputs = [];
			var main = document.getElementById('lsds');
			var mob = document.getElementById('lsds_mobile');
			if (main) { inputs.push(main); }
			if (mob) { inputs.push(mob); }
			if (!inputs.length) { return; }

			var box = document.createElement('div');
			box.id = 'tara-search-results';
			box.setAttribute('role', 'listbox');
			box.setAttribute('aria-label', 'نتایج جست‌وجو');
			var host = main ? main.closest('#searches') || main.parentNode : mob.parentNode;
			host.appendChild(box);

			/* v3.8.3 — وضعیت برای صفحه‌خوان‌ها؛ خود لیست aria-live ندارد
			   تا هر تایپ دو بار خوانده نشود. */
			var status = document.createElement('span');
			status.className = 'screen-reader-text';
			status.setAttribute('role', 'status');
			status.setAttribute('aria-live', 'polite');
			host.appendChild(status);

			var timer = null;
			var seq = 0;
			var cache = {};
			var active = -1;
			var activeInput = null;
			var positionFrame = 0;

			/* پنجره زیر ورودی فعال است، نه الزاما ورودی دسکتاپ مخفی. */
			function useInput(input) {
				if (activeInput === input) { return; }
				window.clearTimeout(timer);
			close();
				activeInput = input;
				host = input.closest('#searches, #searches_mobile') || input.parentNode;
				host.appendChild(box);
				host.appendChild(status);
				box.style.left = '0px';
			}
			function positionBox() {
				if (positionFrame) { window.cancelAnimationFrame(positionFrame); }
				positionFrame = window.requestAnimationFrame(function () {
					positionFrame = 0;
					if (!box.classList.contains('is-open') || !box.getClientRects().length) { return; }
					/* ابتدا هم‌تراز با لبه چپ فرم؛ سپس در هر دو سمت داخل صفحه. */
					box.style.left = '0px';
					var rect = box.getBoundingClientRect();
					var width = document.documentElement.clientWidth;
					if (!width) { return; }
					var shift = rect.left < 8 ? 8 - rect.left : (rect.right > width - 8 ? width - 8 - rect.right : 0);
					box.style.left = shift + 'px';
				});
			}
			window.addEventListener('resize', positionBox);

			function esc(s) {
				return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
					return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
				});
			}

			function close() {
				window.clearTimeout(timer);
				seq++;
				box.classList.remove('is-open');
				box.innerHTML = '';
				box.setAttribute('aria-busy', 'false');
				box.removeAttribute('aria-activedescendant');
				active = -1;
				for (var i = 0; i < inputs.length; i++) {
					inputs[i].setAttribute('aria-expanded', 'false');
					inputs[i].removeAttribute('aria-activedescendant');
				}
			}

			/* v3.8.3 — «محموله» تازه: تا پاسخ برسد، سه ردیف اسکلت با
			   ارتفاع ثابت نشان داده می‌شود تا کادر ناگهان نپرد. */
			function skeleton() {
				box.innerHTML = '<div class="tara-sr__head">در حال جست‌وجو…</div>'
					+ '<div class="tara-sr__row is-skeleton" aria-hidden="true"><span class="tara-sr__sk tara-sr__sk--img"></span><span class="tara-sr__sk-lines"><span class="tara-sr__sk"></span><span class="tara-sr__sk tara-sr__sk--sm"></span></span></div>'
					+ '<div class="tara-sr__row is-skeleton" aria-hidden="true"><span class="tara-sr__sk tara-sr__sk--img"></span><span class="tara-sr__sk-lines"><span class="tara-sr__sk"></span><span class="tara-sr__sk tara-sr__sk--sm"></span></span></div>'
					+ '<div class="tara-sr__row is-skeleton" aria-hidden="true"><span class="tara-sr__sk tara-sr__sk--img"></span><span class="tara-sr__sk-lines"><span class="tara-sr__sk"></span><span class="tara-sr__sk tara-sr__sk--sm"></span></span></div>';
				box.classList.add('is-open');
				positionBox();
				box.setAttribute('aria-busy', 'true');
			}

			function setActive(next) {
				var rows = box.querySelectorAll('a.tara-sr__row');
				if (!rows.length) { return; }
				if (active > -1 && rows[active]) {
					rows[active].classList.remove('is-active');
				}
				active = next;
				if (active < 0) { active = rows.length - 1; }
				if (active >= rows.length) { active = 0; }
				for (var i = 0; i < rows.length; i++) {
					var on = (i === active);
					rows[i].classList.toggle('is-active', on);
					rows[i].setAttribute('aria-selected', on ? 'true' : 'false');
				}
				var row = rows[active];
				if (row) {
					if (!row.id) { row.id = 'tara-sr-opt-' + active; }
					for (var j = 0; j < inputs.length; j++) {
						inputs[j].setAttribute('aria-activedescendant', row.id);
					}
					if (row.scrollIntoView) { row.scrollIntoView({ block: 'nearest' }); }
				}
			}

			function renderError(q) {
				active = -1;
				box.innerHTML = '<div class="tara-sr__empty tara-sr__empty--err" role="alert">جست‌وجو ناموفق بود. اتصال را بررسی کنید و دوباره تلاش کنید.'
					+ ' <button type="button" class="tara-sr__retry">تلاش دوباره</button></div>';
				box.classList.add('is-open');
				positionBox();
				box.setAttribute('aria-busy', 'false');
				status.textContent = 'جست‌وجو ناموفق بود.';
				var retry = box.querySelector('.tara-sr__retry');
				if (retry) {
					retry.addEventListener('click', function (ev) {
						/* دکمه با رندر اسکلت از DOM جدا می‌شود؛ بدون
						   توقف انتشار، شنونده کلیک document آن را «بیرون از
						   کادر» می‌بیند و پنجره را می‌بندد. */
						ev.stopPropagation();
						delete cache[q];
						ask(q);
					});
				}
			}

			function render(data, q) {
				var items = (data && data.items) || [];
				active = -1;
				if (!items.length) {
					box.innerHTML = '<div class="tara-sr__empty">چیزی برای «' + esc(q) + '» پیدا نشد.</div>';
					box.classList.add('is-open');
					positionBox();
					box.setAttribute('aria-busy', 'false');
					status.textContent = 'نتیجه‌ای پیدا نشد.';
					return;
				}
				var html = '<div class="tara-sr__head">' + (data && data.count > items.length ? 'نتایج جست‌وجو — ' + items.length + ' از ' + data.count : 'نتایج جست‌وجو') + '</div>';
				for (var i = 0; i < items.length; i++) {
					var it = items[i];
					html += '<a class="tara-sr__row" role="option" aria-selected="false" id="tara-sr-opt-' + i + '" href="' + esc(it.url) + '">'
						+ (it.cover ? '<img src="' + esc(it.cover) + '" width="40" height="40" alt="" loading="lazy" decoding="async">' : '')
						+ '<span><span class="tara-sr__t">' + esc(it.title) + '</span>'
						+ (it.artist ? '<span class="tara-sr__a">' + esc(it.artist) + '</span>' : '')
						+ (it.type ? '<span class="tara-sr__type">' + esc(it.type) + '</span>' : '')
						+ '</span></a>';
				}
				if (data && data.more) {
					html += '<a class="tara-sr__row tara-sr__row--more" role="option" aria-selected="false" href="' + esc(data.more) + '"><span class="tara-sr__t">همه نتایج</span></a>';
				}
				box.innerHTML = html;
				box.classList.add('is-open');
				positionBox();
				box.setAttribute('aria-busy', 'false');
				status.textContent = items.length + ' نتیجه پیدا شد.';
			}

			function ask(value) {
				var q = String(value || '').trim();
				if (q.length < 2) { close(); return; }

				if (cache[q]) {
					render(cache[q], q);
					return;
				}

				var mine = ++seq;
				skeleton();

				var url = '<?php echo esc_url_raw( $endpoint ); ?>?action=tara_search&nonce=<?php echo esc_js( $nonce ); ?>&q=' + encodeURIComponent(q);
				var xhr = new XMLHttpRequest();
				xhr.open('GET', url, true);
				xhr.onreadystatechange = function () {
					if (xhr.readyState !== 4 || mine !== seq) { return; }
					var payload = null;
					try { payload = JSON.parse(xhr.responseText); } catch (e) { payload = null; }
					if (xhr.status !== 200 || !payload) {
						/* v3.16.0 — پیش از این خطا بی‌صدا پنجره را می‌بست و کاربر فکر
						   می‌کرد جست‌وجو «چیزی پیدا نکرد». حالا پیام + دکمه تلاش. */
						renderError(q);
						return;
					}
					var data = payload && payload.data ? payload.data : { items: [] };
					cache[q] = data;
					render(data, q);
				};
				xhr.send();
			}

			inputs.forEach(function (input) {
				input.setAttribute('autocomplete', 'off');
				input.setAttribute('role', 'combobox');
				input.setAttribute('aria-autocomplete', 'list');
				input.setAttribute('aria-expanded', 'false');
				input.setAttribute('aria-controls', 'tara-search-results');
				input.setAttribute('aria-haspopup', 'listbox');

				input.addEventListener('input', function () {
					useInput(input);
					var v = input.value;
					seq++; /* پاسخ عبارت پیشین پس از تایپ تازه معتبر نیست. */
					input.setAttribute('aria-expanded', v.trim().length >= 2 ? 'true' : 'false');
					window.clearTimeout(timer);
					/* v3.8.3 — ۲۵۰ms: هم تایپ سریع را دست‌نخورده می‌گذارد و
					   هم نسبت به ۲۶۰ms قبلی یک درخواست کمتر می‌فرستد. */
					timer = window.setTimeout(function () { ask(v); }, 250);
				});

				input.addEventListener('keydown', function (ev) {
					var open = box.classList.contains('is-open');
					if (ev.key === 'Escape' || ev.keyCode === 27) {
						if (open) {
							ev.preventDefault();
							close();
						}
						return;
					}
					if (!open) { return; }
					if (ev.key === 'ArrowDown' || ev.keyCode === 40) {
						ev.preventDefault();
						setActive(active + 1);
					} else if (ev.key === 'ArrowUp' || ev.keyCode === 38) {
						ev.preventDefault();
						setActive(active - 1);
					} else if (ev.key === 'Enter' || ev.keyCode === 13) {
						var rows = box.querySelectorAll('a.tara-sr__row');
						if (active > -1 && rows[active]) {
							ev.preventDefault();
							window.location.href = rows[active].getAttribute('href');
						}
					}
				});

				input.addEventListener('focus', function () {
					useInput(input);
					if (input.value.trim().length >= 2 && box.innerHTML) {
						box.classList.add('is-open');
						positionBox();
					}
				});
			});

			document.addEventListener('click', function (ev) {
				var node = ev.target;
				if (!node || !node.closest) { return; }
				if (!box.contains(node) && !node.closest('#searches') && !node.closest('#mobiles_header')) {
					close();
				}
			});
		})();
		</script>
		<?php
	}
	add_action( 'wp_footer', 'tara_search_inline_js', 98 );
}
