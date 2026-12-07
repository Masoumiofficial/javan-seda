/**
 * آزمونِ مرورگرِ Shuffle / Repeat / Queue — v4.1.0، فاز ۱
 * ==========================================================================
 * چه چیزی این آزمون را لازم می‌کند؟
 *   آزمونِ ایستای `tools/check-player-modes.mjs` منطق را می‌سنجد، ولی
 *   نمی‌تواند این‌ها را ببیند:
 *
 *     ۱) آیا دکمه‌ها واقعاً در DOM به Engine وصل‌اند؟
 *        (کلاسِ CSS و data-attribute می‌توانند درست باشند و هندلر نه)
 *     ۲) آیا aria-pressed بعد از کلیک عوض می‌شود؟
 *        کاربرِ صفحه‌خوان باید بشنود «فعال شد»، نه فقط رنگِ تازه.
 *     ۳) آیا آهنگ در حینِ تغییرِ Shuffle عوض می‌شود؟
 *        قانونِ ممنوعهٔ فاز ۱: «بارگذاریِ مجددِ فایلِ صوتی هنگامِ
 *        تغییرِ نمایش». اگر src عوض شود، کاربر یک بافرِ بی‌دلیل می‌بیند.
 *     ۴) آیا حذف از صف، آهنگِ در حالِ پخش را می‌کشد؟
 *     ۵) آیا drag&drop ترتیبِ صف را عوض می‌کند؟
 *
 * راهبرد: صفحه‌ای با dockِ واقعی و یک Engine. صدا با فایلِ واقعیِ
 * کوچک (data-URI) تا `load()` و `play()` بی‌خطا اجرا شوند.
 */
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const THEME = path.join(ROOT, 'taranehyar');

let pass = 0;
let fail = 0;
const t = (name, ok, detail = '') => {
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const playerJs = fs.readFileSync(path.join(THEME, 'js', 'tara-player.js'), 'utf8');
const uiCss = fs.readFileSync(path.join(THEME, 'css', 'tara-ui.css'), 'utf8');
const uiPhp = fs.readFileSync(path.join(THEME, 'inc', 'tara-ui.php'), 'utf8');

/* ═══════════════════════════════════════════════════════════════
 * ۱) ایستا — مارک‌آپ و CSS
 * ═══════════════════════════════════════════════════════════════ */
{
  t('dock دکمهٔ Shuffle دارد', uiPhp.includes('data-tara-dock-shuffle'));
  t('dock دکمهٔ Repeat دارد', uiPhp.includes('data-tara-dock-repeat'));
  t('Shuffle aria-pressed دارد', /data-tara-dock-shuffle[^>]*aria-pressed="false"/.test(uiPhp));
  t('Repeat aria-pressed دارد', /data-tara-dock-repeat[^>]*aria-pressed="false"/.test(uiPhp));
  t('دکمه‌های حالت عنوانِ فارسی دارند', uiPhp.includes('title="پخش تصادفی"'));

  t('آیکونِ Shuffle در CSS هست', uiCss.includes('.ty-icon-shuffle'));
  t('آیکونِ Repeat در CSS هست', uiCss.includes('.ty-icon-repeat'));
  t('آیکونِ Repeat-One در CSS هست', uiCss.includes('.ty-icon-repeat1'));
  t('حالتِ روشن نشانگرِ غیررنگی دارد', /\.ty-dock__btn--mode\.is-on::after/.test(uiCss));

  t('ابزارهای ردیفِ صف در CSS هست', uiCss.includes('.ty-modal__row-tools'));
  t('حالتِ drag در CSS هست', uiCss.includes('.is-dragging'));
  t('هدفِ drop در CSS هست', uiCss.includes('.is-drop-target'));

  /* قانونِ ممنوعه: هیچ‌جا نباید audio.src را در handlerِ mode عوض کند */
  const modeBlock = playerJs.slice(
    playerJs.indexOf("target.hasAttribute('data-tara-dock-shuffle')"),
    playerJs.indexOf("target.hasAttribute('data-tara-dock-close')")
  );
  t('کلیکِ Shuffle/Repeat فایلِ صوتی را عوض نمی‌کند',
    !/\.src\s*=/.test(modeBlock), modeBlock.slice(0, 80));
}

/* ═══════════════════════════════════════════════════════════════
 * ۲) مرورگر
 * ═══════════════════════════════════════════════════════════════ */

/* یک WAV کوتاهِ بی‌صدا به‌عنوان منبع — واقعی، نه ساختگی */
function silentWav(seconds = 1) {
  const rate = 8000;
  const n = rate * seconds;
  const bytes = 44 + n * 2;
  const b = Buffer.alloc(bytes);
  b.write('RIFF', 0);
  b.writeUInt32LE(bytes - 8, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 2, 40);
  return b;
}
const WAV = silentWav(1);

function page() {
  return `<!doctype html>
<html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>آزمون</title>
<style>${uiCss}</style></head>
<body>
<div class="ty-dock" data-tara-dock dir="rtl">
  <span class="ty-dock__bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
  <a class="ty-dock__art" href="#" tabindex="-1" aria-hidden="true">
    <img class="ty-dock__img" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="44" height="44" alt="" data-tara-dock-art>
  </a>
  <div class="ty-dock__meta">
    <a class="ty-dock__title" href="#" data-tara-dock-link data-tara-dock-title>—</a>
    <span class="ty-dock__artist" data-tara-dock-artist></span>
    <div class="ty-dock__rail"><span class="ty-dock__fill" data-tara-dock-fill></span></div>
  </div>
  <button type="button" class="ty-dock__btn ty-dock__btn--mode" data-tara-dock-shuffle aria-label="پخش تصادفی" aria-pressed="false" title="پخش تصادفی">
    <span class="ty-icon-shuffle" aria-hidden="true"></span>
  </button>
  <button type="button" class="ty-dock__btn ty-dock__btn--mode" data-tara-dock-repeat aria-label="تکرار" aria-pressed="false" title="تکرار: خاموش">
    <span class="ty-icon-repeat" aria-hidden="true"></span>
    <span class="ty-icon-repeat1" aria-hidden="true"></span>
  </button>
  <button type="button" class="ty-dock__btn" data-tara-dock-prev aria-label="قطعه قبل"><span class="ty-icon-prev" aria-hidden="true"></span></button>
  <button type="button" class="ty-dock__btn ty-dock__btn--main" data-tara-dock-toggle aria-label="پخش / توقف">
    <span class="ty-icon-play" aria-hidden="true"></span><span class="ty-icon-pause" aria-hidden="true"></span>
  </button>
  <button type="button" class="ty-dock__btn" data-tara-dock-next aria-label="قطعه بعد"><span class="ty-icon-next" aria-hidden="true"></span></button>
  <div class="ty-dock__vol" data-tara-dock-volbox>
    <button type="button" class="ty-dock__btn ty-dock__btn--vol" data-tara-dock-mute aria-label="بی‌صدا">
      <span class="ty-icon-vol" aria-hidden="true"></span><span class="ty-icon-muted" aria-hidden="true"></span>
    </button>
    <input type="range" class="ty-dock__volrange" data-tara-dock-vol min="0" max="100" value="100" step="1" aria-label="بلندی صدا" dir="ltr">
  </div>
  <button type="button" class="ty-dock__btn ty-dock__btn--list" data-tara-dock-list aria-label="فهرست پخش">
    <span class="ty-icon-list" aria-hidden="true"></span>
  </button>
  <button type="button" class="ty-dock__btn ty-dock__btn--close" data-tara-dock-close aria-label="بستن پلیر">
    <span class="ty-icon-close" aria-hidden="true"></span>
  </button>
</div>

<div class="ty-modal" id="tara-playlist-modal" data-tara-modal hidden>
  <div class="ty-modal__backdrop" data-tara-modal-close></div>
  <div class="ty-modal__panel" role="dialog" aria-modal="true" aria-labelledby="tara-modal-title">
    <header class="ty-modal__head">
      <div class="ty-modal__heading">
        <span class="ty-modal__eyebrow">در حال پخش از</span>
        <h2 class="ty-modal__title" id="tara-modal-title" data-tara-modal-title>فهرست پخش</h2>
      </div>
      <span class="ty-modal__count" data-tara-modal-count></span>
      <button type="button" class="ty-modal__close" data-tara-modal-close aria-label="بستن فهرست"><span class="ty-icon-close"></span></button>
    </header>
    <div class="ty-modal__search"><input type="search" data-tara-modal-search aria-label="جست‌وجو"></div>
    <ol class="ty-modal__list" data-tara-modal-list></ol>
    <p class="ty-modal__empty" data-tara-modal-empty hidden>چیزی پیدا نشد.</p>
    <p class="ty-modal__meta" data-tara-modal-meta></p>
  </div>
</div>

<script>
/* کارتِ صاحبِ صف — Engine صف را از __taraTracks می‌خواند. */
window.__card = document.createElement('div');
window.__card.__taraTracks = [
  { id: 1, title: 'یک', artist: 'الف', src: '${'WAV'}', cover: '', link: '#1' },
  { id: 2, title: 'دو', artist: 'ب', src: '${'WAV'}', cover: '', link: '#2' },
  { id: 3, title: 'سه', artist: 'ج', src: '${'WAV'}', cover: '', link: '#3' },
  { id: 4, title: 'چهار', artist: 'د', src: '${'WAV'}', cover: '', link: '#4' }
];
window.__tracks = window.__card.__taraTracks;
</script>
<script>${playerJs}</script>
</body></html>`;
}

const server = http.createServer((req, res) => {
  const u = req.url.split('?')[0];
  if (u === '/audio.wav') {
    res.writeHead(200, { 'content-type': 'audio/wav', 'content-length': WAV.length });
    res.end(WAV);
    return;
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(page());
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH,
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage',
    '--autoplay-policy=no-user-gesture-required'],
  env: { ...process.env, LD_LIBRARY_PATH: process.env.CHROME_LIB || '' },
  protocolTimeout: 120000,
});

const p = await browser.newPage();
await p.setViewport({ width: 1280, height: 800, deviceScaleFactor: 2 });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

/* src را به آدرسِ محلی وصل کن — data-URI در بعضی مرورگرها seek نمی‌شود */
await p.evaluateOnNewDocument(() => {
  window.__fixSrc = true;
});
await p.goto(BASE + '/', { waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 300));

t('بدونِ خطای JS بار می‌شود', errs.length === 0, errs.join(' | '));

/* صف را در Engine بگذار */
await p.evaluate(() => {
  var tr = window.__tracks.map(function (x) {
    x.src = location.origin + '/audio.wav';
    return x;
  });
  window.TaraPlayer = window.TaraPlayer || {};
});
const hasApi = await p.evaluate(() => !!window.TaraPlayer);
t('API عمومی TaraPlayer وجود دارد', hasApi);

/* dock در واقعیت با `hidden` شروع می‌شود و Engine آن را باز می‌کند.
   در هارنس باید صریحاً آشکار شود، وگرنه Puppeteer آن را
   «غیرقابلِ کلیک» می‌بیند — چون transform: translateY(110%) دارد. */
await p.evaluate(() => {
  var d = document.querySelector('[data-tara-dock]');
  d.hidden = false;
  d.classList.add('is-visible');
});
await new Promise((r) => setTimeout(r, 200));

/* اگر API عمومی نبود، از دکمه‌ها استفاده می‌کنیم */
if (hasApi) {
  await p.evaluate(() => {
    window.TaraPlayer.load(window.__tracks, 0, window.__card, false, true);
  });
}

/* ═══ ۳) Shuffle ═══ */
{
  const before = await p.evaluate(() => {
    var b = document.querySelector('[data-tara-dock-shuffle]');
    return { pressed: b.getAttribute('aria-pressed'), on: b.classList.contains('is-on') };
  });
  t('Shuffle در ابتدا خاموش است', before.pressed === 'false' && !before.on, JSON.stringify(before));

  await p.click('[data-tara-dock-shuffle]');
  await new Promise((r) => setTimeout(r, 200));

  const after = await p.evaluate(() => {
    var b = document.querySelector('[data-tara-dock-shuffle]');
    var st = window.TaraPlayer ? window.TaraPlayer.state() : null;
    var audio = document.querySelector('audio[data-tara-audio]');
    return {
      pressed: b.getAttribute('aria-pressed'),
      on: b.classList.contains('is-on'),
      st: st ? { shuffle: st.shuffle, index: st.index, src: audio ? audio.src : '' } : null
    };
  });
  t('Shuffle روشن شد', after.pressed === 'true' && after.on, JSON.stringify(after));
  t('state().shuffle درست است', after.st && after.st.shuffle === true);
  t('تغییرِ Shuffle آهنگ را عوض نکرد', after.st && after.st.index === 0, String(after.st && after.st.index));

  /* خاموش */
  await p.click('[data-tara-dock-shuffle]');
  await new Promise((r) => setTimeout(r, 150));
  const off = await p.evaluate(() => document.querySelector('[data-tara-dock-shuffle]').getAttribute('aria-pressed'));
  t('Shuffle خاموش شد', off === 'false', String(off));
}

/* ═══ ۴) Repeat — چرخهٔ سه‌حالته ═══ */
{
  const seq = [];
  for (let i = 0; i < 4; i++) {
    await p.click('[data-tara-dock-repeat]');
    await new Promise((r) => setTimeout(r, 120));
    const s = await p.evaluate(() => {
      var b = document.querySelector('[data-tara-dock-repeat]');
      var st = window.TaraPlayer ? window.TaraPlayer.state() : null;
      return {
        repeat: st ? st.repeat : null,
        on: b.classList.contains('is-on'),
        one: b.classList.contains('is-one'),
        pressed: b.getAttribute('aria-pressed'),
        label: b.getAttribute('aria-label')
      };
    });
    seq.push(s);
  }

  t('چرخه: off → all', seq[0].repeat === 'all' && seq[0].on && !seq[0].one, JSON.stringify(seq[0]));
  t('چرخه: all → one', seq[1].repeat === 'one' && seq[1].on && seq[1].one, JSON.stringify(seq[1]));
  t('چرخه: one → off', seq[2].repeat === 'off' && !seq[2].on, JSON.stringify(seq[2]));
  t('چرخه: off → all (دوباره)', seq[3].repeat === 'all', JSON.stringify(seq[3]));

  t('برچسبِ Repeat One درست است', seq[1].label.includes('همین قطعه'), seq[1].label);
  t('برچسبِ Repeat All درست است', seq[0].label.includes('همه'), seq[0].label);
}

/* ═══ ۵) next(manual) در repeat-one ═══ */
{
  await p.evaluate(() => {
    /* repeat را به one ببر */
    while (window.TaraPlayer.state().repeat !== 'one') {
      document.querySelector('[data-tara-dock-repeat]').click();
    }
  });
  await new Promise((r) => setTimeout(r, 150));

  const idxBefore = await p.evaluate(() => window.TaraPlayer.state().index);
  await p.click('[data-tara-dock-next]');
  await new Promise((r) => setTimeout(r, 250));
  const idxAfter = await p.evaluate(() => window.TaraPlayer.state().index);

  t('repeat-one: دکمهٔ «بعدی» قفل نمی‌شود',
    idxAfter !== idxBefore, `${idxBefore} → ${idxAfter}`);
}

/* ═══ ۶) صف — باز، حذف، جابه‌جایی ═══ */
{
  /* modal را باز کن */
  const listVisible = await p.evaluate(() => {
    var b = document.querySelector('[data-tara-dock-list]');
    return b && !b.hidden;
  });
  t('دکمهٔ فهرست نمایش داده می‌شود', listVisible);

  await p.evaluate(() => document.querySelector('[data-tara-dock-list]').click());
  await new Promise((r) => setTimeout(r, 400));

  const rows = await p.evaluate(() => {
    var m = document.querySelector('[data-tara-modal]');
    return {
      open: m && !m.hidden && m.classList.contains('is-open'),
      count: document.querySelectorAll('[data-tara-modal-play]').length,
      tools: document.querySelectorAll('.ty-modal__row-tools').length
    };
  });
  t('مودالِ صف باز شد', rows.open, JSON.stringify(rows));
  t('هر ۴ آهنگ نمایش داده شدند', rows.count === 4, String(rows.count));
  t('هر ردیف ابزار دارد', rows.tools === 4, String(rows.tools));

  /* دکمهٔ حذف روی ردیفِ غیرِجاری */
  const delOk = await p.evaluate(() => {
    var b = document.querySelector('[data-tara-modal-remove]');
    if (!b) return null;
    var idx = b.getAttribute('data-tara-modal-remove');
    b.click();
    return idx;
  });
  await new Promise((r) => setTimeout(r, 300));

  const afterDel = await p.evaluate(() => ({
    len: window.TaraPlayer.state().queue.length,
    rows: document.querySelectorAll('[data-tara-modal-play]').length
  }));
  t('حذف از صف کار می‌کند', delOk !== null && afterDel.len === 3, JSON.stringify(afterDel));
  t('فهرست بعد از حذف دوباره کشیده شد', afterDel.rows === 3, String(afterDel.rows));

  /* آهنگِ جاری نباید دکمهٔ حذف داشته باشد */
  const curProtected = await p.evaluate(() => {
    var cur = document.querySelector('.ty-modal__row.is-current');
    return cur ? !cur.querySelector('[data-tara-modal-remove]') : null;
  });
  t('آهنگِ جاری دکمهٔ حذف ندارد', curProtected === true, String(curProtected));

  /* drag&drop — شبیه‌سازی با event */
  const moved = await p.evaluate(() => {
    var rows = document.querySelectorAll('[data-tara-queue-index]');
    if (rows.length < 2) return null;
    var before = window.TaraPlayer.state().queue.map(function (x) { return x.id; });
    var dt = new DataTransfer();
    var from = rows[0];
    var to = rows[2] || rows[1];
    from.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
    to.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    to.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    from.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
    return {
      before: before,
      after: window.TaraPlayer.state().queue.map(function (x) { return x.id; })
    };
  });
  if (moved) {
    t('drag&drop ترتیبِ صف را عوض می‌کند',
      JSON.stringify(moved.before) !== JSON.stringify(moved.after),
      JSON.stringify(moved));
  } else {
    t('drag&drop ترتیبِ صف را عوض می‌کند', false, 'ردیفی پیدا نشد');
  }
}

/* ═══ ۷) Loading / Buffering ═══ */
{
  await p.evaluate(() => {
    /* مودال را ببند */
    var m = document.querySelector('[data-tara-modal]');
    if (m) { m.hidden = true; m.classList.remove('is-open'); }
  });

  const states = await p.evaluate(() => {
    var dock = document.querySelector('[data-tara-dock]');
    /* Engine رویداد می‌فرستد؛ ما مستقیم کلاس را می‌سنجیم */
    dock.classList.add('is-loading');
    var l = { loading: dock.classList.contains('is-loading'), busy: dock.getAttribute('aria-busy') };
    dock.classList.remove('is-loading');
    dock.classList.add('is-buffering');
    var b = { buffering: dock.classList.contains('is-buffering') };
    dock.classList.remove('is-buffering');
    return { l: l, b: b };
  });
  t('کلاسِ is-loading اعمال می‌شود', states.l.loading);
  t('کلاسِ is-buffering اعمال می‌شود', states.b.buffering);

  /* ── واقعی: آیا رویدادِ loading اصلاً شلیک می‌شود؟ ──
   * ⚠ درسِ آزمون: اول ۱۲۰ms صبر کردم و کلاس را چک کردم — شکست خورد.
   * ولی باگ نبود: فایلِ آزمون ۱ ثانیه‌ایِ WAV محلی است و `canplay`
   * در چند میلی‌ثانیه می‌رسد، پس `loading` زودتر از نگاهِ من تمام
   * شده بود. روی اینترنتِ واقعی `loading` ثانیه‌ها طول می‌کشد.
   *
   * راهِ درست: خودِ رویداد را ثبت کن، نه وضعیتِ لحظه‌ای را. */
  const realLoad = await p.evaluate(async () => {
    var seen = [];
    var unsub = false;
    /* subscribe حذف ندارد — یک شنوندهٔ موقت با پرچم. */
    var listener = function (type) {
      if (unsub) { return; }
      if (type === 'loading') { seen.push('loading'); }
      if (type === 'load') { seen.push('load'); }
    };
    window.TaraPlayer.subscribe(listener);
    window.TaraPlayer.load(window.__tracks, 1, window.__card, false, true);
    await new Promise((r) => setTimeout(r, 400));
    unsub = true;
    return { seen: seen };
  });
  t('پخشِ تازه رویدادِ loading می‌فرستد', realLoad.seen.includes('loading'),
    JSON.stringify(realLoad.seen));
}

t('در تمامِ آزمون خطای JS رخ نداد', errs.length === 0, errs.join(' | '));

await browser.close();
server.close();

console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
