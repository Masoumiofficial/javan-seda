# APEX Ω∞ — ممیزی عملکرد و خط مبنای Javan Seda v4.5.0

- **تاریخ ممیزی:** ۲۰۲۶-۱۰-۱۵ (UTC)
- **وضعیت:** ممیزی ایستای سورس انجام شد؛ پیاده‌سازی v4.5.0 شروع نشده؛ انتشار مجاز نیست.
- **تنها baseline مجاز:** tag `v4.4.5`، commit `693f6fc1b2a94c4f64eb66772bf6b4dab0b8231b`.

## 1. تصمیم و محدوده

این سند خط مبنای سورس و وضعیت آزمون‌های v4.4.5 را پیش از هر تغییر اجرایی ثبت می‌کند. اعداد runtime فقط وقتی گزارش می‌شوند که واقعاً اندازه‌گیری شده باشند؛ هیچ عددی از v4.4.4 به‌عنوان خط مبنای v4.4.5 استفاده نشده است.

- سورس tag دقیق v4.4.5 به‌صورت read-only با `git archive` در `/tmp/javan-seda-full-v4.4.5-693f6fc` بررسی شد؛ checkout کثیف اصلی reset، clean یا جابه‌جا نشد.
- در ابتدای این نوبت ۶۴ مسیر از قبل در checkout تغییرکرده/حذف‌شده/untracked بودند؛ هیچ‌یک از آن مسیرها توسط ممیزی ویرایش نشدند.
- این نوبت فقط این گزارش را به مخزن اضافه می‌کند؛ کد قالب، تست‌ها، ZIP، tag و production دست‌نخورده‌اند.
- محدودیت شاخه: Arena این جلسه را به شاخهٔ فعال `arena/c93384fd-javan-seda` با HEAD `208b55d83a8d6daaa3ff4d0306fb89a37fd41095` مقید کرده است. بنابراین شاخهٔ درخواستی `performance/v4.5.0` ساخته نشده و تغییرات اجرایی روی آن شاخه انجام نشده‌اند. این یک blocker فرایندی برای ادامهٔ امن کار است؛ نباید وانمود شود که شاخهٔ عملکردی یا commit v4.5.0 وجود دارد.
- **هیچ baseline عملکردی معتبر برای v4.4.5 در این ممیزی به دست نیامد.** Lighthouse/Core Web Vitals، HTTP transfer، HTML رندرشده، زمان PHP یا تعداد query دیتابیس در این نوبت اندازه‌گیری نشدند. موارد زیر صریحاً `NOT TESTED` هستند.

## 2. هویت release و تاریخچه

| مورد | مقدار |
|---|---|
| Tag مبنا | `v4.4.5` |
| Commit | `693f6fc1b2a94c4f64eb66772bf6b4dab0b8231b` |
| والد تاریخی | `c73fac241215a06dfc1ebd7a015692f6b30211bc` (`v4.4.4`) |
| ZIP قالب | `artifacts/taranehyar-4.4.5.zip` |
| SHA-256 ZIP | `82473675bc31c41a15007e1527f13bcbb77b02e775fc78332c163508b420a19a` |
| اندازه ZIP | ۲٬۷۰۹٬۰۲۲ بایت |

Diff تاریخچهٔ v4.4.4→v4.4.5 در مجموع ۹ فایل را تغییر می‌دهد. تغییرهای سورس قالب محدود به نسخهٔ fallback در `functions.php`، انتقال دایرکتیوهای robots پلی‌لیست عمومی به فیلتر مرکزی `wp_robots` در `inc/tara-playlist-public.php` و به‌روزرسانی شناسهٔ نسخه در `js/tara-player.js` و سربرگ `style.css` است. تغییر عملکردیِ این release مربوط به robots/metadata است، نه بهینه‌سازی سرعت.

سند `docs/RELEASE-4.4.5.md` در بخش historical، اعداد runtime متعلق به **v4.4.4** را صریحاً از v4.4.5 جدا می‌کند. آن اعداد در این سند دوباره استفاده یا به v4.4.5 نسبت داده نشده‌اند.

## 3. موجودی سورس و وابستگی‌ها

| بخش قالب در tag | تعداد | بایت خام |
|---|---:|---:|
| کل فایل‌های قالب | ۲۴۹ | ۶٬۹۹۵٬۳۴۸ |
| PHP | ۱۲۱ | ۲٬۴۳۵٬۱۴۹ |
| CSS | ۳۴ | ۱٬۳۶۸٬۳۳۲ |
| JavaScript | ۲۵ | ۷۰۳٬۳۷۸ |
| فایل‌های فونت (`woff`, `woff2`, `ttf`, `eot`) | ۱۶ | ۹۹۰٬۶۰۴ |
| تصویرهای ایستای قالب (`jpg`, `png`, `gif`, `webp`, `svg`) | ۲۳ | ۸۸۰٬۷۱۱ |

این اندازه‌ها **حجم فایل‌های خام روی دیسک** هستند، نه حجم HTTP، gzip/Brotli، یا منابعی که یک صفحهٔ مشخص واقعاً دریافت می‌کند.

مخزن ریشه `package.json`/`package-lock.json` را برای ابزارهای تست و مرورگر دارد: `cssstyle`, `php-wasm`, `puppeteer-core` و `jsdom`؛ ۶۴ package entry در lockfile. وابستگی runtime PHP/Composer برای خود قالب تعریف نشده است. OptionTree داخل قالب vendor شده و ACF، SearchWP و افزونه‌های SEO به‌صورت integration اختیاری تشخیص داده می‌شوند. هیچ نصب/پیکربندی اجرایی WP Rocket در tag یا محیط فعلی موجود نیست.

## 4. خط مبنای عملکرد — آنچه واقعاً اندازه‌گیری شد

### اعداد ایستای سورس/فایل

| آیتم | مقدار v4.4.5 | تفسیر |
|---|---:|---|
| `css/style.min.css` | ۱۴۶٬۴۸۹ B | فایل خام روی دیسک |
| `css/tara-ui.min.css` | ۹۹٬۷۲۰ B | فایل خام روی دیسک |
| `css/icofont.min.css` | ۲۳٬۳۲۱ B | فایل خام روی دیسک |
| مجموع خام این سه CSS پایه | ۲۶۹٬۵۳۰ B | فقط اگر هر سه در همان پاسخ بار شوند؛ transfer اندازه‌گیری نشده |
| `js/tara-player.js` | ۱۸۱٬۱۷۸ B | فایل خام؛ نه حجم فشردهٔ شبکه |
| `js/owl.carousel.js` | ۹۰٬۰۳۳ B | فایل خام؛ enqueue در سورس مشروط به ریل هنرمندان صفحهٔ خانه است |
| `js/scripts.js` | ۵٬۳۲۸ B | فایل خام؛ enqueue عمومی در مسیر اصلی قالب |
| `js/tara-search-bounds.js` | ۱٬۷۸۴ B | فایل خام؛ enqueue عمومی در مسیر اصلی قالب |
| CSS درون‌خطی `tara-critical-css` | ۲۱٬۱۰۱ B | بلوک استخراج‌شده از سورس PHP؛ اندازهٔ HTML نهایی نیست |
| JS درون‌خطی `tara-search-inline` | ۱۰٬۶۸۸ B | بلوک سورس؛ خروجی PHP و HTML نهایی اندازه‌گیری نشده |
| JS درون‌خطی `tara-runtime-inline` | ۵٬۲۰۲ B | بلوک سورس؛ خروجی نهایی اندازه‌گیری نشده |
| CSS درون‌خطی هدر | ۲٬۳۱۲ B | بلوک سورس؛ transfer اندازه‌گیری نشده |
| CSS فونت‌های inline | ۱٬۲۱۸ B | بلوک سورس؛ transfer اندازه‌گیری نشده |

آزمون `tools/minify-css.py --check` در سورس tag نتیجه داد: **۱۰ محتوا برابر، صفر متفاوت/غایب؛ ۱۰ timestamp تازه، صفر قدیمی**. این بررسی، صحت/تازگی فایل‌های minified را می‌سنجد؛ نه زمان رندر یا فشرده‌سازی شبکه را.

### معیارهای runtime

| معیار | وضعیت v4.4.5 | علت |
|---|---|---|
| LCP / FCP / CLS / TBT | `NOT TESTED` | Chromium و HTML رندرشدهٔ WordPress در محیط این نوبت حاضر نبودند |
| INP | `NOT TESTED` | تعامل کاربر/field data اندازه‌گیری نشد |
| TTFB / PHP render time | `NOT TESTED` | staging HTTP و PHP runtime سمت سرور در دسترس نبودند |
| تعداد query و زمان DB | `NOT TESTED` | staging دیتابیس وجود نداشت؛ شمارش call site جای query runtime را نمی‌گیرد |
| بایت HTML، تعداد DOM node | `NOT TESTED` | هیچ صفحه‌ای از WordPress رندر نشد |
| تعداد درخواست و transfer واقعی | `NOT TESTED` | network capture/CDP اجرا نشد |
| JS parse/execute، long task | `NOT TESTED` | مرورگر واقعی اجرا نشد |
| اندازهٔ واقعی انتقال تصویر/فونت | `NOT TESTED` | responseهای شبکه ثبت نشدند؛ srcset فعال/غیرفعال در مرورگر سنجیده نشد |
| WP Rocket (cache/minify/delay/defer) | `NOT TESTED` | نسخه، تنظیمات و staging افزونه موجود نبود |

دو harness موجود نیز نباید به‌جای baseline کامل سایت گزارش شوند: `tools/measure-performance.mjs` یک fixture پلیر را می‌سنجد؛ `tools/measure-real-page.mjs` منابع را با فهرست دستی و HTML fixture جدا سرو می‌کند و در توضیح خودش می‌گوید WordPress، query، PHP و WP Rocket را نمی‌سنجد. این ابزارها در این نوبت اجرا نشدند و اعداد آن‌ها برای baseline کل قالب مناسب نیستند.

## 5. نتایج ممیزی ایستای کد

یافته‌های زیر **مشاهدات code-level** هستند. اثر شبکه، latency یا رفتار واقعی کاربر برایشان اندازه‌گیری نشده و باید در staging تأیید شود.

### PERF-01 — fallback پلیر با شرط بارگذاری مشروط هم‌راستا نیست؛ اولویت بررسی بالا

- `taranehyar/functions.php:308–318` پلیر را با `$tara_needs_player` enqueue می‌کند، اما شرط `is_singular()` همهٔ نوشته‌ها و برگه‌های منفرد را می‌گیرد؛ از خود نام تابع نمی‌توان نتیجه گرفت که فقط صفحه‌های واقعاً دارای پلیر انتخاب می‌شوند.
- `taranehyar/inc/tara-critical.php:422–435` در `wp_footer` فقط `is_admin()` و `wp_script_is('taranehyar-player', 'done')` را بررسی می‌کند. اگر handle به وضعیت `done` نرسیده باشد، فایل را با `<script>` مستقیم چاپ می‌کند؛ نه `$tara_needs_player` را می‌سنجد و نه نیاز مارکاپ صفحه را.
- بر اساس مسیر کد، درخواست‌هایی که پلیر enqueue نمی‌کنند (برای نمونه search/404 در قالب پیش‌فرض) می‌توانند همچنان از fallback اسکریپت دریافت کنند. تگ مستقیم هم از مسیر `script_loader_tag` عبور نمی‌کند. این نتیجه هنوز با HTML/network واقعی تأیید نشده است.
- اندازهٔ روی دیسک `tara-player.js` برابر ۱۸۱٬۱۷۸ B است؛ این **حجم انتقالی** نیست. اولویت گام بعدی: رندر و Network روی خانه، نوشته، برگه، search، taxonomy و 404؛ سپس اصلاح شرط fallback بدون حذف recovery موردنیاز صفحه‌های پلیر.

### PERF-02 — `srcset` سراسری WordPress خاموش شده است؛ نامزد کاهش تصویر موبایل

`taranehyar/myfunctions.php:260–263` فیلتر `wp_calculate_image_srcset` را برای همهٔ منابع `false` می‌کند. بنابراین خروجی استاندارد responsive candidateهای وردپرس از مسیرهای متکی به آن فیلتر حذف می‌شود. این می‌تواند تصویر بزرگ‌تری از نیاز viewport بفرستد، اما مقدار صرفه‌جویی و اثر چیدمان در baseline اندازه‌گیری نشده است. حذف فیلتر تا زمان بررسی attachmentهای واقعی، عرض/DPR، templateهای تصویر و رگرسیون responsive توصیه نمی‌شود.

### PERF-03 — بلوک critical CSS در هر `wp_head` عمومی چاپ می‌شود

`tara_critical_css()` در `inc/tara-critical.php:90–384` بدون شرط صفحه به `wp_head` وصل شده است و بلوک source آن ۲۱٬۱۰۱ B است. بلوک selectorهای جست‌وجو، حالت شب، کارت/چیپ و اجزای پلیر را در خود دارد؛ همهٔ selectorها در همهٔ مسیرها کاربرد ندارند. جداسازی یا انتقال آن می‌تواند HTML را کم کند، ولی خطر FOUC، تفاوت روشن/تاریک و وابستگی‌های WP Rocket دارد. اندازهٔ response یا فشرده‌سازی اندازه‌گیری نشده؛ تغییر باید پس از coverage صفحه‌ای و A/B انجام شود.

### PERF-04 — مسیر جست‌وجو: شمارش نتایج را حفظ کنید؛ fallback `mbstring` را بررسی کنید

- `tara_ajax_search()` در `inc/tara-critical.php:445–525` ورودی را sanitize می‌کند، طول را به ۸۰ محدود می‌کند، حداقل ۲ نویسه می‌خواهد، ۸ نتیجه می‌گیرد و nonce نامعتبر را با 403 رد می‌کند.
- پاسخ شامل `found_posts` در فیلد `count` است؛ به همین دلیل `no_found_rows => false` فعلی به شمارش وابسته است. تغییر آن به `true` بدون جایگزین رفتاری، count جست‌وجو را خراب می‌کند.
- مسیر `mb_substr` fallback دارد، اما خط ۴۶۵ `mb_strlen()` را بی‌گارد صدا می‌زند. در PHP بدون extension `mbstring`، جست‌وجوی AJAX ممکن است fatal شود. این با PHP 8.1+ به‌تنهایی حل نمی‌شود؛ محیط‌های هدف باید بررسی شوند.
- سمت مرورگر debounce برابر ۲۵۰ ms و cache درون همان صفحه دارد. شمار query، زمان پاسخ، فشار درخواست و rate limiting در runtime اندازه‌گیری/آزمون نفوذ نشدند.

### PERF-05 — cache و query: چند guard مفید وجود دارد؛ cold path هنوز نیازمند دادهٔ واقعی است

شمارش static در سورس غیر-vendor: ۲۳ محل `new WP_Query`, ۱۹ `get_posts`, ۱۵ `get_terms`, ۳۸ فراخوانی مستقیم متدهای `$wpdb`, ۲۹ `get_transient` و ۳۱ `set_transient`. این تعداد **call site** است، نه query count هر درخواست.

- `tara_home_query()` در `inc/tara-p0.php:455–521` فقط ID می‌گیرد، `no_found_rows=true` می‌گذارد و برای محتوای عمومی ۶۰۰ ثانیه transient می‌سازد؛ کاربر واردشده از cache عبور می‌کند. این رفتار را به cache عمومی دادهٔ شخصی تبدیل نکنید.
- شاخص هنرمندان در `artist-template.php:337–374` transient نسخه‌دار ۱۰ دقیقه‌ای دارد؛ در cache miss همهٔ ترم‌ها (`number => 0`) را می‌خواند و بعد در PHP مرتب می‌کند. این برای قابلیت فهرست/الفبای فعلی طراحی شده، ولی هزینهٔ cold-cache با تعداد واقعی هنرمندها سنجیده نشده است.
- cache شمارنده‌های حساب در `tara-account.php:1905–1928` با کلید شامل `user_id` است. این keying را نباید برای cache مشترک عمومی ساده کرد. cache دائمی object از پیش‌فرض فرض نشده؛ transients ممکن است بسته به نصب در options دیتابیس ذخیره شوند.
- `myfunctions.php` یک query با `posts_per_page => -1` دارد، اما در مسیر تشخیصی مدیر و پس از پارامتر/term مشخص اجرا می‌شود؛ صرف وجود این عبارت دلیلِ hotspot عمومی نیست.

### PERF-06 — ترتیب/defer اسکریپت‌ها و WP Rocket هنوز runtime-تأیید نشده است

enqueueهای اصلی در `functions.php` وابستگی‌ها را نشان می‌دهند: `scripts.js` و `owl.carousel.js` به jQuery وابسته‌اند؛ Owl برای ریل فعال صفحهٔ خانه مشروط است؛ `hero-slider.js` فقط خانه؛ پلیر به‌همراه LRC و waveform در مسیرهای منتخب؛ `tara-search-bounds.js` در enqueue اصلی عمومی است، درحالی‌که کد آن برای نتایج SearchWP است.

`inc/ab-perf.php` از `script_loader_tag` برای افزودن `defer` به اسکریپت‌ها استفاده می‌کند، با keep/skip filterها. هیچ نسخه/تنظیم WP Rocket در دسترس نبود، پس ترتیب واقعی dependencyها، inline scriptهای افزونه، delay/defer، duplicate request و exclusionها `NOT TESTED` هستند. هیچ exclusion عمومی برای WP Rocket تجویز نشده و هیچ اسکریپتی در این مرحله defer/delay/remove نشده است.

### PERF-07 — تصاویر/فونت‌ها و markup

فونت‌ها self-hosted هستند؛ `style.css` شامل `font-display: swap` است و `inc/ab-perf.php` برای فونت‌های منتخب preload می‌سازد. در قالب، کارت‌های زیادی `loading="lazy"` و `decoding="async"` دارند؛ بعضی heroها `eager`/`fetchpriority="high"` می‌گیرند. این‌ها مشاهدات سورس‌اند؛ اینکه کدام تصویر LCP است، کدام font دانلود می‌شود و CLS واقعی چقدر است `NOT TESTED` است.

## 6. SEO، امنیت، دسترس‌پذیری و سازگاری که باید ثابت بمانند

- تغییر v4.4.5 در پلی‌لیست، robots را از مسیر مرکزی `wp_robots` برای صفحهٔ public و حالت noindex برای private/unlisted/not-found مدیریت می‌کند. canonical، schema، title، permalinkها و robots نباید در ازای کاهش هزینه حذف یا تضعیف شوند.
- `tara-account.php` شامل routeهای REST با permission callback مشترک `$auth` است؛ تنها health route عمداً عمومی است. endpointهای AJAX عمومی نیز باید رفتار nonce/قابلیت فعلی را حفظ کنند. بررسی این ممیزی static است، نه penetration test.
- آزمون‌های release قبلی، رفتارهای امنیت/حساب و robots را پوشش داده‌اند؛ تغییر performance نباید cache عمومی برای دادهٔ session/account بسازد.
- metadata قالب در `style.css`: `Requires at least: 5.5`, `Tested up to: 6.7`, `Requires PHP: 7.4`. کد در این نوبت با parser PHP-WASM 8.4.1 بررسی شد، اما اجرای runtime روی PHP 8.1 یا matrix کامل WordPress 5.5–نسخه‌های فعلی انجام نشد.
- RTL، responsive، player، جست‌وجو، account، و SEO بخشی از پذیرش هستند؛ هیچ feature یا صفحه‌ای برای به‌دست‌آوردن امتیاز عملکرد حذف نمی‌شود.

## 7. آزمون‌های baseline

### اجرای مستقیم این ممیزی روی آرشیو tag

| آزمون | نتیجه |
|---|---:|
| `node tools/run-all-tests.mjs --fast` | **۴۶/۴۶ suite پاس** |
| `node tools/php-lint.mjs taranehyar` | **PHP-WASM 8.4.1، ۱۲۱/۱۲۱ فایل parse شد** |
| `python3 tools/minify-css.py --check` (از suite) | **۱۰/۱۰ minified محتوا برابر و تازه** |

محیط اجرای suite: Node `v22.22.3`, npm `10.9.8`; وابستگی‌های npm فقط داخل آرشیو موقت `/tmp` نصب شدند، نه در checkout اصلی. Chromium executable و PHP CLI در محیط حاضر نبودند؛ `/tmp/wpcore/staging` هم موجود نبود.

### نتایج تاریخی که از هم تفکیک می‌شوند

`docs/RELEASE-4.4.5.md` روی tag، QA قبلی release را با WordPress staging 6.7.1 و دادهٔ synthetic ثبت کرده است (از جمله ۹ فایل/۲۵۶ assertion و suite مرورگر ۶۶/۶۶). این موارد در این نوبت دوباره اجرا نشدند. همان سند metrics عملکردش را بر پایهٔ v4.4.4 می‌داند؛ بنابراین آن اعداد برای خواستهٔ «فقط v4.4.5» قابل استفاده نیستند.

## 8. گیت انتشار و گام بعدی

**تصمیم انتشار:** v4.5.0 منتشر نشود. هنوز کدی تغییر نکرده، runtime baseline v4.4.5 نداریم، WP Rocket واقعی آزموده نشده و هیچ مقایسهٔ قبل/بعد وجود ندارد. این blockerها باید در گزارش بعدی یا صریحاً رفع شوند یا به‌عنوان `NOT TESTED` باقی بمانند.

ترتیب امن ادامه:

1. ادامه فقط پس از رفع تعارض شاخه/محیط: این جلسه به شاخهٔ Arena فعلی مقید است و شاخهٔ `performance/v4.5.0` قابل ساخت نبود؛ checkout اصلی نیز پیشاپیش کثیف است. برای پیاده‌سازی مطابق scope کاربر، محیط/جلسه‌ای لازم است که از tag دقیق `v4.4.5` به شاخهٔ عملکردی مجاز اختصاص یافته باشد.
2. در staging ایزوله و با v4.4.5، مسیرهای home، single، artist/taxonomy، search، playlist، account (مهمان و واردشده) و 404 را با cache سرد/گرم و viewportهای ثابت اندازه بگیرید. نسخهٔ PHP/WordPress، data fixture، افزونه‌ها، cache headers و throttling را ثبت کنید.
3. سپس فقط تغییرهای کاندید با evidence کد/runtime پیاده شوند؛ همان suiteها و همان محیط/داده برای مقایسهٔ قبل/بعد تکرار شوند. noindex/canonical/schema، URL/permalink، player، جست‌وجو، حساب، RTL، دسترس‌پذیری و responsive معیار رگرسیون‌اند.
4. تا زمان validation، هیچ tag، release، deploy یا migration انجام نشود.

**Rollback در وضعیت فعلی:** تغییر کدی یا دیتابیسی وجود ندارد، پس rollback اجرایی لازم نیست. برای هر انتشار آتی، package/tag `v4.4.5` و SHA-256 بالا مرجع بازگشت می‌مانند؛ مهاجرت دیتابیس در این ممیزی پیشنهاد نشده است.
