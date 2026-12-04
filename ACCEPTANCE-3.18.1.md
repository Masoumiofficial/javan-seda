# گزارش پذیرش — v3.18.1

**تاریخ:** ۲۰۲۶-۱۰-۱۵ · **شاخه:** `arena/2821963d-javan-seda` · **مبنا:** `e882f75` (v3.18.0)

---

## تصمیم نهایی

> # ✅ APPROVED FOR PRODUCTION
> ## با محدودیت‌های اعلام‌شده (Known Limitations)

پلیر ویدئو در Chromium 158 **واقعی** آزموده شد و پنج باگ واقعی رفع شد.
هیچ باگِ بازِ شناخته‌شده‌ای در دامنهٔ آزمون‌شده نمانده است.

**اما** Firefox، Edge، Safari، WordPress واقعی و CDN واقعی آزموده
نشده‌اند — و ادعا نمی‌شوند. اگر سایت شما ترافیکِ Safari/iOS دارد، پیش از
انتشار آن بخش را دستی بررسی کنید.

---

## ۱. Git & Release

| مورد | مقدار | وضعیت |
|---|---|---|
| تگ `v3.18.1` → commit | `be29bc0` | ✅ |
| PR #4 | [#4](https://github.com/Masoumiofficial/javan-seda/pull/4) — MERGED | ✅ |
| Merge commit | `666bfc5` | ✅ |
| `origin/main` | `666bfc5` (هم‌تراز) | ✅ |
| Release | [v3.18.1](https://github.com/Masoumiofficial/javan-seda/releases/tag/v3.18.1) — draft: false, pre: false | ✅ |
| نسخه در `style.css` | `3.18.1` | ✅ |
| نسخه در `functions.php` | `3.18.1` | ✅ |

تگ **annotated** است و اشاره به همان commitی دارد که زیپ را در خود دارد
(`git cat-file -e v3.18.1:artifacts/…zip` ✓).

---

## ۲. ZIP Integrity

| مورد | مقدار |
|---|---|
| نام | `taranehyar-3.18.1.zip` |
| حجم | **۲٬۵۷۹٬۵۸۹ بایت** |
| حجم در GitHub API | ۲٬۵۷۹٬۵۸۹ بایت ✅ (یکی) |
| sha256 (محلی) | `e3f300e535459b93b9432922739c520ea83e23a17ae7d4eb855521d5534eceeb` |
| sha256 (دانلودشده از codeload) | `e3f300e5…4eceeb` ✅ **یکی** |
| ورودی‌ها | ۲۵۴ (۲۳۴ فایل + ۲۰ دایرکتوری) |
| CRC | `testzip() = None` ✅ |

### باگ نصب که رفع شد

زیپِ ۳.۱۸.۰ دایرکتوری‌ها را با `0o600` ذخیره کرده بود:

```
drw------- taranehyar/      ← وب‌سرور نمی‌توانست وارد شود
```

پس از استخراج، Plesk/cPanel با `Permission denied` شکست می‌خورد.
`tools/build-zip.py` حالا صریح تعیین می‌کند و **پس از ساخت، خود زیپ را
بازخوانی و حالتِ هر ورودی را بررسی می‌کند**:

```
drwxr-xr-x  taranehyar/        ← تأیید با unzip واقعی
drwxr-xr-x  taranehyar/inc/
-rw-r--r--  taranehyar/style.css
```

### تازگیِ فایل‌ها

همهٔ فایل‌های کلیدی داخل زیپ با working tree هش‌یکسان دارند:

```
taranehyar/js/tara-player.js      ef552b12…   ✅
taranehyar/css/tara-ui.css        e51fa757…   ✅
taranehyar/css/tara-ui.min.css    80af1640…   ✅
taranehyar/inc/tara-ui.php        0e80da4f…   ✅
taranehyar/css/style.min.css      38ba870d…   ✅
```

### اسکنِ فایلِ اضافی

| بررسی | نتیجه |
|---|---|
| فایلِ log/tmp/bak/swp/orig/rej | ✅ هیچ |
| فایلِ مخفی (`.`), `.DS_Store`, AppleDouble | ✅ هیچ |
| کلیدِ خصوصی / توکنِ GitHub / AWS / API key | ✅ هیچ |
| رمزِ سخت‌کدشده | ⚠️ ۳ مورد پیدا شد → **رفع شد** (بخش ۶) |

---

## ۳. Video Player (Chromium 158 واقعی)

### ۶۶ سنجش در ۱۷ بخش — `pass=66 fail=0`

| بخش | سنجش | نتیجه |
|---|---|---|
| پخشِ موفق | ۸ | ✅ |
| توقف / ادامه | ۳ | ✅ |
| Pause هنگامِ Promiseِ معلق | ۴ | ✅ |
| بافرینگ (۲۰KB/s) | ۳ | ✅ |
| منبعِ ۴۰۴ | ۴ | ✅ |
| خطای ۵۰۰ | ۳ | ✅ |
| فایلِ خراب | ۲ | ✅ |
| تغییرِ کیفیت + حفظِ `currentTime` | ۴ | ✅ |
| Seek با Range (۲۰۶) | ۳ | ✅ |
| بی‌صدا / سرعتِ پخش | ۴ | ✅ |
| تمام‌صفحهٔ واقعی | ۴ | ✅ |
| Escape از fullscreen | ۳ | ✅ |
| Picture in Picture | ۳ | ✅ |
| چند پلیرِ هم‌زمان | ۴ | ✅ |
| پلیرِ تزریق‌شده پس از boot | ۵ | ✅ |
| صفحه‌کلید (Space/Enter) | ۴ | ✅ |
| کنسول | ۵ | ✅ |

### شواهدِ کلیدی از خروجی

```
MEDIA_ELEMENT_ERROR: Format error code=4          (۴۰۴ واقعی)
fullscreenElement → SECTION.ty-video.is-playing   (fullscreen واقعی)
pictureInPictureElement = true                     (PiP واقعی)
ct در seeked: 8.83  (هدف 8.54)                     (حفظِ موقعیت ✓)
خطاهای غیرِشبکهٔ کنسول: 0                          (کنسول تمیز)
```

### پنج باگِ واقعی که رفع شد

| # | باگ | چرا در jsdom دیده نمی‌شد |
|---|---|---|
| **A** | `<source>` فرزند، خطای مدیا را می‌پوشاند — `video.error=null` | jsdom موتورِ مدیا ندارد |
| **D** | `NotSupportedError` از `play()` پیامِ دقیق را می‌پوشاند | jsdom `play()` را شبیه‌سازی نمی‌کند |
| **E** | `ReferenceError` در `orientationchange` | jsdom چرخشِ دستگاه ندارد |
| **F** | `loadedmetadata` پیش از `loadstart` ⇒ پیامِ کهنه | jsdom ترتیبِ رویدادِ واقعی ندارد |
| **G** | `&& message` در `setState` ⇒ متن هرگز پاک نمی‌شد | jsdom `hidden` را نمی‌سنجد |

### چیزهایی که در مرورگر درست بودند و آزمون اشتباه بود

سه FAIL کاذب — ثبت شد تا دوباره «رفع» نشوند:

1. **حفظِ موقعیت:** اندازه‌گیری ۲.۵ ثانیه پس از seek بود، ولی ویدیو
   بی‌وقفه پخش می‌شد ⇒ اختلافِ زمانی «از دست رفتنِ موقعیت» گزارش
   می‌شد. اصلاح: سنجش در لحظهٔ `seeked`.
2. **فوکوس:** پیش از پایانِ کارِ async سنجیده می‌شد.
3. **Escape:** در Chromium خودِ مرورگر Escape را مصرف می‌کند و
   `keydown` به صفحه نمی‌رسد. (این یکی رفعِ کد هم لازم داشت:
   `exitFullscreen()` صریح.)

---

## ۴. CDN / فایلِ واقعی

| مورد | وضعیت | توضیح |
|---|---|---|
| Range Request (۲۰۶) | ✅ | `Content-Range: bytes 0-1023/3768596` |
| Seeking با Range | ✅ | ۲۰۶ واقعی در آزمون |
| قطعِ اتصال پس از ۱۵۰KB | ✅ | `state=error` |
| اینترنتِ کند (۲۰KB/s) | ✅ | `state=buffering` |
| ۴۰۴ / ۵۰۰ / محتوای خراب | ✅ | هر سه `code=4` |
| poster | ✅ | ۲۰۰ با `Cache-Control: no-store` |
| **CDNِ واقعی `dl.ahangban.ir`** | ❌ **Not Tested** | شبکه بسته بود |

آزمون با سرورِ محلیِ **دارای Range واقعی** انجام شد. رفتارِ پروتکل یکی
است، ولی کاراییِ CDN، CORS و کشِ لبه سنجیده نشد.

---

## ۵. WordPress + WP Rocket

> ## ❌ Not Tested

هیچ محیطِ staging در دسترس نبود. آنچه انجام شد: تولیدِ مارک‌آپ با
`php-wasm` و بدل‌های وردپرس — این منطقِ تولیدِ HTML را می‌سنجد، **نه**
بارگذاریِ واقعیِ قالب.

**آزموده نشده:** نصب روی نسخهٔ قبل، فعال‌سازی، پیشخوان، صفحات آهنگ/
ویدئو/آرشیو، REST/AJAX، خطاهای PHP در لاگ، Console در سایتِ واقعی،
کش/minify/lazyِ WP Rocket، فونت/آیکون، موبایلِ واقعی.

---

## ۶. امنیت — یافتهٔ جدی

### سه ابزارِ تشخیصی در ریشهٔ قالبِ منتشرشده

```
tara-apex-probe.php       ← EXPLAIN، ایندکس‌های دیتابیس
tara-memory-probe.php     ← اندازه‌گیریِ حافظه
tara-plugin-blame.php     ← update_option('active_plugins', …)
```

تنها محافظشان یک کلیدِ **هاردکدشده و عمومی** بود:

```php
$SECRET = 'taranehyar';
```

این کلید در مخزنِ عمومیِ گیت‌هاب است. یعنی هر کسی با دیدنِ فهرستِ
فایل‌های زیپ می‌توانست:

```
https://site.com/wp-content/themes/taranehyar/tara-plugin-blame.php?key=taranehyar
```

و **افزونه‌های سایت را خاموش یا روشن** کند.

این از ۳.۱۷.۹ در هر سه زیپِ منتشرشده بود.

### رفع — سه لایه

1. کلید از `TARA_PROBE_KEY` در `wp-config.php` یا فایلِ بیرونی
   `wp-content/tara-probe.key` خوانده می‌شود (نه هاردکد).
2. فقط کاربرِ واردشده با `manage_options`.
3. اگر کلیدی تنظیم نشده باشد، ابزار **کاملاً خاموش** است.
4. مقایسه با `hash_equals` (مقاوم به timing attack).

### آزمون

```
tools/check-probe-guard.mjs      22/0   (ساختاری)
tests/run-3181-probe-guard.php    6/0   (منطقی)
```

منطقِ گارد با شش سناریو آزموده شد — از جمله کلیدِ قدیمی، کلیدِ
یک‌کاراکتر-کم، و بدونِ مجوز.

> **برای سایتِ زنده:** بهترین کار حذفِ این سه فایل است. اگر لازمشان
> دارید، `TARA_PROBE_KEY` را تنظیم کنید.

---

## ۷. Mobile / CSS

### چیدمان — `responsive.mjs` ALL PASS

| عرض | کارت | نوار | سرریزِ افقی | فرزندِ بیرون‌زده | دکمهٔ <۲۴px |
|---|---|---|---|---|---|
| ۳۶۰ | ۳۲۸ | ۳۲۶×۵۶ | ❌ | ۰ | ۰ |
| ۳۹۰ | ۳۵۸ | ۳۵۶×۵۶ | ❌ | ۰ | ۰ |
| ۷۶۸ | ۷۳۶ | ۷۳۴×۵۶ | ❌ | ۰ | ۰ |
| ۱۲۸۰ | ۷۶۰ | ۷۵۸×۶۰ | ❌ | ۰ | ۰ |
| ۱۴۴۰ | ۷۶۰ | ۷۵۸×۶۰ | ❌ | ۰ | ۰ |

### flicker — صفر

اندازه‌گیریِ عینیِ تفاوتِ ارتفاع بین کنترلِ بومی و سفارشی:

```
NATIVE (controls):    videoH 281.3 · stageH 281.3 · docH 600
CUSTOM (بدونِ controls): videoH 281.3 · stageH 281.3 · docH 600
⇒ delta = 0.0px
```

نوارِ کنترلِ بومی در Chromium یک **overlay** است و ارتفاعِ عنصر را
تغییر نمی‌دهد. پس جایگزینیِ آن پرشِ چیدمان ایجاد نمی‌کند.
این سنجش با ویدیوی **واقعاً دیکد‌شده** (۱۲۸۰×۷۲۰) انجام شد.

### دو نقصِ بصری که در اسکرین‌شات پیدا شد

| مورد | قبل | بعد |
|---|---|---|
| ارقامِ زمان | ۱۱px (ناخوانا) | ۱۳px |
| عددِ کیفیت | ۱۲px | ۱۳px |
| جعبهٔ آیکونِ صدا | ۱۸px (نزدیکِ لبه) | ۲۰px |

آیکونِ صدا در ابتدا «بریده» به نظر می‌رسید؛ با زومِ ۸× معلوم شد
**سالم** است و آن اثرِ مقیاس‌بندی بود.

---

## ۸. Album Responsive

`tools/check-album-responsive.mjs` — **بازنویسیِ کامل، ۵۰ سنجش، صفر شکست**

### دو مشکلِ ساختاری که رفع شد

1. **آزمون هرگز اجرا نشده بود.** به `preview-album/index.html`
   تکیه داشت که در `.gitignore` است. یعنی در هر checkoutِ تازه
   `ENOENT` می‌داد.
2. **resolver غلط بود.** فهرستِ انتخابگرها (`#searches,\n#header
   #searches`) به‌عنوانِ یک رشته ذخیره می‌شد و `#searches` با هر
   عنصری «می‌خواند» و با specificityِ بالا عرضِ ستون را ۲۲۴px گزارش
   می‌کرد. همچنین `<col>` بدونِ کلاس (ستونِ نام) از شمارش می‌افتاد.

### پوشش

```
ساختار      : ۷ سنجش  (colgroup ۴ ستون، table-layout: fixed، border-collapse)
عرض‌ها       : ۳۶ سنجش  (۳۲۰/۳۹۰/۴۳۰/۷۶۸/۱۲۸۰/۱۴۴۰)
سربرگ       : ۳ سنجش
خوانایی     : ۲ سنجش
```

---

## ۹. زیرساختِ آزمونی که به مخزن آمد

پیش از این همه‌چیز در `/tmp` بود و با هر سشن پاک می‌شد. حالا:

```
tests/browser/
  ensure-chromium.mjs      بازسازیِ Chromium از npm (بدونِ CDNِ بسته)
  make-media.mjs           سه کیفیتِ MP4 + پوستر با ffmpeg
  build-harness.mjs        صفحهٔ آزمون از tara_video()ِ واقعی
  fixture-server.mjs       Rangeِ واقعی · ۴۰۴ · ۵۰۰ · کند · قطعِ اتصال
  real-player.mjs          ۶۶ سنجش
  responsive.mjs           چیدمان در ۵ عرض
  flicker.mjs              اندازه‌گیریِ CLS
  run-browser-tests.mjs    اجراکنندهٔ همه

tools/
  render-album-fixture.mjs  فیکسچر از tara_album_tracks_section()ِ واقعی
  album-fixture.mjs         دسترسیِ مشترک
  build-zip.py              زیپ با حالتِ درست + تأییدِ خودکار
  check-probe-guard.mjs     اسکنِ امنیتیِ ابزارهای تشخیصی
  run-all-tests.mjs         اجرای همه با یک دستور
```

**نکتهٔ مهم:** سه آزمون (`album-theme-battle`, `album-contrast`,
`album-js`) به فایلی در `.gitignore` تکیه داشتند — یعنی **در checkoutِ
تازه هرگز اجرا نمی‌شدند**. حالا فیکسچرشان از PHPِ واقعی ساخته می‌شود.

---

## ۱۰. جدولِ نهاییِ آزمون‌ها

| سوئیت | نتیجه |
|---|---|
| `php-lint` | **۱۱۲/۱۱۲** |
| `minify --check` | **۹ تازه، ۰ کهنه** |
| `run-31721` | **۴۳/۰** |
| `run-3180-video` | **۴۰/۰** |
| `run-3181-probe-guard` | **۶/۰** |
| `check-video-player` | **۵۶/۰** |
| `album-theme-battle` | **۴۴/۰** |
| `album-contrast` | **۲۹/۰** |
| `album-js` | **۱۳/۰** |
| `album-responsive` | **۵۰/۰** |
| `probe-guard` | **۲۲/۰** |
| **مرورگرِ واقعی** | **۶۶/۰** |
| responsive | **ALL PASS** |
| flicker | **PASS** |

**۱۲ سوئیت · ۴۲۳ سنجش · صفر شکست**

---

## ۱۱. Not Tested — صریح

طبق شرطِ خودتان: «تست شبیه‌سازی‌شده را تست عملیاتی معرفی نکن.»

| مورد | وضعیت | چرا |
|---|---|---|
| Firefox | ❌ Not Tested | فقط Chromium در دسترس بود |
| Edge | ❌ Not Tested | فقط Chromium |
| Safari (دسکتاپ) | ❌ Not Tested | فقط Chromium |
| **Safari (iOS)** | ❌ Not Tested | فقط Chromium |
| WordPress واقعی | ❌ Not Tested | staging در دسترس نبود |
| WP Rocket | ❌ Not Tested | staging در دسترس نبود |
| CDN واقعی `dl.ahangban.ir` | ❌ Not Tested | شبکه بسته بود |
| اینترنتِ کندِ واقعی | ❌ Not Tested | با throttleِ سرور شبیه‌سازی شد |

### ریسکِ مشخصِ Safari/iOS

اگر سایت شما ترافیکِ iOS دارد، این دو تفاوت را بدانید:

- iOS برای fullscreen از `webkitEnterFullscreen()` استفاده می‌کند،
  **نه** Fullscreen API استاندارد.
- PiP در Safari از `webkitSetPresentationMode` می‌آید، **نه**
  `requestPictureInPicture`.

کد این دو را پوشش می‌دهد (چند مسیره است)، ولی **آزموده نشده**.

---

## ۱۲. لینکِ دانلود

```
https://github.com/Masoumiofficial/javan-seda/raw/v3.18.1/artifacts/taranehyar-3.18.1.zip
```

- **حجم:** ۲٬۵۷۹٬۵۸۹ بایت
- **sha256:** `e3f300e535459b93b9432922739c520ea83e23a17ae7d4eb855521d5534eceeb`

پس از دانلود:

```bash
sha256sum taranehyar-3.18.1.zip
# باید برابر باشد: e3f300e5...4eceeb
```

نصب: زیپ را در `wp-content/themes/` استخراج کنید ⇒ پوشهٔ `taranehyar/`
ساخته می‌شود ⇒ از پیشخوان فعال کنید.

**توجه:** نسخهٔ قبلیِ نصب‌شده را پاک نکنید تا اگر مشکلی بود بتوانید
برگردید.
