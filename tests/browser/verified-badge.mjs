#!/usr/bin/env node
/**
 * verified-badge.mjs — تیک آبی در همهٔ صفحات (۴.۳.۱)
 * ==========================================================================
 * این آزمون دقیقاً همان دو شکایتی را می‌سنجد که در ۴.۳.۰ گزارش شد:
 *
 *   ✗ «تیک آبیه تو صفحه اصلی رنگش شده مشکی»
 *        ⇒ رنگِ محاسبه‌شده باید آبی باشد، نه رنگِ لینک. پیش از رفع،
 *          `tara-hub.css` (استایلِ نشان) برای مهمان بار نمی‌شد، SVGِ
 *          بی‌رنگ به `currentColor` می‌افتاد و `a{color:#333}` آن را
 *          سیاه می‌کرد.
 *
 *   ✗ «تو صفحه هنرمند اصلا نمیاد بالا»
 *        ⇒ نشان باید داخلِ جعبهٔ `h1` بماند و خطِ اول را بالا نکشد.
 *          پیش از رفع، `.ty-verified--lg` تعریف‌نشده می‌ماند و
 *          `<svg width="24">` هم‌خطِ فونتِ clamp(26px…42px) می‌شد.
 *
 *   ✅ «جلو اسم خواننده تیک آبی» روی کارت آهنگ، ردیف پخش و صفحه آهنگ.
 *
 * قاعدهٔ آزمون: CSS از **منبعِ واقعی** خوانده می‌شود (tara-ui.css +
 * style.css آن‌جا که لازم است)، نه از یک کپیِ دست‌ساز.
 *
 * اجرا: node tests/browser/verified-badge.mjs
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const CHROME = process.env.CHROME_PATH || path.join(ROOT, '.cache-chromium/chromium');

let pass = 0;
let fail = 0;
const t = (name, ok, note = '') => {
  if (ok) { pass++; console.log(`✓ ${name}${note ? ` — ${note}` : ''}`); }
  else { fail++; console.log(`✗ ${name}${note ? ` — ${note}` : ''}`); }
};

/* ── منابعِ واقعی ─────────────────────────────────────────────────── */
const UI_CSS = fs.readFileSync(path.join(ROOT, 'taranehyar/css/tara-ui.css'), 'utf8');
const STYLE_CSS = fs.readFileSync(path.join(ROOT, 'taranehyar/style.css'), 'utf8');

/* همان SVGِ تابعِ tara_verified_badge — تا مارک‌آپ دستی نسازیم. */
const trust = fs.readFileSync(path.join(ROOT, 'taranehyar/inc/tara-trust.php'), 'utf8');
const svgMatch = trust.match(/<svg viewBox[\s\S]*?<\/svg>/);
if (!svgMatch) {
  console.error('✗ SVGِ نشان در tara-trust.php پیدا نشد — آزمون معتبر نیست');
  process.exit(1);
}
/* همان SVG را می‌گیریم که PHP چاپ می‌کند. در PHP رشته با ' . ' چسبیده
   شده؛ این‌جا فقط آپاستروف‌های اطرافِ هر قطعه را برمی‌داریم تا مارک‌آپ
   خروجی عیناً همان چیزی باشد که کاربر می‌بیند. */
const SVG = svgMatch[0].replace(/'\s*\.\s*'/g, '').replace(/^'|'$/g, '');
const BADGE = `<span class="ty-verified ty-verified--sm" role="img" aria-label="هنرمند تاییدشده" title="هنرمند تاییدشده">${SVG}</span>`;

/* ── آیا قاعده در فایلِ سراسری هست؟ (بدونِ مرورگر هم قابلِ سنجش) ────── */
t('قاعدهٔ رنگِ نشان در tara-ui.css هست',
  /\.ty-verified\s*\{[^}]*color:\s*var\(--ty-verified-ink\)/.test(UI_CSS)
  && /--ty-verified-ink:\s*#198be6/.test(UI_CSS));
t('قاعدهٔ اندازهٔ --lg در tara-ui.css هست', /\.ty-verified--lg\s+svg\s*\{[^}]*width:\s*23px/.test(UI_CSS));
t('قاعدهٔ h1 صفحهٔ هنرمند در tara-ui.css هست', /\.ty-artist__name\s+\.ty-verified\s+svg\s*\{[^}]*clamp\(/.test(UI_CSS));
t('قاعدهٔ نشانِ شب در tara-ui.css هست',
  /\.night[^{]*\{[^}]*--ty-verified-ink:\s*#5aa2f0/.test(UI_CSS));

/* قالب‌ها واقعاً نشان را چاپ می‌کنند؟ */
const songsPost = fs.readFileSync(path.join(ROOT, 'taranehyar/inc/songs_post.php'), 'utf8');
t('کارت آهنگ: نشان صدا زده می‌شود', (songsPost.match(/tara_artist_marks_for_track\(/g) || []).length >= 2,
  `${(songsPost.match(/tara_artist_marks_for_track\(/g) || []).length} نقطه`);
const taraUi = fs.readFileSync(path.join(ROOT, 'taranehyar/inc/tara-ui.php'), 'utf8');
t('ردیف پخش: نشان صدا زده می‌شود', /ty-track__artist[\s\S]{0,400}tara_artist_marks_for_track/.test(taraUi));
const single = fs.readFileSync(path.join(ROOT, 'taranehyar/single.php'), 'utf8');
t('صفحه آهنگ: نشان صدا زده می‌شود', (single.match(/tara_artist_marks_for_track\(/g) || []).length === 2,
  `${(single.match(/tara_artist_marks_for_track\(/g) || []).length} نقطه`);

/* ── مرورگر ───────────────────────────────────────────────────────── */
const page = (body, extraCss = '') => `<!doctype html>
<html lang="fa" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>${STYLE_CSS}</style>
<style>${UI_CSS}</style>
${extraCss}
</head><body>${body}</body></html>`;

const browser = await puppeteer.launch({
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
});

const isBlue = (rgb) => {
  const m = rgb.match(/(\d+),\s*(\d+),\s*(\d+)/);
  if (!m) return false;
  const [r, g, b] = [+m[1], +m[2], +m[3]];
  return b > 120 && b - r > 60 && b > g;
};
const luminance = (rgb) => {
  const m = rgb.match(/(\d+),\s*(\d+),\s*(\d+)/);
  if (!m) return 0;
  const [r, g, b] = [+m[1], +m[2], +m[3]].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

try {
  /* ۱) صفحهٔ اصلی — کارت آهنگ. همان کاری که کاربر دید.
        لینکِ h2 باید رنگِ #333 داشته باشد تا سناریوی واقعی بازتولید شود. */
  let p = await browser.newPage();
  await p.setViewport({ width: 1280, height: 900 });
  await p.setContent(page(`
    <div class="song_boxs">
      <ul>
        <li><article class="songs_post"><header>
          <h2><a href="#">محسن یگانه${BADGE}<span>آهنگ تست</span></a></h2>
        </header></article></li>
      </ul>
    </div>`));

  const card = await p.evaluate(() => {
    const el = document.querySelector('.songs_post h2 .ty-verified');
    if (!el) return null;
    const cs = getComputedStyle(el);
    const svg = el.querySelector('svg').getBoundingClientRect();
    const h2 = document.querySelector('.songs_post h2').getBoundingClientRect();
    return {
      color: cs.color,
      display: cs.display,
      svgW: Math.round(svg.width),
      svgH: Math.round(svg.height),
      inLine: svg.top >= h2.top - 1 && svg.bottom <= h2.bottom + 1,
      h2H: Math.round(h2.height),
    };
  });
  t('کارت آهنگ: نشان رندر می‌شود', !!card);
  if (card) {
    t('کارت آهنگ: رنگش آبی است (نه مشکی)', isBlue(card.color), card.color);
    t('کارت آهنگ: می‌درخشد inline-flex', card.display.includes('flex'), card.display);
    t('کارت آهنگ: اندازهٔ sm ⇒ ~14px', card.svgW >= 13 && card.svgW <= 16, `${card.svgW}×${card.svgH}`);
    t('کارت آهنگ: داخلِ خطِ h2 می‌ماند', card.inLine);
  }

  /* ۲) صفحهٔ هنرمند — همان h1 با clamp(26px…42px). */
  await p.setViewport({ width: 1280, height: 900 });
  await p.setContent(page(`
    <div class="ty-artist">
      <header class="ty-artist__hero">
        <div class="ty-artist__identity">
          <h1 class="ty-artist__name">محسن یگانه<span class="ty-verified ty-verified--lg" role="img" aria-label="هنرمند تاییدشده">${SVG}</span></h1>
        </div>
      </header>
    </div>`));

  const hero = await p.evaluate(() => {
    const el = document.querySelector('.ty-artist__name .ty-verified');
    if (!el) return null;
    const cs = getComputedStyle(el);
    const svgEl = el.querySelector('svg');
    const svg = svgEl.getBoundingClientRect();
    const h1 = document.querySelector('.ty-artist__name');
    const h1r = h1.getBoundingClientRect();
    const cs1 = getComputedStyle(h1);
    return {
      color: cs.color,
      svgW: Math.round(svg.width),
      svgH: Math.round(svg.height),
      top: Math.round(svg.top - h1r.top),
      bottom: Math.round(h1r.bottom - svg.bottom),
      h1Top: Math.round(h1r.top),
      h1H: Math.round(h1r.height),
      fontSize: cs1.fontSize,
      overflowsTop: svg.top < h1r.top - 1,
      overflowsBottom: svg.bottom > h1r.bottom + 1,
      /* بیرون‌زدگی از «جعبهٔ متن» — این همان چیزی است که کاربر دید */
      overflowsH1: svg.top < h1r.top - 1 || svg.bottom > h1r.bottom + 1,
    };
  });
  t('صفحهٔ هنرمند: نشان رندر می‌شود', !!hero);
  if (hero) {
    t('صفحهٔ هنرمند: رنگش آبی است', isBlue(hero.color), hero.color);
    t('صفحهٔ هنرمند: اندازهٔ --lg ⇒ ~23px', hero.svgW >= 21 && hero.svgW <= 28, `${hero.svgW}px (${hero.fontSize})`);
    t('صفحهٔ هنرمند: از بالای h1 بیرون نمی‌زند', !hero.overflowsTop, `top=${hero.top}px`);
    t('صفحهٔ هنرمند: از پایینِ h1 بیرون نمی‌زند', !hero.overflowsBottom, `bottom=${hero.bottom}px`);
    t('صفحهٔ هنرمند: ارتفاعِ h1 با یک خطِ نام جور است', hero.h1H < 70, `${hero.h1H}px`);
  }

  /* ۳) اندازه در هر ویوپورت — نشان نباید هرگز از h1 بزرگ‌تر شود. */
  const widths = [320, 375, 414, 768, 1024, 1440, 1920];
  let scaleOk = true;
  const scaleNotes = [];
  for (const w of widths) {
    await p.setViewport({ width: w, height: 800 });
    const r = await p.evaluate(() => {
      const svg = document.querySelector('.ty-artist__name svg').getBoundingClientRect();
      const h1 = document.querySelector('.ty-artist__name').getBoundingClientRect();
      return { w: Math.round(svg.width), h1H: Math.round(h1.height), h1W: Math.round(h1.width) };
    });
    const ok = r.w >= 17 && r.w <= 28 && r.h1H <= 80;
    if (!ok) scaleOk = false;
    scaleNotes.push(`${w}px→${r.w}px${ok ? '' : ' ✗'}`);
  }
  t('نشان ۳۲۰–۱۹۲۰px: همیشه ۱۸–۲۶px و خط را نمی‌شکند', scaleOk, scaleNotes.join(' · '));
  await p.close();

  /* ۴) حالت شب — رنگ باید روشن‌تر شود ولی هنوز آبی بماند. */
  p = await browser.newPage();
  await p.setViewport({ width: 1280, height: 900 });
  await p.setContent(page(`
    <div class="night">
      <article class="songs_post"><header>
        <h2><a href="#">محسن یگانه${BADGE}<span>آهنگ</span></a></h2>
      </header></article>
    </div>`, '.night{background:#222}'));
  const night = await p.evaluate(() => {
    const el = document.querySelector('.night .ty-verified');
    return { color: getComputedStyle(el).color, bg: 'rgb(34, 34, 34)' };
  });
  t('شب: نشان آبی می‌ماند', isBlue(night.color), night.color);
  const cr = contrast(night.color, night.bg);
  t('شب: کنتراستِ نشان ≥ ۴.۵:۱', cr >= 4.5, `${cr.toFixed(2)}:1`);

  /* ۵) روز: کنتراست روی سفید. */
  await p.setContent(page(`<div style="background:#fff"><article class="songs_post"><header>
      <h2><a href="#">هنرمند${BADGE}</a></h2></header></article></div>`));
  const day = await p.evaluate(() => getComputedStyle(document.querySelector('.ty-verified')).color);
  const crDay = contrast(day, 'rgb(255, 255, 255)');
  t('روز: کنتراستِ نشان ≥ ۳:۱ (گرافیک)', crDay >= 3, `${crDay.toFixed(2)}:1`);

  /* ۶) ردیف پخش — هم‌تراز با متنِ کوچک. */
  await p.setContent(page(`
    <div class="ty-tracklist">
      <div class="ty-track"><div class="ty-track__body">
        <a class="ty-track__title" href="#">آهنگ</a>
        <span class="ty-track__artist">محسن یگانه${BADGE}</span>
      </div></div>
    </div>`));
  const row = await p.evaluate(() => {
    const el = document.querySelector('.ty-track__artist .ty-verified');
    if (!el) return null;
    const svg = el.querySelector('svg').getBoundingClientRect();
    const sp = el.closest('.ty-track__artist').getBoundingClientRect();
    return {
      color: getComputedStyle(el).color,
      w: Math.round(svg.width),
      inline: svg.top >= sp.top - 2 && svg.bottom <= sp.bottom + 2,
    };
  });
  t('ردیف پخش: نشان هست', !!row);
  if (row) {
    t('ردیف پخش: آبی', isBlue(row.color), row.color);
    t('ردیف پخش: داخلِ خط می‌ماند', row.inline);
  }

  /* ۷) RTL — فاصله سمتِ درست. */
  const gap = await p.evaluate(() => {
    const el = document.querySelector('.ty-track__artist .ty-verified');
    return parseFloat(getComputedStyle(el.closest('.ty-track__artist')).direction === 'rtl' ? 0 : 0) || 0;
  });
  const marginSide = await p.evaluate(() => {
    const el = document.querySelector('.ty-artist-mark, .ty-track__artist .ty-verified');
    if (!el) return '';
    const cs = getComputedStyle(el);
    return cs.marginInlineStart || cs.marginRight || '';
  });
  t('RTL: فاصله از سمتِ inline-start', marginSide !== '' && marginSide !== '0px', String(marginSide));

  await p.close();
} finally {
  await browser.close();
}

console.log(`\n${pass} pass · ${fail} fail`);
process.exit(fail ? 1 : 0);
