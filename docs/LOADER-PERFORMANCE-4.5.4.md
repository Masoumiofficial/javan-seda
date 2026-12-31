# اصلاحِ performance لودر — مبنای v4.5.4

این یادداشت مقایسهٔ loader نسخهٔ ۴.۵.۵ با baselineِ `v4.5.4` را ثبت می‌کند. ZIP منتشرشدهٔ `v4.5.4` دست‌نخورده مانده است.

## علت و رفتارِ تازه

در مبنا، پایانِ بارگذاریِ آغازین به `window.load` وابسته بود. در نتیجه تصویر، فونت یا اسکریپتِ مستقلِ کند می‌توانست پنل را بی‌دلیل نگه دارد. همان `max=15000` هم برای guard آغازین و هم برای timeout بعد از نمایش استفاده می‌شد.

اکنون:

- آمادگیِ عادیِ بارگذاریِ آغازین با `DOMContentLoaded` ثبت می‌شود؛ `window.load` در loader دیگر شنوندهٔ پایان نیست.
- اسکریپتِ پیکربندیِ head وضعیتِ DCL را ثبت می‌کند. اگر loader پس از رخداد اجرا شود، با نشانگر یا `readyState === 'complete'` همان لحظه ادامه می‌دهد؛ در غیر این صورت DCL را می‌شنود.
- سقفِ پیش‌فرض از آغازِ هر دوره ۳۰۰۰ms است و با ظاهرشدنِ پنل دوباره شروع نمی‌شود. پایانِ اضطراری `data-ab-done="timeout"` و `data-ab-ready="false"` می‌گذارد؛ فقط DCL، `tara:navigated`، پایانِ دستیِ صریح و بازگشتِ BFCache آمادگی را true می‌کنند.
- `tara:navfailed` آمادگی را false می‌گذارد تا fallback ناوبریِ کامل انجام شود. قراردادهای موجودِ `tara:navstart`, `tara:navigated`, history و `pageshow(persisted)` حفظ شده‌اند.
- delayِ ۲۵۰ms و settleِ ۹۰ms حفظ شدند. `min_show` با مقدار پیش‌فرض صفر باقی می‌ماند تا filter قدیمی بتواند کفِ دلخواه را تعیین کند؛ fadeِ CSS و settle برای خروجِ معمول حفظ شده‌اند.
- filterِ `tara_loader_config` و کلیدهای زمان‌بندی حفظ شده‌اند. مقدارهای PHP منبعِ پیکربندی‌اند؛ fallbackهای JS فقط برای حالتِ پیکربندیِ غایب/نامعتبر هستند.

## CSS و حرکت

- blurِ overlay از ۷px به ۳px و blurِ پنل از ۲۰px به ۱۲px کاهش یافت.
- سایهٔ پنل در هر دو حالتِ روز و شب از چهار لایه به دو لایه رسید.
- انیمیشن‌های موجود همچنان به opacity/transform محدودند و `prefers-reduced-motion` همچنان چرخش و transition را خاموش می‌کند.
- این تغییرهای CSS از روی سورس/محاسبهٔ style بررسی شده‌اند؛ **کاهشِ CPU، زمانِ paint یا مصرفِ GPU اندازه‌گیری و ادعا نشده است**.

## راستی‌آزمایی

| آزمون | نتیجه |
|---|---:|
| `node --check` برای loader، آزمون مرورگر و checker | سالم |
| `node tools/check-loader.mjs` | ۵۴/۵۴ |
| `node tests/browser/loader-glass.mjs` با Chromium 158.0.8127.0 | ۵۰/۵۰ |
| مقایسهٔ ۳‌بارهٔ JS برچسبِ `v4.5.4` با loader تازه | میانهٔ DCL→done: ۹۰۶٫۷ms در برابر ۰٫۱ms |
| `node tests/smoke-nav-31717.mjs` | ۵۶/۵۶ |
| `node tools/run-all-tests.mjs --fast` | ۵۲/۵۲؛ PHP lint هم‌زمان ۱۲۲/۱۲۲ |
| `node tools/php-lint.mjs taranehyar/inc/ab-loader.php` | ۱/۱ |

در مقایسهٔ کنترل‌شده، `ab-loader.js` دقیقاً از تگِ `v4.5.4` و نسخهٔ کاریِ حاضر در همان Chromium اجرا شد؛ در هر یک از سه نوبت، درخواستِ تصویر، فونت و اسکریپتِ async تا ۹۰۰ms پس از DCL معلق ماند. میانهٔ DCL تا `data-ab-done` از **۹۰۶٫۷ms** (نسخهٔ قدیمی، پایان با `load`) به **۰٫۱ms** (نسخهٔ تازه، پایان با DCL) رسید. پیش از پاسخِ منابع، قدیمی هنوز done نشده و پنلش روشن بود؛ نسخهٔ تازه `domcontentloaded`/`ready=true` ثبت کرده بود، پنل نساخته بود و `window.load` هنوز رخ نداده بود. این اختلاف فقط در همان fixture و با منابعِ عمداً معلق سنجیده شده است؛ نه سرعتِ سایت زنده، نه صرفه‌جوییِ CPU/GPU و نه بهبودِ Core Web Vitals را ثابت می‌کند.

آزمونِ مستقیمِ `loader-glass.mjs` هم یک نمونهٔ جدا از فاصلهٔ DCL تا ثبتِ پایان را **۰٫۱۰ms** دید؛ آن هم عددِ fixture است، نه اندازه‌گیریِ سایت زنده. در آن سناریو، تصویر/فونت/اسکریپتِ async عمداً بی‌پاسخ ماندند و `window.load` هنوز رخ نداده بود.

آزمونِ TaraNav از سورسِ واقعی استفاده می‌کند: پاسخِ موفق، کلیکِ تکراری، Back/Forward، پاسخِ 503 و abortِ timeout. فقط در fixture، timeoutِ ۱۲ثانیه‌ایِ TaraNav به ۸۰ms مقیاس شد تا مسیرِ abort سریع آزموده شود؛ مقدار production در TaraNav دست‌نخورده است. رفت‌وبرگشتِ کاملِ مرورگر هم اجرا شد، ولی Chromiumِ headless در این اجرا `pageshow.persisted` واقعی نداد؛ شاخهٔ `pageshow(persisted=true)` با `PageTransitionEvent` مرورگر جداگانه آزموده شد.

## محدودیت‌ها

آزمون‌ها روی fixture محلی و Chromium هستند؛ WordPress زنده، Safari/Firefox، دستگاهِ فیزیکی، TTFB/LCP و Core Web Vitals در این تغییر اندازه‌گیری نشده‌اند. هیچ وابستگیِ پروژه‌ای تازه‌ای به manifestها اضافه نشده است.
