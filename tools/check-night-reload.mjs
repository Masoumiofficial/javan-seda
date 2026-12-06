/**
 * آزمونِ رگرسیونِ «رفرشِ خودکار و مود شب» — v4.0.1
 * =================================================================
 * چه اتفاقی افتاده بود؟
 *   در ۴.۰.۰ برای صرفه‌جوییِ ~۷۰۰ بایت (gzip)، CSSِ مود شب با کوکی
 *   شرطی شد. برای هم‌گام‌کردنِ رندر با انتخابِ کاربر، در `wp_head`
 *   این کد گذاشته شد:
 *
 *       document.location.reload();
 *
 *   اگر کوکی ذخیره نمی‌شد — مرورگرِ خصوصی، مسدودیِ کوکی، کشِ CDN،
 *   یا حتی یک بار پاک‌کردنِ کوکی‌ها — **هر بارگذاری یک رفرشِ اضافه**
 *   می‌شد. کاربر گزارش داد:
 *       «باید یک‌بار رفرش کنی تا کامل بیاید»
 *       «سایت خیلی کند شده»
 *   هر دو یک ریشه داشتند.
 *
 * این آزمون سه چیز را تضمین می‌کند:
 *   ۱) هیچ `location.reload()` در مسیرِ بوتِ مود شب نباشد
 *   ۲) CSSِ مود شب همیشه در صفحه چاپ شود (نه شرطی با کوکی)
 *   ۳) انتخابِ مود شب **بدونِ رفرش** اعمال شود
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const THEME = path.join(ROOT, 'taranehyar');

let pass = 0;
let fail = 0;
const t = (name, ok, detail = '') => {
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const critical = fs.readFileSync(path.join(THEME, 'inc', 'tara-critical.php'), 'utf8');
const player = fs.readFileSync(path.join(THEME, 'js', 'tara-player.js'), 'utf8');

/* ── ۱) هیچ reload در بوتِ مود شب ── */
{
  /* فقط کدِ اجراشدنی، نه کامنت‌ها */
  const code = critical.replace(/\/\*[\s\S]*?\*\//g, '');
  const hits = [...code.matchAll(/document\.location\.reload\s*\(/g)];
  t('هیچ location.reload() در tara-critical.php', hits.length === 0, hits.length ? `${hits.length} مورد` : '');
}

/* ── ۲) CSSِ شب بدونِ شرطِ کوکی چاپ می‌شود ── */
{
  const hasConditional = /\$night\s*\)\s*:\s*\?>|if\s*\(\s*\$night\s*\)/.test(critical);
  t('CSSِ مود شب شرطی نیست (همیشه چاپ می‌شود)', !hasConditional, hasConditional ? 'هنوز if ( $night ) دارد' : '');

  /* خودِ قواعد باید در فایل باشند */
  const hasRules = /body\.night\s*,\s*html\[data-tara-night/.test(critical);
  t('قواعدِ body.night در فایل هست', hasRules);
}

/* ── ۳) فعال‌سازیِ مود شب در JS بدونِ reload ── */
{
  const setNight = player.match(/var setNight = function \(on\) \{[\s\S]*?\n\t\t\};/);
  t('تابعِ setNight در tara-player.js پیدا شد', !!setNight);
  if (setNight) {
    /* کامنت‌ها را بردار — وگرنه توضیحِ «این‌جا reload بود» خودش
       مثبتِ کاذب می‌سازد (همین اتفاق در اجرای اول افتاد). */
    const body = setNight[0]
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    t('setNight هیچ reload ندارد', !/location\.reload/.test(body));
    t('setNight کلاسِ night را روی body می‌گذارد', /classList\.toggle\('night'/.test(body));
    t('setNight مقدار را در localStorage ذخیره می‌کند', /localStorage\.setItem/.test(body));
    t('setNight attribute را روی <html> می‌گذارد', /documentElement\.setAttribute\('data-tara-night'/.test(body));
  }
}

/* ── ۴) بوت فقط attribute می‌گذارد، بدونِ reload ── */
{
  const boot = critical.match(/<script id="tara-night-boot">([\s\S]*?)<\/script>/);
  t('اسکریپتِ tara-night-boot هست', !!boot);
  if (boot) {
    t('بوت فقط data-tara-night را set می‌کند', /setAttribute\('data-tara-night'/.test(boot[1]));
    t('بوت در مسیرِ off هم attribute را پاک می‌کند', /removeAttribute\('data-tara-night'/.test(boot[1]));
    t('بوت هیچ reload ندارد', !/location\.reload/.test(boot[1]));
  }
}

/* ── ۵) هدرِ تمام‌عرض در دسکتاپ ── */
{
  const header = fs.readFileSync(path.join(THEME, 'header.php'), 'utf8');
  t('هدر قاعدهٔ تمام‌عرضِ دسکتاپ دارد', /min-width:\s*801px[\s\S]{0,400}#header\s*>\s*\.tarlanweb_center/.test(header));
  t('هدر فاصله از گوشه‌ها دارد', /padding-right:\s*20px/.test(header) && /padding-left:\s*20px/.test(header));
}

/* ── ۶) هیچ فایلِ دیگری در بوت reload ندارد ── */
{
  const files = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.')) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { walk(full); continue; }
      if (/\.(php|js)$/.test(e.name) && !e.name.includes('.min.')) files.push(full);
    }
  };
  walk(THEME);

  /* tara-account.js و tara-hub.js و tara-release.js عمداً reload دارند:
     بعد از خرید/ثبت، صفحه باید دوباره بار شود. اینها ربطی به بوت ندارند. */
  const allowed = ['tara-account.js', 'tara-hub.js', 'tara-release.js'];
  const bad = [];
  for (const f of files) {
    const base = path.basename(f);
    if (allowed.includes(base)) continue;
    const body = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    if (/location\.reload\s*\(/.test(body)) bad.push(base);
  }
  t('هیچ reloadِ ناخواسته در قالب نیست', bad.length === 0, bad.join(', '));
}

console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
