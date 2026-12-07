# پلیرِ حرفه‌ای — ۴.۱.۰

این سند تصمیم‌های فاز ۱ را ثبت می‌کند: چه ساخته شد، **چرا** این
راه انتخاب شد، چه چیزی رد شد، و چه چیزی هنوز آزموده نشده.

> قاعدهٔ حاکم: هیچ عددی در این سند بدونِ آزمون نیست. اگر می‌نویسد
> «۶۴ ستون»، آزمونی هست که ۶۴ را می‌شمارد.

---

## ۱. آنچه ساخته شد

| قابلیت | فایل | آزمون |
|---|---|---|
| Queue (حذف/جابه‌جایی/بعدی-بپخش) | `js/tara-player.js` | `tools/check-player-modes.mjs` · `tests/browser/player-modes-v410.mjs` |
| Shuffle / Repeat | همان | همان |
| پنلِ تمام‌صفحه | `inc/tara-fullscreen.php` · `js/tara-player.js` · `css/tara-ui.css` | `tools/check-fullscreen.mjs` · `tests/browser/fullscreen-v410.mjs` |
| Mini Playerِ شناور | `js/tara-player.js` · `css/tara-ui.css` · `inc/tara-ui.php` | `tools/check-mini.mjs` · `tests/browser/mini-player-v410.mjs` |
| Media Session | `js/tara-player.js` | `tools/check-media-session.mjs` · `tests/browser/media-session-v410.mjs` |
| Waveform | `js/tara-waveform.js` · `css/tara-ui.css` | `tools/check-waveform.mjs` · `tests/browser/waveform-v410.mjs` |

جمع: **۲۲ سوئیت** در `tools/run-all-tests.mjs`، همه پاس.

---

## ۲. Queue

### چرا Engine مالکِ صف است و نه UI

اگر UI خودش `splice` کند، `index` و `audio.src` از صف جدا می‌شوند
و کاربر آهنگِ دیگری می‌شنود. صف مالِ Engine است؛ UI فقط `queueOp`
صدا می‌زند.

### عملیات

- `remove` — آهنگِ جاری محافظت می‌شود (حذفش یعنی کاربر ناگهان
  چیزِ دیگری می‌شنود).
- `move` — `index` دنبالِ آهنگِ جابه‌جاشده می‌رود.
- `add next` — بلافاصله بعد از جاری، نه انتهای صف.
- `clear`.
- ضدتکرار با `src`، و اگر نبود با `id`.

### باگِ واقعی: `queueOp` دو بار صدا زده می‌شد

در `queueApply` یک فراخوانیِ زائد با شیءِ دورریختنی بود. اثرش
هست، نتیجه‌اش دور ریخته می‌شد:

```js
queueOp({ queue: queue, index: index }, op);   // ← زائد
var holder = { queue: queue, index: index };
queueOp(holder, op);
```

نتیجه: هر حذف **دو** آهنگ را برمی‌داشت (۴ → ۲ به‌جای ۳). آزمونِ
مرورگر گرفت؛ خواندنِ کد این را نشان نمی‌داد.

---

## ۳. Shuffle / Repeat

### Shuffle: جایگشت، نه random-per-step

با انتخابِ تصادفی در هر قدم، یک آهنگ می‌تواند دوبار بیاید و
آهنگِ دیگر هرگز. کاربر این را «گیر کردن» حس می‌کند. `buildShuffle`
با Fisher–Yates یک جایگشتِ کامل می‌سازد: در یک دور، هر آهنگ
دقیقاً یک‌بار. اندیسِ جاری اول نمی‌آید.

### Repeat: تفکیکِ `manual`

`nextIndex(st, n, manual)` تصمیم را از پخش جدا می‌کند:

- `ended` → `manual = false`
- دکمهٔ بعدی → `manual = true`

همین تفکیک، باگِ «قفل شدن در repeat-one» را از بین می‌برد: بدونِ
آن، در حالتِ repeat-one دکمهٔ «بعدی» هم همان آهنگ را می‌داد و
کاربر گیر می‌افتاد.

---

## ۴. پنلِ تمام‌صفحه

### تصمیم‌ها

| پرسش | پاسخ | چرا |
|---|---|---|
| یک پنل یا یکی برای هر کارت؟ | یکی | ۲۰ آهنگ = ۲۰ کاورِ ۶۴۰px در DOM |
| مارک‌آپ از PHP یا JS؟ | PHP | بدونِ JS هم کادرِ معنادار هست |
| `<audio>` در پنل؟ | هرگز | تنها مالکِ صدا Engine است |
| `<dialog>`؟ | نه | Safari/iOS تا ۱۵.۴ ناقص؛ لایهٔ stacking تازه |
| چیدمان؟ | یک ستونِ ۵۶۰px | در لپ‌تاپِ ۱۳ اینچ دوستونه فشرده می‌شود |

### دسترس‌پذیری

- `role=dialog` · `aria-modal` · `aria-labelledby/describedby`
- **دامِ فوکوس دو لایه:** `focusin`-trap + `inert`. فقط Tab کافی
  نیست — آزمون با `.focus()` بیرونی این را گرفت.
- Escape دو لایه: اول شعر، بعد پنل.
- بازگشتِ فوکوس به عنصرِ بازکننده — **و ترتیبش مهم است:** اول
  `inert` برداشته می‌شود، بعد `focus()`. برعکس = بی‌اثر.

### باگِ واقعی: `FS.init()` قبل از تعریفِ `FS`

`var FS` hoist می‌شود ولی تا رسیدن به مقدارش `undefined` است.
نتیجه: `TypeError` در خطِ اول و **مرگِ کلِ فایل** — `TaraPlayer`
هم ساخته نمی‌شد. استاتیک این را نشان نمی‌داد؛ فقط اجرا.

### باگِ دوم: نامِ دکمه و پنلِ شعر یکی بود

`q('[data-tara-fs-lyrics]')` اول دکمه را می‌گرفت، نه پنل. حالا پنل
`data-tara-fs-lyrics-panel` دارد.

### باگِ سوم: `state()` فیلدِ `card` ندارد

نامش `owner` است. دکمهٔ «ذخیره» هیچ‌وقت پیدا نمی‌شد.

---

## ۵. Mini Player

### صورتِ مسئله

dockِ چسبیدهٔ ۶۴px در صفحهٔ آهنگ فضا می‌گیرد. Mini یعنی: بردارش،
بگذارش هر جا، همه‌جا با خودت بیاورش.

### تصمیم‌ها

- **موقعیت درصدی**، نه pixel. با pixel، چرخشِ گوشی نوار را بیرون
  می‌اندازد.
- **pointer events**، نه touch/mouse جدا. `setPointerCapture` تا
  اگر انگشت از نوار بیرون رفت حرکت گم نشود.
- **آستانهٔ ۶px** — بدونِ آن هر کلیکِ لرزان نوار را جابه‌جا می‌کند.
- **دکمهٔ بازگشت** — بدونِ آن، کاربر می‌تواند نوار را جایی بگذارد
  که گم شود.

### سه باگِ واقعی

1. `box-sizing` نبود: ۳۲۰px + padding + border = ۳۴۲px.
2. کاور را از drag استثنا کرده بودم تا «از کاور هم بشود کشید».
   نتیجه: `pointerdown` شروع می‌کرد، آستانه رد می‌شد، و کلیکِ
   بعدی نادیده می‌ماند — دکمهٔ کاور **هرگز** پنل را باز نمی‌کرد.
3. «کوچک» با `toggle` نوشته شده بود. اگر نوار از قبل شناور بود،
   `toggle` آن را برمی‌گرداند — دقیقاً برعکس. حالا `float()` قطعی است.

### تصمیمِ طراحی، نه باگ

موقعیتِ درصدی در ۱۰۲۴px و ۳۹۰px یک معنا ندارد. نوارِ ۳۰۰px با
`x=78%` روی ۳۹۰px نیمه‌بیرون می‌افتد. `apply()` با ابعادِ فعلی
`clamp` می‌کند و `resize` هم دوباره.

---

## ۶. Media Session

### چرا جدی است

تنها پلِ پلیر با صفحهٔ قفل و هندزفری. بدونِ آن، پخش ادامه دارد
ولی کنترلش از دست رفته.

### چهار شکاف که پر شد

1. `setPositionState` نبود → نوارِ صفحهٔ قفل همیشه صفر.
2. `artwork` فقط `256x256 image/jpeg` بود → کاورِ PNG/SVG/WebP
   بی‌صدا رد می‌شد. حالا نوع از پسوند، سه اندازه.
3. `seekbackward`/`seekforward`/`seekto` نبودند → دکمهٔ «۱۵ ثانیه
   عقب» روی هدفون بی‌اثر.
4. `playbackState` تنظیم نمی‌شد → سیستم نمی‌دانست کدام دکمه را
   نشان دهد.

### باگِ اصلی

`syncMediaSession` فقط در `playing` صدا زده می‌شد. یعنی اگر کاربر
آهنگ را انتخاب کند و فوراً صفحه را قفل کند، صفحهٔ قفل «نامعلوم»
می‌ماند تا اولین صدا. حالا در `load` هم فرستاده می‌شود.

`album` دیگر `document.title` نیست — فیلدِ آلبومِ آهنگ است.

---

## ۷. Waveform

### تصمیمِ اصلی: کلاینت، نه سرور

AUDIT گفته بود «نیازمندِ پردازشِ سرور». رد شد، با سه دلیل:

1. پیش‌پردازش یعنی هر آپلودِ آینده باید از خطِ `ffmpeg` بگذرد.
   اگر نیامد یا شکست خورد، باید waveformِ خالی نشان دهیم — بدتر
   از نداشتنش.
2. سایت امروز هیچ فیلدِ `peak` ندارد. ساختش برای آهنگ‌های موجود
   یعنی یک اسکریپتِ دسته‌ای که با آپلودهای تازه هم‌گام نمی‌ماند.
3. Web Audio همان الان از فایل می‌خواند. هزینه: یک‌بار دانلودِ
   فایلِ کامل — و فقط وقتی پنل باز شود.

**کش:** `sessionStorage`، کلیدِ نسخه‌دار. شکلِ موج ارزشِ ماندگاریِ
بین‌جلسه‌ای ندارد و سهمیهٔ `localStorage` را می‌خورد.

### الگوریتم

- ۶۴ ستون (هر ستون ~۸px در ۵۶۰px).
- **حداکثر** دامنه در هر بخش، نه میانگین — میانگین شکل را صاف
  می‌کند و تفاوتِ بیت/آرام را از بین می‌برد.
- نرمال‌سازی به بلندترین ستون.
- حداقلِ ۲٪ ارتفاع تا ستون‌های سکوت محو نشوند.

### range می‌ماند

موج **پشتِ** `input[type=range]` می‌نشیند. اگر range را با `div`
عوض می‌کردیم، باید ARIA، کشیدنِ لمسی، و صفحه‌کلید را از نو
می‌ساختیم. موج فقط نمایش است.

### باگ‌های واقعی

1. `FS.init` فقط `getElementById('tara-fullscreen')` را می‌جست.
   اگر `id` نبود، پنل **هرگز** باز نمی‌شد — بدونِ هیچ خطایی. حالا
   `[data-tara-fs]` هم پذیرفته می‌شود.
2. `paintWave` از `open()` و از رویدادِ `load` صدا زده می‌شد. دومی
   کارِ اولی را لغو می‌کرد و `has-wave` ست نمی‌شد — موج رسم بود
   ولی نوارِ خطیِ قدیمی هم می‌ماند. حالا یک `src` = یک درخواست.

### آزمونِ شکل، نه تعداد

WAVِ آزمون پاکتِ بلند–آرام–بلند دارد. آزمون می‌سنجد ستون‌های
ابتدا/انتها بلند و وسط کوتاه باشند (نسبت > ۳). کدِ غلط هم می‌تواند
۶۴ عدد بدهد؛ فقط شکل ثابت می‌کند الگوریتم درست است.

---

## ۸. NOT TESTED — صادقانه

| مورد | چرا |
|---|---|
| WordPressِ واقعی | PHP CLI نیست؛ مارک‌آپ استخراج و در مرورگر سوار می‌شود |
| MP3/M4Aِ واقعی برای waveform | آزمون WAV است؛ `decodeAudioData` مسیرِ متفاوتی برای کدک‌ها دارد |
| CDNِ بدونِ `Access-Control-Allow-Origin` | فقط مسیرِ شکست آزموده شد، نه CDNِ واقعی |
| صفحهٔ قفلِ iOS/Android | Media Session با mock آزموده شد؛ ظاهرِ کنترل بدونِ دستگاه سنجیدنی نیست |
| WP Rocket / CDN / کش | `tara-waveform.js` وابسته به پلیر است؛ ترتیب پس از بهینه‌سازی سنجیده نشد |
| صفحه‌خوانِ واقعی (NVDA/VoiceOver) | نقش‌ها و برچسب‌ها سنجیده شد، نه تجربهٔ شنیداری |
| iOS Safari (AudioContext در حالتِ کم‌مصرف) | بدونِ دستگاه |
| CWVِ میدانی | Waveform فایلِ کامل را می‌کشد — روی ۳G اثر دارد |

---

## ۹. API عمومی (`window.TaraPlayer`)

```js
TaraPlayer.__v                      // '4.1.0'
TaraPlayer.load(tracks, i, card, autoplay, initialDock)
TaraPlayer.play() / pause() / toggle() / stop()
TaraPlayer.next(manual) / prev(manual)
TaraPlayer.seekPercent(p)           // ۰..۱۰۰
TaraPlayer.volume(0..1) / mute()
TaraPlayer.setShuffle(bool) / setRepeat('off'|'all'|'one')
TaraPlayer.queueOp({op, ...})       // remove|move|add|clear
TaraPlayer.subscribe(fn)            // fn(type, data)
TaraPlayer.state()                  // queue, index, current, title, …
TaraPlayer.emit(type, data)         // برای ماژول‌های بیرونی

TaraPlayer.fullscreen.open() / close() / toggle() / isOpen()
TaraPlayer.mini.toggle() / float() / restore() / isFloating() / position()
```

`window.TaraWaveform`:

```js
TaraWaveform.__v                    // '4.1.0'
TaraWaveform.COLUMNS                // 64
TaraWaveform.compute(src)           // → number[]
TaraWaveform.load(host, src, pct)   // → Promise<number[]|null>
TaraWaveform.setProgress(host, pct)
```

---

## ۱۰. Rollback

هر بخش کامیتِ جداست. حذفِ یکی، بقیه را دست نمی‌زند:

| کامیت | حذفش چه می‌کند |
|---|---|
| `b0acb2b` | Shuffle/Repeat/صف برمی‌گردد به ۴.۰.۱ |
| `8693700` | پنلِ تمام‌صفحه حذف می‌شود؛ dock سالم |
| `1449063` | Mini به نوارِ چسبیده برمی‌گردد |
| `f6999b0` | Media Session به نسخهٔ حداقلی |
| `68399e0` | Waveform حذف؛ نوارِ خطی |

کلیدِ `tara:mini:v1` در `localStorage` و `tara:wave:v1:*` در
`sessionStorage` یتیم می‌مانند — بی‌خطر.
