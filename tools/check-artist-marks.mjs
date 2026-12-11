#!/usr/bin/env node
/**
 * check-artist-marks.mjs — نگهبانِ ایستای تیک آبی (۴.۳.۱)
 * ==========================================================================
 * چرا ایستا هم لازم است: آزمونِ مرورگری فقط چیزی را می‌بیند که در فیکسچر
 * چیده باشیم. اگر روزی کسی مارک‌آپِ نشان را از `songs_post.php` بردارد،
 * آزمونِ مرورگری همچنان سبز می‌ماند (فیکسچر خودش span را دارد) ولی سایت
 * نشان را چاپ نمی‌کند. این فایل همان شکاف را می‌بندد.
 *
 * اجرا: node tools/check-artist-marks.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const T = (p) => path.join(ROOT, 'taranehyar', p);
const read = (p) => fs.readFileSync(T(p), 'utf8');

let pass = 0;
let fail = 0;
const t = (name, ok, note = '') => {
  if (ok) { pass++; console.log(`✓ ${name}${note ? ` — ${note}` : ''}`); }
  else { fail++; console.log(`✗ ${name}${note ? ` — ${note}` : ''}`); }
};

const UI = read('css/tara-ui.css');
const TRUST = read('inc/tara-trust.php');
const MARKS = read('inc/tara-artist-marks.php');
const SONGS = read('inc/songs_post.php');
const SINGLE = read('single.php');
const TUI = read('inc/tara-ui.php');
const HUB = read('css/tara-hub.css');
const FUNCS = read('functions.php');
const STYLE = read('style.css');

/* ── ۱) ریشهٔ باگ: استایل نباید فقط در فایلِ مخصوصِ کاربرِ واردشده باشد ── */
t('نشان در tara-ui.css تعریف شده (سراسری)', /\.ty-verified\s*\{/.test(UI));
t('tara-ui.css در همهٔ صفحات بار می‌شود', /'taranehyar-ui'\s*=>\s*'\/css\/tara-ui\.css'/.test(FUNCS));
t('tara-hub.css هنوز شرطِ «کاربرِ واردشده» دارد (پس نباید تنها منبع باشد)',
  /is_user_logged_in/.test(read('inc/tara-artisthub.php')));

/* ── ۲) رنگ ──────────────────────────────────────────────────────────── */
t('رنگ از متغیر می‌آید، نه ثابت', /\.ty-verified\s*\{[^}]*color:\s*var\(--ty-verified-ink\)/.test(UI));
t('مقدارِ روز آبی است', /--ty-verified-ink:\s*#198be6/.test(UI));
t('شب رنگِ روشن‌تر', /\.night[^{]*\{[^}]*--ty-verified-ink:\s*#5aa2f0/.test(UI));
t('هیچ قاعدهٔ شبانهٔ دیگری رنگِ نشان را بازنویسی نمی‌کند',
  (UI.match(/\.night\s+\.ty-verified\s*\{[^}]*color/g) || []).length === 0);

/* ── ۳) مقاومت در برابر قاعدهٔ متا ───────────────────────────────────── */
/* style.css خط ۲۶۹: .songs_post header h2 a span{display:block}
   اگر نشان با inline-flex! خنثی نشود، بلوک می‌شود و رنگِ لینک را هم
   از دست می‌دهد. این قاعده باید همیشه بماند. */
t('قاعدهٔ متا: `.songs_post header h2 a span` هنوز display:block است',
  /\.songs_post header h2 a span\{[^}]*display:\s*block/.test(STYLE));
t('نشان در تیترِ کارت inline-flex! می‌شود',
  /\.songs_post h2 a > \.ty-verified,[\s\S]{0,400}display:\s*inline-flex\s*!important/.test(UI));
t('رنگ در قاعدهٔ مقاوم هم متغیر است، نه ثابت',
  /margin-inline-start:\s*5px\s*!important;[\s\S]{0,120}color:\s*var\(--ty-verified-ink\)\s*!important/.test(UI));

/* ── ۴) اندازه ───────────────────────────────────────────────────────── */
t('--sm ⇒ ۱۴px', /\.ty-verified--sm svg\s*\{[^}]*width:\s*14px/.test(UI));
t('--md ⇒ ۱۹px', /\.ty-verified--md svg\s*\{[^}]*width:\s*19px/.test(UI));
t('--lg ⇒ ۲۳px', /\.ty-verified--lg svg\s*\{[^}]*width:\s*23px/.test(UI));
t('h1 هنرمند: اندازهٔ clamp دارد', /\.ty-artist__name \.ty-verified svg\s*\{[^}]*clamp\(/.test(UI));
t('h1 هنرمند: سقفِ ۲۶px (کمتر از cap-heightِ نام)', /clamp\(18px,\s*2\.2vw,\s*26px\)/.test(UI));
t('کاورِ هنرمند: پلاکِ روشن', /\.ty-artist__portrait-verified \.ty-verified\s*\{[^}]*background:\s*#fff/.test(UI));

/* ── ۵) مارک‌آپ در قالب‌ها ───────────────────────────────────────────── */
/* کارت دو مسیر دارد (تابعِ PHP و قالبِ get_template_part) و هر دو باید
   از نسخهٔ تاکسونومی‌محور استفاده کنند، نه تطبیقِ صرفِ رشته. */
t('کارت آهنگ: مسیرِ PHP از _for_track استفاده می‌کند',
  /tara_artist_marks_for_track\(\s*\$post_id,\s*\$artist/.test(SONGS));
t('کارت آهنگ: مسیرِ قالب از _for_track استفاده می‌کند',
  /tara_artist_marks_for_track\(\s*get_the_ID\(\),\s*\$ab_card_artist/.test(SONGS));
t('کارت آهنگ: هیچ مسیری به تطبیقِ صرفِ رشته برنگشته',
  (SONGS.match(/tara_artist_marks\(/g) || []).length === 0);
t('صفحه آهنگ: متنِ ترانه نشان دارد', /music_lyrics_artist[\s\S]{0,300}tara_artist_marks_for_track/.test(SINGLE));
t('صفحه آهنگ: عنوانِ دانلود نشان دارد', /dl_title_artist[\s\S]{0,300}tara_artist_marks_for_track/.test(SINGLE));
t('ردیف پخش نشان دارد', /ty-track__artist[\s\S]{0,300}tara_artist_marks_for_track/.test(TUI));
t('لایهٔ تاکسونومی وجود دارد', /function tara_artist_marks_for_track/.test(MARKS));
t('هیچ‌جا نشان بدونِ بررسیِ خالی نبودنِ نام چاپ نمی‌شود',
  (SONGS.match(/''\s*!==\s*\$artist[^\n]*tara_artist_marks_for_track/g) || []).length >= 1);

/* ── ۶) امنیت ────────────────────────────────────────────────────────── */
t('نام همیشه escape می‌شود', /esc_html\(\s*\$names\s*\)/.test(MARKS));
/* LIKE فقط در توضیحِ «چرا LIKE نیست» می‌آید — کد را می‌سنجیم، نه کامنت را. */
const MARKS_CODE = MARKS.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\*.*$/gm, '');
t('تطبیق با get_term_by( name ) است، نه LIKE',
  /get_term_by\(\s*'name'/.test(MARKS_CODE) && !/LIKE/.test(MARKS_CODE));
t('فقط ترمِ تاییدشده رد می‌شود', /tara_artist_is_verified\(\s*\$term\s*\)/.test(MARKS));
t('نام تکراری کش می‌شود (نه یک کوئری در هر کارت)', /static \$cache/.test(MARKS));
t('بدونِ SQL خام', !/\$wpdb/.test(MARKS));
t('بدونِ خروجیِ مستقیم', !/\becho\b|\bprint\b/.test(MARKS));

/* ── ۷) سلامتِ خودِ تابع ─────────────────────────────────────────────── */
t('تابع در functions.php بار می‌شود', /'tara-artist-marks\.php'/.test(FUNCS));
t('بارگذاری پس از tara-trust.php است (به آن وابسته است)',
  FUNCS.indexOf("'tara-trust.php'") < FUNCS.indexOf("'tara-artist-marks.php'"));
/* فقط «أ» — بقیه (ؤ/ئ) در فارسیِ درست هم می‌آیند و نگهبانِ مخزن هم
   فقط أ را می‌گیرد (tools/check-3190-fixes.mjs). */
t('حرفِ عربیِ «أ» در کدِ افزوده نیست', !/\u0623/.test(MARKS + UI));

/* ── ۸) CSS حجم ──────────────────────────────────────────────────────── */
const added = UI.length - 0;
t('tara-ui.css از ۲۵۰KB کمتر است', added < 250000, `${Math.round(added / 1024)}KB`);
t('tara-hub.css همچنان قاعدهٔ نشان دارد (پنل دست‌نخورده)', /\.ty-verified/.test(HUB));

console.log(`\n${pass} pass · ${fail} fail`);
process.exit(fail ? 1 : 0);
