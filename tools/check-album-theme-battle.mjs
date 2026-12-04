/**
 * آزمونِ «نبرد با استایل قالبِ مادر» — ۳.۱۷.۲۱
 * =====================================================================
 * باگی که کاربر روی سایت دید و در پیش‌نمایش دیده نمی‌شد:
 *
 *   HTMLِ تازه می‌آمد، ولی استایلِ سکشن یا به‌کار نمی‌رفت یا قالبِ مادر
 *   بر آن غلبه می‌کرد. نتیجه: جدولِ عمودی و وسط‌چین، دکمه‌های خاکستریِ
 *   پیش‌فرضِ مرورگر، شماره‌های «۱.۱» از مارکرِ <ol>.
 *
 * چرا پیش‌نمایشِ قبلی این را نشان نمی‌داد؟
 *   چون فقط `tara-ui.css` را بار می‌کرد، نه `style.min.css` قالب. در
 *   دنیایِ واقعی هر دو با هم هستند و قالب قاعده‌هایی مثل
 *   `.single_content_box li { list-style: inherit }` دارد.
 *
 * این فایل همان ترکیب را می‌سازد (سکشن داخلِ .single_content_box با
 * style.min.cssِ واقعی) و می‌سنجد که استایلِ درون‌خطیِ سکشن برنده است.
 */
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { albumFixture } from './album-fixture.mjs';

const css = fs.readFileSync('taranehyar/css/style.min.css', 'utf8');

/* v3.18.1 — `preview-album/index.html` در .gitignore است و وجود ندارد.
   سند را از فیکسچرِ ساخته‌شده از PHPِ واقعی می‌سازیم؛ وابستگی به
   build artifactِ حذف‌شده کامل برداشته شد. */
const SECTION_HTML = albumFixture().html;

let pass = 0, fail = 0;
const t = (name, cond, note = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (note ? ' — ' + note : '')); }
};

for (const night of [false, true]) {
  const tag = night ? 'شب' : 'روشن';

  /* سندِ مصنوعی: قالبِ مادر + سکشنِ آلبوم داخلِ ظرفِ واقعیِ صفحهٔ آهنگ */
  const section = SECTION_HTML;
  const doc = `<!doctype html><html dir="rtl"${night ? ' data-tara-night="1"' : ''}>
    <head><style>${css}</style></head>
    <body class="${night ? 'night' : ''}">
      <div class="single_content_box">${section}</div>
    </body></html>`;

  const dom = new JSDOM(doc, { pretendToBeVisual: true });
  const { document, getComputedStyle } = dom.window;
  const g = (sel, prop) => {
    const el = document.querySelector(sel);
    return el ? getComputedStyle(el).getPropertyValue(prop) : null;
  };

  t(`[${tag}] سکشن رندر شد`, !!document.querySelector('.ty-album'));
  t(`[${tag}] استایلِ درون‌خطی در HTML هست`,
    document.querySelectorAll('style.ty-album__style').length === 1);

  /* ── سکشن: باید بلوکِ راست‌چینِ قاب‌دار باشد، نه متنِ وسط‌چین ── */
  t(`[${tag}] سکشن block است`, g('.ty-album', 'display') === 'block',
    g('.ty-album', 'display'));
  t(`[${tag}] سکشن rtl است`, g('.ty-album', 'direction') === 'rtl');
  t(`[${tag}] سکشن قاب دارد`,
    parseFloat(g('.ty-album', 'border-top-width')) >= 1,
    g('.ty-album', 'border-top-width'));
  t(`[${tag}] سکشن گوشهٔ گرد دارد`,
    parseFloat(g('.ty-album', 'border-top-left-radius')) >= 10,
    g('.ty-album', 'border-top-left-radius'));

  /* ── جدول: چیدمانِ واقعیِ جدولی ── */
  t(`[${tag}] جدول ۱۰۰٪ عرض دارد`, g('table.ty-album__table', 'width') === '100%',
    g('table.ty-album__table', 'width'));
  t(`[${tag}] table-layout: fixed`,
    g('table.ty-album__table', 'table-layout') === 'fixed',
    g('table.ty-album__table', 'table-layout'));
  t(`[${tag}] border-collapse: collapse`,
    g('table.ty-album__table', 'border-collapse') === 'collapse');

  /* ── سلول‌ها: فاصلهٔ داخلی نباید صفر شود (باگِ specificity) ── */
  const cellPad = g('.ty-album__cell-name', 'padding-top');
  t(`[${tag}] سلولِ نام فاصلهٔ داخلی دارد`,
    parseFloat(cellPad) >= 6, `padding-top=${cellPad}`);

  /* ── ردیف‌ها: هیچ مارکر لیستی نباید داشته باشند ── */
  t(`[${tag}] ردیف list-style ندارد`,
    (g('.ty-album__row', 'list-style-type') || 'none') === 'none',
    g('.ty-album__row', 'list-style-type'));
  t(`[${tag}] ردیف table-row است`,
    g('.ty-album__row', 'display') === 'table-row',
    g('.ty-album__row', 'display'));

  /* ── دکمهٔ پخش: دایرهٔ آبی، نه دکمهٔ خاکستریِ مرورگر ── */
  const pw = parseFloat(g('.ty-album__play', 'width'));
  t(`[${tag}] دکمهٔ پخش عرض ثابت دارد`, pw >= 30, `width=${pw}px`);
  t(`[${tag}] دکمهٔ پخش گرد است`,
    parseFloat(g('.ty-album__play', 'border-top-left-radius')) > 10,
    g('.ty-album__play', 'border-top-left-radius'));
  const pbg = g('.ty-album__play', 'background-image');
  t(`[${tag}] دکمهٔ پخش پس‌زمینهٔ مرورگر ندارد`,
    !pbg || pbg === 'none', pbg && pbg.slice(0, 40));

  /* ── «پخش همه»: کپسولِ گرادیانی، نه دکمهٔ خاکستری ── */
  const pab = g('.ty-album__playall', 'background-image') || '';
  t(`[${tag}] «پخش همه» گرادیان دارد`,
    pab.includes('gradient'), pab.slice(0, 40));
  t(`[${tag}] «پخش همه» کپسولی است`,
    g('.ty-album__playall', 'border-top-left-radius') === '999px',
    g('.ty-album__playall', 'border-top-left-radius'));

  /* ── شمارشِ ساختاری ── */
  t(`[${tag}] ۱۰ ردیف`, document.querySelectorAll('.ty-album__row').length === 10);
  t(`[${tag}] ۱۰ دکمهٔ پخش`, document.querySelectorAll('.ty-album__play').length === 10);
  t(`[${tag}] ۱۰ لینک ۳۲۰`, document.querySelectorAll('.ty-album__dl--320').length === 10);
  t(`[${tag}] ۱۰ لینک ۱۲۸`, document.querySelectorAll('.ty-album__dl--128').length === 10);

  /* ── سربرگ ── */
  t(`[${tag}] سربرگ flex است`,
    g('.ty-album__head', 'display') === 'flex',
    g('.ty-album__head', 'display'));
}

console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail === 0 ? 0 : 1);
