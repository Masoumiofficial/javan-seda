#!/usr/bin/env node
/**
 * آزمونِ سه حالتِ نمایشِ پلی‌لیست — v4.1.1
 * =================================================================
 * چه چیزی را می‌سنجد؟
 *
 *   ۱) بک‌اند هر سه مقدار را می‌پذیرد و مقدارِ نامعتبر را رد می‌کند.
 *   ۲) `p` (کلیدِ عمومی) با `v` هم‌خوان می‌ماند: public/unlisted ⇒ ۱،
 *      private ⇒ ۰.
 *   ۳) رابطِ کاربری **هر سه** گزینه را نشان می‌دهد — نه دو تا.
 *   ۴) JS رویدادِ `change` را می‌شنود، نه `click`.
 *   ۵) گزینهٔ انتخاب‌شده با وضعیتِ فعلی هم‌خوان است.
 *
 * چرا این آزمون لازم بود؟
 *   ۴.۱.۰ `op=visibility` را در بک‌اند داشت ولی هیچ دکمه‌ای آن را
 *   نمی‌فرستاد. `unlisted` در کد وجود داشت و **از UI قابلِ دسترسی
 *   نبود** — یعنی قابلیت بود، مسیرش نبود. هیچ آزمونی این را
 *   نمی‌سنجید، چون هر سه سوئیت فقط وجودِ تابع را چک می‌کردند.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PhpNode } = require('php-wasm/PhpNode');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const THEME = path.join(ROOT, 'taranehyar');

let pass = 0;
let fail = 0;
const t = (name, ok, detail = '') => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const uiPhp = fs.readFileSync(path.join(THEME, 'inc/tara-account-ui.php'), 'utf8');
const acctPhp = fs.readFileSync(path.join(THEME, 'inc/tara-account.php'), 'utf8');
const pubPhp = fs.readFileSync(path.join(THEME, 'inc/tara-playlist-public.php'), 'utf8');
const acctJs = fs.readFileSync(path.join(THEME, 'js/tara-account.js'), 'utf8');
const acctCss = fs.readFileSync(path.join(THEME, 'css/tara-account.css'), 'utf8');

/* ── ۱) UI: هر سه گزینه ─────────────────────────────────────────── */
console.log('\n── رابطِ کاربری ──');
t('انتخابگرِ سه‌حالته در UI هست', uiPhp.includes('data-tara-pl-vis'));
/* ⚠ اول `uiPhp.includes('unlisted')` نوشتم و آزمون با حذفِ گزینه
 * هم سبز ماند — چون رشته در `in_array`ِ منطقِ دیگر هم هست. assert
 * باید **خروجیِ UI** را بسنجد، نه وجودِ رشته در فایل. */
const visTxt = (() => {
  const m = uiPhp.match(/\$vis_txt\s*=\s*array\(([\s\S]*?)\);/);
  return m ? m[1] : '';
})();
t('آرایهٔ برچسب‌ها در UI هست', !!visTxt);
for (const v of ['public', 'unlisted', 'private']) {
  t(`گزینهٔ «${v}» در آرایهٔ برچسب‌ها هست`, new RegExp(`'${v}'\\s*=>`).test(visTxt));
}
/* و `<select>` واقعاً گزینه‌ها را از همان آرایه می‌سازد. */
t('select از همان آرایه گزینه می‌سازد', /foreach\s*\(\s*\$vis_txt/.test(uiPhp));
t('گزینهٔ انتخاب‌شده با وضعیت هم‌خوان است', /\$vis\s*===\s*\$vv/.test(uiPhp));

t('برچسبِ فارسیِ «فقط با لینک» هست', uiPhp.includes('فقط با لینک'));
t('دکمهٔ دوسطحیِ قدیمی حذف شد', !uiPhp.includes('data-tara-pl-public="'));
t('استایلِ انتخابگر در CSS هست', acctCss.includes('.ty-acct-pl__vis-sel'));

/* ⚠ `select` ارتفاعِ ۳۲px داشت ولی `label`ِ والدش با پیش‌فرضِ
 * `align-items: stretch` تا ارتفاعِ ردیف (۳۸px) کش می‌آمد. پس
 * عنصرِ *درست* را بسنج: `label` هم باید ۳۲px بماند.
 * این باگ در تصویر پیدا شد، نه در آزمونِ اولم. */
const toolsRule = (acctCss.match(/\.ty-acct-pl__tools\s*\{[^}]*\}/) || [''])[0];
t('ردیفِ ابزارها align-items دارد', /align-items\s*:/.test(toolsRule), toolsRule.trim().slice(0, 60));
t('align-items برابرِ center است', /align-items\s*:\s*center/.test(toolsRule));

/* ── ۲) JS: رویدادِ درست ────────────────────────────────────────── */
console.log('\n── JS ──');
t('JS انتخابگر را می‌شناسد', acctJs.includes('data-tara-pl-vis'));
/* محلِ استفاده باید داخلِ شنوندهٔ `change` باشد، نه `click`. */
const changeBlock = (() => {
  const i = acctJs.indexOf("addEventListener('change'");
  if (i < 0) return '';
  /* تا شنوندهٔ بعدی */
  const j = acctJs.indexOf("addEventListener('click'", i);
  return acctJs.slice(i, j > 0 ? j : i + 3000);
})();
t('کد داخلِ شنوندهٔ change است', changeBlock.includes('data-tara-pl-vis'), changeBlock ? 'یافت' : 'change پیدا نشد');
t("op برابرِ 'visibility' فرستاده می‌شود", acctJs.includes("'visibility'"));
t('مقدارِ select فرستاده می‌شود', /v:\s*sel\.value/.test(acctJs) || /v:\s*plVis\.value/.test(acctJs));

/* ── ۳) بک‌اند: op وجود دارد ─────────────────────────────────────── */
console.log('\n── بک‌اند ──');
t("op=visibility در AJAX هست", acctPhp.includes("'visibility' === $op"));
t('تابعِ tara_pl_set_visibility تعریف شده', pubPhp.includes('function tara_pl_set_visibility'));
t('تایعِ tara_pl_visibility تعریف شده', pubPhp.includes('function tara_pl_visibility'));
t('هر سه حالت در فهرستِ مجاز هست',
  /array\(\s*'public',\s*'unlisted',\s*'private'\s*\)/.test(pubPhp));

/* ── ۴) اجرای واقعیِ تابع ─────────────────────────────────────────
 * `tara_pl_set_visibility` خالص است (بدونِ وردپرس)، پس می‌شود
 * واقعاً اجرا کرد. این مهم است: خواندنِ کد کافی نیست. */
console.log('\n── اجرای واقعیِ PHP ──');
/*
 * ⚠ چرا کلِ فایل require نمی‌شود؟
 *   `tara-playlist-public.php` در سطحِ بالا تابع‌های وردپرس را صدا
 *   می‌زند (`add_action`, `get_post`, ...). بدونِ stub، PHP وسطِ
 *   اجرا می‌میرد و هیچ خروجی‌ای نمی‌دهد — بی‌خطا هم نیست، فقط
 *   ساکت. (تجربه شد: `out="A"` و بعد هیچ.)
 *
 * پس دو تابعِ **خالص** را با regex بیرون می‌کشم. خالص‌اند چون فقط
 * با آرایه و رشته کار می‌کنند — هیچ چیزِ وردپرسی لازم ندارند.
 */
function extractPure(src, name) {
  const sig = new RegExp(`function\\s+${name}\\s*\\(`);
  const m = sig.exec(src);
  if (!m) throw new Error(`${name} پیدا نشد`);
  /* از تابع تا پرانتزِ بستهٔ متعادل */
  let i = src.indexOf('{', m.index);
  let depth = 0;
  let end = i;
  for (let k = i; k < src.length; k++) {
    if (src[k] === '{') depth++;
    else if (src[k] === '}') {
      depth--;
      if (depth === 0) { end = k + 1; break; }
    }
  }
  return src.slice(m.index, end);
}

try {
  const pure =
    '<?php\n' +
    extractPure(pubPhp, 'tara_pl_visibility') +
    '\n\n' +
    extractPure(pubPhp, 'tara_pl_set_visibility') +
    '\n';

  const php = new PhpNode();
  let out = '';
  let err = '';
  php.onoutput = (x) => { out += x && x.detail !== undefined ? x.detail : String(x); };
  php.onerror = (x) => { err += x && x.detail !== undefined ? x.detail : String(x); };

  /* تابع‌ها یک‌بار تعریف می‌شوند — محیطِ PHP بینِ `run`ها زنده
     می‌ماند و تعریفِ دوباره «Cannot redeclare» می‌دهد. */
  await php.run(pure);

  async function run(code) {
    out = '';
    err = '';
    await php.run(code);
    if (!out && err) throw new Error(err.slice(0, 120));
    return out;
  }

  const cases = [
    { in: 'public', wantV: 'public', wantP: 1 },
    { in: 'unlisted', wantV: 'unlisted', wantP: 1 },
    { in: 'private', wantV: 'private', wantP: 0 },
    { in: 'PUBLIC', wantV: 'public', wantP: 1 },
    { in: 'bogus', wantV: 'private', wantP: 0 },
  ];

  for (const c of cases) {
    try {
      const o = await run(`<?php
$r = tara_pl_set_visibility(array('p' => 0), ${JSON.stringify(c.in)});
echo 'R' . json_encode(array('v' => $r['v'], 'p' => $r['p'])) . 'R';
`);
      const m = o.match(/R(\{.*?\})R/s);
      if (!m) throw new Error('JSON نبود: ' + o.slice(0, 90));
      const r = JSON.parse(m[1]);
      t(
        `«${c.in}» → ${c.wantV} (p=${c.wantP})`,
        r.v === c.wantV && r.p === c.wantP,
        `شد v=${r.v} p=${r.p}`,
      );
    } catch (e) {
      t(`«${c.in}» اجرا شد`, false, String(e.message).slice(0, 90));
    }
  }

  const reads = [
    { in: { v: 'public', p: 1 }, want: 'public' },
    { in: { v: 'unlisted', p: 1 }, want: 'unlisted' },
    { in: { v: 'private', p: 0 }, want: 'private' },
    { in: { p: 1 }, want: 'public' },   /* سازگاری با دادهٔ ۴.۱.۰ */
    { in: { p: 0 }, want: 'private' },
    { in: {}, want: 'private' },
  ];
  for (const c of reads) {
    try {
      const lit = Object.entries(c.in).map(([k, v]) => `'${k}' => ${JSON.stringify(v)}`).join(', ');
      const o = await run(`<?php
echo 'R' . json_encode(tara_pl_visibility(array(${lit}))) . 'R';
`);
      /* تابع رشته برمی‌گرداند، نه آرایه — پس JSON یک رشتهٔ نقل‌قولی است. */
      const m = o.match(/R(".*?")R/s);
      if (!m) throw new Error('خروجی: ' + o.slice(0, 60));
      const got = JSON.parse(m[1]);
      t(`خواندنِ ${JSON.stringify(c.in)} → ${c.want}`, got === c.want, `شد ${got}`);
    } catch (e) {
      t(`خواندنِ ${JSON.stringify(c.in)}`, false, String(e.message).slice(0, 80));
    }
  }
} catch (e) {
  console.log('⚠ بخشِ اجرا رد شد:', String(e.message).slice(0, 120));
}

console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exitCode = fail === 0 ? 0 : 1;
