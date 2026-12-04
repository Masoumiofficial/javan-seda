/**
 * سنجشِ «تداخلِ زمینه» در سکشنِ آلبوم ۳.۱۷.۲۱
 * ---------------------------------------------------------------
 * ادعای اصلیِ طراحی این است: هیچ پس‌زمینهٔ تازه‌ای ساخته نشده و
 * همه‌چیز از توکن‌های --ab-* می‌آید. این فایل همان ادعا را روی
 * CSSِ واقعی و در دو تم (روشن/شب) عدد می‌کند:
 *
 *   ۱) سطحِ سکشن باید دقیقاً برابر --ab-surface باشد (نه یک رنگ دیگر).
 *   ۲) رنگِ متنِ نامِ آهنگ باید روی آن سطح، کنتراستِ ≥ 4.5 بدهد.
 *   ۳) شمارهٔ ردیف و دکمه‌ها هم ≥ 3 (متنِ درشت‌تر/کمکی).
 *   ۴) در تمِ شب، سطح باید تیره شود و متن روشن — نه برعکس.
 */
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { albumFixture } from './album-fixture.mjs';

const css = fs.readFileSync('taranehyar/css/tara-ui.css', 'utf8');
/* v3.18.1 — سکشن از **کدِ واقعیِ PHP** ساخته می‌شود، نه از
   `preview-album/_section.html` که در .gitignore است و در checkoutِ
   تازه وجود ندارد. */
const section = albumFixture().html;

function build(night) {
  const html = `<!doctype html><html dir="rtl"${night ? ' data-tara-night="1"' : ''}>
  <body class="${night ? 'night' : ''}">${section}</body></html>`;
  const dom = new JSDOM(html, { pretendToBeVisual: true });
  const { document } = dom.window;
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);
  return dom;
}

/* کنتراستِ WCAG 2.1 */
function parseColor(str) {
  const m = String(str).match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
  return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
}
function lum({ r, g, b }) {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function ratio(a, b) {
  const L1 = lum(a), L2 = lum(b);
  return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
}
/* رنگ‌های نیمه‌شفاف (rgba با a<1) باید روی سطحِ جدِ خودشان ترکیب شوند؛
   وگرنه نسبتِ کنتراست اشتباه درمی‌آید (مثلاً پس‌زمینهٔ ۴٪ سفید روی
   کارتِ تیره، اگر شفافیت نادیده گرفته شود، «سفید» حساب می‌شود). */
function composite(fg, bg) {
  if (!fg) return bg;
  const a = fg.a === undefined ? 1 : fg.a;
  if (a >= 1) return fg;
  return {
    r: Math.round(fg.r * a + bg.r * (1 - a)),
    g: Math.round(fg.g * a + bg.g * (1 - a)),
    b: Math.round(fg.b * a + bg.b * (1 - a)),
    a: 1
  };
}

/* سطحِ مؤثرِ یک عنصر: از خودش به بالا، لایه‌ها را روی هم می‌گذارد */
function effectiveBg(el, getComputedStyle) {
  const stack = [];
  let node = el;
  while (node && node.nodeType === 1) {
    const c = parseColor(getComputedStyle(node).backgroundColor);
    if (c && (c.a === undefined || c.a > 0)) stack.push(c);
    if (c && (c.a === undefined || c.a >= 1)) break;
    node = node.parentElement;
  }
  let base = { r: 255, g: 255, b: 255, a: 1 };
  for (let i = stack.length - 1; i >= 0; i--) base = composite(stack[i], base);
  return base;
}

function hexToRgb(h) {
  const m = h.replace('#', '');
  const n = m.length === 3 ? m.split('').map(c => c + c).join('') : m;
  return { r: parseInt(n.slice(0,2),16), g: parseInt(n.slice(2,4),16), b: parseInt(n.slice(4,6),16), a: 1 };
}

let pass = 0, fail = 0;
const t = (name, cond, note = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (note ? ' — ' + note : '')); }
};

for (const night of [false, true]) {
  const tag = night ? 'شب' : 'روشن';
  const dom = build(night);
  const { document, getComputedStyle } = dom.window;
  const sec = document.querySelector('.ty-album');
  t(`[${tag}] سکشن رندر شد`, !!sec);

  const bg = parseColor(getComputedStyle(sec).backgroundColor);
  const expected = night ? { r: 0x22, g: 0x22, b: 0x22, a: 1 } : { r: 255, g: 255, b: 255, a: 1 };
  t(`[${tag}] سطح سکشن = --ab-surface`,
    bg && bg.r === expected.r && bg.g === expected.g && bg.b === expected.b,
    `گرفته شد: ${JSON.stringify(bg)}`);

  const row = document.querySelector('.ty-album__row');
  const name = document.querySelector('.ty-album__name');
  const nameColor = parseColor(getComputedStyle(name).color);
  const r1 = nameColor && bg ? ratio(nameColor, bg) : 0;
  t(`[${tag}] کنتراستِ نام آهنگ ≥ 4.5`, r1 >= 4.5, `ratio=${r1.toFixed(2)}`);

  const no = document.querySelector('.ty-album__no');
  if (no) {
    const noColor = parseColor(getComputedStyle(no).color);
    const noBg = effectiveBg(no, getComputedStyle);
    const r2 = noColor ? ratio(noColor, noBg) : 0;
    t(`[${tag}] کنتراستِ شمارهٔ ردیف ≥ 3`, r2 >= 3, `ratio=${r2.toFixed(2)}`);
  }

  const title = document.querySelector('.ty-album__title');
  const tColor = parseColor(getComputedStyle(title).color);
  const r3 = tColor && bg ? ratio(tColor, bg) : 0;
  t(`[${tag}] کنتراستِ عنوان سکشن ≥ 4.5`, r3 >= 4.5, `ratio=${r3.toFixed(2)}`);

  const dl = document.querySelector('.ty-album__dl--320');
  const dColor = parseColor(getComputedStyle(dl).color);
  const r4 = dColor && bg ? ratio(dColor, bg) : 0;
  t(`[${tag}] کنتراستِ دکمهٔ ۳۲۰ ≥ 4.5`, r4 >= 4.5, `ratio=${r4.toFixed(2)}`);

  /* هیچ رنگی غیر از توکن‌های خانوادهٔ آبی/بنفش نباید در پس‌زمینه باشد */
  const bgImg = getComputedStyle(sec).backgroundImage || 'none';
  t(`[${tag}] سکشن گرادیانِ تمام‌عرض ندارد`, bgImg === 'none', bgImg.slice(0, 60));

  /* شمارشِ ساختاری */
  t(`[${tag}] ۱۰ ردیف`, document.querySelectorAll('.ty-album__row').length === 10);
  t(`[${tag}] ۱۱ دکمهٔ پخش (۱۰ ردیف + همه)`, document.querySelectorAll('[data-tara-track-play]').length === 11);
  t(`[${tag}] ۱۰ لینک ۳۲۰`, document.querySelectorAll('.ty-album__dl--320').length === 10);
  t(`[${tag}] ۱۰ لینک ۱۲۸`, document.querySelectorAll('.ty-album__dl--128').length === 10);

  /* لینک‌ها باید download + آدرسِ https داشته باشند */
  const links = [...document.querySelectorAll('.ty-album__dl')];
  t(`[${tag}] همهٔ لینک‌ها download دارند`, links.every(a => a.hasAttribute('download')));
  t(`[${tag}] همهٔ لینک‌ها https‌اند`, links.every(a => a.getAttribute('href').startsWith('https://')));

  /* RTL */
  t(`[${tag}] جهتِ سکشن rtl است`, getComputedStyle(sec).direction === 'rtl');
}

/* موضوعِ «هم‌خانواده»: ریشهٔ رنگ‌ها یکی است */
const dom = build(false);
const { document, getComputedStyle } = dom.window;
const secAccent = getComputedStyle(document.querySelector('.ty-album__count')).color;
const dlAccent = getComputedStyle(document.querySelector('.ty-album__dl--320')).color;
t('رنگِ تأکیدِ سکشن و دکمهٔ دانلود یکی است', secAccent === dlAccent, `${secAccent} vs ${dlAccent}`);

console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail === 0 ? 0 : 1);
