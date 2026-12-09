#!/usr/bin/env node
/**
 * آزمونِ تنظیماتِ قیمتِ انتشار — v4.1.2
 * =================================================================
 * چه چیزی را می‌سنجد؟
 *
 *   ۱) هر تنظیمی که در پنل تعریف شده، **جایی خوانده می‌شود**.
 *   ۲) قیمتِ بین‌المللی از تنظیمات می‌آید، نه عددِ هاردکد.
 *   ۳) UI بخشِ بین‌المللی را رندر می‌کند (قبلاً `continue` می‌شد).
 *   ۴) `tara_release_catalog()` با PHP ۸.۴ واقعی اجرا می‌شود.
 *
 * چرا این آزمون لازم بود؟
 *   در بازبینیِ ۴.۱.۲ معلوم شد ۵ تنظیمِ واقعیِ کسب‌وکار —
 *   `release_int_single_price`، `release_int_album_price`،
 *   `release_int_label_text`، `release_international_text`،
 *   `release_international_platforms` و `release_extra_text` —
 *   در پنل بودند و **هیچ‌کدام خوانده نمی‌شدند**. کاربر قیمت را
 *   عوض می‌کرد و هیچ اتفاقی نمی‌افتاد.
 *
 *   نکتهٔ روش: جستجوی سادهٔ رشته‌ای کافی نیست. `release_price_*`
 *   با پیشوندِ پویا خوانده می‌شود (`'release_price_' . $key`)، پس
 *   جستجوی `ot_get_option('release_price_song')` چیزی پیدا نمی‌کند
 *   و نتیجهٔ مثبتِ کاذب می‌دهد.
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

const read = (p) => fs.readFileSync(path.join(THEME, p), 'utf8');
const optionsSrc = read('inc/theme-options.php');
const coreSrc = read('inc/tara-release-core.php');
const uiSrc = read('inc/tara-release-ui.php');

/* ─────────────── ۱) هر تنظیم جایی خوانده می‌شود ─────────────── */
const defined = [...new Set([...optionsSrc.matchAll(/'id'\s*=>\s*'([a-z0-9_]+)'/g)].map((m) => m[1]))];

const corpus = [];
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (/node_modules|option-tree|\.git/.test(entry.name)) continue;
      walk(full);
    } else if (/\.(php|js)$/.test(entry.name)) {
      if (full.endsWith('theme-options.php')) continue;
      corpus.push(fs.readFileSync(full, 'utf8'));
    }
  }
};
walk(THEME);
const all = corpus.join('\n');

// پیشوندهای پویا: ot_get_option( 'x_' . $var )
const dynamicPrefixes = [...new Set([...all.matchAll(/ot_get_option\(\s*'([a-z0-9_]+_)'\s*\./g)].map((m) => m[1]))];

const isCovered = (id) => all.includes(id) || dynamicPrefixes.some((p) => id.startsWith(p));
// عنوان‌ها و برچسب‌های راهنمای پنل، تنظیمِ کاربردی نیستند.
const isLabel = (id) => /_(guide|h_[a-z]+)$/.test(id) || /(_intro|works|_h_)/.test(id);

const uncovered = defined.filter((id) => !isCovered(id) && !isLabel(id));
t(
  'همهٔ تنظیم‌های کاربردی خوانده می‌شوند',
  uncovered.length === 0,
  uncovered.length ? `بی‌ارجاع: ${uncovered.slice(0, 6).join(', ')}` : `${defined.length} تنظیم`,
);

/* ─────────────── ۲) ۵ تنظیمی که در بازبینی پیدا شد ─────────────── */
const found = [
  'release_int_single_price',
  'release_int_album_price',
  'release_int_label_text',
  'release_int_video_text',
  'release_international_text',
  'release_international_platforms',
  'release_extra_text',
];
for (const id of found) {
  const inCore = coreSrc.includes(id);
  const inUi = uiSrc.includes(id);
  t(`${id} خوانده می‌شود`, inCore || inUi, inCore ? 'core' : inUi ? 'ui' : '✗ هیچ‌کدام');
}

/* ─────────────── ۳) UI بخشِ بین‌المللی را رندر می‌کند ─────────────── */
const priceBlock = uiSrc.slice(uiSrc.indexOf('tara-release__prices'), uiSrc.indexOf('tara-release__form'));
const intBranch = /if \( 'international' === \$key \) :/.test(priceBlock);
t('جدولِ قیمت شاخهٔ بین‌المللی دارد', intBranch);
t(
  'شاخهٔ بین‌المللی `continue` نمی‌شود',
  !/if \( 'international' === \$key \) \{ continue; \} \?>\s*\n\s*<div><strong>/.test(priceBlock),
);

// انتخابگرِ فرم همچنان بین‌المللی را رد می‌کند (عمدی: پرداخت آنلاین ندارد)
const selectLine = uiSrc.split('\n').find((l) => l.includes('name="service"'));
t(
  'انتخابگرِ فرم بین‌المللی را رد می‌کند (پرداختِ آنلاین ندارد)',
  Boolean(selectLine && selectLine.includes("'international' === $key ) { continue; }")),
);

/* ─────────────── ۴) اجرای واقعیِ PHP ─────────────── */
const php = new PhpNode();
const stub = `
function ot_get_option( $k, $d = '' ) {
  $m = array(
    'release_price_song' => '2000000',
    'release_int_single_price' => '8900000',
    'release_int_album_price' => '19900000',
    'release_service_remix' => 'off',
  );
  return isset( $m[ $k ] ) ? $m[ $k ] : $d;
}
function number_format_i18n( $n ) { return (string) $n; }
`;

// فقط تابعِ خالص را بیرون بکش (فایل add_action ندارد، ولی ایزوله امن‌تر است)
const catalogFn = (() => {
  const start = coreSrc.indexOf('function tara_release_catalog(');
  if (start < 0) return '';
  let depth = 0;
  let i = coreSrc.indexOf('{', start);
  const from = i;
  for (; i < coreSrc.length; i++) {
    if (coreSrc[i] === '{') depth++;
    else if (coreSrc[i] === '}') {
      depth--;
      if (depth === 0) {
        i++;
        break;
      }
    }
  }
  return coreSrc.slice(start, i);
})();
t('تابعِ tara_release_catalog استخراج شد', catalogFn.length > 100, `${catalogFn.length} بایت`);

const run = async (code) => {
  let out = '';
  php.onoutput = (x) => { out += x && x.detail !== undefined ? x.detail : String(x); };
  php.onerror = (x) => { out += x && x.detail !== undefined ? x.detail : String(x); };
  await php.run(`<?php ${definedOnce ? '' : stub} ${code}`);
  return out;
};

const scripts = [
  ['قیمتِ آهنگ از تنظیمات', `$c = tara_release_catalog(true); echo 'R' . $c['song']['amount'] . 'R';`, 'R2000000R'],
  ['قیمتِ بین‌المللی «از» دارد', `$c = tara_release_catalog(true); echo 'R' . ( isset($c['international']['from']) ? $c['international']['from'] : 'NONE' ) . 'R';`, 'R8900000R'],
  ['سرویسِ خاموش حذف می‌شود', `$c = tara_release_catalog(); echo 'R' . ( isset($c['remix']) ? 'YES' : 'NO' ) . 'R';`, 'RNOR'],
  ['include_disabled آن را نگه می‌دارد', `$c = tara_release_catalog(true); echo 'R' . ( isset($c['remix']) ? 'YES' : 'NO' ) . 'R';`, 'RYESR'],
  ['بین‌المللی amount صفر می‌ماند (پرداخت ندارد)', `$c = tara_release_catalog(true); echo 'R' . $c['international']['amount'] . 'R';`, 'R0R'],
];

// تعریفِ تابع یک‌بار؛ محیط بینِ runها زنده می‌ماند.
let definedOnce = false;
for (const [name, code, expected] of scripts) {
  const full = definedOnce ? code : `${catalogFn}\n${code}`;
  const out = await run(full);
  definedOnce = true;
  t(name, out === expected, `«${out}»${out === expected ? '' : ` ≠ «${expected}»`}`);
}

console.log(`\n${pass} pass · ${fail} fail`);
process.exit(fail ? 1 : 0);
