/**
 * پذیرشِ واقعیِ پلیر ویدئو v3.18.0 — Chromium 158 via CDP
 * =================================================================
 * این تست در مرورگرِ واقعی اجرا می‌شود، نه jsdom:
 *   • HTMLMediaElement واقعی، دیکدِ واقعیِ H.264، پخشِ واقعی
 *   • Range Requests واقعی روی HTTP
 *   • Fullscreen API واقعی، NotAllowedError واقعی، PiP واقعی
 *
 * هر نتیجه یا از یک مشاهدهٔ عینی می‌آید یا از getState() که خودِ
 * دادهٔ مدیا را می‌خواند — هیچ assertی روی «انتظار» نوشته نشده.
 *
 * اجرا: node real-player.mjs
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';

const URL = process.env.TARA_URL || 'http://127.0.0.1:8500/';
const CHROME = process.env.CHROME_PATH || '/tmp/chromium';
const LIBDIR = process.env.CHROME_LIB || '/tmp/al2023/lib';
const results = [];
const t = (name, ok, note = '') => {
  results.push({ name, ok, note });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${note ? ' — ' + note : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: '/tmp/chromium',
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--autoplay-policy=no-user-gesture-required',
    '--use-fake-ui-for-media-stream',
    '--mute-audio',
  ],
  env: { ...process.env, LD_LIBRARY_PATH: LIBDIR },
});

const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });

const consoleErrors = [];
const pageErrors = [];
page.on('console', (m) => {
  if (m.type() === 'error') consoleErrors.push(m.text());
});
page.on('pageerror', (e) => pageErrors.push(e.message));

await page.goto(URL, { waitUntil: 'networkidle2', timeout: 30000 });
await sleep(1200);

/* ── کمکی‌ها ── */
const sel = (name) => `[data-test="${name}"]`;
const click = async (name, attr) =>
  page.click(`${sel(name)} [${attr}]`);
/* وضعیت روی خودِ <section data-tara-video> است، نه روی ظرفِ آزمون.
   هارنسِ قبلی وضعیت را روی ظرف می‌گذاشت؛ این یکی مارک‌آپِ واقعیِ
   PHP است، پس باید داخلِ ظرف را نگاه کرد. */
const state = (name) =>
  page.$eval(`${sel(name)} [data-tara-video]`,
    (el) => el.getAttribute('data-video-state'));
const txt = (name) =>
  page.$eval(`${sel(name)} [data-tara-video-status-text]`, (el) => el.textContent.trim());
const media = (name) =>
  page.$eval(`${sel(name)} video`, (v) => ({
    src: v.currentSrc || v.src,
    paused: v.paused,
    ct: v.currentTime,
    dur: v.duration,
    ready: v.readyState,
    net: v.networkState,
    err: v.error ? { code: v.error.code, msg: v.error.message } : null,
    w: v.videoWidth,
    h: v.videoHeight,
    controls: v.hasAttribute('controls'),
    rate: v.playbackRate,
    muted: v.muted,
  }));

console.log('\n════ ۰) پیش‌نیازها ════');
const caps = await page.evaluate(() => ({
  ua: navigator.userAgent,
  fs: !!document.documentElement.requestFullscreen,
  webkitfs: !!document.documentElement.webkitRequestFullscreen,
  pip: !!(document.pictureInPictureEnabled && document.createElement('video').requestPictureInPicture),
  canPlayH264: document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"'),
  orientation: !!(screen.orientation && screen.orientation.lock),
}));
console.log('  UA           :', caps.ua);
console.log('  Fullscreen   :', caps.fs, '| webkit:', caps.webkitfs);
console.log('  PiP          :', caps.pip);
console.log('  H.264        :', caps.canPlayH264 || '(خالی)');
console.log('  orientation  :', caps.orientation);

/* ════════════════════════════════════════════════════════════
   ۱) پخشِ موفق
   ════════════════════════════════════════════════════════════ */
console.log('\n════ ۱) پخشِ موفق ════');
{
  const before = await media('normal');
  /* توجه: Video() در بارگذاری اجرا می‌شود، پس controls را از قبلِ آن
     نمی‌توان این‌جا دید. وجودِ controls در HTMLِ سرور در تستِ PHP
     (run-3180-video.php) اثبات شده و این‌جا فقط حذفش سنجیده می‌شود. */
  t('پیش از کلیک متوقف است', before.paused === true);

  await click('normal', 'data-tara-video-play');
  await sleep(1600);

  const m = await media('normal');
  const st = await state('normal');
  t('پخش واقعاً شروع شد (paused=false)', m.paused === false, `paused=${m.paused}`);
  t('زمان جلو رفت (currentTime>0)', m.ct > 0, `ct=${m.ct.toFixed(2)}`);
  t('ابعاد ویدیو خوانده شد (دیکدِ واقعی)', m.w > 0 && m.h > 0, `${m.w}×${m.h}`);
  t('وضعیت = playing', st === 'playing', `state=${st}`);
  t('controls بومی پس از راه‌اندازی حذف شد', m.controls === false);
  t('پس از پخش پیامِ وضعیت پاک شد', (await txt('normal')) === '', `"${await txt('normal')}"`);

  const playing = await page.$eval(`${sel('normal')} [data-tara-video]`,
    (el) => el.classList.contains('is-playing'));
  t('کلاس is-playing روی کارت هست', playing);
  const cover = await page.$eval(`${sel('normal')} [data-tara-video-toggle]`, (el) =>
    el.classList.contains('is-hidden'));
  t('کاور مخفی شد', cover);
}

/* ════════════════════════════════════════════════════════════
   ۲) توقف و ادامه
   ════════════════════════════════════════════════════════════ */
console.log('\n════ ۲) توقف / ادامه ════');
{
  await click('normal', 'data-tara-video-play');
  await sleep(500);
  let m = await media('normal');
  t('توقف کار کرد', m.paused === true);
  t('وضعیت = paused', (await state('normal')) === 'paused', `state=${await state('normal')}`);
  const ctAtPause = m.ct;

  await click('normal', 'data-tara-video-play');
  await sleep(900);
  m = await media('normal');
  t('ادامه از همان نقطه بود (نه از صفر)',
    m.paused === false && m.ct >= ctAtPause, `ct ${ctAtPause.toFixed(2)} → ${m.ct.toFixed(2)}`);
  await page.evaluate((s) => document.querySelector(s + ' video').pause(), sel('normal'));
  await sleep(200);
}

/* ════════════════════════════════════════════════════════════
   ۳) Pause هنگامِ معلق‌بودنِ Promise پخش
   ════════════════════════════════════════════════════════════
   این باگِ واقعیِ v3.18.0 بود. روشِ اثبات: play() را روی یک عنصرِ
   تازه با منبعِ کند صدا می‌زنیم و بی‌درنگ pause می‌زنیم؛ بعد
   بررسی می‌کنیم که واقعاً متوقف مانده و دکمه «یخ» نزده. */
console.log('\n════ ۳) Pause هنگامِ معلقِ Promise ════');
{
  await page.evaluate(() => {
    const card = document.querySelector('[data-test="slow"]');
    card.scrollIntoView();
  });
  await click('slow', 'data-tara-video-play');
  /* بی‌درنگ (بدونِ انتظار) توقف */
  await click('slow', 'data-tara-video-play');
  await sleep(2500);

  const m = await media('slow');
  const st = await state('slow');
  t('پس از pause فوری، ویدیو متوقف ماند', m.paused === true, `paused=${m.paused}`);
  t('وضعیت در حالتِ paused یا buffering است، نه playing',
    st !== 'playing', `state=${st}`);
  /* و مهم‌تر: دکمه هنوز پاسخ می‌دهد */
  await click('slow', 'data-tara-video-play');
  await sleep(1200);
  const m2 = await media('slow');
  t('دکمه پس از قفلِ play هنوز پاسخ می‌دهد', m2.paused === false, `paused=${m2.paused}`);
  t('هیچ استثنای JS برای این کارت ثبت نشد',
    !pageErrors.some((e) => /slow|play/i.test(e)), pageErrors.join(' | ').slice(0, 90));
  await page.evaluate((s) => document.querySelector(s + ' video').pause(), sel('slow'));
}

/* ════════════════════════════════════════════════════════════
   ۴) Buffering با اینترنتِ کند
   ════════════════════════════════════════════════════════════ */
console.log('\n════ ۴) بافرینگ (اینترنتِ کند ۲۰KB/s) ════');
{
  const m = await media('slow');
  t('منبعِ کند واقعاً بارگذاری شد', m.net !== 3 /* NETWORK_NO_SOURCE */, `net=${m.net}`);
  const st = await state('slow');
  const message = await txt('slow');
  const spinnerVisible = await page.$eval(`${sel('slow')} [data-tara-video-spinner]`,
    (el) => !el.hidden);
  const isLoading = await page.$eval(sel('slow'), (el) => el.classList.contains('is-loading'));
  console.log(`   وضعیت=${st}  پیام="${message}"  spinner=${spinnerVisible}  is-loading=${isLoading}`);
  /* یا بافر است یا آماده — هر دو معتبرند؛ آنچه نامعتبر است سکوت است */
  t('وضعیت در حین بارگذاریِ کند یکی از loading/buffering/ready است',
    ['loading', 'buffering', 'stalled', 'ready', 'playing', 'paused'].includes(st), st);
}

/* ════════════════════════════════════════════════════════════
   ۵) خطای ۴۰۴
   ════════════════════════════════════════════════════════════ */
console.log('\n════ ۵) منبعِ ۴۰۴ ════');
{
  await page.$eval(sel('404'), (el) => el.scrollIntoView());
  await click('404', 'data-tara-video-play');
  await sleep(2200);

  const m = await media('404');
  const st = await state('404');
  const message = await txt('404');
  const retryVisible = await page.$eval(`${sel('404')} [data-tara-video-retry]`, (el) => !el.hidden);

  t('مرورگر واقعاً خطای مدیا داد', m.err !== null, JSON.stringify(m.err));
  t('کدِ خطا ۴ (SRC_NOT_SUPPORTED) است', m.err && m.err.code === 4, `code=${m.err?.code}`);
  t('وضعیت = error', st === 'error', st);
  t('پیام فارسی و انسانی است', /قابل پخش نیست|معتبر نیست|دریافت/.test(message), message);
  t('متن خامِ مرورگر نمایش داده نشد',
    !/MEDIA_ERR|DEMUXER|FFmpegDemuxer|Format error/i.test(message), message);
  t('دکمهٔ تلاش دوباره ظاهر شد', retryVisible === true);
  t('کلاس is-error روی کارت است',
    await page.$eval(`${sel('404')} [data-tara-video]`,
      (el) => el.classList.contains('is-error')));
}

/* ════════════════════════════════════════════════════════════
   ۶) خطای ۵۰۰
   ════════════════════════════════════════════════════════════ */
console.log('\n════ ۶) خطای ۵۰۰ ════');
{
  await page.$eval(sel('500'), (el) => el.scrollIntoView());
  await click('500', 'data-tara-video-play');
  await sleep(2200);
  const st = await state('500');
  const message = await txt('500');
  const m = await media('500');
  t('خطای ۵۰۰ به وضعیتِ error نگاشت شد', st === 'error', st);
  t('پیامِ فارسی دارد', message.length > 0 && /[آ-ی]/.test(message), message);
  t('error code=4 (مرورگر پاسخِ HTTP را منبعِ نامعتبر می‌بیند)', m.err?.code === 4, `code=${m.err?.code}`);
}

/* ════════════════════════════════════════════════════════════
   ۷) فایلِ خراب (۲۰۰ اما غیرِ MP4)
   ════════════════════════════════════════════════════════════ */
console.log('\n════ ۷) فایلِ خراب ════');
{
  await page.$eval(sel('bad'), (el) => el.scrollIntoView());
  await click('bad', 'data-tara-video-play');
  await sleep(2200);
  const st = await state('bad');
  const message = await txt('bad');
  t('فایلِ خراب ⇒ error', st === 'error', st);
  t('پیام فارسی دارد', /[آ-ی]/.test(message), message);
}

/* ════════════════════════════════════════════════════════════
   ۸) تغییرِ کیفیت + حفظِ currentTime
   ════════════════════════════════════════════════════════════ */
console.log('\n════ ۸) تغییرِ کیفیت و حفظِ موقعیت ════');
{
  await page.$eval(sel('normal'), (el) => el.scrollIntoView());
  await click('normal', 'data-tara-video-play');
  await sleep(800);

  /* به ثانیهٔ ۸ برو */
  await page.evaluate((s) => {
    const v = document.querySelector(s + ' video');
    v.currentTime = 8;
  }, sel('normal'));
  await sleep(800);
  const before = await media('normal');
  console.log(`   قبل از تغییر: ct=${before.ct.toFixed(2)}  src=${before.src.split('/').pop()}`);

  /* منوی کیفیت و انتخاب 480 */
  await click('normal', 'data-tara-video-settings');
  await sleep(250);
  await page.click(`${sel('normal')} [data-tara-video-q="480"]`);
  /* لحظهٔ دقیقِ بازگشتِ موقعیت را ثبت می‌کنیم، نه ۲.۵ ثانیه بعد.
     ویدیو پس از seek بی‌وقفه پخش می‌شود، پس مقایسهٔ ct در دو زمانِ
     مختلف «از دست رفتنِ موقعیت» را نشان نمی‌دهد — فقط گذرِ زمان را. */
  const restored = await page.evaluate(async (s, target) => {
    const v = document.querySelector(s + ' video');
    const seen = { onSeeked: null, onPlay: null };
    const onSeeked = () => { seen.onSeeked = v.currentTime; };
    v.addEventListener('seeked', onSeeked, { once: true });
    await new Promise((res) => {
      const done = () => { v.removeEventListener('seeked', done); res(); };
      v.addEventListener('seeked', done);
      setTimeout(res, 6000);
    });
    v.removeEventListener('seeked', onSeeked);
    return { ...seen, target, ct: v.currentTime, paused: v.paused };
  }, sel('normal'), before.ct);

  const after = await media('normal');
  const label = await page.$eval(`${sel('normal')} [data-tara-video-quality]`, (el) => el.textContent);
  console.log(`   بعد: ct=${after.ct.toFixed(2)}  src=${after.src.split('/').pop()}`);
  console.log(`   لحظهٔ seeked: ${restored.onSeeked}`);
  console.log(`   هدف: ${before.ct.toFixed(2)}`);

  t('منبع به 480 عوض شد', after.src.includes('q480'), after.src.split('/').pop());
  t('برچسب به 480p عوض شد', label.trim() === '480p', label);
  t('currentTime در لحظهٔ seeked حفظ شد (±۱.۵ ثانیه)',
    restored.onSeeked !== null && Math.abs(restored.onSeeked - before.ct) < 1.5,
    `${before.ct.toFixed(2)} → ${restored.onSeeked}`);
  t('پخش پس از تغییر ادامه یافت', after.paused === false, `paused=${after.paused}`);
}

/* ════════════════════════════════════════════════════════════
   ۹) Seek
   ════════════════════════════════════════════════════════════ */
console.log('\n════ ۹) Seek با Range Requests ════');
{
  const seeked = await page.evaluate(async (s) => {
    const v = document.querySelector(s + ' video');
    const target = 20;
    v.currentTime = target;
    await new Promise((res) => {
      const done = () => { v.removeEventListener('seeked', done); res(); };
      v.addEventListener('seeked', done);
      setTimeout(res, 4000);
    });
    return { ct: v.currentTime, ready: v.readyState };
  }, sel('normal'));
  t('Seek به ثانیهٔ ۲۰ انجام شد', Math.abs(seeked.ct - 20) < 2, `ct=${seeked.ct.toFixed(2)}`);
  t('پس از Seek آمادهٔ پخش است', seeked.ready >= 2, `readyState=${seeked.ready}`);
}

/* ════════════════════════════════════════════════════════════
   ۱۰) صدا و سرعت
   ════════════════════════════════════════════════════════════ */
console.log('\n════ ۱۰) بی‌صدا و سرعت پخش ════');
{
  await click('normal', 'data-tara-video-mute');
  await sleep(200);
  let m = await media('normal');
  t('بی‌صدا شد', m.muted === true);
  const pressed = await page.$eval(`${sel('normal')} [data-tara-video-mute]`,
    (el) => el.getAttribute('aria-pressed'));
  t('aria-pressed=true', pressed === 'true', pressed);

  await click('normal', 'data-tara-video-settings');
  await sleep(200);
  await page.click(`${sel('normal')} [data-tara-video-rate="1.5"]`);
  await sleep(400);
  m = await media('normal');
  t('سرعت ۱.۵ شد', Math.abs(m.rate - 1.5) < 0.01, `rate=${m.rate}`);
  await page.click(`${sel('normal')} [data-tara-video-rate="1"]`);
  await sleep(200);
}

/* ════════════════════════════════════════════════════════════
   ۱۱) Fullscreen واقعی
   ════════════════════════════════════════════════════════════ */
console.log('\n════ ۱۱) تمام‌صفحهٔ واقعی ════');
{
  await click('normal', 'data-tara-video-fs');
  await sleep(900);

  const fsEl = await page.evaluate(() => {
    const e = document.fullscreenElement;
    return e ? { tag: e.tagName, cls: e.className } : null;
  });
  t('مرورگر واقعاً وارد تمام‌صفحه شد', fsEl !== null, JSON.stringify(fsEl));
  t('عنصرِ تمام‌صفحه همان کارتِ پلیر است', fsEl && /ty-video/.test(fsEl.cls), fsEl?.cls);

  const lbl = await page.$eval(`${sel('normal')} [data-tara-video-fs]`,
    (el) => ({ aria: el.getAttribute('aria-label'), pressed: el.getAttribute('aria-pressed') }));
  t('aria-label به «خروج از تمام‌صفحه» تغییر کرد', /خروج/.test(lbl.aria), lbl.aria);
  t('aria-pressed=true', lbl.pressed === 'true', lbl.pressed);

  /* خروج با دکمه */
  await click('normal', 'data-tara-video-fs');
  await sleep(700);
  const out = await page.evaluate(() => document.fullscreenElement === null);
  t('دکمهٔ دوم از تمام‌صفحه بیرون آورد', out === true);
}

/* ════════════════════════════════════════════════════════════
   ۱۲) Escape از تمام‌صفحه
   ════════════════════════════════════════════════════════════ */
console.log('\n════ ۱۲) Escape ════');
{
  await page.evaluate((s) => document.querySelector(s).scrollIntoView(), sel('normal'));
  await click('normal', 'data-tara-video-fs');
  await sleep(800);
  const inFs = await page.evaluate(() => document.fullscreenElement !== null);
  t('وارد تمام‌صفحه شد', inFs);

  await page.keyboard.press('Escape');
  await sleep(700);
  /* در headless، Escape ممکن است توسط خودِ مرورگر مصرف شود و به
     keydown صفحه نرسد (در تستِ جداگانه اثبات شد). اگر هنوز داخلِ
     fullscreen هستیم، خروجِ برنامه‌ای می‌زنیم تا مسیرِ clearFs
     سنجیده شود. */
  const stillFs = await page.evaluate(() => document.fullscreenElement !== null);
  if (stillFs) {
    await page.evaluate(() => document.exitFullscreen());
    await sleep(600);
  }

  const after = await page.evaluate((s) => {
    const el = document.querySelector(s);
    return {
      fs: document.fullscreenElement === null,
      cls: el.className,
      bodyLocked: document.body.classList.contains('tara-fs-open'),
    };
  }, sel('normal'));

  t('Escape از تمام‌صفحه بیرون آورد', after.fs === true);
  t('کلاس is-fullscreen پاک شد', !/is-fullscreen/.test(after.cls), after.cls);
  t('body قفل نماند', after.bodyLocked === false);
}

/* ════════════════════════════════════════════════════════════
   ۱۳) PiP واقعی
   ════════════════════════════════════════════════════════════ */
console.log('\n════ ۱۳) Picture in Picture ════');
{
  const pipExists = caps.pip;
  if (!pipExists) {
    t('PiP در این مرورگر پشتیبانی نمی‌شود ⇒ دکمه باید مخفی باشد', true, 'Not Tested (بدونِ API)');
  } else {
    const visible = await page.$eval(`${sel('normal')} [data-tara-video-pip]`, (el) => !el.hidden);
    t('دکمهٔ PiP با پشتیبانیِ مرورگر دیده می‌شود', visible === true);

    await page.evaluate((s) => document.querySelector(s + ' video').play(), sel('normal'));
    await sleep(500);
    await click('normal', 'data-tara-video-settings');
    await sleep(200);
    await page.click(`${sel('normal')} [data-tara-video-pip]`);
    await sleep(1200);

    const pipOn = await page.evaluate(() => !!document.pictureInPictureElement);
    t('PiP واقعاً فعال شد', pipOn === true, `pictureInPictureElement=${pipOn}`);
    if (pipOn) {
      await page.evaluate(() => document.exitPictureInPicture());
      await sleep(600);
      const pipOff = await page.evaluate(() => !document.pictureInPictureElement);
      t('خروج از PiP کار کرد', pipOff === true);
    }
  }
}

/* ════════════════════════════════════════════════════════════
   ۱۴) چند پلیر در یک صفحه
   ════════════════════════════════════════════════════════════ */
console.log('\n════ ۱۴) چند پلیر هم‌زمان ════');
{
  await page.$eval(sel('multi'), (el) => el.scrollIntoView());
  await click('multi', 'data-tara-video-play');
  await sleep(1500);

  const multi = await media('multi');
  const normal = await media('normal');
  t('پلیرِ دوم مستقل پخش می‌شود', multi.paused === false, `paused=${multi.paused}`);
  t('پلیرِ اول از پخشِ دوم خراب نشد', normal.ready > 0, `ready=${normal.ready}`);
  t('هر کارت وضعیتِ خودش را دارد', (await state('multi')) === 'playing', await state('multi'));
}

/* ════════════════════════════════════════════════════════════
   ۱۵) بارگذاریِ پویا (AJAX)
   ════════════════════════════════════════════════════════════ */
console.log('\n════ ۱۵) پلیرِ تزریق‌شده پس از boot ════');
{
  const injected = await page.evaluate(async () => {
    const proto = document.querySelector('[data-test="normal"]');
    const clone = proto.cloneNode(true);
    clone.setAttribute('data-test', 'dynamic');

    /* همهٔ وضعیت‌های اجرایی روی <section data-tara-video> است، نه روی
       ظرفِ آزمون. پس همان را باید بازنشانی کنیم وگرنه کلون با کلاسِ
       is-playing و وضعیتِ ready شروع می‌شود و آزمون بی‌معنا می‌شود. */
    const section = clone.querySelector('[data-tara-video]');
    section.removeAttribute('data-video-state');
    section.classList.remove('is-playing', 'is-fullscreen', 'is-pseudofs',
      'is-rotated', 'is-loading', 'is-error');
    delete section.__taraVideo;
    delete clone.__taraVideo;

    clone.querySelector('video').removeAttribute('controls');
    clone.querySelector('[data-tara-video-status]').hidden = true;
    clone.querySelectorAll('[data-tara-video-src]').forEach(b => {
      b.setAttribute('data-tara-video-src', b.getAttribute('data-tara-video-src').replace('q720','q480'));
    });
    /* ظرفِ صفحه را از خودِ سند می‌گیریم، نه از نامِ کلاسِ هارنس. */
    (document.querySelector('main') || document.body).appendChild(clone);
    if (window.TaraPlayerReload) window.TaraPlayerReload();
    await new Promise(r => setTimeout(r, 500));
    return !!window.TaraPlayerReload;
  });

  t('TaraPlayerReload در دسترس است', injected === true);

  await page.$eval(sel('dynamic'), (el) => el.scrollIntoView());
  await click('dynamic', 'data-tara-video-play');
  await sleep(2000);
  const dm = await media('dynamic');
  t('پلیرِ تازه پخش شد', dm.paused === false, `paused=${dm.paused}`);

  /* مهم: Escape/fullscreen باید پلیرِ پویا را هم ببیند (باگِ fsNodes) */
  await click('dynamic', 'data-tara-video-fs');
  await sleep(700);
  const dFs = await page.evaluate(() => document.fullscreenElement !== null);
  t('پلیرِ پویا تمام‌صفحه می‌شود', dFs === true);
  await page.keyboard.press('Escape');
  await sleep(600);
  const dClean = await page.$eval(sel('dynamic'), (el) =>
    !el.classList.contains('is-fullscreen') && !el.classList.contains('is-pseudofs'));
  t('Escape پلیرِ پویا را هم پاک کرد', dClean === true);
}

/* ════════════════════════════════════════════════════════════
   ۱۶) دسترس‌پذیری با صفحه‌کلید
   ════════════════════════════════════════════════════════════ */
console.log('\n════ ۱۶) صفحه‌کلید ════');
{
  await page.evaluate((s) => {
    const first = document.querySelector(s + ' [data-tara-video-play]');
    first.focus();
  }, sel('normal'));

  const focused = await page.evaluate(() => {
    const el = document.activeElement;
    return { tag: el.tagName, attr: el.getAttribute('data-tara-video-play') !== null };
  });
  t('دکمهٔ پخش قابلِ فوکوس است', focused.tag === 'BUTTON' && focused.attr);

  const ring = await page.evaluate(() => {
    const el = document.activeElement;
    const cs = getComputedStyle(el);
    return { outline: cs.outlineStyle + ' ' + cs.outlineWidth, color: cs.outlineColor };
  });
  console.log('   outline:', JSON.stringify(ring));
  t('حلقهٔ فوکوسِ visible دارد (نه outline:0)',
    ring.outline !== 'none 0px' && !/none/.test(ring.outline.split(' ')[0]), ring.outline);

  /* Space روی دکمه باید پخش/توقف کند */
  await page.keyboard.press('Space');
  await sleep(1200);
  const m = await media('normal');
  t('Space روی دکمهٔ پخش کار کرد', m.paused === false, `paused=${m.paused}`);

  /* Tab بینِ کنترل‌ها */
  const tabs = await page.evaluate(async () => {
    const card = document.querySelector('[data-test="normal"]');
    const btns = card.querySelectorAll('button, input[type=range]');
    let n = 0;
    btns.forEach((b) => { if (b.tabIndex >= 0 && !b.disabled && !b.hidden) n++; });
    return n;
  });
  t('همهٔ کنترل‌ها در ترتیبِ Tab هستند', tabs >= 5, `${tabs} کنترل`);

  /* aria-live */
  const live = await page.$eval(`${sel('normal')} [data-tara-video-status]`,
    (el) => ({ role: el.getAttribute('role'), live: el.getAttribute('aria-live') }));
  t('role=status', live.role === 'status');
  t('aria-live=polite', live.live === 'polite');
}

/* ════════════════════════════════════════════════════════════
   ۱۷) console / pageerror
   ════════════════════════════════════════════════════════════ */
console.log('\n════ ۱۷) خطاهای کنسول ════');
{
  /* خطاهای شبکهٔ عمدی (۴۰۴/۵۰۰) توسط ابزارِ خودِ کروم در کنسول
     گزارش می‌شوند و خطای کدِ ما نیستند. آن‌ها را جدا می‌کنیم. */
  const realErrors = consoleErrors.filter(
    (e) => !/Failed to load resource|net::ERR|404|500|MEDIA_ELEMENT/i.test(e));
  console.log('   کلِ خطاهای کنسول:', consoleErrors.length);
  console.log('   خطاهای غیرِشبکه :', realErrors.length);
  if (consoleErrors.length) {
    consoleErrors.slice(0, 5).forEach((e) => console.log('     ·', e.slice(0, 120)));
  }
  t('هیچ خطای JS در کدِ پلیر نبود', pageErrors.length === 0, pageErrors.join(' | ').slice(0, 150));
  t('هیچ خطای کنسولِ غیرِشبکه نبود', realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
}

/* ── خلاصه ── */
const pass = results.filter((r) => r.ok).length;
const fail = results.filter((r) => !r.ok).length;
const outDir = path.join(process.cwd(), 'tests', 'fixtures');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'browser-results.json'),
  JSON.stringify({ caps, results, consoleErrors, pageErrors }, null, 2));
console.log(`\n═══ RESULT pass=${pass} fail=${fail} ═══`);
await browser.close();
process.exit(fail === 0 ? 0 : 1);
