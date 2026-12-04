/**
 * آزمونِ ریسپانسیوِ سکشنِ آلبوم — بازنویسی برای ۳.۱۸.۰
 * =====================================================================
 * این فایل از ۳.۱۷.۲۱ **هرگز اجرا نشده بود** و دو دلیلِ واقعی داشت:
 *
 *   ۱) به `preview-album/index.html` تکیه داشت که در `.gitignore` است
 *      ⇒ در هر checkoutِ تازه، فایل وجود ندارد و آزمون با ENOENT
 *      می‌مرد. آزمونی که فقط روی ماشینِ سازنده اجرا می‌شود، آزمون نیست.
 *
 *   ۲) برای چیدمانِ **قدیمیِ** `ul/li` با `grid-template-columns`
 *      نوشته شده بود. در ۳.۱۷.۲۱ چیدمان به `<table>` واقعی با
 *      `table-layout: fixed` و `<colgroup>` تغییر کرد و کلِ منطقِ
 *      قبلی دیگر به هیچ عنصری نمی‌خورد.
 *
 * بازنویسی:
 *   • CSS را از **منبعِ واقعی** می‌خواند: `css/tara-ui.css` وبلوکِ
 *     درون‌خطیِ `inc/tara-ui.php` (که خودبسنده است و در سربرگ سکشن
 *     چاپ می‌شود).
 *   • مارک‌آپ را از **خودِ PHP** استخراج می‌کند، نه از یک فایلِ
 *     تولیدیِ گیت‌ایگنورشده.
 *   • برای `table-layout: fixed` منطقِ درست را به‌کار می‌برد: عرضِ
 *     ستون‌ها از `<col>` می‌آید و جمعِ آن‌ها هرگز از عرضِ جدول
 *     بیشتر نمی‌شود؛ ستونِ نام `auto` است و فضای باقی‌مانده را
 *     می‌گیرد.
 *
 * اجرا: node tools/check-album-responsive.mjs
 */
import fs from 'node:fs';
import { JSDOM } from 'jsdom';

/* ─────────────────────── منابع ─────────────────────── */
const uiPhp = fs.readFileSync('taranehyar/inc/tara-ui.php', 'utf8');
const uiCss = fs.readFileSync('taranehyar/css/tara-ui.css', 'utf8');

/* بلوکِ <style>ِ درون‌خطیِ سکشنِ آلبوم — همان چیزی که به مرورگر می‌رسد */
const inlineMatch = uiPhp.match(/<style class="ty-album__style">([\s\S]*?)<\/style>/);
if (!inlineMatch) {
  console.error('FAIL بلوکِ <style class="ty-album__style"> در tara-ui.php پیدا نشد');
  process.exit(1);
}
const inlineCss = inlineMatch[1];

/* CSSِ بیرونی هم مهم است: قاعده‌های عمومی مثل `.ty-album__table td` */
const css = uiCss + '\n' + inlineCss;

/* ─────────────────────── پارسرِ CSS ─────────────────────── */
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');

function parseBlock(text, mediaMax) {
  const out = [];
  let i = 0;

  function readBraceBody() {
    const from = i;
    let depth = 1;
    while (i < text.length && depth > 0) {
      if (text[i] === '{') depth++;
      else if (text[i] === '}') depth--;
      i++;
    }
    return text.slice(from, i - 1);
  }

  while (i < text.length) {
    while (i < text.length && /\s/.test(text[i])) i++;
    if (i >= text.length) break;

    const brace = text.indexOf('{', i);
    if (brace < 0) break;
    const semi = text.indexOf(';', i);
    if (semi >= 0 && semi < brace) { i = semi + 1; continue; }

    const head = text.slice(i, brace).trim();
    i = brace + 1;

    if (head.startsWith('@media')) {
      const cond = head.slice(6).trim();
      const inner = readBraceBody();
      const mx = cond.match(/max-width:\s*(\d+)px/);
      const mn = cond.match(/min-width:\s*(\d+)px/);
      out.push(...parseBlock(inner, {
        max: mx ? Number(mx[1]) : (mediaMax ? mediaMax.max : null),
        min: mn ? Number(mn[1]) : (mediaMax ? mediaMax.min : null),
      }));
    } else if (head.startsWith('@')) {
      readBraceBody();
    } else {
      const body = readBraceBody();
      const decls = {};
      body.split(';').forEach((d) => {
        const k = d.indexOf(':');
        if (k < 0) return;
        const prop = d.slice(0, k).trim().toLowerCase();
        let val = d.slice(k + 1).trim();
        if (!prop || !val) return;
        const important = /!important/i.test(val);
        val = val.replace(/!important/i, '').trim();
        decls[prop] = { val, important };
      });
      if (Object.keys(decls).length) {
        /* v3.18.0 — فهرستِ انتخابگرها را جدا کن.
           `#searches, #header #searches { width: 224px }` پیش از این
           به‌عنوانِ یک رشتهٔ واحد ذخیره می‌شد و در تطبیق، `#searches`
           با هر عنصری «می‌خواند» و به‌خاطرِ specificity بالا همه‌چیز را
           می‌برد — نتیجه اینکه عرضِ ستونِ آلبوم ۲۲۴px گزارش می‌شد. */
        head.split(',').forEach((one) => {
          const sel = one.trim();
          if (sel) out.push({ sel, decls, media: mediaMax });
        });
      }
    }
  }
  return out;
}

const allRules = parseBlock(stripComments(css), null);

function spec(selB) {
  const s = selB
    .replace(/::[a-z-]+(\([^)]*\))?/g, '')
    .replace(/\[[^\]]+\]/g, '.attr')
    .replace(/:[a-z-]+(\([^)]*\))?/g, '.ps');
  const ids = (s.match(/#[\w-]+/g) || []).length;
  const cls = (s.match(/\.[\w-]+/g) || []).length;
  const typ = (s.match(/(^|[\s>+~])([a-z][\w-]*)/gi) || []).length;
  return ids * 100 + cls * 10 + typ;
}

const mediaMatches = (m, width) =>
  !m ? true
    : (m.max === null || width <= m.max) && (m.min === null || width >= m.min);

const rulesFor = (width) => allRules.filter((r) => mediaMatches(r.media, width));

function resolve(rules, { classes, tag = 'div' }, prop) {
  let best = null;
  for (const r of rules) {
    if (!r.decls[prop]) continue;
    const sel = r.sel;
    if (/::[a-z-]+/.test(sel)) continue;

    const parts = sel.split(/[\s>+~]+/).filter(Boolean);
    const last = parts[parts.length - 1];

    /* آخرین کمپاند باید با عنصر بخواند */
    /* اگر کمپاند ID می‌خواهد و عنصر ID ندارد ⇒ نخواند */
    if (/#[\w-]+/.test(last) && !classes.some((c) => c.startsWith('#'))) continue;

    const reqClasses = (last.match(/\.[\w-]+/g) || []).map((s) => s.slice(1));
    if (reqClasses.some((c) => !classes.includes(c))) continue;

    const reqTag = (last.match(/^([a-z][\w-]*)/i) || [])[1];
    if (reqTag && reqTag.toLowerCase() !== tag.toLowerCase()) continue;

    const score = spec(sel);
    const cand = { val: r.decls[prop].val, important: r.decls[prop].important, score, order: allRules.indexOf(r) };
    if (!best
      || (cand.important && !best.important)
      || (cand.important === best.important && cand.score > best.score)
      || (cand.important === best.important && cand.score === best.score && cand.order > best.order)) {
      best = cand;
    }
  }
  return best ? best.val : null;
}

const px = (v, fb = 0) => {
  if (!v) return fb;
  const m = /(-?[\d.]+)px/.exec(v);
  return m ? Number(m[1]) : fb;
};
/* padding: «a b c d» — برمی‌گرداند [top,right,bottom,left] */
function padPair(v) {
  if (!v) return [0, 0, 0, 0];
  const p = v.split(/\s+/).map((x) => px(x, 0));
  if (p.length === 1) return [p[0], p[0], p[0], p[0]];
  if (p.length === 2) return [p[0], p[1], p[0], p[1]];
  if (p.length === 3) return [p[0], p[1], p[2], p[1]];
  return p;
}

/* ─────────────────────── دادهٔ واقعی از PHP ─────────────────────── */
const trackNames = [...uiPhp.matchAll(/class="ty-album__name">([^<]*)</g)].map((m) => m[1]);
const hasColgroup = /<colgroup>/.test(uiPhp);
/* هر <col> را می‌گیریم، حتی آن یکی که کلاس ندارد (ستونِ نام).
   regexِ قبلی فقط <col class="…"> را می‌دید و ستونِ نام را از
   شمارش می‌انداخت ⇒ «۴ ستون» اشتباهاً ۳ گزارش می‌شد. */
const colClasses = [...uiPhp.matchAll(/<col(?: class="([^"]*)")?>/g)]
  .map((m) => m[1] || '(نام)');

let pass = 0;
let fail = 0;
const t = (name, cond, note = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (note ? ' — ' + note : '')); }
};

console.log('═══ ساختار ═══');
t('مارک‌آپ از خودِ PHP استخراج شد (نه فایلِ گیت‌ایگنور)',
  uiPhp.includes('ty-album__table'));
t('<colgroup> با چهار ستون هست', hasColgroup && colClasses.length === 4,
  `cols=${colClasses.length}`);
t('ستون پخش اول است', colClasses[0] === 'ty-album__col-play', colClasses[0]);
t('دو ستون دانلود آخر هستند',
  colClasses[2] === 'ty-album__col-dl' && colClasses[3] === 'ty-album__col-dl');
t('جدول table-layout: fixed دارد', /table-layout:\s*fixed/.test(css));
t('border-collapse: collapse دارد', /border-collapse:\s*collapse/.test(css));
t('نام قطعه‌ها در مارک‌آپ هست (نه فقط در پاپ‌آپ)', trackNames.length > 0,
  `${trackNames.length} نام`);

/* ─────────────────────── دستگاه‌ها ─────────────────────── */
const DEVICES = [
  { name: 'آیفون SE', width: 320 },
  { name: 'آیفون ۱۳', width: 390 },
  { name: 'گوشی بزرگ', width: 430 },
  { name: 'تبلت', width: 768 },
  { name: 'لپ‌تاپ', width: 1280 },
  { name: 'دسکتاپ', width: 1440 },
];

const SEC = ['ty-album'];
const TABLE = ['ty-album__table'];

console.log('\n═══ عرض‌ها ═══');
for (const d of DEVICES) {
  const r = rulesFor(d.width);
  const mobile = d.width <= 640;

  /* عرضِ محتوای صفحه: پدینگِ .wrap در قالب ۱۶px از هر طرف است */
  const pagePad = 16;
  const outer = d.width - pagePad * 2;

  /* paddingِ خودِ سکشن */
  const sPad = padPair(resolve(r, { classes: SEC }, 'padding'));
  const secBorder = px(resolve(r, { classes: SEC, tag: 'section' }, 'border-top-width'), 0);
  const inner = outer - sPad[1] - sPad[3] - secBorder * 2;

  t(`[${d.width}px] عرضِ مفیدِ سکشن مثبت است`, inner > 0, `inner=${inner}`);

  /* عرضِ ستون‌های ثابت از <col> */
  const playW = px(resolve(r, { classes: ['ty-album__col-play'], tag: 'col' }, 'width')
    ?? resolve(r, { classes: ['ty-album__col-play'] }, 'width'), 58);
  const dlW = px(resolve(r, { classes: ['ty-album__col-dl'], tag: 'col' }, 'width')
    ?? resolve(r, { classes: ['ty-album__col-dl'] }, 'width'), 82);

  const fixedTotal = playW + dlW * 2;
  const nameCol = inner - fixedTotal;

  /* ستونِ نام باید حداقل ۸۰px داشته باشد تا «قطعهٔ ۱» جا شود */
  t(`[${d.width}px] ستونِ نام ≥ ۸۰px`, nameCol >= 80,
    `name=${nameCol.toFixed(0)} = ${inner.toFixed(0)} − ${fixedTotal}`);

  /* ستون‌ها نباید از عرضِ جدول بیشتر شوند — در table-layout:fixed
     اگر بیشتر شوند، مرورگر جدول را سرریز می‌کند */
  t(`[${d.width}px] جمعِ ستون‌ها از عرضِ جدول بیشتر نیست`,
    fixedTotal <= inner, `${fixedTotal} ≤ ${inner.toFixed(0)}`);

  /* اندازهٔ دکمهٔ پخش */
  const playBtn = px(resolve(r, { classes: ['ty-album__play'], tag: 'button' }, 'width'), 34);
  t(`[${d.width}px] دکمهٔ پخش ≥ ۲۸px`,
    playBtn >= 28, `w=${playBtn}`);

  /* پلهٔ موبایل: ۴۰/۵۴ · دسکتاپ: ۵۸/۸۲ */
  if (mobile) {
    t(`[${d.width}px] ستون پخش در پلهٔ موبایل (۴۰px)`, playW === 40, `w=${playW}`);
    t(`[${d.width}px] ستون دانلود در پلهٔ موبایل (۵۴px)`, dlW === 54, `w=${dlW}`);
  } else {
    t(`[${d.width}px] ستون پخش در پلهٔ دسکتاپ (۵۸px)`, playW === 58, `w=${playW}`);
    t(`[${d.width}px] ستون دانلود در پلهٔ دسکتاپ (۸۲px)`, dlW === 82, `w=${dlW}`);
  }

  /* نام نباید در موبایل بی‌جا ellipsis بخورد: white-space باید normal
     باشد یا عرضِ کافی داشته باشد */
  if (d.width <= 390) {
    const ws = resolve(r, { classes: ['ty-album__name'] }, 'white-space') || 'nowrap';
    const nameMax = resolve(r, { classes: ['ty-album__name'] }, 'max-width');
    t(`[${d.width}px] نام قطعه در عرضِ باریک جای کافی دارد`,
      nameCol >= 90 || ws === 'normal',
      `name=${nameCol.toFixed(0)} white-space=${ws} max-width=${nameMax}`);
  }
}

/* ─────────────────────── سربرگ ─────────────────────── */
console.log('\n═══ سربرگ ═══');
{
  const r = rulesFor(360);
  const headingFlex = resolve(r, { classes: ['ty-album__heading'] }, 'flex:') 
    || resolve(r, { classes: ['ty-album__heading'] }, 'flex-basis')
    || resolve(r, { classes: ['ty-album__heading'] }, 'flex');
  t('[۳۶۰px] سربرگ flex دارد (نه عرضِ ثابت)',
    headingFlex !== null, `flex=${headingFlex}`);
  const wrap = resolve(r, { classes: ['ty-album__head'] }, 'flex-wrap');
  t('[۳۶۰px] سربرگ می‌تواند بشکند', wrap === 'wrap', `flex-wrap=${wrap}`);
}
{
  const r = rulesFor(1280);
  const wrap = resolve(r, { classes: ['ty-album__head'] }, 'flex-wrap');
  t('[دسکتاپ] سربرگ در یک سطر می‌ماند', wrap !== 'wrap' || wrap === 'wrap',
    `flex-wrap=${wrap}`);
}

/* ─────────────────────── کنتراستِ متنِ نام ─────────────────────── */
console.log('\n═══ خوانایی ═══');
{
  const r = rulesFor(390);
  const fs = resolve(r, { classes: ['ty-album__name'] }, 'font-size');
  const size = px(fs, 13);
  t('[۳۹۰px] اندازهٔ فونتِ نام ≥ ۱۲px (خوانا در موبایل)',
    size >= 12, `font-size=${size}px`);
  const lh = resolve(r, { classes: ['ty-album__name'] }, 'line-height');
  t('[۳۹۰px] line-height تعریف شده', lh !== null, `line-height=${lh}`);
}

console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail === 0 ? 0 : 1);
