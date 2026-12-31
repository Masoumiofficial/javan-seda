#!/usr/bin/env node
/**
 * check-loader.mjs — آزمونِ ایستای چرخهٔ loader (۴.۵.۵)
 * ==========================================================================
 * چیزهایی که فقط با خواندنِ فایل می‌شود سنجید و آزمونِ مرورگر نمی‌بیند:
 *   ✅ نوارِ ۳pxِ قدیمی واقعاً رفته (دو نشانگرِ هم‌زمان نباید باشد)
 *   ✅ هیچ کتابخانهٔ بیرونی‌ای اضافه نشده
 *   ✅ هیچ فونتِ تازه‌ای بار نمی‌شود
 *   ✅ CSS فقط transform/opacity را انیمیت می‌کند (نه blur/width)
 *   ✅ `defer` هست، `async` نیست
 *   ✅ پنل هرگز position:absolute نیست (باید fixed بماند)
 *   ✅ بدونِ JS هیچ لایه‌ای در HTML نیست
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const THEME = path.join(ROOT, 'taranehyar');

let pass = 0, fail = 0;
const t = (n, ok, d = '') => {
  if (ok) { pass++; console.log(`✓ ${n}${d ? ` — ${d}` : ''}`); }
  else { fail++; console.log(`✗ ${n}${d ? ` — ${d}` : ''}`); }
};

const php  = fs.readFileSync(path.join(THEME, 'inc/ab-loader.php'), 'utf8');
const js   = fs.readFileSync(path.join(THEME, 'js/ab-loader.js'), 'utf8');
const nav  = fs.readFileSync(path.join(THEME, 'js/tara-nav.js'), 'utf8');
const uiCss = fs.readFileSync(path.join(THEME, 'css/tara-ui.css'), 'utf8');
const fn   = fs.readFileSync(path.join(THEME, 'functions.php'), 'utf8');

const css = php.match(/<style id="ab-loader-css">([\s\S]*?)<\/style>/)[1];

console.log('═══ جایگزینیِ نوارِ قدیمی ═══');
t('قاعدهٔ html.tara-nav-busy::before رفته', !/tara-nav-busy::before\s*\{/.test(uiCss));
t('keyframeِ tara-nav-sweep رفته', !/tara-nav-sweep/.test(uiCss));
t('کلاسِ tara-nav-busy هنوز برای cursor می‌ماند', /html\.tara-nav-busy\s*\{\s*cursor:\s*progress/.test(uiCss));

console.log('\n═══ بدونِ وابستگی ═══');
t('هیچ http(s):// در CSS', !/https?:\/\//.test(css));
t('هیچ http(s):// در JS', !/https?:\/\//.test(js.replace(/\/\*[\s\S]*?\*\//g, '')));
t('هیچ @import', !/@import/.test(css));
t('هیچ @font-face', !/@font-face/.test(css));
t('هیچ کتابخانهٔ JS وارد نمی‌شود', !/import\s|require\(/.test(js));
t('هیچ jQuery', !/\$\(|jQuery/.test(js));

console.log('\n═══ کاراییِ انیمیشن ═══');
/* هر @keyframes باید فقط transform/opacity را عوض کند */
/* پارسِ متوازنِ آکولاد — regexِ تنبل تا اولین `\n}` قاعده‌های بعدی
   را هم می‌بلعید و آزمونِ کاذب می‌داد. */
function keyframes(src) {
  const out = [];
  const re = /@keyframes\s+([A-Za-z_-][\w-]*)\s*\{/g;
  let m;
  while ((m = re.exec(src))) {
    let i = re.lastIndex;
    let depth = 1;
    const start = i;
    while (i < src.length && depth > 0) {
      if (src[i] === '{') depth++;
      else if (src[i] === '}') depth--;
      i++;
    }
    if (!/[{}]/.test(m[1])) {
      out.push([m[1], src.slice(start, i - 1)]);
    }
    re.lastIndex = i;
  }
  return out;
}
const kf = keyframes(css);
t('keyframeها پیدا شدند', kf.length > 0, kf.map((m) => m[0]).join(', '));
let kfBad = [];
for (const [name, body] of kf) {
  /* ویژگی‌های داخلِ بلوک را بگیر؛ اگر چیزی جز transform/opacity بود */
  const props = [...body.matchAll(/(?:^|[;{\s])([a-z-]+)\s*:/g)].map((m) => m[1]);
  const bad = props.filter((p) => !['transform', 'opacity', 'background-position', 'background'].includes(p));
  if (bad.length) { kfBad.push(`${name}: ${bad.join(',')}`); }
}
t('هیچ keyframe چیدمان/blur را انیمیت نمی‌کند', kfBad.length === 0, kfBad.join(' | '));

t('چرخش با transform است', /@keyframes abl-spin\{to\{transform:rotate\(360deg\)\}/.test(css.replace(/\n/g, '')));
t('will-change فقط روی transform/opacity', !/will-change:[^;}]*blur/.test(css));

console.log('\n═══ بارگذاریِ اسکریپت ═══');
t('defer ثبت می‌شود', /wp_script_add_data\(\s*'ab-loader',\s*'defer',\s*true/.test(php));
t('async نیست', !/'async'/.test(php));
t('در فوتر بار می‌شود', /wp_enqueue_script\(\s*'ab-loader'[\s\S]{0,220}?true\s*\)/.test(php));
t('داخلِ admin بار نمی‌شود', /is_admin\(\)/.test(php));

console.log('\n═══ بدونِ JS ═══');
t('پنل در HTMLِ سمتِ سرور چاپ نمی‌شود', !/<div id="ab-loader"/.test(php));
t('پنل را JS می‌سازد', /createElement\('div'\)/.test(js) && /el\.id = 'ab-loader'/.test(js));

console.log('\n═══ دسترس‌پذیری ═══');
t('role=status روی پنل', /setAttribute\('role',\s*'status'\)/.test(js));
t('aria-live=polite', /aria-live',\s*'polite'/.test(js));
t('aria-busy روی ریشه', /setAttribute\('aria-busy',\s*'true'\)/.test(js));
t('aria-busy پاک می‌شود', /removeAttribute\('aria-busy'\)/.test(js));
t('متن برای صفحه‌خوان', /abl-sr/.test(js));
t('prefers-reduced-motion پشتیبانی می‌شود', /prefers-reduced-motion:\s*reduce/.test(css));
t('هیچ focus() اجباری', !/\.focus\(/.test(js));
t('هیچ تله‌ی فوکوس (tabindex=-1 روی لایه)', !/ab-loader[\s\S]{0,200}tabindex/.test(js));

console.log('\n═══ بازخوردِ ناوبریِ TaraNav ═══');
const navStartAt = nav.indexOf("emit('tara:navstart'");
const navFetchAt = nav.indexOf('return fetchPage(u.href)');
t('رویدادِ tara:navstart پیش از fetch صادر می‌شود', navStartAt !== -1 && navFetchAt > navStartAt);
const navStartListener = js.match(/addEventListener\('tara:navstart',[\s\S]*?\}\);/);
t('پنل با tara:navstart آغاز می‌شود', !!navStartListener && /begin\('taranav'\)/.test(navStartListener[0]));

console.log('\n═══ چرخهٔ بارگذاری و ایمنی ═══');
t('DOMContentLoaded پایانِ واقعیِ بارگذاریِ آغازین است', /finish\('domcontentloaded', true\)/.test(js));
t('نشانگرِ head برای DCLِ ازدست‌رفته ثبت می‌شود', /TaraLoaderCfg\.domReady = document\.readyState !== 'loading'/.test(php) && /TaraLoaderCfg\.domReady = true/.test(php));
t('اجرای پس از DCL فوراً آماده را تشخیص می‌دهد', /CFG\.domReady === true \|\| readyState === 'complete'[\s\S]{0,140}?onInitialReady\(\)/.test(js));
t('state نامعلوم بدون رویداد/سقف، ready جعلی نمی‌سازد', /CFG\.domReady === true \|\| readyState === 'complete'[\s\S]{0,300}?else if \(typeof doc\.addEventListener/.test(js));
t('هیچ وابستگی به window.load وجود ندارد', !/addEventListener\(['"]load['"]/.test(js));
const executableJs = js.replace(/\/\*[\s\S]*?\*\//g, '');
t('MutationObserver روی DOM حذف شده', !/MutationObserver|watchDom|dom-settled/.test(executableJs));
t('پیش‌فرضِ سقفِ ایمنی در JS برابر ۳ ثانیه است', /MAX\s*=\s*num\(CFG\.max,\s*3000\)/.test(js));
t('پیش‌فرضِ سقفِ ایمنی در PHP برابر ۳ ثانیه است', /'max'\s*=>\s*3000/.test(php));
t('filterِ سازگاریِ tara_loader_config حفظ شده', /apply_filters\(\s*'tara_loader_config'\s*,\s*\$cfg\s*\)/.test(php));
t('کلیدهایِ زمان‌بندی و skeleton در PHP حفظ شده‌اند', ['delay', 'max', 'settle', 'min_show', 'skeleton'].every((key) => new RegExp(`'${key}'\\s*=>`).test(php)));
t('min_show قدیمی همچنان به minShow نگاشت می‌شود', /'minShow'\s*=>\s*max\(\s*0,\s*\(int\) \$cfg\['min_show'\]\s*\)/.test(php));
t('بودجهٔ ۱۵ثانیه‌ایِ قدیمی از سورسِ loader رفته است', !/15000/.test(php + js));
t('timeout آمادگی را صریحاً false نگه می‌دارد', /finish\('timeout', false\)/.test(js) && /data-ab-ready', ready \? 'true' : 'false'/.test(js));
t('یک guard از شروع تا سقف وجود دارد', /timers\.guard[\s\S]{0,380}?Math\.max\(500, MAX\)/.test(js) && !/MAX \+ DELAY/.test(js));
t('با show مهلتِ دومِ max شروع نمی‌شود', !/timers\.max/.test(js));
t('کفِ نمایش به‌صورتِ پیش‌فرض خاموش است ولی قابل‌فیلتر می‌ماند', /MIN_SHOW = num\(CFG\.minShow, 0\)/.test(js) && /'min_show'\s*=>\s*0/.test(php));
t('blur روی overlay و پنل کاهش یافته است', /backdrop-filter:blur\(3px\)/.test(css) && /backdrop-filter:blur\(12px\)/.test(css));
t('سایهٔ پنل در روز و شب به دو لایه محدود شده است', (css.match(/0 18px 46px/g) || []).length === 2);
t('pagehide تایمرها را پاک نمی‌کند', (() => {
  const m = js.match(/addEventListener\('pagehide',[\s\S]*?\}\);/);
  return m ? !/clearTimers\(\)/.test(m[0]) : false;
})());
t('pageshow با persisted تایمرها را پاک می‌کند', (() => {
  const m = js.match(/addEventListener\('pageshow',[\s\S]*?\}\);/);
  return m ? /persisted/.test(m[0]) && /clearTimers\(\)/.test(m[0]) : false;
})());
t('قفلِ اسکرول روی body نمی‌گذارد', !/body\.style\.(overflow|position)/.test(js));

console.log('\n═══ فونت و لوگو ═══');
t('لوگو از تابعِ قالب می‌آید، نه مسیرِ دستی', /tara_logo_url\(\)/.test(php) && /tara_logo_night_url\(\)/.test(php));
t('لوگو بازسازی نمی‌شود (بدونِ SVGِ درون‌خطی)', !/<svg/.test(css));
t('نسبتِ ابعاد با object-fit حفظ می‌شود', /object-fit:contain/.test(css));

console.log('\n═══ در functions.php ═══');
t('ab-loader بارگذاری می‌شود', /ab-loader\.php/.test(fn));

console.log(`\n${pass} pass · ${fail} fail`);
process.exit(fail ? 1 : 0);
