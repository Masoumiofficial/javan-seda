# ترانه‌یار — نسخهٔ ۴.۵.۵

تاریخ بسته‌بندی: ۲۰۲۶-۱۰-۱۵ · نسخه: ۴.۵.۵

**دانلود مستقیم:** https://raw.githubusercontent.com/Masoumiofficial/javan-seda/v4.5.5/artifacts/taranehyar-4.5.5.zip

**صفحهٔ GitHub Release:** https://github.com/Masoumiofficial/javan-seda/releases/tag/v4.5.5

## بستهٔ توزیع

| مورد | مقدار |
|---|---:|
| فایل | `artifacts/taranehyar-4.5.5.zip` |
| فایل‌ها | ۲۵۳ |
| پوشه‌ها | ۲۰ |
| حجم خام | ۷٬۰۶۰٬۵۵۶ بایت |
| حجم ZIP | ۲٬۷۲۷٬۸۳۲ بایت |
| SHA-256 | `652e93d0d1cd875314abb064eb071ce888d742bf7936ef11d06e21fa7993a4d0` |

بسته با `python3 tools/build-zip.py` ساخته شد. CRC، مسیرهای امن، mode استاندارد فایل‌ها/پوشه‌ها، فایل‌های لازم نصب و هم‌خوانی نسخه بررسی شدند. بسته فقط محتوای پوشهٔ `taranehyar/` را دارد.

## تغییرات

- پایانِ بارگذاریِ آغازینِ loader اکنون با `DOMContentLoaded` ثبت می‌شود؛ تصویر، فونت و اسکریپتِ async شرطِ بسته‌شدن پنل نیستند. نشانگرِ head اجرای دیرهنگام را پوشش می‌دهد. سقفِ سه‌ثانیه‌ای فقط fail-safe است و `ready=true` جعل نمی‌کند.
- `tara:navfailed` آمادگی را false نگه می‌دارد؛ TaraNav، history و BFCache در رفتارهای موجود حفظ شده‌اند. blurهای overlay و پنل به ۳px و ۱۲px کاهش یافته و سایه‌های پنل کم‌شمارتر شده‌اند.
- اصلاح cursor اعلانِ دنبال‌کننده: `WP_Post::post_modified_gmt` رشتهٔ UTC است؛ اکنون با `strtotime(... . ' UTC')` به Unix time تبدیل می‌شود و در `tara_nf_since` ذخیره می‌شود، به‌جای cast به عددِ ابتدای رشته.

## راستی‌آزمایی

- `node tools/run-all-tests.mjs --fast`: **۵۲/۵۲ سوئیت پاس**؛ PHP lint هم‌زمان **۱۲۲/۱۲۲ فایل سالم**.
- `node tools/check-version.mjs`: **۷/۷**؛ نشانگرهای `style.css`، PHP fallback و `tara-player.js` همگی `4.5.5` هستند.
- `node tools/check-follow-notify.mjs`: **۲۸/۲۸**؛ regression با مقدار رشته‌ای شبیه `WP_Post::post_modified_gmt`، ۲۱ نوشته با ثانیه‌های متفاوت را از مرز batch بیست‌تایی عبور می‌دهد و پیشروی cursor/اعلان پست ۲۱ را بررسی می‌کند.
- `node tests/browser/loader-glass.mjs` با Chromium **158.0.8127.0**: **۵۰/۵۰**.
- بررسی CSS فشرده: **۱۱ محتوا برابر منبع**؛ یک timestamp قدیمیِ `style.min.css` گزارش می‌شود و در این حالت قالب فایل منبع را سرو می‌کند.

## محدودیت و موردِ باز

آزمون regression اعلان در PHP-WASM با mock وردپرس و مقدارهای رشته‌ای انجام شده است؛ **WordPress staging/Production و دیتابیس واقعی در این محیط در دسترس/آزموده نبودند**. بنابراین سازگاری runtime سایت و رفتار WP-Cron زنده تأیید نشده‌اند.

مرز batch وقتی بیش از ۲۰ نوشته دقیقاً در یک ثانیهٔ یکسان `post_modified_gmt` داشته باشند، یک ریسکِ جداگانهٔ cursor است و در این نسخه تغییر نکرده است. همچنین سقف فعلیِ ۵۰۰ user برای خواندن follower meta باقی است. هر دو مورد پیش از اتکا به اعلان‌ها در سایت پرترافیک باید روی staging سنجیده و در صورت نیاز جداگانه اصلاح شوند.

مقایسهٔ loader در Chromium یک fixture کنترل‌شده بود، نه سایت زنده؛ LCP/CLS/INP، TTFB یا صرفه‌جویی CPU/GPU برای این نسخه ادعا نمی‌شود.

## نصب

1. از فایل‌ها و دیتابیس سایت نسخهٔ پشتیبان بگیرید.
2. در WordPress به **نمایش ← پوسته‌ها ← افزودن پوستهٔ تازه ← بارگذاری پوسته** بروید و ZIP را آپلود کنید.
3. پس از نصب، cache مرورگر، WordPress و افزونهٔ cache را پاک کنید.

> ZIP در فایل‌های tag نسخه قرار دارد و از لینک مستقیم بالا دریافت می‌شود. صفحهٔ Release لینک دانلود را دارد؛ اگر بخش Assets خالی باشد، فایل همچنان از raw tag قابل دریافت است.
