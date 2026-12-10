#!/usr/bin/env node
/**
 * آزمونِ ایستای چیدمانِ فهرستِ هنرمندان — v4.1.6
 * =================================================================
 * سه چیز را می‌سنجد که بارِ اول و دوم و سوم اشتباه بودند:
 *   ۱) `<ul>` کلاس دارد (بدونِ کلاس = هیچ قاعده‌ای نمی‌گیرد)
 *   ۲) قاعدهٔ grid در `style.css` است، نه در CSS بحرانی
 *   ۳) CSS بحرانی قاعدهٔ متناقضی برای این کلاس ندارد
 *
 * و یک چیزِ چهارم که در ۴.۱.۵ غایب بود: **جای درست**.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const THEME = path.join(ROOT, 'taranehyar');

let pass = 0, fail = 0;
const t = (n, ok, d = '') => { if (ok) pass++; else fail++; console.log(`${ok ? '✓' : '✗'} ${n}${d ? ` — ${d}` : ''}`); };

const tpl   = fs.readFileSync(path.join(THEME, 'artist-template.php'), 'utf8');
const style = fs.readFileSync(path.join(THEME, 'style.css'), 'utf8');
const crit  = fs.readFileSync(path.join(THEME, 'inc/tara-critical.php'), 'utf8');

t('لیست کلاس ab-artists__list دارد', /<ul class="ab-artists__list">/.test(tpl));

const flat = style.replace(/\n/g, '');
t(
  'style.css قاعدهٔ grid دارد',
  /\.ab-artists__list\{display:grid;grid-template-columns:repeat\(auto-fill,minmax\(/.test(flat),
);
t('گزینهٔ موبایلِ ریز هم هست', /@media \(max-width:520px\)\{\.ab-artists__list\{grid-template-columns:repeat\(auto-fill,minmax\(96px/.test(flat));
t(
  'کارت‌ها حداقل ارتفاع را ندارند (تصویر مربع است)',
  /\.ab-artist__img\{[^}]*aspect-ratio:1\/1/.test(flat) || /\.ab-artist__img\{[^}]*aspect-ratio:1 \/ 1/.test(flat),
);

/* جای درست: قاعده نباید در CSS بحرانی تکرار شود. اگر روزی کسی
   دوباره آن‌جا بنویسد، با style.css ناهم‌خوان می‌شود و همان جهش
   برمی‌گردد — دقیقاً همان چیزی که در ۴.۱.۵ رخ داد. */
t('CSS بحرانی قاعدهٔ متناقض ندارد', !/ab-artists__list/.test(crit));

/* و هیچ قاعده‌ای برای کلاسِ قدیمیِ بی‌مصرف نمانده باشد. */
t('قاعدهٔ مردهٔ ab-artists__grid نمانده', !/ab-artists__grid/.test(crit) && !/ab-artists__grid/.test(flat));

console.log(`\n${pass} pass · ${fail} fail`);
process.exit(fail ? 1 : 0);
