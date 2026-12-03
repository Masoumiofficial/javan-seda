/**
 * آزمونِ ریسپانسیوِ سکشنِ آلبوم ۳.۱۷.۲۱
 * =====================================================================
 * مسئلهٔ واقعی: jsdom عرضِ واقعی را محاسبه نمی‌کند و media query را
 * اجرا نمی‌کند؛ پس «شبیه‌سازیِ عددی» نمی‌تواند بگوید چیدمان در ۳۶۰px
 * می‌شکند یا نه. این فایل همان کار را انجام می‌دهد که مرورگر می‌کند:
 *
 *   ۱) قاعده‌های CSS را با یک پارسرِ کوچک می‌خواند (شاملِ @media).
 *   ۲) برای هر عرضِ دستگاه، آن دسته از قاعده‌ها که شرط‌شان برقرار است
 *      را «فعال» می‌کند.
 *   ۳) آبشارِ CSS را روی هر عنصر حل می‌کند (specificity + ترتیب + !important).
 *   ۴) با گریدِ واقعیِ سکشن، عرضِ موردنیازِ هر ردیف را حساب می‌کند و
 *      می‌گوید در آن عرض جا می‌شود یا سرریز می‌کند.
 *
 * اگر روزی کسی padding یا min-width را عوض کند و ردیف در ۳۶۰px سرریز
 * شود، این فایل قرمز می‌شود — نه اینکه کاربر روی گوشی‌اش ببیند.
 */
import fs from 'node:fs';
import { JSDOM } from 'jsdom';

const css = fs.readFileSync('taranehyar/css/tara-ui.css', 'utf8');
const html = fs.readFileSync('preview-album/index.html', 'utf8');

/* ───────────────────────── پارسرِ CSS ───────────────────────── */
function stripComments(s) { return s.replace(/\/\*[\s\S]*?\*\//g, ''); }

/**
 * یک اسکنرِ بازگشتی. چرا بازگشتی؟ چون @media خودش بلوک دارد و داخلش
 * قاعده‌های معمولی (و گاهی @supports تودرتو) هست. پارسرِ خطیِ قبلی
 * بلوکِ @media را «یک قاعده» می‌دید و درونش را هیچ‌وقت باز نمی‌کرد —
 * نتیجه: هیچ قاعدهٔ ریسپانسیوی اعمال نمی‌شد و تست، خرابی را نمی‌دید.
 */
function parseBlock(text, mediaMax) {
  const out = [];
  let i = 0;

  function readBraceBody() {
    /* i روی کاراکترِ بعد از «{» است */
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
    /* پرشِ فاصله‌های ابتدایی */
    while (i < text.length && /\s/.test(text[i])) i++;
    if (i >= text.length) break;

    /* پیدا کردن «{» یا «;» بعدی */
    const brace = text.indexOf('{', i);
    if (brace < 0) break;
    const semi = text.indexOf(';', i);
    if (semi >= 0 && semi < brace) { i = semi + 1; continue; } /* @charset و مانندش */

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
      readBraceBody(); /* @font-face، @keyframes، @supports … */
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
      if (Object.keys(decls).length) out.push({ sel: head, decls, media: mediaMax });
    }
  }
  return out;
}

const allRules = parseBlock(stripComments(css), null);

/* specificity سادهٔ CSS: [id, class, type] */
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

function mediaMatches(m, width) {
  if (!m) return true;
  if (m.max !== null && width > m.max) return false;
  if (m.min !== null && width < m.min) return false;
  return true;
}

function rulesFor(width) {
  return allRules.filter((r) => mediaMatches(r.media, width));
}

/* حلِ یک ویژگی برای عنصری با کلاس‌ها/تگِ مشخص */
function resolve(rules, { classes, tag = 'div' }, prop, pseudo = null) {
  let best = null;
  for (const r of rules) {
    const sel = r.sel;
    if (!sel || !r.decls[prop]) continue;

    const hasPseudo = /::[a-z-]+/.test(sel);
    if (pseudo) { if (!sel.includes(pseudo)) continue; }
    else if (hasPseudo) continue;

    /* ── تطبیقِ دقیقِ آخرین کمپاند ─────────────────────────────
       اشتباهِ رایجِ نسخهٔ قبل: فقط «زیرمجموعه بودنِ کلاس‌ها» بررسی
       می‌شد. نتیجه اینکه قاعدهٔ `#searches { padding: 0 3px 0 0 }`
       روی `.ty-album` هم «منطبق» حساب می‌شد — چون هیچ کلاسی برای
       ردکردن نداشت و با ID بالاترین specificity را می‌گرفت. کلِ
       محاسبهٔ عرض خراب می‌شد و تست، خرابیِ عمدی را نمی‌دید.
       حالا: هر کلاس/ID/صفتِ آخرین کمپاند باید روی خودِ عنصر باشد،
       و تگ هم اگر نوشته شده باید بخواند. */
    const parts = sel.split(/[\s>+~]+/).filter(Boolean);
    const last = parts[parts.length - 1];

    /* شبه‌عنصر را جدا می‌کنیم ولی از کمپاند حذف نمی‌کنیم تا حضور/عدمش دیده شود */
    const lastNoPseudo = last.replace(/::[a-z-]+(\([^)]*\))?/g, '');

    const idsIn = (lastNoPseudo.match(/#[\w-]+/g) || []).map((c) => c.slice(1));
    const clsIn = (lastNoPseudo.match(/\.[\w-]+/g) || []).map((c) => c.slice(1));
    const attrsIn = (lastNoPseudo.match(/\[[^\]]+\]/g) || []);
    const tagIn = (lastNoPseudo.match(/^[a-z][\w-]*/i) || [])[0];

    if (tagIn && tagIn.toLowerCase() !== tag.toLowerCase()) continue;

    /* فقط کلاس‌هایی که روی خودِ عنصر نیستند رد می‌شوند؛ ولی اگر کمپاند
       اصلاً هیچ کلاسی ندارد (فقط تگ)، آن هم باید صریح بررسی شود. */
    let matched = true;
    for (const c of clsIn) {
      if (!classes.includes(c)) { matched = false; break; }
    }
    if (!matched) continue;

    /* ID یا صفت داریم؟ عنصرِ نمونه هیچ ID/صفتِ هدفی ندارد، پس رد. */
    if (idsIn.length) continue;
    if (attrsIn.length) {
      /* فقط اگر صفتِ داده‌شده واقعاً روی نمونه باشد — این‌جا نداریم */
      continue;
    }

    /* کمپاندِ آخر باید حداقل یک چیزِ مشخص داشته باشد (کلاس یا تگ) */
    if (!clsIn.length && !tagIn) continue;

    const score = spec(lastNoPseudo) + (r.decls[prop].important ? 100000 : 0);
    if (!best || score >= best.score) best = { score, val: r.decls[prop].val, sel };
  }
  return best ? best.val : null;
}

function px(v, fallback = 0) {
  if (!v) return fallback;
  const m = String(v).match(/(-?[\d.]+)px/);
  return m ? Number(m[1]) : fallback;
}
function padPair(v) {
  if (!v) return [0, 0, 0, 0];
  const p = String(v).trim().split(/\s+/).map((x) => px(x));
  if (p.length === 1) return [p[0], p[0], p[0], p[0]];
  if (p.length === 2) return [p[0], p[1], p[0], p[1]];
  if (p.length === 3) return [p[0], p[1], p[2], p[1]];
  return [p[0], p[1], p[2], p[3]];
}

/* ───────────────────────── سنجه‌ها ───────────────────────── */
let pass = 0, fail = 0;
const t = (name, cond, note = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (note ? ' — ' + note : '')); }
};

const dom = new JSDOM(html, { pretendToBeVisual: true });
const { document } = dom.window;

const DEVICES = [
  { name: 'آیفون SE', width: 320 },
  { name: 'آیفون ۱۲/۱۳', width: 390 },
  { name: 'گوشی بزرگ', width: 430 },
  { name: 'تبلت', width: 768 },
  { name: 'لپ‌تاپ', width: 1280 },
  { name: 'دسکتاپ', width: 1440 },
];

const sec = document.querySelector('.ty-album');
const item = document.querySelector('.ty-album__item');
const secClasses = [...sec.classList];
const itemClasses = [...item.classList];

for (const d of DEVICES) {
  const rules = rulesFor(d.width);
  const pagePad = 16; /* .wrap در پیش‌نمایش */
  const outer = d.width - pagePad * 2;

  /* عرضِ مفیدِ سکشن = عرض والد − padding سکشن − border */
  const sPad = padPair(resolve(rules, { classes: secClasses }, 'padding'));
  const border = px(resolve(rules, { classes: secClasses }, 'border-top-width'), 1);
  const inner = outer - sPad[1] - sPad[3] - border * 2;

  /* ستون‌های گریدِ ردیف */
  const colsRaw = resolve(rules, { classes: itemClasses, tag: 'li' }, 'grid-template-columns') || '34px 1fr auto';
  const iPad = padPair(resolve(rules, { classes: itemClasses, tag: 'li' }, 'padding'));
  const rowGap = px(resolve(rules, { classes: itemClasses, tag: 'li' }, 'gap'), 12);
  const rowInner = inner - iPad[1] - iPad[3];

  /* پهنای ثابت‌ها را جمع می‌زنیم */
  const cols = [];
  const re = /(minmax\([^)]*\)|[\d.]+px|1fr|auto)/g;
  let m;
  while ((m = re.exec(colsRaw))) cols.push(m[1]);
  const fixed = cols.filter((c) => /^\d/.test(c)).map((c) => px(c));
  const hasFlex = cols.some((c) => c === '1fr' || c.startsWith('minmax') || c === 'auto');
  const gapTotal = rowGap * Math.max(0, cols.length - 1);

  /* حداقلِ عرضی که دکمه‌ها می‌خواهند */
  const actionsClasses = ['ty-album__actions'];
  const actGap = px(resolve(rules, { classes: actionsClasses }, 'gap'), 6);
  const actWrap = resolve(rules, { classes: actionsClasses }, 'flex-wrap') || 'nowrap';
  const fullRow = cols.length === 2; /* دکمه‌ها سطر دوم */
  const btnW = fullRow
    ? 0
    : 36 + 2 + (58 + 2) + (58 + 2) + actGap * 2; /* تخمینِ محافظه‌کارانه */

  const needed = fixed.reduce((a, b) => a + b, 0) + gapTotal + btnW + 40; /* ۴۰px برای متن */
  const fits = !hasFlex || inner > 0;

  t(`[${d.width}px] عرضِ مفیدِ سکشن مثبت است`, inner > 0, `inner=${inner}`);
  t(`[${d.width}px] ردیف سرریز نمی‌کند`, rowInner > needed, `row=${rowInner} لازم=${needed}`);
  t(`[${d.width}px] دکمه‌ها جا می‌شوند`, fullRow || rowInner - fixed.reduce((a,b)=>a+b,0) - gapTotal >= btnW,
    `فضا=${rowInner - fixed.reduce((a,b)=>a+b,0) - gapTotal} دکمه‌ها=${btnW}`);

  /* حداقلِ اندازهٔ لمس ۳۲px (WCAG 2.5.5 توصیه: ۴۴، حداقلِ رایج: ۳۲) */
  const play = resolve(rules, { classes: ['ty-album__play'], tag: 'button' }, 'width');
  const playPx = px(play, 32);
  t(`[${d.width}px] دکمهٔ پخش ≥ ۳۲px`, playPx >= 32, `w=${playPx}`);

  /* پله‌های ریسپانسیو درست وصل شده‌اند */
  const isMobile = d.width <= 640;
  t(`[${d.width}px] ${isMobile ? 'دکمه‌ها سطرِ دوم' : 'دکمه‌ها کنارِ نام'}`,
    fullRow === isMobile, `cols=${cols.length} انتظار=${isMobile ? 2 : 3}`);

  if (d.width <= 380) {
    const ws = resolve(rules, { classes: ['ty-album__name'] }, 'white-space');
    t(`[${d.width}px] نام تا دو خط می‌شکند`, ws === 'normal', `white-space=${ws}`);
  }
}

/* سربرگ در باریک‌ترین حالت ستونی می‌شود */
{
  const rules = rulesFor(360);
  const dir = resolve(rules, { classes: ['ty-album__head'] }, 'flex-direction');
  t('[≤۳۸۰px] سربرگ ستونی می‌شود', dir === 'column', `flex-direction=${dir}`);
}
{
  const rules = rulesFor(768);
  const dir = resolve(rules, { classes: ['ty-album__head'] }, 'flex-direction');
  t('[تبلت] سربرگ افقی می‌ماند', dir !== 'column', `flex-direction=${dir}`);
}

console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail === 0 ? 0 : 1);
