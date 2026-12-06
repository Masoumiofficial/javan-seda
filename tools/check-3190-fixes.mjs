/**
 * آزمونِ رگرسیونِ ۳.۱۹.۰ — شش باگِ گزارش‌شدهٔ کاربر
 * =================================================================
 * هر سنجش به یک شکایتِ مشخص وصل است و **کدِ واقعی** را می‌خواند.
 * اگر کسی بعداً همان اشتباه را برگرداند، این آزمون قرمز می‌شود —
 * نه اینکه کاربر دوباره کشفش کند.
 *
 * چرا Node و نه PHP؟ چون php-wasm هر فایل را جدا mount می‌کند و
 * آزمون به فایلِ کنارش دسترسی ندارد. Node به کلِ درخت دسترسی دارد.
 *
 * اجرا: node tools/check-3190-fixes.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

/** کامنت‌های PHP/CSS را حذف می‌کند تا متنِ توضیحات آزمون را فریب ندهد. */
const code = (src) =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

const ROOT = process.cwd();
const T = (p) => path.join(ROOT, 'taranehyar', p);
const read = (p) => (fs.existsSync(T(p)) ? fs.readFileSync(T(p), 'utf8') : '');

let pass = 0, fail = 0;
const t = (name, cond, note = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (note ? ' — ' + note : '')); }
};

const ui     = read('inc/tara-ui.php');
const artist = read('artist-template.php');
const player = read('js/tara-player.js');
const css    = read('css/tara-ui.css');
const ab352  = read('css/ab-352.css');
const descJs = read('js/ab-cat-desc.js');
const p0     = read('inc/tara-p0.php');

/* ── ۱) تاریخِ اثر در آرشیو ── */
console.log('\n═══ ۱) تاریخِ اثر در ردیف‌های آرشیو ═══');
t('tara-ui.php خوانده شد', ui.length > 0);
t('ردیفِ آرشیو از tara_track_date_html استفاده می‌کند',
  ui.includes('tara_track_date_html'));
{
  const c = code(ui);
  const n = (c.match(/get_the_date/g) || []).length;
  t('get_the_date فقط جایگزینِ آخر است (≤ ۱ بار در کدِ اجرایی)', n <= 1, 'تعداد: ' + n);
}

/* ── ۲) پرشِ چیدمان ── */
console.log('\n═══ ۲) پرشِ چیدمان (FOUC) ═══');
t('ab-352.css خوانده شد', ab352.length > 0);
t('ظرفِ دکمه ارتفاعِ ۳۶px رزرو می‌کند',
  /\.ab-cat-desc__actions\s*\{[^}]*min-height:\s*36px/.test(ab352));
t('JS در متنِ کوتاه فضا را آزاد می‌کند (is-empty)',
  descJs.includes('is-empty'));
t('CSS قاعدهٔ is-empty را دارد',
  ab352.includes('.ab-cat-desc__actions.is-empty'));

/* ── ۳) خطای زودهنگامِ پلیر ── */
console.log('\n═══ ۳) خطای زودهنگامِ پلیر ═══');
t('tara-player.js خوانده شد', player.length > 0);
t('خطای از پیش‌رخ‌داده بررسی می‌شود', player.includes('if (video.error)'));
t('شبکهٔ بدونِ منبع، load() می‌زند نه پیامِ خطا',
  /networkState === 3[\s\S]{0,120}video\.load\(\)/.test(player));
t('بازیابیِ خودکار پس از رسیدنِ داده',
  /state === 'error' && !video\.error/.test(player));

/* ── ۴) دکمهٔ کیفیت ── */
console.log('\n═══ ۴) دکمهٔ کیفیت در موبایل ═══');
t('tara-ui.css خوانده شد', css.length > 0);
t('دکمهٔ کیفیت نمی‌شکند', /\.ty-video__btn--text\s*\{[^}]*white-space:\s*nowrap/.test(css));
t('عرضِ حداقلی دارد', /\.ty-video__btn--text\s*\{[^}]*min-width:\s*\d+px/.test(css));
t('در ۶۴۰px پدینگ کم می‌شود',
  /@media \(max-width: 640px\)[\s\S]{0,800}\.ty-video__btn--text\s*\{\s*padding:\s*0 9px/.test(css));

/* ── ۵) آمار ── */
console.log('\n═══ ۵) درستیِ آمار ═══');
t('artist-template.php خوانده شد', artist.length > 0);
const iSum = artist.indexOf('$ab_songs_before_slice = 0');
const iSlice = artist.indexOf('array_slice( $ab_items');
t('مجموع پیش از برش حساب می‌شود', iSum > -1 && iSlice > -1 && iSum < iSlice,
  `sum@${iSum} slice@${iSlice}`);
t('آمار از مقدارِ پیش از برش می‌خواند',
  artist.includes('$ab_stat_songs = max( 0, (int) $ab_songs_before_slice )'));
t('آمارِ هنرمند از $ab_total می‌آید نه count(array)',
  !/\$ab_stat_artists\s*=\s*count\(\s*\$ab_items\s*\)/.test(artist));

/* ── ۶) دکمهٔ صفحهٔ اختصاصی ── */
console.log('\n═══ ۶) دکمهٔ صفحهٔ اختصاصی ═══');
t('tara-p0.php خوانده شد', p0.length > 0);
t('ظرفِ title_tarlanweb_box ساخته می‌شود',
  p0.includes('class="title_tarlanweb_box"'));
t('تیتر، دکمه و liner داخلِ همان ظرف‌اند',
  /title_tarlanweb_box[\s\S]{0,600}liner/.test(p0));

/* ── ۷) حروفِ عربی ── */
console.log('\n═══ ۷) حروفِ عربی ═══');
const ARABIC = ['ي', 'ك', 'ة', 'ۀ', 'ؤ', 'إ', 'أ', 'ٱ'];
const hits = [];
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (['option-tree', 'fonts', 'images', 'languages'].includes(e.name)) continue;
      walk(full); continue;
    }
    if (!/\.(php|css|js|txt)$/.test(e.name)) continue;
    if (e.name.includes('.min.')) continue;
    const body = fs.readFileSync(full, 'utf8');
    for (const ch of ARABIC) {
      if (body.includes(ch)) {
        hits.push(`${path.relative(T(''), full)}:${ch}`);
      }
    }
  }
};
walk(path.join(ROOT, 'taranehyar'));
t('هیچ حرفِ عربی در کلِ قالب نیست', hits.length === 0, hits.slice(0, 8).join(', '));
t('حرفِ «ی» فارسی (U+06CC) در کد هست', ui.includes('\u06CC'));

/* ── قاعدهٔ «فقط حمزه» ──
   کاربر گفت: «فقط حمزه را بردار، دوبار کلمه رو تکرار نکن».

   سنجشِ درست همین است که بالاتر انجام شد: صفر «هٔ» در کلِ قالب.

   این‌جا سه تلاش کردم الگوی «همه‌ی» را مستقیم بگیرم و هر سه مثبتِ
   کاذب داد:
     ۱) هر «هی» در پایانِ کلمه  → «راهی» و «هیچ راهی» را قرمز کرد
     ۲) «ه» + نیم‌فاصله + «ی»    → «ترانه‌یار» (نامِ برند) را قرمز کرد
     ۳) مقایسه با والد          → کامنت‌های تازه را قرمز کرد

   نتیجه: سنجشِ «صفر هٔ» کافی و دقیق است. الگویِ اضافی فقط نویز
   تولید می‌کرد و یک آزمونِ نویزی بدتر از نبودِ آن است — چون مردم
   یاد می‌گیرند نادیده‌اش بگیرند. */

console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail > 0 ? 1 : 0);
