/**
 * بررسیِ ساختاریِ قفلِ ابزارهای تشخیصی (v3.18.1)
 * =================================================================
 * این سه فایل در ریشهٔ قالبِ منتشرشده هستند و روی سایتِ زنده از راهِ
 * وب قابلِ اجرا:
 *
 *     tara-apex-probe.php
 *     tara-memory-probe.php
 *     tara-plugin-blame.php
 *
 * تا ۳.۱۸.۰ تنها محافظشان یک کلیدِ هاردکدشده بود:
 *
 *     $SECRET = 'taranehyar';
 *
 * و آن کلید در مخزنِ عمومیِ گیت‌هاب است. یعنی هر کسی با دیدنِ فهرستِ
 * فایل‌های زیپ می‌توانست `?key=taranehyar` بزند. برای
 * `tara-plugin-blame.php` این یعنی **خاموش/روشن‌کردنِ افزونه‌های سایت
 * از راهِ یک درخواستِ GET**.
 *
 * این ابزار بررسی می‌کند که:
 *   ۱) هیچ کلیدِ هاردکدشده‌ای نمانده باشد.
 *   ۲) کلید از TARA_PROBE_KEY یا فایلِ بیرونی خوانده شود.
 *   ۳) بررسیِ مجوزِ مدیر وجود داشته باشد.
 *   ۴) مقایسه با hash_equals باشد (مقاوم به timing attack).
 *   ۵) با نبودِ کلید، ابزار کامل خاموش باشد.
 *   ۶) هیچ فایلِ PHPِ دیگری در قالب $SECRET هاردکدشده نداشته باشد.
 *
 * اجرا: node tools/check-probe-guard.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const THEME = path.join(ROOT, 'taranehyar');

const PROBES = [
  'tara-apex-probe.php',
  'tara-memory-probe.php',
  'tara-plugin-blame.php',
];

let pass = 0;
let fail = 0;
const t = (name, cond, note = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (note ? ' — ' + note : '')); }
};

/** کامنت‌های PHP را حذف می‌کند تا متنِ توضیحات آزمون را فریب ندهد. */
const stripComments = (src) =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

console.log('═══ هر فایلِ تشخیصی ═══');

for (const probe of PROBES) {
  const file = path.join(THEME, probe);
  if (!fs.existsSync(file)) {
    t(`${probe}: وجود دارد`, false);
    continue;
  }

  const src = fs.readFileSync(file, 'utf8');
  const code = stripComments(src);

  t(`${probe}: کلیدِ هاردکدشدهٔ قدیمی حذف شد`,
    !code.includes("$SECRET = 'taranehyar'"));

  t(`${probe}: از TARA_PROBE_KEY می‌خواند`,
    code.includes('TARA_PROBE_KEY'));

  t(`${probe}: بررسیِ مجوزِ مدیر دارد`,
    code.includes("current_user_can( 'manage_options' )"));

  t(`${probe}: مقایسهٔ کلید با hash_equals`,
    code.includes('hash_equals'));

  t(`${probe}: کلیدِ خالی ⇒ خاموش`,
    /''\s*===\s*\$SECRET/.test(code));

  t(`${probe}: هیچ پیش‌فرضِ حدس‌زدنی ندارد`,
    !/\$SECRET\s*=\s*['"][^'"]{3,}['"]/.test(code));

  /* مهم‌ترین شرط: مسیرِ خروج پیش از هر کارِ مخرب */
  const denyIdx = code.indexOf('function tara_probe_deny');
  const guardIdx = code.indexOf('if ( ! isset( $_GET[\'key\'] )');
  const workIdx = Math.max(
    code.indexOf('wp-load.php'),
    code.indexOf('update_option'),
    code.indexOf('require_once')
  );

  t(`${probe}: گارد پیش از هر کارِ واقعی قرار دارد`,
    denyIdx > -1 && guardIdx > -1 && workIdx > denyIdx,
    `deny=${denyIdx} guard=${guardIdx} work=${workIdx}`);
}

console.log('\n═══ اسکنِ کلِ قالب ═══');

const hits = [];
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) { walk(full); continue; }
    if (!/\.php$/i.test(e.name)) continue;

    const code = stripComments(fs.readFileSync(full, 'utf8'));
    if (/\$SECRET\s*=\s*['"][^'"]+['"]/.test(code)) {
      hits.push(path.relative(THEME, full));
    }
  }
};
walk(THEME);

t('هیچ $SECRET هاردکدشده‌ای در کلِ قالب نیست',
  hits.length === 0, hits.slice(0, 8).join(', '));

console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail > 0 ? 1 : 0);
