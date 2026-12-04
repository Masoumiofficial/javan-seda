/**
 * آزمونِ رفتاریِ سکشنِ آلبوم ۳.۱۷.۲۱ (jsdom)
 * ---------------------------------------------------------------
 * چیزی که ادعا می‌شود و این‌جا سنجیده می‌شود:
 *   ۱) با کلیکِ «پخش»ِ ردیفِ هفتم، موتور با ایندکسِ ۶ همان قطعه را
 *      بار می‌کند (نه ردیفِ ششمِ DOM — ایندکسِ داده).
 *   ۲) ردیفِ جاری `is-current` می‌گیرد و بقیه پاک می‌شوند.
 *   ۳) کلیک‌ها روی سکشن‌های تکراری (صفحهٔ مقصدِ ناوبری) هم وصل می‌شوند
 *      و دوباره‌وصل‌شدن (double-bind) رخ نمی‌دهد.
 *   ۴) اگر پلیری روی صفحه نباشد، کلیک خطا نمی‌دهد.
 */
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { albumFixture } from './album-fixture.mjs';

const js = fs.readFileSync('taranehyar/js/tara-player.js', 'utf8');
/* v3.18.1 — فیکسچر از PHPِ واقعی ساخته می‌شود (نه فایلِ گیت‌ایگنور) */
const sectionHtml = albumFixture().html;

let pass = 0, fail = 0;
const t = (name, cond, note = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (note ? ' — ' + note : '')); }
};

function makeDom(withPlayer) {
  /* کارتِ پلیر با همان دادهٔ سکشن؛ دقیقاً همان شکلی که tara_player() می‌سازد */
  const queue = JSON.parse(
    sectionHtml.match(/<script type="application\/json" class="ty-album__data">([\s\S]*?)<\/script>/)[1]
  );
  const player = withPlayer ? `
  <section class="ty-player" data-tara-player="single" dir="rtl">
    <script type="application/json" class="ty-player__data">${JSON.stringify(queue)}</script>
    <div class="ty-player__art"><img data-tara-art src=""></div>
    <div class="ty-player__main">
      <span class="ty-player__eyebrow"></span>
      <a data-tara-title-link><h1 data-tara-title></h1></a>
      <span data-tara-artist></span>
      <button data-tara-toggle></button>
      <span data-tara-time></span>
      <div data-tara-seek><span data-tara-fill></span></div>
      <button data-tara-prev></button><button data-tara-next></button>
      <span data-tara-count></span>
      <button data-tara-mute></button><input data-tara-volume type="range">
      <p data-tara-error hidden></p>
      <button data-tara-list-open></button>
    </div>
  </section>` : '';

  const dom = new JSDOM(`<!doctype html><html dir="rtl"><body>
    ${player}
    <main>${sectionHtml}</main>
    <div class="ty-dock" data-tara-dock hidden></div>
  </body></html>`, { pretendToBeVisual: true, runScripts: 'outside-only' });

  const { window } = dom;
  /* jsdom صدا ندارد؛ یک بدلِ ساده که رفتارِ HTMLAudioElement را دارد */
  const played = [];
  /* jsdom صدا ندارد و paused فقط getter است؛ با defineProperty بدل می‌سازیم */
  let paused = true;
  Object.defineProperty(window.HTMLMediaElement.prototype, 'paused', {
    get() { return paused; }, configurable: true
  });
  window.HTMLMediaElement.prototype.play = function () {
    played.push(this.src);
    paused = false;
    return Promise.resolve();
  };
  window.HTMLMediaElement.prototype.pause = function () { paused = true; };
  window.HTMLMediaElement.prototype.load = function () {};
  Object.defineProperty(window.HTMLMediaElement.prototype, 'duration', { get() { return 200; }, configurable: true });

  window.eval(js);
  window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
  return { dom, window, played, queue };
}

/* مرورگر آدرس را نرمال می‌کند (فاصله → %20)؛ برای مقایسه هم نرمال می‌کنیم */
const norm = (u) => { try { return new URL(u).href; } catch (e) { return String(u); } };

/* ── ۱) با پلیر ── */
{
  const { window, played, queue } = makeDom(true);
  const { document } = window;
  const rows = document.querySelectorAll('.ty-album__row');
  t('سکشن با ۱۰ ردیف در DOM نشست', rows.length === 10);

  const btn = document.querySelector('[data-tara-track-play="6"]');
  t('دکمهٔ پخشِ ردیف هفتم پیدا شد', !!btn);
  btn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));

  t('یک فایل به پخش رفت', played.length === 1, `played=${played.length}`);
  t('آدرسِ پخش‌شده = قطعهٔ هفتم', norm(played[0]) === norm(queue[6].src), played[0]);

  const cur = document.querySelectorAll('.ty-album__row.is-current');
  t('دقیقاً یک ردیف is-current شد', cur.length === 1, `count=${cur.length}`);
  t('همان ردیفِ هفتم است', cur[0] && cur[0].getAttribute('data-tara-track-index') === '6');
  t('aria-current ست شد', cur[0] && cur[0].getAttribute('aria-current') === 'true');
}

/* ── ۲) بدون پلیر: نباید خطا بدهد ── */
{
  let threw = null;
  try {
    const { window } = makeDom(false);
    const btn = window.document.querySelector('[data-tara-track-play="2"]');
    btn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  } catch (e) { threw = e; }
  t('بدون پلیر، کلیک خطا نمی‌دهد', threw === null, threw && threw.message);
}

/* ── ۲.۵) «پخش همه» باید از قطعهٔ اول شروع کند ── */
{
  const { window, played, queue } = makeDom(true);
  const btn = window.document.querySelector('.ty-album__playall');
  t('دکمهٔ «پخش همه» در DOM هست', !!btn);
  btn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  t('«پخش همه» از قطعهٔ اول شروع می‌کند',
    played.length === 1 && norm(played[0]) === norm(queue[0].src), `played=${played.length}`);
  const cur = window.document.querySelectorAll('.ty-album__row.is-current');
  t('پس از «پخش همه» فقط ردیف اول جاری است',
    cur.length === 1 && cur[0].getAttribute('data-tara-track-index') === '0');
}

/* ── ۳) وصلِ دوباره (ناوبری) — دو کلیک = دو پخش، نه چهار ── */
{
  const { window, played, queue } = makeDom(true);
  const { document } = window;
  /* شبیه‌سازیِ صفحهٔ تازه: سکشنِ قبلی برود، سکشنِ نو بیاید */
  const main = document.querySelector('main');
  const newSection = document.createElement('div');
  newSection.innerHTML = sectionHtml;
  main.innerHTML = '';
  /* سکشن دیگر اولین فرزند نیست — <style> قبل از آن است */
  const fresh = newSection.querySelector('[data-tara-track-section]');
  const freshStyle = newSection.querySelector('style.ty-album__style');
  if (freshStyle) main.appendChild(freshStyle);
  main.appendChild(fresh);
  window.TaraPlayerReload();

  const btn = document.querySelector('[data-tara-track-play="3"]');
  btn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  t('پس از ناوبری، پخشِ ردیفِ چهارم کار می‌کند',
    played.length === 1 && norm(played[0]) === norm(queue[3].src), `played=${played.length}`);
  const cur = document.querySelectorAll('.ty-album__row.is-current');
  t('پس از ناوبری هم فقط یک ردیف جاری است', cur.length === 1, `count=${cur.length}`);
}

console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail === 0 ? 0 : 1);
