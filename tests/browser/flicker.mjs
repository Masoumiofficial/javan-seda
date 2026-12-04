import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || '/tmp/chromium', headless: true,
  args: ['--no-sandbox','--disable-setuid-sandbox','--disable-dev-shm-usage','--mute-audio'],
  env: { ...process.env, LD_LIBRARY_PATH: process.env.CHROME_LIB || '/tmp/al2023/lib' }
});
const p = await b.newPage();

// صفحه‌ای بدونِ اسکریپتِ پلیر: controls بومی می‌ماند
const BASE = (process.env.TARA_URL || 'http://127.0.0.1:8500/').replace(/\/$/, '');
/* ویدیو باید واقعاً بارگذاری شود، وگرنه آزمون بی‌معناست:
   ارتفاعِ یک <video> بدونِ متادیتا هم ۲۸۱px است و «صفر پرش»
   نتیجهٔ ساختار، نه نتیجهٔ بارگذاری. */
await p.setContent(`
<style>
*{box-sizing:border-box}
body{margin:0;padding:0;background:#fff}
.stage{position:relative;aspect-ratio:16/9;background:#000;overflow:hidden;width:500px}
video{display:block;width:100%;height:100%;object-fit:contain;background:#000}
</style>
<div class="stage"><video id="v" controls preload="metadata" poster="${BASE}/poster.jpg" src="${BASE}/media/q720.mp4"></video></div>
`, { waitUntil: 'networkidle2' });
await new Promise(r=>setTimeout(r,1500));

const nativeInfo = await p.evaluate(() => {
  const v = document.getElementById('v');
  const r = v.getBoundingClientRect();
  return {
    /* اثباتِ بارگذاری: videoWidth>0 فقط وقتی متادیتا رسیده باشد */
    loaded: v.readyState >= 1,
    vw: v.videoWidth,
    vh: v.videoHeight,
    net: v.networkState,
    err: v.error ? v.error.code : null,
    controls: v.hasAttribute('controls'),
    videoW: +r.width.toFixed(1),
    videoH: +r.height.toFixed(1),
    // ارتفاعِ نوارِ کنترلِ بومیِ کروم حدوداً ۳۲-۴۸px درونِ خودِ عنصر است،
    // ولی چون overlay است ارتفاعِ عنصر را تغییر نمی‌دهد.
    aspect: +(r.width / r.height).toFixed(3),
    // shadow DOM قابلِ دسترسی نیست؛ پس رفتارِ layout را می‌سنجیم:
    docH: document.documentElement.scrollHeight,
    stageH: +document.querySelector('.stage').getBoundingClientRect().height.toFixed(1),
  };
});
console.log('NATIVE (controls):', JSON.stringify(nativeInfo, null, 1));

// حالا همان صفحه با controls برداشته‌شده (شبیه‌سازیِ پس از راه‌اندازی)
const customInfo = await p.evaluate(() => {
  const v = document.getElementById('v');
  v.removeAttribute('controls');
  const r = v.getBoundingClientRect();
  return {
    controls: v.hasAttribute('controls'),
    videoW: +r.width.toFixed(1),
    videoH: +r.height.toFixed(1),
    aspect: +(r.width / r.height).toFixed(3),
    docH: document.documentElement.scrollHeight,
    stageH: +document.querySelector('.stage').getBoundingClientRect().height.toFixed(1),
  };
});
console.log('CUSTOM (بدونِ controls):', JSON.stringify(customInfo, null, 1));

const sameLayout = nativeInfo.videoH === customInfo.videoH
  && nativeInfo.stageH === customInfo.stageH
  && nativeInfo.docH === customInfo.docH;

const failures = [];
if (!nativeInfo.loaded) failures.push('ویدیو بارگذاری نشد (readyState<1)');
if (nativeInfo.vw === 0) failures.push('ابعادِ ویدیو ۰ است — دیکد نشد');
if (nativeInfo.err !== null) failures.push('خطای مدیا: code=' + nativeInfo.err);
if (!sameLayout) {
  failures.push(`ارتفاع تغییر کرد: ${(customInfo.stageH - nativeInfo.stageH).toFixed(1)}px`);
}

console.log('');
if (failures.length) {
  console.log('FAIL');
  failures.forEach((f) => console.log('  · ' + f));
  await b.close();
  process.exit(1);
}
console.log(`PASS بارگذاری واقعی: ${nativeInfo.vw}×${nativeInfo.vh}`);
console.log(`PASS ارتفاع تغییر نکرد (delta ${(customInfo.stageH - nativeInfo.stageH).toFixed(1)}px)`);
console.log(`PASS چیدمان یکسان: DOC ${nativeInfo.docH}px`);
await b.close();
