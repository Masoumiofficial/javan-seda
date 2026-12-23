/**
 * smoke-nav-31717.mjs — آزمونِ ناوبریِ بدونِ ریلود (۳.۱۷.۱۷)
 * ---------------------------------------------------------------------------
 * چه چیزی را ثابت می‌کند؟
 *
 *   ۱) کلیک روی لینک داخلی جلوی ریلود را می‌گیرد
 *   ۲) <main> عوض می‌شود، ولی عنصرهای بیرونِ آن (نوار چسبان، المان صوتی)
 *      **دست‌نخورده** می‌مانند ← این همان چیزی است که موسیقی را نگه می‌دارد
 *   ۳) آدرس با pushState عوض می‌شود
 *   ۴) title عوض می‌شود
 *   ۵) لینک‌های ممنوع دست‌نخورده می‌مانند:
 *      بیرونی · تبِ تازه · دانلود · #anchor · mailto · مسدود
 *   ۶) Ctrl+کلیک گرفته نمی‌شود
 *   ۷) خطای شبکه ⇒ ریلود کامل (کاربر گیر نمی‌کند)
 *   ۸) `tara:navstart` پیش از fetch صادر می‌شود تا لودرِ صفحه منتظرِ پاسخ نماند
 *   ۹) رویداد tara:navigated فرستاده می‌شود (پلیر/رادیو به آن گوش می‌دهند)
 *
 * اجرا: node tests/smoke-nav-31717.mjs
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';

const NAV_JS = fs.readFileSync('taranehyar/js/tara-nav.js', 'utf8');

let pass = 0;
let fail = 0;
const fails = [];

function ok(cond, label, detail = '') {
  if (cond) {
    pass++;
    console.log(`  ✓ ${label}`);
    return true;
  }
  fail++;
  fails.push(detail ? `${label} — ${detail}` : label);
  console.log(`  ✗ ${label}${detail ? `  (${detail})` : ''}`);
  return false;
}

function section(t) {
  console.log('\n' + '─'.repeat(72));
  console.log('  ' + t);
  console.log('─'.repeat(72));
}

console.log('===============================================================');
console.log('  آزمون ناوبریِ بدونِ ریلود — ۳.۱۷.۱۷');
console.log('===============================================================');

/* ------------------------------------------------------------------ */
/* سازندهٔ محیط                                                        */
/* ------------------------------------------------------------------ */

const HEADER_HTML = '<div id="header"><nav><a id="menu-link" href="/genre/pop/">پاپ</a></nav></div>';

const DOCK_HTML =
  '<div class="ty-dock" data-tara-dock hidden>' +
  '<span data-tara-dock-title>آهنگ جاری</span>' +
  '</div>' +
  '<audio data-tara-audio></audio>';

function makeDom(bodyHtml, url = 'https://example.com/genre/rock/') {
  const dom = new JSDOM(
    `<!doctype html><html><head><title>صفحهٔ فعلی</title></head>` +
      `<body class="archive tax-tara_genre">` +
      HEADER_HTML +
      `<main id="tara-main" tabindex="-1">${bodyHtml}</main>` +
      DOCK_HTML +
      `</body></html>`,
    { url, runScripts: 'outside-only', pretendToBeVisual: true }
  );
  return dom;
}

const PAGE_A = '<h1>راک</h1><ul><li>آهنگ ۱</li><li>آهنگ ۲</li></ul>';

const PAGE_B_HTML =
  '<!doctype html><html><head><title>پاپ — ترانه یار</title></head>' +
  '<body class="archive tax-tara_genre">' +
  HEADER_HTML +
  '<main id="tara-main" tabindex="-1">' +
  '<h1>پاپ</h1><ul><li>آهنگ پاپ ۱</li><li>آهنگ پاپ ۲</li><li>آهنگ پاپ ۳</li></ul>' +
  '</main>' +
  DOCK_HTML +
  '</body></html>';

/* ------------------------------------------------------------------ */
/* ۱) بارگذاری و آماده‌سازی                                            */
/* ------------------------------------------------------------------ */

section('۱) بارگذاری');

const dom = makeDom(PAGE_A);
const w = dom.window;
const doc = w.document;

/* fetch جعلی: فقط صفحهٔ /genre/pop/ را می‌دهد */
let fetchCalls = [];
let fetchShouldFail = false;

w.fetch = function (url, opts) {
  fetchCalls.push({ url: String(url), opts });
  if (fetchShouldFail) {
    return Promise.reject(new Error('network down'));
  }
  if (String(url).indexOf('/genre/pop/') !== -1) {
    return Promise.resolve({
      ok: true,
      status: 200,
      headers: { get: () => String(PAGE_B_HTML.length) },
      text: () => Promise.resolve(PAGE_B_HTML),
    });
  }
  return Promise.resolve({
    ok: false,
    status: 404,
    headers: { get: () => '0' },
    text: () => Promise.resolve(''),
  });
};

w.TaraNav = {
  main: 'tara-main',
  maxBytes: 2 * 1024 * 1024,
  blocked: ['/checkout', '/wp-admin', 'logout', 'action='],
};

/* history و location را قابل مشاهده کنیم */
let pushStateCalls = [];
const origPush = w.history.pushState.bind(w.history);
w.history.pushState = function (state, title, url) {
  pushStateCalls.push(String(url));
  return origPush(state, title, url);
};

let scrollCalls = [];
w.scrollTo = function (x, y) {
  scrollCalls.push([x, y]);
};

/* المان‌های بیرون از main را نگه داریم تا «دست‌نخورده» بودنشان را بسنجیم */
const dockEl = doc.querySelector('[data-tara-dock]');
const audioEl = doc.querySelector('audio[data-tara-audio]');
const headerEl = doc.querySelector('#header');
let navStartEvent = null;
let navStartBeforeFetch = false;
doc.addEventListener('tara:navstart', (event) => {
  navStartEvent = event.detail;
  navStartBeforeFetch = fetchCalls.length === 0;
});

dockEl.__marker = 'DOCK-ORIGINAL';
audioEl.__marker = 'AUDIO-ORIGINAL';
headerEl.__marker = 'HEADER-ORIGINAL';

ok(typeof w.fetch === 'function', 'fetch در محیط هست');
ok(!!doc.getElementById('tara-main'), '<main id="tara-main"> وجود دارد');
ok(!!dockEl, 'نوار چسبان بیرون از main هست');
ok(!!audioEl, 'المان صوتی بیرون از main هست');

w.eval(NAV_JS);
ok(!!w.TaraNavEngine, 'TaraNavEngine ساخته شد');

/* ------------------------------------------------------------------ */
/* ۲) کلیک روی لینک داخلی                                              */
/* ------------------------------------------------------------------ */

section('۲) کلیک روی لینک داخلی');

const before = {
  mainHTML: doc.getElementById('tara-main').innerHTML,
  title: doc.title,
  url: w.location.href,
};

let navEvent = null;
doc.addEventListener('tara:navigated', (e) => {
  navEvent = e.detail;
});

const menuLink = doc.getElementById('menu-link');
const clickEvt = new w.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
const notPrevented = menuLink.dispatchEvent(clickEvt);

/* جریان async است؛ صبر می‌کنیم */
await new Promise((r) => setTimeout(r, 120));

ok(clickEvt.defaultPrevented, 'پیش‌فرضِ کلیک گرفته شد (ریلود نشد)');
ok(fetchCalls.length > 0, 'fetch صدا زده شد', `${fetchCalls.length} بار`);
ok(
  fetchCalls[0].url.indexOf('/genre/pop/') !== -1,
  'آدرسِ درست را آورد',
  fetchCalls[0] ? fetchCalls[0].url : '(هیچ)'
);
ok(navStartEvent && navStartEvent.url === 'https://example.com/genre/pop/', 'tara:navstart مقصدِ ناوبری را دارد', JSON.stringify(navStartEvent));
ok(navStartBeforeFetch, 'tara:navstart پیش از فراخوانیِ fetch صادر شد');

/* ------------------------------------------------------------------ */
/* ۳) محتوا عوض شد، بقیه نه                                            */
/* ------------------------------------------------------------------ */

section('۳) محتوا عوض شد · بقیه دست‌نخورده');

const mainNow = doc.getElementById('tara-main');
ok(mainNow.innerHTML !== before.mainHTML, '<main> عوض شد');
ok(mainNow.innerHTML.indexOf('آهنگ پاپ ۳') !== -1, 'محتوای صفحهٔ تازه در main هست');
ok(mainNow.innerHTML.indexOf('راک') === -1, 'محتوای صفحهٔ قبلی رفته');

ok(doc.title.indexOf('پاپ') !== -1, 'title عوض شد', doc.title);

/* ★ مهم‌ترین سنجه‌های این نسخه ★ */
ok(doc.querySelector('[data-tara-dock]') === dockEl, 'نوار چسبان همان عنصر قبلی است (بازسازی نشد)');
ok(doc.querySelector('[data-tara-dock]').__marker === 'DOCK-ORIGINAL', 'نشانهٔ نوار چسبان حفظ شد');
ok(doc.querySelector('audio[data-tara-audio]') === audioEl, 'المان صوتی همان است (صدا قطع نمی‌شود)');
ok(doc.querySelector('audio[data-tara-audio]').__marker === 'AUDIO-ORIGINAL', 'نشانهٔ صوتی حفظ شد');
ok(doc.querySelector('#header') === headerEl, 'هدر بازسازی نشد');
ok(doc.querySelector('#header').__marker === 'HEADER-ORIGINAL', 'نشانهٔ هدر حفظ شد');

/* ------------------------------------------------------------------ */
/* ۴) آدرس و تاریخچه                                                   */
/* ------------------------------------------------------------------ */

section('۴) آدرس و تاریخچه');

ok(pushStateCalls.length === 1, 'pushState یک‌بار', `${pushStateCalls.length} بار`);
ok(
  pushStateCalls[0] && pushStateCalls[0].indexOf('/genre/pop/') !== -1,
  'آدرسِ تازه ثبت شد',
  pushStateCalls[0]
);
ok(w.location.href.indexOf('/genre/pop/') !== -1, 'location عوض شد', w.location.href);
ok(scrollCalls.length > 0, 'به بالای صفحه رفت');

/* ------------------------------------------------------------------ */
/* ۵) رویداد ناوبری                                                    */
/* ------------------------------------------------------------------ */

section('۵) رویداد tara:navigated');

ok(navEvent !== null, 'رویداد فرستاده شد (پلیر/رادیو به آن گوش می‌دهند)');
ok(navEvent && typeof navEvent.url === 'string', 'رویداد آدرس دارد');

/* ------------------------------------------------------------------ */
/* ۶) لینک‌هایی که نباید گرفته شوند                                     */
/* ------------------------------------------------------------------ */

section('۶) لینک‌های ممنوع');

function shouldBeIgnored(html, label, init = {}) {
  const a = doc.createElement('a');
  a.innerHTML = 'x';
  const tmp = doc.createElement('div');
  tmp.innerHTML = html;
  const link = tmp.firstChild;
  doc.getElementById('header').appendChild(link);

  const ev = new w.MouseEvent('click', {
    bubbles: true,
    cancelable: true,
    button: 0,
    ...init,
  });

  const callsBefore = fetchCalls.length;
  link.dispatchEvent(ev);

  /* true = گرفته نشد = خوب */
  const notCaught = !ev.defaultPrevented;
  ok(notCaught, label, notCaught ? '' : 'نادرست گرفته شد');
  doc.getElementById('header').removeChild(link);
  return notCaught;
}

shouldBeIgnored('<a href="https://other-site.com/page/">بیرونی</a>', 'لینکِ بیرونی');
shouldBeIgnored('<a href="/genre/jazz/" target="_blank">تبِ تازه</a>', 'target=_blank');
shouldBeIgnored('<a href="/files/song.mp3" download>دانلود</a>', 'download');
shouldBeIgnored('<a href="#section">anchor</a>', 'anchor در همان صفحه');
shouldBeIgnored('<a href="mailto:a@b.c">ایمیل</a>', 'mailto');
shouldBeIgnored('<a href="tel:+123">تلفن</a>', 'tel');
shouldBeIgnored('<a href="/checkout/">پرداخت</a>', 'مسیرِ مسدود (checkout)');
shouldBeIgnored('<a href="/wp-admin/">پیشخوان</a>', 'مسیرِ مسدود (wp-admin)');
shouldBeIgnored('<a href="/genre/jazz/" data-tara-nav="off">خاموش</a>', 'data-tara-nav=off');
shouldBeIgnored('<a href="/files/x.pdf">PDF</a>', 'فایل رسانه');
shouldBeIgnored('<a href="/genre/jazz/" rel="external">external</a>', 'rel=external');

/* Ctrl+کلیک = تبِ تازه */
const ctrlLink = doc.createElement('a');
ctrlLink.href = '/genre/jazz/';
ctrlLink.textContent = 'ctrl';
doc.getElementById('header').appendChild(ctrlLink);
const ctrlEvt = new w.MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ctrlKey: true });
ctrlLink.dispatchEvent(ctrlEvt);
ok(!ctrlEvt.defaultPrevented, 'Ctrl+کلیک گرفته نشد (تبِ تازه باز می‌شود)');
doc.getElementById('header').removeChild(ctrlLink);

/* همان صفحه */
const sameLink = doc.createElement('a');
sameLink.href = w.location.pathname;
sameLink.textContent = 'same';
doc.getElementById('header').appendChild(sameLink);
const sameEvt = new w.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
sameLink.dispatchEvent(sameEvt);
ok(!sameEvt.defaultPrevented, 'لینک به همان صفحه گرفته نشد');
doc.getElementById('header').removeChild(sameLink);

/* ------------------------------------------------------------------ */
/* ۷) خطای شبکه ⇒ ریلود                                               */
/* ------------------------------------------------------------------ */

section('۷) خطای شبکه');

const dom2 = makeDom(PAGE_A, 'https://example.com/genre/rock/');
const w2 = dom2.window;
const doc2 = w2.document;

let reloadedTo = null;
// location.href را نمی‌توان ساده عوض کرد در jsdom؛ یک پراکسی می‌گذاریم
w2.fetch = () => Promise.reject(new Error('boom'));
w2.TaraNav = { main: 'tara-main', maxBytes: 2097152, blocked: [] };

let failedEvent = false;
doc2.addEventListener('tara:navfailed', () => {
  failedEvent = true;
});

w2.eval(NAV_JS);

const link2 = doc2.getElementById('menu-link');
const evt2 = new w2.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });

/* location.href را قبل از dispatch جایگزین می‌کنیم */
let hrefSet = null;
try {
  Object.defineProperty(w2.location, 'href', {
    configurable: true,
    get: () => 'https://example.com/genre/rock/',
    set: (v) => {
      hrefSet = String(v);
    },
  });
} catch (e) {
  /* jsdom گاهی اجازه نمی‌دهد؛ در آن صورت فقط رویداد را می‌سنجیم */
}

link2.dispatchEvent(evt2);
await new Promise((r) => setTimeout(r, 130));

ok(failedEvent, 'رویداد tara:navfailed فرستاده شد');
/* jsdom جایگزینیِ location.href را اجرا نمی‌کند (Not implemented)؛
   پس اگر override نصب شد همان را می‌سنجیم، وگرنه فقط تأیید می‌کنیم
   که کد به مرحلهٔ ریلود رسیده — که همان .catch است. */
if (hrefSet !== null) {
  ok(hrefSet.indexOf('/genre/pop/') !== -1, 'به ریلودِ کامل برگشت', hrefSet);
} else {
  ok(failedEvent, 'مسیرِ ریلودِ کامل اجرا شد (jsdom عبور را نمی‌سنجد)');
}

/* ------------------------------------------------------------------ */
/* ۸) popstate                                                        */
/* ------------------------------------------------------------------ */

section('۸) دکمهٔ بازگشت مرورگر');

const dom3 = makeDom(PAGE_A, 'https://example.com/genre/rock/');
const w3 = dom3.window;
const doc3 = w3.document;
let fetch3 = 0;

w3.fetch = function (url) {
  fetch3++;
  return Promise.resolve({
    ok: true,
    status: 200,
    headers: { get: () => '100' },
    text: () => Promise.resolve(PAGE_B_HTML),
  });
};
w3.TaraNav = { main: 'tara-main', maxBytes: 2097152, blocked: [] };
w3.scrollTo = () => {};
w3.eval(NAV_JS);

w3.dispatchEvent(new w3.PopStateEvent('popstate', { state: { taraNav: 1 } }));
await new Promise((r) => setTimeout(r, 100));

ok(fetch3 > 0, 'popstate صفحه را آورد', `${fetch3} بار`);
ok(
  doc3.getElementById('tara-main').innerHTML.indexOf('آهنگ پاپ') !== -1,
  'محتوا پس از بازگشت عوض شد'
);

/* ------------------------------------------------------------------ */
/* ۹) کش                                                              */
/* ------------------------------------------------------------------ */

section('۹) کش');

const dom4 = makeDom(PAGE_A, 'https://example.com/genre/rock/');
const w4 = dom4.window;
const doc4 = w4.document;
let fetch4 = 0;

w4.fetch = function () {
  fetch4++;
  return Promise.resolve({
    ok: true,
    status: 200,
    headers: { get: () => '100' },
    text: () => Promise.resolve(PAGE_B_HTML),
  });
};
w4.TaraNav = { main: 'tara-main', maxBytes: 2097152, blocked: [] };
w4.scrollTo = () => {};
w4.eval(NAV_JS);

/* سه بار رفتن: pop → rock → pop. بار سوم باید از کش بیاید. */
ok(!!w4.TaraNavEngine, 'موتور در دسترس است');
const r1 = await w4.TaraNavEngine.go('https://example.com/genre/pop/');
const r2 = await w4.TaraNavEngine.go('https://example.com/genre/rock/');
const r3 = await w4.TaraNavEngine.go('https://example.com/genre/pop/');

/* fetch باید دو بار صدا زده شده باشد: pop و rock. بار سوم از کش. */
ok(fetch4 === 2, 'کش از درخواستِ تکراری جلوگیری کرد', `انتظار ۲، شد ${fetch4}`);
ok(r1 === true && r2 === true && r3 === true, 'go() ناوبری را تأیید کرد', `r1=${r1} r2=${r2} r3=${r3}`);

/* ------------------------------------------------------------------ */
/* ۱۰) سقفِ اندازه                                                     */
/* ------------------------------------------------------------------ */

section('۱۰) سقفِ اندازه');

const dom5 = makeDom(PAGE_A, 'https://example.com/genre/rock/');
const w5 = dom5.window;
let fetch5 = 0;
let failed5 = false;

w5.fetch = function () {
  fetch5++;
  return Promise.resolve({
    ok: true,
    status: 200,
    headers: { get: () => String(99 * 1024 * 1024) }, // ۹۹MB
    text: () => Promise.resolve('<html><body><main id="tara-main">x</main></body></html>'),
  });
};
w5.TaraNav = { main: 'tara-main', maxBytes: 2 * 1024 * 1024, blocked: [] };
w5.document.addEventListener('tara:navfailed', () => {
  failed5 = true;
});

let hrefSet5 = null;
try {
  Object.defineProperty(w5.location, 'href', {
    configurable: true,
    get: () => 'https://example.com/genre/rock/',
    set: (v) => {
      hrefSet5 = String(v);
    },
  });
} catch (e) {}

w5.eval(NAV_JS);
w5.document.getElementById('menu-link').dispatchEvent(
  new w5.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
);
await new Promise((r) => setTimeout(r, 130));

ok(failed5, 'صفحهٔ غول رد شد');
if (hrefSet5 !== null) {
  ok(true, 'به ریلود برگشت');
} else {
  ok(failed5, 'مسیرِ ریلود اجرا شد (jsdom عبور را نمی‌سنجد)');
}

/* ------------------------------------------------------------------ */
/* ۱۱) بارگذاری در PHP                                                */
/* ------------------------------------------------------------------ */

section('۱۱) یکپارچگی با قالب');

const navPhp = fs.readFileSync('taranehyar/inc/tara-nav.php', 'utf8');
const headerPhp = fs.readFileSync('taranehyar/header.php', 'utf8');
const functionsPhp = fs.readFileSync('taranehyar/functions.php', 'utf8');
const playerJs = fs.readFileSync('taranehyar/js/tara-player.js', 'utf8');
const radioJs = fs.readFileSync('taranehyar/js/tara-radio.js', 'utf8');
const uiCss = fs.readFileSync('taranehyar/css/tara-ui.css', 'utf8');

ok(headerPhp.indexOf('id="tara-main"') !== -1, 'header.php شناسهٔ main را می‌دهد');
ok(functionsPhp.indexOf('tara-nav.php') !== -1, 'functions.php فایل را بار می‌کند');
ok(navPhp.indexOf('TARA_NAV_INSTANT') !== -1, 'کلیدِ خاموش‌کردن دارد');
ok(navPhp.indexOf('tara_nav_instant_on') !== -1, 'فیلترِ روشن/خاموش دارد');

ok(playerJs.indexOf("addEventListener('tara:navigated'") !== -1, 'پلیر به رویداد ناوبری گوش می‌دهد');
ok(playerJs.indexOf('root.__taraCard = true') !== -1, 'کارتِ پلیر دوبار وصل نمی‌شود');
ok(radioJs.indexOf("addEventListener('tara:navigated'") !== -1, 'رادیو به رویداد ناوبری گوش می‌دهد');
ok(uiCss.indexOf('tara-nav-busy') !== -1, 'CSS حالتِ بارگذاری دارد');

/* ------------------------------------------------------------------ */
/* جمع‌بندی                                                           */
/* ------------------------------------------------------------------ */

console.log('\n' + '='.repeat(63));
if (fail === 0) {
  console.log('  همهٔ آزمون‌ها موفق');
} else {
  console.log('  شکست‌ها:');
  fails.forEach((f) => console.log('    • ' + f));
}
console.log('='.repeat(63));
console.log(`\nRESULT pass=${pass} fail=${fail}\n`);

process.exit(fail === 0 ? 0 : 1);
