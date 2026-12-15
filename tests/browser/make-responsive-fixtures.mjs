/**
 * ساختِ ۹ صفحهٔ آزمونِ Responsive — Phase 3
 * =================================================================
 * چرا این‌جا و نه در tests/fixtures؟
 *   صفحه‌ها از CSSِ **واقعیِ** قالب ساخته می‌شوند، پس اگر CSS عوض
 *   شود، این صفحه‌ها هم عوض می‌شوند. یک fixture دستی می‌توانست با
 *   واقعیت هم‌گام نشود و «سبز» بماند در حالی که سایت شکسته است.
 *
 * چه چیزی بازتولید می‌شود؟
 *   ساختارِ کلاس‌ها از CSS استخراج شده (نه از حافظه). محتوا ساختگی
 *   است ولی **شکل** همان است: زیرساختِ گرید/فلکس با همان نام‌ها.
 *
 * هشدارِ صداقت:
 *   این یک WordPressِ واقعی نیست. نتیجهٔ این آزمون یعنی «CSS در این
 *   عرض سرریز نمی‌کند»، نه «صفحهٔ واقعی درست است». برای دومی به
 *   سایتِ زنده نیاز است.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const THEME = path.join(ROOT, 'taranehyar');
const OUT = path.join(HERE, 'fixtures', 'responsive');

fs.mkdirSync(OUT, { recursive: true });

/* CSSهایی که هر نوع صفحه واقعاً بار می‌کند — عینِ همان که در
   functions.php با wp_enqueue_style ثبت شده است. */
const CSS = {
  base: ['style.css'],
  ui: ['css/tara-ui.css'],
  home: ['css/tara-home.css', 'css/ab-ui.css'],
  artist: ['css/tara-artist.css', 'css/ab-ui.css'],
  radio: ['css/tara-radio.css', 'css/ab-ui.css'],
  account: ['css/tara-account.css', 'css/tara-ui.css'],
  playlists: ['css/tara-playlists.css', 'css/ab-ui.css'],
  /* hub از تبِ artist در صفحهٔ حساب رندر می‌شود (tara-artisthub.php)،
     پس tara-account.css هم لازم است — وگرنه .ty-acct__* بی‌استایل
     می‌مانند و «هدفِ لمسیِ ۲۲px» می‌سازند که در سایت نیست. */
  hub: ['css/tara-hub.css', 'css/tara-account.css', 'css/ab-ui.css'],
  tax: ['css/tara-tax.css', 'css/ab-ui.css'],
};

/* آیا فایل واقعاً هست؟ اگر نبود، آزمون باید سقوط کند نه اینکه
   بی‌صدا CSS را جا بیندازد (که نتیجه را سبزِ کاذب می‌کرد). */
const link = (rel) => {
  const abs = path.join(THEME, rel);
  if (!fs.existsSync(abs)) throw new Error(`CSS پیدا نشد: ${rel}`);
  return `/theme/${rel}`;
};

const head = (title, sheets, bodyClass = 'home') => `<!doctype html>
<html lang="fa" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
${sheets.map((s) => `<link rel="stylesheet" href="${link(s)}">`).join('\n')}
<style>
  /* بازنشانیِ حداقلی — عینِ چیزی که مرورگر با قالبِ واقعی می‌کند */
  *,*::before,*::after{box-sizing:border-box}
  html,body{margin:0;padding:0}
  body{font-family:vazir,system-ui,sans-serif}
  img{max-width:100%;height:auto}
  .probe-img{background:linear-gradient(135deg,#195ADB,#07111F);display:block}
</style>
</head><body class="${bodyClass}">`;

const foot = `</body></html>`;

const img = (cls, w = 600, h = 400) =>
  `<div class="${cls} probe-img" style="width:100%;height:${h}px" role="img" aria-label="نمونه"></div>`;

/* ── ۱) خانه ─────────────────────────────────────────────────── */
const home = `${head('خانه', [...CSS.base, ...CSS.ui, ...CSS.home])}
<main class="site-main">
  <section class="ty-hero-slider">
    <div class="ty-hero-track">
      <div class="ty-hero-slide">
        <div class="ty-hero-slide__media">${img('ty-hero-slide__img')}</div>
      </div>
    </div>
    <div class="ty-hero-nav"><button class="ty-hero-arrow">‹</button><button class="ty-hero-arrow">›</button></div>
    <div class="ty-hero-dots"><span class="ty-hero-dot"></span><span class="ty-hero-dot"></span></div>
  </section>

  <section class="tara-home-sec">
    <h2>جدیدترین ترانهها</h2>
    <div class="tara-mood-chips">
      <span class="tara-mood-chips__name">غمگین <span class="tara-mood-chips__count">۱۲</span></span>
      <span class="tara-mood-chips__name">شاد <span class="tara-mood-chips__count">۸</span></span>
      <span class="tara-mood-chips__name">آرام <span class="tara-mood-chips__count">۵</span></span>
    </div>
    <div class="single_posts">
      ${Array.from({ length: 4 }, (_, i) => `
      <article class="songs_post">
        ${img('songs_post__thumb')}
        <h3>نامِ ترانهٔ شمارهٔ ${i + 1}</h3>
        <div class="tara-date"><span class="tara-date__label">۱۴۰۵/۰۷/۲۳</span></div>
      </article>`).join('')}
    </div>
  </section>

  <section class="tara-home-sec">
    <h2>اخبار</h2>
    <div class="tara-news-list">
      ${Array.from({ length: 3 }, (_, i) => `
      <div class="tara-news-list__item">
        ${img('tara-news-list__img', 600, 300)}
        <div class="tara-news-list__body"><h3>تیترِ خبر ${i + 1}</h3><p>متنِ کوتاهِ خبر برای سنجشِ شکستنِ خط.</p></div>
      </div>`).join('')}
    </div>
  </section>
</main>
${foot}`;

/* ── ۲) آرشیوِ هنرمندان ─────────────────────────────────────── */
/* ساختار از artist-template.php استخراج شد: ظرفِ `.ab-artists__grid` و
   فهرستِ واقعیِ کارت‌ها `.ab-artists__list` است. این تفکیک برای آزمونِ
   CSS مهم است؛ نسخهٔ قبلی کلاسِ ظرف را اشتباهاً روی `<ul>` می‌گذاشت. */
const artist = `${head('هنرمندان', [...CSS.base, ...CSS.ui], 'page-template')}
<div class="tarlanweb_center">
  <div id="centers_box">
    <div class="clear2"></div>
    <div class="song_boxs singers_box_tarlanweb ab-artists__grid">
      <div class="songs_title_box"><h1>همهٔ هنرمندان</h1><div class="clear"></div></div>
      <div id="ab-artists" class="ab-artists" data-ab-artists>
        <p class="ab-artists__intro">فهرست کامل هنرمندان به ترتیب حروف الفبا؛ برای دیدن آهنگ‌ها روی نام هنرمند بزنید.</p>
        <div class="ab-artists__toolbar">
          <form class="ab-artists__search" role="search" data-ab-searchbox>
            <span class="ab-artists__search-icon" aria-hidden="true">⌕</span>
            <input type="search" placeholder="جست‌وجوی نام هنرمند…" aria-label="جست‌وجوی نام هنرمند">
            <button class="ab-artists__search-btn" type="submit">جست‌وجو</button>
          </form>
          <p class="ab-artists__stats" data-ab-stats>۲۴۷ هنرمند · ۱٬۲۰۰ آهنگ</p>
        </div>
        <nav class="ab-artists__az" data-ab-az aria-label="حروف الفبای فارسی">
          ${'ابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی'.split('').map((c, i) => `<a class="ab-artists__chip${i === 0 ? ' is-active' : ''}" data-ab-chip="${c}" href="#letter-${c}">${c}</a>`).join('')}
        </nav>
        <p class="ab-artists__empty" data-ab-empty hidden>هنرمندی با این نام پیدا نشد.</p>
        <section class="ab-artists__group" id="letter-آ" data-ab-group data-ab-letter="آ">
          <h2 class="ab-artists__letter"><span class="ab-artists__letter-char">آ</span><span class="ab-artists__letter-count">۶ هنرمند</span></h2>
          <div class="song_boxs_posts">
            <ul class="ab-artists__list">
              ${Array.from({ length: 6 }, (_, i) => `
              <li class="ab-artist" data-ab-name="نام هنرمند ${i + 1}" data-ab-latin="Artist ${i + 1}">
                <a class="ab-artist__link" href="#">
                  <span class="ab-artist__thumb">${img('ab-artist__img', 120, 120)}</span>
                  <span class="ab-artist__name">نامِ هنرمند ${i + 1}</span>
                  <span class="ab-artist__latin">Artist ${i + 1}</span>
                </a>
              </li>`).join('').trim()}
            </ul>
            <div class="clear"></div>
          </div>
        </section>
      </div>
    </div>
  </div>
</div>
${foot}`;

/* ── ۳) صفحهٔ هنرمند ────────────────────────────────────────── */
const artistSingle = `${head('هنرمند', [...CSS.base, ...CSS.ui, ...CSS.artist])}
<main class="ty-artist">
  <header class="ty-artist__hero">
    ${img('ty-artist__bg', 1200, 400)}
    ${img('ty-artist__portrait', 300, 300)}
    <div class="ty-artist__identity">
      <h1 class="ty-artist__name">نامِ هنرمند</h1>
      <span class="ty-artist__latin">Artist Name</span>
      <div class="tara-artist-links">
        <a class="tara-artist-links__item" href="#">اینستاگرام</a>
        <a class="tara-artist-links__item" href="#">اسپاتیفای</a>
      </div>
    </div>
    <div class="ty-artist__stats"><span>۱۲۴ ترانه</span><span>۸ آلبوم</span></div>
  </header>
  <section class="ty-artist__section">
    <div class="ty-artist__section-head"><h2>ترانه‌ها</h2><span class="ty-artist__section-count">۱۲۴</span></div>
    <div class="ty-artist__grid">
      ${Array.from({ length: 6 }, (_, i) => `
      <div class="ty-artist__card">${img('', 300, 200)}<span>ترانهٔ ${i + 1}</span></div>`).join('')}
    </div>
  </section>
  <section class="ty-artist__about">
    <p>متنِ بلندِ بیوگرافی. ${'جملهٔ نمونه برای سنجشِ طولِ خط. '.repeat(6)}</p>
    <div class="ty-artist__chips"><span>پاپ</span><span>راک</span><span>سنتی</span></div>
  </section>
</main>
${foot}`;

/* ── ۴) رادیو ───────────────────────────────────────────────── */
const radio = `${head('رادیو', [...CSS.base, ...CSS.ui, ...CSS.radio])}
<main class="ty-radio ty-radio--page">
  <div class="ty-radio-home">
    <span class="ty-radio-home__eyebrow">پخشِ زنده</span>
    <h1>رادیو ترانه‌یار</h1>
  </div>
  <div class="ty-radio__grid">
    ${Array.from({ length: 4 }, (_, i) => `
    <div class="ty-radio__card">
      ${img('', 400, 400)}
      <h3>ایستگاه ${i + 1}</h3>
      <button class="ty-radio-add">افزودن</button>
    </div>`).join('')}
  </div>
  <div class="ty-radio__queue"><h2>صف</h2><ul><li>ترانهٔ یک</li><li>ترانهٔ دو</li></ul></div>
</main>
${foot}`;

/* ── ۵) حسابِ کاربری ────────────────────────────────────────── */
const account = `${head('حساب', [...CSS.base, ...CSS.ui, ...CSS.account])}
<main class="ty-acct">
  <div class="ty-acct-wrap">
    <aside class="ty-acct__side">
      <div class="ty-acct-avatar">${img('ty-acct-avatar', 96, 96)}</div>
      <nav class="ty-acct-menu"><a class="ty-acct__navlink" href="#">پروفایل</a><a class="ty-acct__navlink" href="#">علاقه‌مندی‌ها</a></nav>
    </aside>
    <div class="ty-acct__main">
      <div class="ty-acct-artists">
        ${Array.from({ length: 3 }, (_, i) => `
        <div class="ty-acct-artist">
          ${img('ty-acct-artist__ph', 80, 80)}
          <div class="ty-acct-artist__meta"><span class="ty-acct-artist__name">هنرمند ${i + 1}</span></div>
        </div>`).join('')}
      </div>
    </div>
  </div>
</main>
${foot}`;

/* ── ۶) پلی‌لیست‌ها ─────────────────────────────────────────── */
const playlists = `${head('پلی‌لیست', [...CSS.base, ...CSS.ui, ...CSS.playlists])}
<main class="ty-playlists">
  <div class="ty-playlists__hero">
    <h1>پلی‌لیست‌ها</h1>
    <p class="ty-playlists__intro">مجموعه‌های دست‌چین‌شده برای هر حال‌وهوا.</p>
  </div>
  <div class="ty-playlists__filters">
    <button class="ty-playlists__button">همه</button>
    <button class="ty-playlists__button">غمگین</button>
    <button class="ty-playlists__button">شاد</button>
  </div>
  <div class="ty-playlists__grid">
    ${Array.from({ length: 6 }, (_, i) => `
    <div class="ty-playlists__card">
      ${img('', 400, 400)}
      <h3>پلی‌لیست ${i + 1}</h3>
      <span class="ty-playlists__count-line">۱۸ ترانه</span>
    </div>`).join('')}
  </div>
</main>
${foot}`;

/* ── ۷) Hub / داشبوردِ هنرمند ────────────────────────────────── */
const hub = `${head('داشبورد', [...CSS.base, ...CSS.ui, ...CSS.hub])}
<main class="ty-acct-wrap">
  <aside class="ty-acct__side"><nav><a class="ty-acct__navlink" href="#">داشبورد</a><a class="ty-acct__navlink" href="#">ترانه‌ها</a></nav></aside>
  <div class="ty-acct__main">
    <div class="ty-hub">
      <div class="ty-hub__head"><h1>داشبوردِ هنرمند</h1><button class="ty-hub__btn">ترانهٔ تازه</button></div>
      <div class="ty-hub__stats"><div>۱۲۴ ترانه</div><div>۸٬۴۲۰ پخش</div><div>۳۲ نظر</div></div>
      <div class="ty-hub__plans">
        <div class="ty-hub__plan"><h3>پایه</h3><button class="ty-hub__btn ty-hub__btn--ghost">انتخاب</button></div>
        <div class="ty-hub__plan"><h3>حرفه‌ای</h3><button class="ty-hub__btn">انتخاب</button></div>
      </div>
      <div class="ty-hub__tracks">
        ${Array.from({ length: 4 }, (_, i) => `<div class="ty-hub__thread"><span>ترانهٔ ${i + 1}</span><span>۱۲٬۳۴۵ پخش</span></div>`).join('')}
      </div>
    </div>
  </div>
</main>
${foot}`;

/* ── ۸) آرشیوِ تاکسونومی ───────────────────────────────────── */
const tax = `${head('آرشیو', [...CSS.base, ...CSS.ui, ...CSS.tax])}
<main class="ty-archive">
  <header class="ty-archive__head"><h1>آرشیوِ سبک</h1><p class="ty-archive__desc">همهٔ ترانه‌های این سبک.</p></header>
  <div class="tara-mood-chips">
    ${['غمگین', 'شاد', 'آرام', 'حماسی', 'عاشقانه'].map((m) => `<span class="tara-mood-chips__name">${m} <span class="tara-mood-chips__count">۴</span></span>`).join('')}
  </div>
  <div class="single_posts">
    ${Array.from({ length: 5 }, (_, i) => `
    <article class="songs_post">${img('', 400, 300)}<h3>ترانهٔ ${i + 1}</h3><div class="tara-date"><span class="tara-date__label">۱۴۰۵/۰۷/۲۳</span></div></article>`).join('')}
  </div>
</main>
${foot}`;


/* ── ۹) صفحهٔ ترانه ─────────────────────────────────────────── */
/* ساختار از single.php استخراج شد. نسخهٔ اولِ هارنس .music_box_player
   و .play-list و .previous-track-btn داشت که **در هیچ فایلِ PHPای
   رندر نمی‌شوند** — یعنی ساختارِ خیالی بود و «۴ هدفِ لمسیِ کوچک»
   می‌ساخت که در سایت وجود ندارند. کلاس‌های زیر واقعاً در single.php
   هستند: single_content_box · single_posts · dl_links_box ·
   dl_linksv_box · music_lyrics_text · ty-single-meta · socials_shares. */
const song = `${head('ترانه', [...CSS.base, ...CSS.ui, ...CSS.home])}
<main class="tarlanweb_center">
  <div class="single_content_box">
    <article class="single_posts tarlanweb_post_box">
      <h1 class="songs_title_box">نامِ ترانه</h1>
      <div class="ty-single-meta">
        <span><i class="icofont-clock-time"></i> ۱۴۰۵/۰۷/۲۳</span>
        <span><i class="icofont-eye-alt"></i> ۱۲٬۳۴۵ بازدید</span>
        <span><i class="icofont-comment"></i> ۳۲ نظر</span>
      </div>
      <figure>${img('ty-cover', 600, 600)}</figure>
      <div class="music_lyrics_box">
        <h2 class="music_lyrics_title">متنِ ترانه</h2>
        <div class="music_lyrics_text is-folded">
          <p>${'متنِ نمونهٔ ترانه برای سنجشِ طولِ خط و رِسپانسیو. '.repeat(8)}</p>
        </div>
        <button class="music_lyrics_more">بیشتر</button>
      </div>
      <div class="dl_title">دانلودِ ترانه</div>
      <div class="dl_links_box">
        <a class="dl_link_128 ty-download-link" href="#">دانلود ۱۲۸</a>
        <a class="dl_links_320 ty-download-link" href="#">دانلود ۳۲۰</a>
      </div>
      <div class="dl_title">دانلودِ ویدیو</div>
      <div class="dl_linksv_box">
        <ul>
          <li><a class="ty-download-link ty-download-link--video" href="#">دانلود ویدیو ۱۰۸۰</a></li>
          <li><a class="ty-download-link ty-download-link--video" href="#">دانلود ویدیو ۷۲۰</a></li>
        </ul>
      </div>
      <div class="socials_shares_box single_posts">
        <div class="socials_shares">
          <a href="#" aria-label="تلگرام"><i class="icofont-paper-plane"></i></a>
          <a href="#" aria-label="فیسبوک"><i class="icofont-facebook"></i></a>
        </div>
      </div>
      <div class="tara-tags-box single_posts"><span>پاپ</span><span>عاشقانه</span></div>
      <div class="tarlanweb_post_ft">نویسنده: تحریریه</div>
    </article>
    <aside class="single_posts_right">
      <div class="single_posts related_posts"><h3>ترانه‌های مرتبط</h3>
        ${Array.from({ length: 3 }, (_, i) => `<a href="#">ترانهٔ مرتبط ${i + 1}</a>`).join('')}
      </div>
    </aside>
  </div>
</main>
${foot}`;

const pages = {
  'home.html': home,
  'artist-archive.html': artist,
  'artist-single.html': artistSingle,
  'radio.html': radio,
  'account.html': account,
  'playlists.html': playlists,
  'hub.html': hub,
  'taxonomy.html': tax,
  'song.html': song,
};

for (const [name, html] of Object.entries(pages)) {
  fs.writeFileSync(path.join(OUT, name), html, 'utf8');
}

console.log(`ساخته شد: ${Object.keys(pages).length} صفحه در ${path.relative(ROOT, OUT)}`);
for (const n of Object.keys(pages)) console.log(`  • ${n}`);
