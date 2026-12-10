#!/usr/bin/env node
/**
 * check-probe-guard.mjs — ابزارِ تشخیصی نباید در توزیع باشد
 * ==========================================================================
 * ⚠ v4.2.0 — این آزمون **معکوس** شد.
 *
 * تا ۴.۱.۶ این‌جا سنجیده می‌شد که فایل‌های probe «کلید و capability
 * دارند». درست بود، ولی سؤالِ غلطی بود: کاربرِ نهایی هیچ‌وقت به
 * `tara-apex-probe.php` در پوشهٔ قالب نیاز ندارد. حضورشان یعنی:
 *   • یک سطحِ حملهٔ اضافی روی هر نصب (هر باگِ آیندهٔ گارد = اجرای کد)،
 *   • فایل‌های ۲۰–۲۴ کیلوبایتی در زیپِ توزیع،
 *   • و در ۴.۱.۶ واقعاً در زیپ بودند (بررسی شد).
 *
 * حالا سنجیده می‌شود که **نباشند**، و اگر کسی دوباره اضافه‌شان کرد
 * آزمون قرمز شود.
 *
 * اجرا: node tools/check-probe-guard.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const THEME = path.join(ROOT, 'taranehyar');

/* این‌ها هرگز نباید در قالبِ نصب‌شده باشند. */
const FORBIDDEN = [
  'tara-apex-probe.php',
  'tara-memory-probe.php',
  'tara-plugin-blame.php',
  'tara-query-hunter.php',
  'DEBOG.txt',
];

const FORBIDDEN_PATTERNS = [
  { re: /^debug.*\.log$/i, label: 'لاگِ دیباگ' },
  { re: /^debug.*\.txt$/i, label: 'متنِ دیباگ' },
  { re: /\.log$/i, label: 'فایلِ log' },
];

let pass = 0;
let fail = 0;
const t = (name, cond, note = '') => {
  if (cond) { pass++; console.log('✓ ' + name); }
  else { fail++; console.log('✗ ' + name + (note ? ' — ' + note : '')); }
};

console.log('═══ قالب ═══');

for (const f of FORBIDDEN) {
  t(`${f} در قالب نیست`, !fs.existsSync(path.join(THEME, f)));
}

/* کلِ درختِ قالب — هیچ لاگی در هیچ زیرپوشه‌ای */
const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
};
let files = [];
try { files = walk(THEME); } catch { /* درخت نبود ⇒ آزمون بعدی می‌شکند */ }
t('درختِ قالب خوانده شد', files.length > 50, `${files.length} فایل`);

const offenders = [];
for (const f of files) {
  const base = path.basename(f);
  for (const { re, label } of FORBIDDEN_PATTERNS) {
    if (re.test(base)) offenders.push(`${path.relative(THEME, f)} (${label})`);
  }
}

/* استثنا: فایل‌های CSS/JS با نامِ debug در مسیرِ assets مجاز نیست، ولی
   نامِ متغیرِ JS مثل `debug` در فایلِ .js مجاز است — فقط نامِ فایل. */
t('هیچ فایلِ لاگ در قالب نیست', offenders.length === 0, offenders.slice(0, 5).join(', '));

console.log('\n═══ مخزن ═══');

for (const f of ['DEBOG.txt', 'debug (1).log', 'debug (2).log', 'debug (3).log']) {
  t(`${f} در ریشه نیست`, !fs.existsSync(path.join(ROOT, f)));
}

/* .gitignore باید جلوی برگشتنشان را بگیرد */
const gi = fs.existsSync(path.join(ROOT, '.gitignore'))
  ? fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8')
  : '';
t('.gitignore لاگ را نادیده می‌گیرد', /debug\*\.log|\*\.log/.test(gi));

console.log('\n═══ ساخت ═══');

const build = fs.readFileSync(path.join(ROOT, 'tools', 'build-zip.py'), 'utf8');
t('build-zip.php فایل‌های تشخیصی را رد می‌کند', /SKIP_PATTERNS_EXTRA/.test(build), '');
t(
  'الگوی probe در build هست',
  /tara-\(apex\|memory\)-probe/.test(build) || /apex\|memory/.test(build),
);

/* هیچ فایلِ PHPِ قالب نباید به یک probe حذف‌شده ارجاع بدهد */
const refs = [];
for (const f of files.filter((x) => x.endsWith('.php'))) {
  const src = fs.readFileSync(f, 'utf8');
  /* `tools/diagnostics/...` مسیرِ درستِ مستندسازی است، نه ارجاعِ اجرایی. */
  const exe = src.replace(/tools\/diagnostics\/[a-z0-9-]+\.php/gi, '');
  if (/tara-(apex-probe|memory-probe|plugin-blame|query-hunter)\.php/.test(exe)) {
    refs.push(path.relative(THEME, f));
  }
}
t('هیچ ارجاعی به probe حذف‌شده نمانده', refs.length === 0, refs.slice(0, 5).join(', '));

console.log(`\n${pass} pass · ${fail} fail`);
process.exit(fail ? 1 : 0);
