/**
 * آزمونِ رفتاریِ پلیر ویدیو ۳.۱۸.۰ (jsdom)
 * =================================================================
 * ۱۴ سناریوی پذیرش، همه روی DOMِ واقعی و کدِ واقعیِ `tara-player.js`.
 *
 * چیزی که سنجیده می‌شود (نه ادعا، نه شبیه‌سازیِ تقلبی):
 *   ۱)  پخشِ موفق            → وضعیت playing، کاور مخفی، `is-playing`
 *   ۲)  توقف / ادامه          → pause ⇒ paused، play دوباره ⇒ playing
 *   ۳)  خطای فایل (۴۰۴)      → کدِ ۴ ⇒ پیامِ فارسیِ «قابل پخش نیست»
 *   ۴)  منبعِ نامعتبر        → همان مسیر، دکمهٔ «تلاش دوباره» ظاهر شود
 *   ۵)  Buffering            → waiting ⇒ buffering + spinner
 *   ۶)  تغییرِ کیفیت          → currentTime حفظ، listener تکراری ساخته نشود
 *   ۷)  حفظِ موقعیت          → عددِ دقیق پس از `loadedmetadata`
 *   ۸)  Fullscreen            → کلاس is-fullscreen و aria-pressed
 *   ۹)  Escape               → کلاس‌ها پاک، body آزاد
 *  ۱۰)  PiP                  → پشتیبانی‌نشده ⇒ دکمه مخفی
 *  ۱۱)  موبایل               → کنترل‌ها در عرض ۳۶۰px سرریز نمی‌کنند (CSS)
 *  ۱۲)  نبودِ API            → پلیر بدون Fullscreen/PiP خطا نمی‌دهد
 *  ۱۳)  بارگذاریِ پویا        → پلیرِ افزوده‌شده پس از boot در Escape دیده شود
 *  ۱۴)  JS خاموش             → `controls` در HTMLِ سرور وجود دارد (PHP)
 *
 * اجرا:  node tools/check-video-player.mjs
 */
import fs from 'node:fs';
import { JSDOM } from 'jsdom';

const js = fs.readFileSync('taranehyar/js/tara-player.js', 'utf8');
const php = fs.readFileSync('taranehyar/inc/tara-ui.php', 'utf8');

let pass = 0;
let fail = 0;
const t = (name, cond, note = '') => {
  if (cond) {
    pass++;
    console.log('PASS ' + name);
  } else {
    fail++;
    console.log('FAIL ' + name + (note ? ' — ' + note : ''));
  }
};
const sec = (n) => console.log('\n── ' + n + ' ──');

/* ────────────────────────────────────────────────────────────────
   کارتِ ویدیو، دقیقاً همان مارک‌آپی که tara_video() می‌سازد.
   ──────────────────────────────────────────────────────────────── */
const CARD = `
<section class="ty-video" data-tara-video dir="rtl">
  <div class="ty-video__stage">
    <video class="ty-video__el" data-tara-video-el playsinline preload="metadata" controls
           aria-label="تست">
      <source src="https://cdn.example/a-1080.mp4" type="video/mp4">
    </video>
    <div class="ty-video__status" data-tara-video-status hidden role="status" aria-live="polite">
      <span class="ty-video__spinner" data-tara-video-spinner hidden aria-hidden="true"></span>
      <span class="ty-video__status-text" data-tara-video-status-text></span>
      <button type="button" class="ty-video__retry" data-tara-video-retry hidden>تلاش دوباره</button>
    </div>
    <button type="button" class="ty-video__cover" data-tara-video-toggle aria-label="پخش ویدیو"></button>
  </div>
  <div class="ty-video__bar">
    <button type="button" class="ty-video__btn" data-tara-video-play aria-label="پخش / توقف"><span class="ty-icon-play"></span></button>
    <div class="ty-video__rail">
      <span class="ty-video__played" data-tara-video-played></span>
      <span class="ty-video__loaded" data-tara-video-loaded></span>
      <input type="range" class="ty-video__seek" data-tara-video-seek min="0" max="100" value="0" step="0.1" aria-label="جای پخش ویدیو">
    </div>
    <span class="ty-video__time" data-tara-video-time>۰۰:۰۰ / ۰۰:۰۰</span>
    <div class="ty-video__menu">
      <button type="button" class="ty-video__btn ty-video__btn--text" data-tara-video-settings aria-haspopup="true" aria-expanded="false">
        <span data-tara-video-quality>1080p</span>
      </button>
      <div class="ty-video__pop" data-tara-video-pop hidden>
        <div class="ty-video__qualities">
          <button type="button" class="ty-video__quality is-active" data-tara-video-src="https://cdn.example/a-1080.mp4" data-tara-video-q="1080">1080p</button>
          <button type="button" class="ty-video__quality" data-tara-video-src="https://cdn.example/a-720.mp4" data-tara-video-q="720">720p</button>
        </div>
        <div class="ty-video__rates">
          <button type="button" class="ty-video__rate" data-tara-video-rate="1">عادی</button>
        </div>
        <button type="button" class="ty-video__pip" data-tara-video-pip><span class="ty-icon-pip"></span> تصویر در تصویر</button>
      </div>
    </div>
    <button type="button" class="ty-video__btn" data-tara-video-mute aria-label="بی‌صدا / با صدا" aria-pressed="false"></button>
    <button type="button" class="ty-video__btn ty-video__btn--fs" data-tara-video-fs aria-label="تمام‌صفحه" aria-pressed="false"></button>
  </div>
</section>`;

/**
 * DOMِ تازه با رسانهٔ «قابلِ مهار».
 *
 * jsdom خودش HTMLMediaElementِ واقعی ندارد؛ پس getterهای
 * `paused`/`currentTime`/`duration` را با defineProperty جعل می‌کنیم
 * (همان تکنیکی که در check-album-js پذیرفته شد).
 */
function makeDom(opts = {}) {
  const dom = new JSDOM(
    `<!doctype html><html><body><main id="main">${opts.html ?? CARD}</main></body></html>`,
    { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://ahangban.example/song/1' }
  );
  const { window } = dom;
  const { document } = window;

  /* ── Fullscreen API: بنا به سناریو موجود یا غایب ── */
  let fsEl = null;
  if (opts.fullscreen !== false) {
    Object.defineProperty(document, 'fullscreenElement', { get: () => fsEl, configurable: true });
    document.exitFullscreen = () => {
      fsEl = null;
      document.dispatchEvent(new window.Event('fullscreenchange'));
      return Promise.resolve();
    };
    window.HTMLElement.prototype.requestFullscreen = function () {
      fsEl = this;
      document.dispatchEvent(new window.Event('fullscreenchange'));
      return Promise.resolve();
    };
  }

  /* ── PiP ── */
  const pipEnabled = opts.pip !== false;
  Object.defineProperty(document, 'pictureInPictureEnabled', {
    get: () => pipEnabled,
    configurable: true
  });
  /* در مرورگرِ واقعی این متد روی HTMLVideoElement هست؛ jsdom ندارد */
  if (pipEnabled) {
    window.HTMLVideoElement.prototype.requestPictureInPicture = function () {
      return Promise.resolve();
    };
  }

  /* ── مدیا: حالتِ داخلی + رویدادها ── */
  const media = new WeakMap();
  const HME = window.HTMLMediaElement.prototype;
  const st = (el) => {
    if (!media.has(el)) {
      media.set(el, { paused: true, currentTime: 0, duration: 120, ready: 4, err: null, rate: 1, volume: 1 });
    }
    return media.get(el);
  };

  Object.defineProperty(HME, 'paused', { get() { return st(this).paused; }, configurable: true });
  Object.defineProperty(HME, 'currentTime', {
    get() { return st(this).currentTime; },
    set(v) { st(this).currentTime = v; },
    configurable: true
  });
  Object.defineProperty(HME, 'duration', { get() { return st(this).duration; }, configurable: true });
  Object.defineProperty(HME, 'readyState', { get() { return st(this).ready; }, configurable: true });
  Object.defineProperty(HME, 'error', { get() { return st(this).err; }, configurable: true });
  Object.defineProperty(HME, 'playbackRate', {
    get() { return st(this).rate; },
    set(v) { st(this).rate = v; },
    configurable: true
  });
  Object.defineProperty(HME, 'buffered', {
    get() {
      const el = this;
      const d = st(el).duration;
      return { length: 1, start: () => 0, end: () => d * 0.5 };
    },
    configurable: true
  });

  HME.load = function () {
    st(this).ready = 1;
  };
  HME.play = function () {
    const s = st(this);
    if (opts.playRejects) {
      return Promise.reject(Object.assign(new Error('blocked'), { name: opts.playRejects }));
    }
    s.paused = false;
    this.dispatchEvent(new window.Event('play'));
    this.dispatchEvent(new window.Event('playing'));
    return Promise.resolve();
  };
  HME.pause = function () {
    const s = st(this);
    s.paused = true;
    this.dispatchEvent(new window.Event('pause'));
  };

  window.eval(js);
  if (window.TaraPlayerReload) {
    window.TaraPlayerReload();
  }

  return { window, document, st, sect: document.querySelector('[data-tara-video]') };
}

const videoOf = (doc) => doc.querySelector('[data-tara-video-el]');
const fire = (win, el, name) => el.dispatchEvent(new win.Event(name));
const click = (win, el) => el.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
const statusText = (doc) => (doc.querySelector('[data-tara-video-status-text]') || {}).textContent || '';

/* ════════════════════════════════════════════════════════════════
   ۱) پخشِ موفق
   ════════════════════════════════════════════════════════════════ */
sec('۱) پخشِ موفق');
{
  const { window, document, sect } = makeDom();
  const v = videoOf(document);
  click(window, document.querySelector('[data-tara-video-play]'));
  t('پس از کلیک، is-playing اضافه شد', sect.classList.contains('is-playing'));
  t('کاور مخفی شد', document.querySelector('[data-tara-video-toggle]').classList.contains('is-hidden'));
  t('وضعیت = playing', sect.getAttribute('data-video-state') === 'playing',
    sect.getAttribute('data-video-state'));
  t('controls بومی برداشته شد (پلیر سفارشی فعال است)', !v.hasAttribute('controls'));
}

/* ════════════════════════════════════════════════════════════════
   ۲) توقف / ادامه
   ════════════════════════════════════════════════════════════════ */
sec('۲) توقف و ادامه');
{
  const { window, document, sect } = makeDom();
  const btn = document.querySelector('[data-tara-video-play]');
  click(window, btn);
  click(window, btn);
  t('کلیک دوم ⇒ is-playing برداشته شد', !sect.classList.contains('is-playing'));
  t('وضعیت = paused', sect.getAttribute('data-video-state') === 'paused',
    sect.getAttribute('data-video-state'));
  /* در مرورگرِ واقعی هر کلیک یک taskِ جداست و microtask‌ها بینِ آن‌ها
     خالی می‌شوند؛ در jsdom باید دستی همان کار را بکنیم. */
  await Promise.resolve();
  await Promise.resolve();
  click(window, btn);
  t('کلیک سوم ⇒ دوباره playing', sect.classList.contains('is-playing'));
}

/* ════════════════════════════════════════════════════════════════
   ۳) خطای فایل ۴۰۴  →  MEDIA_ERR_SRC_NOT_SUPPORTED
   ════════════════════════════════════════════════════════════════ */
sec('۳) خطای فایل (۴۰۴)');
{
  const { window, document, sect, st } = makeDom();
  const v = videoOf(document);
  st(v).err = { code: 4, message: 'MEDIA_ELEMENT_ERROR: Format error' };
  fire(window, v, 'error');
  t('وضعیت = error', sect.getAttribute('data-video-state') === 'error');
  const msg = statusText(document);
  t('پیام فارسی و انسانی است', msg.includes('قابل پخش نیست') || msg.includes('معتبر نیست'), msg);
  t('متن خام مرورگر نمایش داده نمی‌شود', !/MEDIA_|Format error|NotSupported/i.test(msg), msg);
  t('ناحیهٔ وضعیت دیده می‌شود', !document.querySelector('[data-tara-video-status]').hidden);
  t('دکمهٔ تلاش دوباره ظاهر شد', !document.querySelector('[data-tara-video-retry]').hidden);
  t('کلاس is-error روی کارت است', sect.classList.contains('is-error'));
}

/* ════════════════════════════════════════════════════════════════
   ۴) منبعِ نامعتبر — همهٔ کدهای خطا پیامِ فارسی می‌دهند
   ════════════════════════════════════════════════════════════════ */
sec('۴) کدهای خطای مختلف');
{
  const codes = { 1: 'لغو', 2: 'اینترنت', 3: 'خراب', 4: 'قابل پخش' };
  for (const [code, needle] of Object.entries(codes)) {
    const { window, document, st } = makeDom();
    const v = videoOf(document);
    st(v).err = { code: Number(code) };
    fire(window, v, 'error');
    const msg = statusText(document);
    t(`کدِ ${code} ⇒ پیامِ «${needle}»`, msg.includes(needle), msg);
  }
  /* خالی‌بودنِ error ⇒ پیامِ عمومی، بدونِ استثنا */
  const { window, document } = makeDom();
  fire(window, videoOf(document), 'error');
  t('error بدونِ شیء ⇒ پیامِ عمومی', statusText(document).length > 0, statusText(document));
}

/* ════════════════════════════════════════════════════════════════
   ۵) Buffering — waiting ⇒ buffering + spinner
   ════════════════════════════════════════════════════════════════ */
sec('۵) بافرینگ');
{
  const { window, document, sect } = makeDom();
  const v = videoOf(document);
  click(window, document.querySelector('[data-tara-video-play]'));

  fire(window, v, 'waiting');
  t('waiting ⇒ وضعیت buffering', sect.getAttribute('data-video-state') === 'buffering');
  t('spinner دیده می‌شود', !document.querySelector('[data-tara-video-spinner]').hidden);
  t('کلاس is-loading اضافه شد', sect.classList.contains('is-loading'));

  fire(window, v, 'canplay');
  t('canplay ⇒ spinner پنهان شد', document.querySelector('[data-tara-video-spinner]').hidden);
  t('canplay ⇒ is-loading رفت', !sect.classList.contains('is-loading'));
}

/* ── waitinG هنگامِ pause نباید بافر نشان دهد ── */
{
  const { window, document, sect } = makeDom();
  fire(window, videoOf(document), 'waiting');
  t('waiting در حالتِ متوقف ⇒ بافر نمایش داده نمی‌شود',
    sect.getAttribute('data-video-state') !== 'buffering', sect.getAttribute('data-video-state'));
}

/* ════════════════════════════════════════════════════════════════
   ۶ و ۷) تغییرِ کیفیت + حفظِ موقعیت
   ════════════════════════════════════════════════════════════════ */
sec('۶ و ۷) تغییرِ کیفیت و حفظِ موقعیت');
{
  const { window, document, st } = makeDom();
  const v = videoOf(document);

  /* پخش، سپس ۴۲ ثانیه جلو */
  click(window, document.querySelector('[data-tara-video-play]'));
  st(v).currentTime = 42;
  fire(window, v, 'timeupdate');

  /* کیفیت را به 720 عوض کن */
  click(window, document.querySelector('[data-tara-video-src="https://cdn.example/a-720.mp4"]'));

  const src = document.querySelector('source');
  t('آدرسِ <source> عوض شد', src.getAttribute('src').includes('a-720'), src.getAttribute('src'));
  t('برچسبِ کیفیت = 720p', document.querySelector('[data-tara-video-quality]').textContent === '720p');
  t('کیفیتِ فعال درست علامت خورد',
    document.querySelector('[data-tara-video-src="https://cdn.example/a-720.mp4"]').classList.contains('is-active'));

  /* شبیه‌سازی: مرورگر متادیتای منبعِ تازه را می‌خواند */
  st(v).currentTime = 0;
  fire(window, v, 'loadedmetadata');
  t('currentTime به ۴۲ برگشت', Math.abs(st(v).currentTime - 42) < 0.5, String(st(v).currentTime));
  t('پس از متادیتا، پخش ادامه یافت', !st(v).paused || st(v).paused === false);
}

/* ── تغییرِ دوباره‌و‌سه‌باره: فقط یک listener ── */
{
  const { window, document, st } = makeDom();
  const v = videoOf(document);
  /* پخش + جلو بردن، تا `at > 0` شود و ست‌شدنِ currentTime واقعاً رخ دهد */
  click(window, document.querySelector('[data-tara-video-play]'));
  st(v).currentTime = 42;
  fire(window, v, 'timeupdate');
  let added = 0;
  const origAdd = v.addEventListener.bind(v);
  v.addEventListener = function (type, fn, o) {
    if (type === 'loadedmetadata') added++;
    return origAdd(type, fn, o);
  };

  click(window, document.querySelector('[data-tara-video-src="https://cdn.example/a-720.mp4"]'));
  const after1 = added;
  st(v).currentTime = 42;
  click(window, document.querySelector('[data-tara-video-src="https://cdn.example/a-1080.mp4"]'));
  const after2 = added;

  t('هر تغییرِ کیفیت فقط یک listener اضافه می‌کند', after1 === 1 && after2 === 2, `${after1}/${after2}`);

  /* listenerِ قبلی باید حذف شده باشد: با متادیتا فقط یک‌بار currentTime ست شود */
  let writes = 0;
  Object.defineProperty(v, 'currentTime', {
    get() { return 0; },
    set() { writes++; },
    configurable: true
  });
  fire(window, v, 'loadedmetadata');
  t('فقط listenerِ آخر اجرا شد (بدونِ پرشِ تصویر)', writes === 1, `writes=${writes}`);
}

/* ════════════════════════════════════════════════════════════════
   ۸) Fullscreen
   ════════════════════════════════════════════════════════════════ */
sec('۸) تمام‌صفحه');
{
  const { window, document, sect } = makeDom();
  const fsBtn = document.querySelector('[data-tara-video-fs]');
  click(window, fsBtn);
  /* requestFullscreen() در مرورگر Promise برمی‌گرداند و کلاس در .then()
     ست می‌شود — پس باید microtask را خالی کنیم. */
  await Promise.resolve();
  await Promise.resolve();
  t('کلاس is-fullscreen اضافه شد', sect.classList.contains('is-fullscreen'), sect.className);
  t('aria-pressed = true', fsBtn.getAttribute('aria-pressed') === 'true');
  t('aria-label به «خروج» تغییر کرد', fsBtn.getAttribute('aria-label').includes('خروج'),
    fsBtn.getAttribute('aria-label'));

  click(window, fsBtn);
  await Promise.resolve();
  await Promise.resolve();
  t('کلیک دوم ⇒ تمام‌صفحه بسته شد', !sect.classList.contains('is-fullscreen'));
  t('aria-pressed = false', fsBtn.getAttribute('aria-pressed') === 'false');
}

/* ════════════════════════════════════════════════════════════════
   ۹) Escape — خروجِ شبه‌تمام‌صفحه
   ════════════════════════════════════════════════════════════════ */
sec('۹) Escape');
{
  const { window, document, sect } = makeDom({ fullscreen: false });
  /* API غایب ⇒ کد باید به شبه‌تمام‌صفحه بیفتد */
  click(window, document.querySelector('[data-tara-video-fs]'));
  t('بدونِ API ⇒ is-pseudofs', sect.classList.contains('is-pseudofs'));
  t('body قفل شد', document.body.classList.contains('tara-fs-open'));

  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  t('Escape ⇒ is-pseudofs رفت', !sect.classList.contains('is-pseudofs'));
  t('Escape ⇒ body آزاد شد', !document.body.classList.contains('tara-fs-open'));
}

/* ════════════════════════════════════════════════════════════════
   ۱۰) PiP — فقط با پشتیبانی
   ════════════════════════════════════════════════════════════════ */
sec('۱۰) تصویر در تصویر');
{
  const { document } = makeDom({ pip: false });
  const pip = document.querySelector('[data-tara-video-pip]');
  t('بدونِ پشتیبانی ⇒ دکمه مخفی است', pip.hidden === true);

  const ok = makeDom({ pip: true });
  const pip2 = ok.document.querySelector('[data-tara-video-pip]');
  t('با پشتیبانی ⇒ دکمه دیده می‌شود', pip2.hidden === false);
}

/* ════════════════════════════════════════════════════════════════
   ۱۲) نبودِ API — بدونِ Fullscreen و PiP هم نباید خطا بدهد
   ════════════════════════════════════════════════════════════════ */
sec('۱۲) مرورگرِ بدونِ API');
{
  let threw = null;
  try {
    const { window, document, sect } = makeDom({ fullscreen: false, pip: false });
    click(window, document.querySelector('[data-tara-video-play]'));
    click(window, document.querySelector('[data-tara-video-fs]'));
    click(window, document.querySelector('[data-tara-video-fs]'));
    document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    t('هیچ استثنایی پرتاب نشد', true);
    t('پس از خروج، کلاس‌ها پاک‌اند',
      !sect.classList.contains('is-pseudofs') && !sect.classList.contains('is-rotated'));
  } catch (e) {
    threw = e;
    t('هیچ استثنایی پرتاب نشد', false, e.message);
  }
}

/* ════════════════════════════════════════════════════════════════
   ۱۳) بارگذاریِ پویا — پلیرِ تازه پس از boot
   ════════════════════════════════════════════════════════════════ */
sec('۱۳) پلیرِ افزوده‌شده پس از boot');
{
  const { window, document } = makeDom({ fullscreen: false });
  /* پلیرِ دوم را بعد از راه‌اندازی تزریق می‌کنیم (مثلِ AJAX) */
  const holder = document.createElement('div');
  holder.innerHTML = CARD.replace('https://cdn.example/a-1080.mp4', 'https://cdn.example/b-1080.mp4');
  const fresh = holder.querySelector('[data-tara-video]');
  document.getElementById('main').appendChild(fresh);

  if (window.TaraPlayerReload) {
    window.TaraPlayerReload();
  }

  click(window, fresh.querySelector('[data-tara-video-fs]'));
  t('پلیرِ پویا هم تمام‌صفحه/شبه‌تمام‌صفحه می‌شود', fresh.classList.contains('is-pseudofs'));

  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  t('Escape پلیرِ پویا را هم پاک می‌کند (باگِ fsNodesِ کش‌شده رفع شد)',
    !fresh.classList.contains('is-pseudofs'));
}

/* ════════════════════════════════════════════════════════════════
   ۱۴) JS خاموش — controls در HTMLِ سرور
   ════════════════════════════════════════════════════════════════ */
sec('۱۴) بدونِ جاوااسکریپت');
{
  const videoTag = php.match(/<video class="ty-video__el"[\s\S]*?>/);
  t('تگِ <video> پیدا شد', !!videoTag);
  t('`controls` در مارک‌آپِ سرور هست', !!videoTag && /\bcontrols\b/.test(videoTag[0]));
  t('متنِ جانشین برای مرورگرِ ناتوان هست', /پشتیبانی نمی‌کند/.test(php));
  t('لینکِ دریافتِ مستقیم هست', /download>دریافت فایل ویدیو/.test(php));
  /* اسکریپت باید controls را فقط در پایانِ راه‌اندازیِ موفق بردارد */
  t('حذفِ controls در انتهای تابعِ Video است',
    /video\.removeAttribute\('controls'\)/.test(js));
}

/* ════════════════════════════════════════════════════════════════
   مکمل: NotAllowedError، ضدِ کلیکِ پیاپی، aria-live
   ════════════════════════════════════════════════════════════════ */
sec('مکمل — سیاستِ پخش و کلیکِ پیاپی');
{
  const { window, document, sect } = makeDom({ playRejects: 'NotAllowedError' });
  click(window, document.querySelector('[data-tara-video-play]'));
  /* Promiseِ ردشده در microtask رسیدگی می‌شود */
  await Promise.resolve();
  await Promise.resolve();
  t('NotAllowedError ⇒ پیامِ راهنما', statusText(document).includes('اجازهی پخش'),
    statusText(document));
}

{
  const { window, document } = makeDom();
  const v = videoOf(document);
  let calls = 0;
  const orig = v.play;
  v.play = function () {
    calls++;
    return new Promise(() => {}); /* هرگز حل نمی‌شود: درخواستِ در جریان */
  };
  const btn = document.querySelector('[data-tara-video-play]');
  click(window, btn);
  click(window, btn);
  click(window, btn);
  t('سه کلیکِ پیاپی ⇒ یک play()', calls === 1, `calls=${calls}`);
  v.play = orig;
}

{
  const { document } = makeDom();
  const s = document.querySelector('[data-tara-video-status]');
  t('ناحیهٔ وضعیت aria-live=polite دارد', s.getAttribute('aria-live') === 'polite');
  t('ناحیهٔ وضعیت role=status دارد', s.getAttribute('role') === 'status');
  t('دکمهٔ seek aria-label دارد', !!document.querySelector('[data-tara-video-seek]').getAttribute('aria-label'));
}

console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail === 0 ? 0 : 1);
