<?php
/**
 * ab-loader.php — تجربهٔ بارگذاریِ شیشه‌ایِ آهنگ بان (۴.۳.۰)
 * ==========================================================================
 * چرا این فایل؟
 *   قالب تا ۴.۲.۰ یک نوارِ ۳px بالای صفحه داشت (`html.tara-nav-busy::before`)
 *   که فقط «کار در جریان است» را می‌گفت. برای یک پلتفرمِ موسیقی که
 *   کاربرش بینِ صفحات می‌چرخد، آن نوار بی‌روح است.
 *
 * اصولِ طراحی — و آنچه عمداً انجام نمی‌شود
 * --------------------------------------------------------------------------
 * ۱) **پنل فقط وقتی می‌آید که واقعاً لازم است.** تاخیرِ ۲۵۰ms؛ اگر
 *    صفحه پیش از آن آماده شد، هیچ‌چیز دیده نمی‌شود. این مهم‌ترین قاعده
 *    است: بارگذاری‌ای که روی شبکهٔ سریع فلش می‌زند، بدتر از نبودنش است.
 *
 * ۲) **هیچ درصدِ قلابی.** حرکتِ دایره فقط می‌گوید «در جریان است».
 *    درصد نشان نمی‌دهیم چون واقعاً نمی‌دانیم چقدر مانده.
 *
 * ۳) **`backdrop-filter` روی پنل، نه روی تمامِ صفحه.** بلورِ تمام‌صفحه
 *    در هر فریم بازکشیده می‌شود (گران). پنل کوچک است و فقط یک‌بار
 *    کامپوزیت می‌شود. لایهٔ پشت فقط یک رنگِ نیمه‌شفاف است.
 *
 * ۴) **هیچ چیزی رندر را مسدود نمی‌کند.** CSS در `wp_head` است ولی
 *    پنل با `display:none` شروع می‌شود و JS آن را می‌سازد. بدونِ JS
 *    هیچ لایه‌ای وجود ندارد ⇒ صفحه سالم است.
 *
 * ۵) **لودینگ تا `window.load` می‌ماند.** `DOMContentLoaded` فقط
 *    اسکلتِ HTML را نشان می‌دهد و برای بستنِ لایه کافی نیست؛ تصویر،
 *    فونت و بقیهٔ منابع هم باید تمام شوند. سقفِ ۱۵ ثانیه فقط
 *    fail-safe برای منبعِ گیرکرده است و معیارِ عادیِ آماده‌شدن نیست.
 *
 * @package Taranehyar
 * @since   4.3.0
 */

if ( ! defined( 'ABSPATH' ) && ! defined( 'TARA_TEST' ) ) {
	exit;
}

/* ==========================================================================
   ۰) تنظیمات — همه فیلترپذیر
   ========================================================================== */

if ( ! function_exists( 'tara_loader_config' ) ) {
	/**
	 * پیکربندیِ زمان‌بندی.
	 *
	 * @return array<string,mixed>
	 */
	function tara_loader_config() {
		$cfg = array(
			/* چقدر صبر کنیم پیش از نمایش. ۲۵۰ms یعنی «شبکهٔ سریع هیچ
			   چیزی نمی‌بیند» و «شبکهٔ کند پنل را می‌بیند». */
			'delay'    => 250,
			/* سقفِ پشتیبان برای منبعِ گیرکرده؛ `load` مسیرِ عادی است.
			   ۱۵ ثانیه زمانِ منابعِ کند را می‌دهد، اما کاربر را زندانی نمی‌کند. */
			'max'      => 15000,
			/* پس از «آماده»، چند ms صبر کنیم تا انتقالِ محتوا تمام شود. */
			'settle'   => 90,
			/* حداقلِ زمانِ نمایش وقتی پنل واقعاً ظاهر شد — که پرشِ
			   یک‌فریمیِ آزاردهنده نداشته باشیم. */
			'min_show' => 320,
			/* اسکلتِ بارگذاری روشن باشد؟ (بندِ ۹) */
			'skeleton' => true,
		);

		return (array) apply_filters( 'tara_loader_config', $cfg );
	}
}

/* ==========================================================================
   ۱) نشانه‌گذاری + CSS — در wp_head، کوچک
   ========================================================================== */

if ( ! function_exists( 'tara_loader_head' ) ) {
	/**
	 * CSSِ بحرانیِ پنل + مقدارهای پیکربندی برای JS.
	 *
	 * چرا درون‌خطی و نه فایل؟ ~۶۰ قاعده. یک درخواستِ شبکهٔ اضافه
	 * برای این، هم کندتر است هم یک فایلِ دیگر برای نگه‌داری. و چون
	 * پنل باید **پیش از** اولین رنگ‌آمیزی آماده باشد، هر فایلی دیر است.
	 *
	 * @return void
	 */
	function tara_loader_head() {
		if ( is_admin() || is_feed() || is_robots() || is_embed() ) {
			return;
		}

		$cfg = tara_loader_config();

		/* لوگو: از همان تنظیماتِ قالب. هرگز لوگوی تازه ساخته نمی‌شود. */
		$logo_day   = function_exists( 'tara_logo_url' ) ? tara_logo_url() : get_template_directory_uri() . '/images/logo.png';
		$logo_night = function_exists( 'tara_logo_night_url' ) ? tara_logo_night_url() : $logo_day;
		$slogan     = apply_filters( 'tara_loader_slogan', 'آهنگ بان - موسیقی همیشه همراهته' );
		$same       = ( $logo_day === $logo_night );
		?>
<style id="ab-loader-css">
/* ══ پنلِ بارگذاریِ شیشه‌ای ═══════════════════════════════════════════
   متغیرها روی خودِ ریشه تا حالت شب از همان مکانیزمِ قالب بیاید
   (data-tara-night روی <html>، نه یک سیستمِ تازه). */
#ab-loader{
  --abl-r:22px;
  position:fixed;inset:0;z-index:2147483000;
  display:none;place-items:center;
  padding:max(18px,env(safe-area-inset-top)) max(18px,env(safe-area-inset-right))
          max(18px,env(safe-area-inset-bottom)) max(18px,env(safe-area-inset-left));
  box-sizing:border-box;
  /* لایهٔ پشت: رنگِ نیمه‌شفاف + بلورِ ملایم.
     ------------------------------------------------------------------
     ⚠ نکتهٔ کارایی: بلورِ تمام‌صفحه گران است اگر در هر فریم بازکشیده
     شود. دو مهار:
       ۱) صفحهٔ پشت **بی‌حرکت** است (کاربر منتظر است)، پس بلور یک‌بار
          کامپوزیت می‌شود و در فریم‌های بعد بازحساب نمی‌شود.
       ۲) شدتش ۷px است، نه ۲۴px. تفاوتِ بصری کم، هزینهٔ بسیار کمتر.
     و اگر مرورگر پشتیبانی نکند، رنگِ متراکم‌تر جایگزین می‌شود
     (بلوکِ @supports پایین‌تر) — نه یک لایهٔ شفافِ بی‌خوان. */
  background:rgba(245,247,251,.62);
  -webkit-backdrop-filter:blur(7px) saturate(1.05);
  backdrop-filter:blur(7px) saturate(1.05);
  opacity:0;
  transition:opacity .22s ease;
  will-change:opacity;
}
#ab-loader[data-ab="on"]{display:grid}
#ab-loader.is-in{opacity:1}
#ab-loader.is-out{opacity:0;pointer-events:none}

/* پنل */
#ab-loader .abl-panel{
  position:relative;
  width:min(360px,100%);
  box-sizing:border-box;
  padding:clamp(24px,6vw,34px) clamp(20px,5vw,30px) clamp(22px,5vw,28px);
  border-radius:var(--abl-r);
  text-align:center;
  /* شیشه: سه لایه — سطح، بازتابِ داخلی، حاشیه */
  background:
    linear-gradient(180deg,rgba(255,255,255,.86),rgba(255,255,255,.72));
  border:1px solid rgba(255,255,255,.9);
  box-shadow:
    0 24px 60px -28px rgba(7,17,31,.42),
    0 2px 10px rgba(7,17,31,.06),
    inset 0 1px 0 rgba(255,255,255,.95),
    inset 0 -1px 0 rgba(7,17,31,.04);
  -webkit-backdrop-filter:blur(20px) saturate(1.35);
  backdrop-filter:blur(20px) saturate(1.35);
  transform:translateY(8px) scale(.985);
  transition:transform .26s cubic-bezier(.22,.8,.3,1);
}
#ab-loader.is-in .abl-panel{transform:none}

/* درخششِ آبیِ مهارشده — یک هالهٔ ثابت، بدونِ انیمیشن */
#ab-loader .abl-panel::before{
  content:"";position:absolute;inset:-1px;border-radius:inherit;
  background:radial-gradient(120% 90% at 50% -20%,rgba(25,90,219,.16),transparent 62%);
  pointer-events:none;
}
/* بازتابِ نوارِ نور در لبهٔ بالا — همان جزئیاتِ شیشهٔ مایع */
#ab-loader .abl-panel::after{
  content:"";position:absolute;inset-inline:12%;top:0;height:1px;
  background:linear-gradient(90deg,transparent,rgba(255,255,255,.95),transparent);
  pointer-events:none;
}

/* لوگو — نسبتِ ابعاد حفظ می‌شود، ارتفاع ثابت و عرض خودکار */
#ab-loader .abl-logo{
  display:flex;align-items:center;justify-content:center;
  min-height:44px;margin:0 0 14px;
}
#ab-loader .abl-logo img{
  display:block;max-width:min(200px,62vw);height:auto;
  max-height:clamp(34px,9vw,48px);width:auto;object-fit:contain;
}
#ab-loader .abl-logo .abl-logo--night{display:none}
/* اگر لوگوی شب تنظیم نشده باشد، لوگوی روز (که پس‌زمینهٔ روشن دارد)
   روی پنلِ تیره یک مستطیلِ سفیدِ تصادفی می‌شود. این‌جا عمداً روی یک
   «پلیتِ» روشن می‌نشیند تا انتخاب دیده شود، نه اشتباه. لوگو دست
   نمی‌خورد — فقط قابِ پشتش. */
#ab-loader .abl-logo.is-plate{padding:8px 14px;border-radius:12px;background:rgba(255,255,255,.94);width:fit-content;margin-inline:auto}
html[data-tara-night="1"] #ab-loader .abl-logo.is-plate,
.night #ab-loader .abl-logo.is-plate{background:rgba(255,255,255,.92);box-shadow:0 1px 0 rgba(255,255,255,.5) inset}
html[data-tara-night="1"] #ab-loader .abl-logo .abl-logo--day,
.night #ab-loader .abl-logo .abl-logo--day{display:none}
html[data-tara-night="1"] #ab-loader .abl-logo .abl-logo--night,
.night #ab-loader .abl-logo .abl-logo--night{display:block}

/* شعار */
#ab-loader .abl-slogan{
  margin:0 0 20px;font-size:12.5px;line-height:1.9;font-weight:500;
  color:#4a5568;letter-spacing:.1px;
  /* دو خط حداکثر؛ روی گوشیِ باریک یک خط هم جا نمی‌شود */
  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;
}

/* نشانگر — دایرهٔ نازک با کمانِ آبی. transform+opacity فقط. */
#ab-loader .abl-ring{
  --abl-size:34px;
  width:var(--abl-size);height:var(--abl-size);margin:0 auto;
  border-radius:50%;
  border:2px solid rgba(25,90,219,.14);
  border-top-color:#195ADB;
  border-right-color:rgba(25,90,219,.5);
  animation:abl-spin .9s linear infinite;
  /* شبکهٔ خودش را جدا می‌کند تا چرخش بازچینش نسازد */
  will-change:transform;
  contain:layout paint;
}
@keyframes abl-spin{to{transform:rotate(360deg)}}

/* متنِ وضعیت برای صفحه‌خوان — دیده نمی‌شود ولی خوانده می‌شود */
#ab-loader .abl-sr{
  position:absolute;width:1px;height:1px;padding:0;margin:-1px;
  overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0;
}

/* ── حالتِ شب ─────────────────────────────────────────────────────
   همان `.night` و `[data-tara-night]` که کلِ قالب استفاده می‌کند. */
html[data-tara-night="1"] #ab-loader,
.night #ab-loader{background:rgba(5,8,13,.68)}
html[data-tara-night="1"] #ab-loader .abl-panel,
.night #ab-loader .abl-panel{
  background:linear-gradient(180deg,rgba(20,30,48,.9),rgba(13,21,36,.86));
  border-color:rgba(255,255,255,.1);
  box-shadow:
    0 24px 60px -26px rgba(0,0,0,.72),
    0 2px 10px rgba(0,0,0,.35),
    inset 0 1px 0 rgba(255,255,255,.08),
    inset 0 -1px 0 rgba(0,0,0,.3);
}
html[data-tara-night="1"] #ab-loader .abl-panel::before,
.night #ab-loader .abl-panel::before{
  background:radial-gradient(120% 90% at 50% -20%,rgba(25,90,219,.3),transparent 64%);
}
html[data-tara-night="1"] #ab-loader .abl-panel::after,
.night #ab-loader .abl-panel::after{
  background:linear-gradient(90deg,transparent,rgba(255,255,255,.22),transparent);
}
html[data-tara-night="1"] #ab-loader .abl-slogan,
.night #ab-loader .abl-slogan{color:#a8b6cc}
html[data-tara-night="1"] #ab-loader .abl-ring,
.night #ab-loader .abl-ring{
  border-color:rgba(76,139,255,.18);
  border-top-color:#4C8BFF;
  border-right-color:rgba(76,139,255,.55);
}

/* ── بازگشتِ آبرومند ──────────────────────────────────────────────
   مرورگری که backdrop-filter ندارد (فایرفاکسِ قدیمی، وب‌ویوِ اندرویدِ
   کهنه) نباید لایهٔ نیمه‌شفافِ بی‌خوان ببیند. رنگِ متراکم‌تر جایگزین
   می‌شود؛ پنل خودش هنوز شیشه‌ای است (پس‌زمینهٔ گرادیانی دارد). */
@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){
  #ab-loader{background:rgba(245,247,251,.9)}
  html[data-tara-night="1"] #ab-loader,
  .night #ab-loader{background:rgba(5,8,13,.92)}
}

/* ── گوشیِ باریک ──────────────────────────────────────────────────
   پنل باید در ۳۲۰px هم جا شود بدونِ سرریز. */
@media (max-width:380px){
  #ab-loader .abl-panel{padding:22px 18px;}
  #ab-loader .abl-ring{--abl-size:30px}
  #ab-loader .abl-slogan{font-size:12px;margin-bottom:16px}
}

/* ── کاهشِ حرکت ───────────────────────────────────────────────────
   چرخش متوقف می‌شود ولی «در جریان است» باید دیده شود: یک پالسِ
   آرامِ شفافیت که بی‌خطر است. */
@media (prefers-reduced-motion:reduce){
  #ab-loader,#ab-loader .abl-panel{transition:none}
  #ab-loader .abl-panel{transform:none}
  #ab-loader .abl-ring{animation:none;border-top-color:#195ADB;border-right-color:#195ADB;opacity:1}
  #ab-loader .abl-panel::after{display:none}
}

/* ── اسکلتِ بارگذاری (بندِ ۹) ─────────────────────────────────────
   ابعاد از خودِ کارتِ واقعی گرفته شده: .songs_post ارتفاع ۲۶۵px و
   گریدِ minmax(188px,1fr). اگر ابعاد عوض شد، این‌ها هم باید.
   هدف: هیچ جهشِ چیدمانی (CLS) شکل نگیرد. */
.ab-sk{position:relative;overflow:hidden;background:#eef1f7;border-radius:7px}
.ab-sk::after{
  content:"";position:absolute;inset:0;
  background:linear-gradient(90deg,transparent,rgba(255,255,255,.62),transparent);
  transform:translateX(-100%);
  animation:ab-sk-shimmer 1.15s ease-in-out infinite;
}
@keyframes ab-sk-shimmer{to{transform:translateX(100%)}}
.night .ab-sk,html[data-tara-night="1"] .ab-sk{background:#1b2231}
.night .ab-sk::after,html[data-tara-night="1"] .ab-sk::after{
  background:linear-gradient(90deg,transparent,rgba(255,255,255,.07),transparent);
}
.ab-sk-card{height:265px;border-radius:7px}
.ab-sk-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(188px,1fr));gap:var(--ab-gap,15px);margin:0;padding:0;list-style:none}
.ab-sk-list>li{height:265px}
@media (prefers-reduced-motion:reduce){
  .ab-sk::after{animation:none;background:none}
}
</style>
		<?php
		/* پیکربندی به JS — یک شیءِ کوچک، بدونِ JSONِ اضافه. */
		$json = wp_json_encode(
			array(
				'delay'    => max( 0, (int) $cfg['delay'] ),
				'max'      => max( 500, (int) $cfg['max'] ),
				'settle'   => max( 0, (int) $cfg['settle'] ),
				'minShow'  => max( 0, (int) $cfg['min_show'] ),
				'skeleton' => ! empty( $cfg['skeleton'] ),
				'slogan'   => $slogan,
				'logoDay'  => $logo_day,
				'logoNight'=> $same ? '' : $logo_night,
			)
		);
		?>
<script id="ab-loader-cfg">window.TaraLoaderCfg=<?php echo $json; // phpcs:ignore WordPress.Security.EscapeOutput -- wp_json_encode خروجیِ امن ?></script>
		<?php
	}
}
add_action( 'wp_head', 'tara_loader_head', 7 );

/* ==========================================================================
   ۲) JS — در footer، deferred، بدونِ وابستگی
   ========================================================================== */

if ( ! function_exists( 'tara_loader_assets' ) ) {
	/**
	 * بارگذاریِ اسکریپت.
	 *
	 * `wp_enqueue_script` با `$in_footer = true` و `defer`. عمداً
	 * `async` نیست: اگر قبل از پارسِ DOM اجرا شود، `DOMContentLoaded`
	 * را از دست می‌دهد. `defer` تضمین می‌کند بعد از پارس و پیش از
	 * `DOMContentLoaded` اجرا شود — همان چیزی که لازم داریم.
	 *
	 * @return void
	 */
	function tara_loader_assets() {
		if ( is_admin() || is_feed() || is_robots() || is_embed() ) {
			return;
		}

		$rel = '/js/ab-loader.js';
		$abs = TARANEHYAR_DIR . $rel;
		if ( ! file_exists( $abs ) ) {
			return;
		}

		wp_enqueue_script(
			'ab-loader',
			TARANEHYAR_URI . $rel,
			array(),
			taranehyar_asset_ver( $rel ),
			true
		);

		/* `defer` — نه برای همهٔ اسکریپت‌ها، فقط همین. */
		if ( function_exists( 'wp_script_add_data' ) ) {
			wp_script_add_data( 'ab-loader', 'defer', true );
		}
	}
}
add_action( 'wp_enqueue_scripts', 'tara_loader_assets', 22 );
