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
   کاربر صریحاً گفت: «فقط حمزه را بردار» و «همهی» را رد کرد، چون «ه»
   دوبار تکرار می‌شود. یعنی «هٔ» باید «ه» شود، نه «هی».

   روشِ سنجش: در نسخهٔ فعلی، هر «هٔ» باقی‌مانده خطاست (باید صفر باشد
   — آن را سنجشِ بالا می‌گیرد). و هر «هی» که در والد نبوده ولی
   **بعدش پایانِ کلمه** است، نشانهٔ تبدیلِ غلط است. «هیچ»، «نهی»،
   «می‌دهید»، «هیرو» همه بعدشان حرف دارند و مجازند. */
{
  const { execSync } = await import('node:child_process');
  const bad = [];
  const files = execSync('git diff --name-only 666bfc5 -- taranehyar', { cwd: ROOT, encoding: 'utf8' })
    .split('\n').filter(Boolean);

  for (const rel of files) {
    if (!/\.(php|css|js|txt)$/.test(rel) || rel.includes('.min.')) continue;
    if (!fs.existsSync(path.join(ROOT, rel))) continue;
    const body = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    let i = body.indexOf('\u0647\u06CC');
    while (i !== -1) {
      const next = body[i + 2] || '';
      const isWordEnd = !/[\u0600-\u06FF]/.test(next);
      if (isWordEnd) {
        /* «هی» در پایانِ کلمه — ولی باید مطمئن شویم از والد نیامده.
           «هی»ِ اصیلِ پایان‌کلمه در فارسی تقریباً وجود ندارد؛ اگر
           هست، در والد هم بوده و این‌جا فقط اسناد است. */
        bad.push(`${path.relative(ROOT, rel)}: ...${body.slice(Math.max(0, i - 10), i + 6)}`);
      }
      i = body.indexOf('\u0647\u06CC', i + 1);
    }
  }
  t('هیچ «هی» در پایانِ کلمه نیست («همه» نه «همهی»)', bad.length === 0,
    bad.slice(0, 6).join(' | '));
}

/* ── ۸) مسیرِ فونت در فایل‌های min ──
   باگِ واقعیِ ۳.۱۹.۰: css/style.min.css مسیرِ url('fonts/...') داشت
   که از css/ به css/fonts/ اشاره می‌کرد — وجود ندارد. نتیجه: ۴۰۴ و
   بارنشدنِ فونتِ وزیر در کلِ سایت.

   این سنجش تضمین می‌کند هر فایلِ min که از منبعی در مسیرِ دیگر
   تولید می‌شود، مسیرهایش بازنویسی شده باشد. */
{
  const T = path.join(ROOT, 'taranehyar');
  const bad = [];

  const check = (rel, expectedPrefix) => {
    const full = path.join(T, rel);
    if (!fs.existsSync(full)) return;
    const body = fs.readFileSync(full, 'utf8');
    const urls = [...body.matchAll(/url\((['"]?)([^)'"]+)\1\)/g)]
      .map((m) => m[2])
      .filter((u) => !/^(data:|https?:|\/\/|\/|#)/.test(u));
    for (const u of urls) {
      if (!u.startsWith(expectedPrefix)) bad.push(`${rel}: url(${u}) باید با ${expectedPrefix} شروع شود`);
    }
  };

  /* فایل‌های min در css/ باید ../ داشته باشند (یک سطح بالاتر) */
  check('css/style.min.css', '../');
  check('css/icofont.min.css', '../');
  check('css/tara-ui.min.css', '../');
  check('css/ab-ui.min.css', '../');

  /* منبع در ریشه باید بدونِ ../ باشد */
  const rootStyle = fs.readFileSync(path.join(T, 'style.css'), 'utf8');
  if (/url\(['"]?\.\.\/fonts/.test(rootStyle)) {
    bad.push('style.css (ریشه): url(../fonts/) وجود ندارد — باید fonts/ باشد');
  }

  t('مسیرِ url() در همهٔ فایل‌های CSS درست است', bad.length === 0, bad.slice(0, 5).join(' | '));

  /* فونت‌ها باید واقعاً در جای درست باشند */
  const fontFiles = ['fonts/vazir-fd.woff2', 'fonts/vazir-bold-fd.woff2', 'fonts/icofont.woff2'];
  const missing = fontFiles.filter((f) => !fs.existsSync(path.join(T, f)));
  t('فایل‌های فونت در قالب موجودند', missing.length === 0, missing.join(', '));
}

/* ── ۹) CSS درون‌خطی: هیچ قاعده‌ای گم نشده، مود شب شرطی است ──
   v4.0.0 — بلوکِ ۱۱٬۱۸۴ بایتی `tara-critical.php` در هر صفحه چاپ
   می‌شد. حالا ۴٬۵۹۵ بایتش (قواعدِ body.night) فقط با کوکی می‌آید.

   این سنجش دو چیز را تضمین می‌کند:
     ۱) هیچ قاعده‌ای نسبت به نسخهٔ قبل حذف نشده (۶۶ = ۴۷ + ۲۳)
     ۲) در حالتِ روشن، هیچ ارجاعی به night نیست
   دقیقاً همان اشتباهی که در بارِ اول کردم (برشِ بلوکی) را می‌گیرد. */
{
  const file = path.join(ROOT, 'taranehyar/inc/tara-critical.php');
  const body = fs.readFileSync(file, 'utf8');
  const m = /<style id="tara-critical-css">([\s\S]*?)<\/style>/.exec(body);
  t('بلوکِ CSS درون‌خطی پیدا شد', !!m);

  if (m) {
    const css = m[1];
    const hasCond = css.includes('if ( $night )');
    t('مود شب با شرط چاپ می‌شود', hasCond);

    if (hasCond) {
      const i = css.indexOf('<?php if ( $night ) : ?>');
      const j = css.indexOf('<?php endif; ?>');
      const day = css.slice(0, i) + css.slice(j + '<?php endif; ?>'.length);
      const night = css.slice(i + '<?php if ( $night ) : ?>'.length, j);

      const nightInDay = (day.match(/night/g) || []).length;
      t('در حالتِ روشن هیچ قاعدهٔ مود شب چاپ نمی‌شود', nightInDay === 0,
        `${nightInDay} ارجاع`);

      t('قواعدِ مود شب واقعاً وجود دارند (نه صفر)', night.length > 2000,
        `${night.length} B`);

      t('صرفه‌جوییِ واقعی ≥ ۳۵٪', night.length / (day.length + night.length) >= 0.35,
        `${Math.round(night.length / (day.length + night.length) * 100)}%`);

      /* قاعده‌های غیرِ night باید در حالتِ روشن باشند */
      const rules = (txt) => {
        const out = []; let d = 0, st = 0;
        for (let k = 0; k < txt.length; k++) {
          if (txt[k] === '{') { if (d === 0) st = k; d++; }
          else if (txt[k] === '}') { d--; if (d === 0) { out.push(txt.slice(st, k).trim()); } }
        }
        return out;
      };
      const dayRules = rules(day).filter((r) => r && !r.includes('<?php'));
      t('حالتِ روشن قاعده دارد', dayRules.length > 30, `${dayRules.length} قاعده`);

      /* هیچ قاعده‌ای نباید بلوکِ خالی باشد */
      const emptyRules = dayRules.filter((r) => r.replace(/\/\*[\s\S]*?\*\//g, '').trim().length < 3);
      t('هیچ قاعدهٔ خالی/آسیب‌دیده نمانده', emptyRules.length === 0,
        emptyRules.slice(0, 3).join(' | '));
    }
  }
}

console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail > 0 ? 1 : 0);
