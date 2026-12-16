#!/usr/bin/env node
/**
 * آزمونِ LRC — v4.1.0، فاز ۲
 * ══════════════════════════════════════════════════════════════════
 * پارسر و تبدیل‌کننده تابعِ خالص‌اند، پس در Node با یک DOMِ سبک
 * آزموده می‌شوند — بدونِ مرورگر، بدونِ شبکه. این تنها راهی است
 * که می‌شود صدها حالتِ لبه را در میلی‌ثانیه سنجید.
 * ══════════════════════════════════════════════════════════════════
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const src = fs.readFileSync(path.join(ROOT, 'taranehyar/js/tara-lrc.js'), 'utf8');
const player = fs.readFileSync(path.join(ROOT, 'taranehyar/js/tara-player.js'), 'utf8');
const single = fs.readFileSync(path.join(ROOT, 'taranehyar/single.php'), 'utf8');
const style = fs.readFileSync(path.join(ROOT, 'taranehyar/style.css'), 'utf8');

let pass = 0;
let fail = 0;
function t(name, ok, detail) {
  if (ok) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name}${detail ? ' — ' + detail : ''}`); }
}

/* ── DOMِ سبک — فقط چیزی که render لازم دارد ─────────────────────── */
function makeEl(tag) {
  return {
    tagName: tag.toUpperCase(),
    className: '',
    textContent: '',
    children: [],
    attrs: {},
    classList: {
      _s: new Set(),
      add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); },
      contains(c) { return this._s.has(c); },
      toggle(c, on) { if (on) { this._s.add(c); } else { this._s.delete(c); } }
    },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    removeAttribute(k) { delete this.attrs[k]; },
    appendChild(c) {
      /* در DOMِ واقعی، چسباندنِ fragment فرزندانش را منتقل می‌کند،
         نه خودِ fragment را. stub اول این را نداشت و «تعدادِ
         پاراگراف‌ها» ۱ می‌داد — باگِ آزمون، نه کد. */
      if (c && c.tagName === 'FRAGMENT') {
        for (const k of c.children) { this.children.push(k); }
        return c;
      }
      this.children.push(c);
      return c;
    },
    querySelector() { return null; },
    getBoundingClientRect() { return { top: 0, height: 10 }; },
    scrollTop: 0
  };
}

const ctx = {
  window: {},
  document: {
    createElement: makeEl,
    createDocumentFragment: () => makeEl('fragment')
  }
};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(src, ctx);
const L = ctx.window.TaraLrc;

console.log('\n── وجود و API ──────────────────────────────────────────────');
t('TaraLrc ساخته شد', !!L);
t('__v = 4.1.0', L.__v === '4.1.0', L && L.__v);
t('parse صادر', typeof L.parse === 'function');
t('fromPlain صادر', typeof L.fromPlain === 'function');
t('indexAt صادر', typeof L.indexAt === 'function');
t('looksLikeLrc صادر', typeof L.looksLikeLrc === 'function');
t('render صادر', typeof L.render === 'function');
t('setActive صادر', typeof L.setActive === 'function');

console.log('\n── پیش‌نمایشِ زنده در سکشنِ صفحه ─────────────────────────');
t('markup زنده در single.php', /data-tara-lyrics-live/.test(single) && /data-tara-lyrics-live-current/.test(single));
t('منبع همان #taranehyar_lyrics_text است', /querySelector\('#taranehyar_lyrics_text'\)/.test(player));
t('از parse/fromPlain/indexAt همان TaraLrc استفاده می‌شود',
  /TaraLrc\.parse\(raw\)/.test(player) && /TaraLrc\.fromPlain\(view\.raw, duration\)/.test(player) && /TaraLrc\.indexAt\(view\.lrc\.lines/.test(player));
t('مالکِ پخش باید پلیرِ همین صفحه باشد', /st\.owner !== view\.player/.test(player));
t('متنِ اصلی برای کپی و SEO دست‌نخورده می‌ماند', /سروررندرشده برای کپی، دسترس‌پذیری و SEO دست‌نخورده می‌ماند/.test(player));
t('ظاهرِ روز/شب برای پیش‌نمایش زنده هست', /\.music_lyrics_live/.test(style) && /data-tara-night/.test(style));

console.log('\n── پارسِ LRC ───────────────────────────────────────────────');

const basic = L.parse('[00:12.34]مصرعِ اول\n[00:15.00]مصرعِ دوم');
t('isLrc = true', basic.isLrc === true);
t('دو خط', basic.lines.length === 2, String(basic.lines.length));
t('زمانِ اول ۱۲.۳۴', Math.abs(basic.lines[0].time - 12.34) < 0.001, String(basic.lines[0].time));
t('زمانِ دوم ۱۵', basic.lines[1].time === 15);
t('متنِ اول', basic.lines[0].text === 'مصرعِ اول', basic.lines[0].text);

/* کسری با طول‌های مختلف */
const fr1 = L.parse('[00:05.5]a').lines[0].time;
const fr2 = L.parse('[00:05.50]a').lines[0].time;
const fr3 = L.parse('[00:05.500]a').lines[0].time;
t('کسریِ یک‌رقمی = ۰.۵', Math.abs(fr1 - 5.5) < 0.001, String(fr1));
t('کسریِ دو‌رقمی = ۰.۵', Math.abs(fr2 - 5.5) < 0.001, String(fr2));
t('کسریِ سه‌رقمی = ۰.۵', Math.abs(fr3 - 5.5) < 0.001, String(fr3));

/* بدونِ کسری */
t('بدونِ کسری', L.parse('[01:20]x').lines[0].time === 80, String(L.parse('[01:20]x').lines[0].time));
/* با دونقطه به‌جای نقطه */
t('دونقطه به‌جای نقطه', Math.abs(L.parse('[00:05:50]x').lines[0].time - 5.5) < 0.001);

/* چند برچسب روی یک خط */
const multi = L.parse('[00:10.00][00:40.00]تکراری');
t('چند برچسب = چند خط', multi.lines.length === 2, String(multi.lines.length));
t('هر دو همان متن', multi.lines[0].text === 'تکراری' && multi.lines[1].text === 'تکراری');
t('زمان‌ها ۱۰ و ۴۰', multi.lines[0].time === 10 && multi.lines[1].time === 40);

/* ترتیب */
const unsorted = L.parse('[00:30.00]ب\n[00:10.00]الف');
t('مرتب شد', unsorted.lines[0].time === 10 && unsorted.lines[1].time === 30);

/* متادیتا */
const meta = L.parse('[ti:عنوان]\n[ar:هنرمند]\n[00:01.00]x');
t('عنوان در meta', meta.meta.ti === 'عنوان');
t('هنرمند در meta', meta.meta.ar === 'هنرمند');

/* offset */
const off = L.parse('[offset:500]\n[00:10.00]x');
t('offset مثبت دیرتر', Math.abs(off.lines[0].time - 10.5) < 0.001, String(off.lines[0].time));
const off2 = L.parse('[offset:-500]\n[00:10.00]x');
t('offset منفی زودتر', Math.abs(off2.lines[0].time - 9.5) < 0.001, String(off2.lines[0].time));
t('offset منفی به صفر نمی‌چسبد زیرِ صفر', L.parse('[offset:-5000]\n[00:01]x').lines[0].time === 0);

/* خطوطِ خالی */
const gaps = L.parse('[00:01.00]a\n[00:05.00]\n[00:09.00]b');
t('خطِ خالی میانی حفظ شد', gaps.lines.length === 3, String(gaps.lines.length));
t('خطِ خالی خالی است', gaps.lines[1].text === '');

const edge = L.parse('[00:01.00]\n[00:05.00]a\n[00:09.00]');
t('خطِ خالیِ ابتدا/انتها حذف شد', edge.lines.length === 1, String(edge.lines.length));

/* ورودی‌های بی‌ربط */
t('null بی‌خطا', L.parse(null).lines.length === 0);
t('رشتهٔ خالی بی‌خطا', L.parse('').lines.length === 0);
t('متنِ ساده isLrc=false', L.parse('متن ساده\nخط دوم').isLrc === false);
t('متنِ ساده صفر خط', L.parse('متن ساده').lines.length === 0);

/* CRLF */
t('CRLF پشتیبانی می‌شود', L.parse('[00:01]a\r\n[00:02]b').lines.length === 2);
/* BOM */
t('BOM پشتیبانی می‌شود', L.parse('\ufeff[00:01]a').lines.length === 1);

console.log('\n── looksLikeLrc ────────────────────────────────────────────');
t('دو برچسب = LRC', L.looksLikeLrc('[00:01]a\n[00:02]b') === true);
t('یک برچسب = LRC نیست', L.looksLikeLrc('[00:01]a') === false);
t('متنِ ساده = نه', L.looksLikeLrc('سلام\nدنیا') === false);
t('null = نه', L.looksLikeLrc(null) === false);

console.log('\n── fromPlain ───────────────────────────────────────────────');
const plain = L.fromPlain('خط یک\nخط دو\n\nبند دوم', 60);
t('isLrc = true', plain.isLrc === true);
t('خطوط', plain.lines.length === 4, String(plain.lines.length));
t('اولین خط بعد از صفر', plain.lines[0].time > 0, String(plain.lines[0].time));
t('خطِ اول ≤ ۱۵٪ مدت', plain.lines[0].time <= 9.1, String(plain.lines[0].time));
t('مرتب است', plain.lines.every((l, i, a) => i === 0 || l.time >= a[i - 1].time));
t('آخری < مدت', plain.lines[plain.lines.length - 1].time < 60);
t('meta.auto = 1', plain.meta.auto === '1');

/* خطِ بلندتر زمانِ بیشتری می‌گیرد */
/* ⚠ assertionِ من غلط بود: `lines[1].time - lines[0].time` مدتِ
 * خطِ *اول* است، نه دوم. خطِ اول ۴ کاراکتر و خطِ دوم ۱۰۰ → خطِ
 * اول فقط ~۴٪ زمان می‌گیرد، پس این فاصله باید *کوچک* باشد.
 * برای سنجشِ «خطِ بلند زمانِ بیشتر»، باید فاصلهٔ خطِ دوم تا
 * پایان را دید — که در fromPlain ساخته نمی‌شود. پس نسبتِ
 * وزن‌ها را از زمان‌های شروع می‌سنجیم. */
const uneven = L.fromPlain('کوتاه\n' + 'x'.repeat(100), 60);
const gap1 = uneven.lines[1].time - uneven.lines[0].time;
t('خطِ کوتاه زمانِ کمی می‌گیرد', gap1 < 6, String(gap1));

/* با دو خطِ هم‌طول، فاصله باید ~نصفِ زمانِ قابلِ استفاده باشد. */
const even = L.fromPlain('aaaa\nbbbb', 60);
const evenGap = even.lines[1].time - even.lines[0].time;
t('دو خطِ هم‌طول: فاصلهٔ برابر', Math.abs(evenGap - 25.5) < 3, String(evenGap));

/* بدونِ مدت */
t('بدونِ مدت = خطوطِ صفر', L.fromPlain('a\nb', 0).lines.length === 0);
t('مدتِ منفی = صفر', L.fromPlain('a\nb', -5).lines.length === 0);
t('مدتِ NaN = صفر', L.fromPlain('a\nb', NaN).lines.length === 0);

/* HTML */
const html = L.fromPlain('<p>خط یک</p><p>خط دو</p>', 30);
t('HTML به خط تبدیل شد', html.lines.length === 2, String(html.lines.length));
t('تگ حذف شد', html.lines[0].text === 'خط یک', html.lines[0].text);
const br = L.fromPlain('یک<br>دو<br />سه', 30);
t('<br> خط می‌سازد', br.lines.length === 3, String(br.lines.length));

/* فاصله‌های اضافه */
t('فاصله‌های اضافه فشرده شد', L.fromPlain('  یک    دو  ', 30).lines[0].text === 'یک دو');

/* خطوطِ خالیِ پشتِ هم */
const many = L.fromPlain('a\n\n\n\nb', 30);
t('چند خطِ خالی → یکی', many.lines.length === 3, String(many.lines.length));

console.log('\n── indexAt ─────────────────────────────────────────────────');

const lines = L.parse('[00:10]a\n[00:20]b\n[00:30]c').lines;
t('قبل از اول = -۱', L.indexAt(lines, 5) === -1, String(L.indexAt(lines, 5)));
t('دقیقاً اول = ۰', L.indexAt(lines, 10) === 0, String(L.indexAt(lines, 10)));
t('بینِ ۱ و ۲ = ۰', L.indexAt(lines, 15) === 0);
t('دقیقاً دوم = ۱', L.indexAt(lines, 20) === 1);
t('بینِ ۲ و ۳ = ۱', L.indexAt(lines, 25) === 1);
t('بعد از آخر = ۲', L.indexAt(lines, 999) === 2);
t('آرایهٔ خالی = -۱', L.indexAt([], 5) === -1);
t('null = -۱', L.indexAt(null, 5) === -1);

/* جست‌وجوی دودویی: با ۲۰۰ خط هم درست است */
const big = [];
for (let i = 0; i < 200; i++) { big.push({ time: i * 2, text: 'l' + i }); }
let bad = 0;
for (let i = 0; i < 400; i += 7) {
  const want = Math.min(199, Math.floor(i / 2));
  if (L.indexAt(big, i) !== want) { bad++; }
}
t('۲۰۰ خط: جست‌وجوی دودویی درست', bad === 0, `${bad} خطا`);

console.log('\n── render ──────────────────────────────────────────────────');
const host = makeEl('div');
L.render(host, basic, {});
t('پاراگراف ساخت', host.children.length === 2, String(host.children.length));
t('data-tara-lrc-lines', host.getAttribute('data-tara-lrc-lines') === '2');
t('dir=rtl', host.getAttribute('dir') === 'rtl');
t('classِ خط', host.children[0].className === 'ty-lrc__line', host.children[0].className);
t('data-time', host.children[0].getAttribute('data-time') === '12.34', host.children[0].getAttribute('data-time'));
t('data-index', host.children[1].getAttribute('data-index') === '1');

/* خطِ خالی */
const host2 = makeEl('div');
L.render(host2, gaps, {});
t('خطِ خالی کلاسِ gap', host2.children[1].className.indexOf('ty-lrc__line--gap') >= 0, host2.children[1].className);

/* خالی */
const host3 = makeEl('div');
L.render(host3, { lines: [] }, { empty: 'متنی نیست' });
t('پیامِ خالی', host3.children[0].textContent === 'متنی نیست');
t('null هم پیام می‌دهد', (() => {
  const h = makeEl('div');
  L.render(h, null, { empty: 'x' });
  return h.children.length === 1;
})());

console.log('\n── تصمیمِ صادقانه ──────────────────────────────────────────');

/* مستنداتی که باید بماند — اگر روزی کسی «هم‌گام‌سازیِ خودکار»
 * را اضافه کرد، باید بداند چرا امروز انتخاب نشد. */
t('تخمینی بودنِ fromPlain مستند است', /تخمینی است/.test(src));
t('ردِ هم‌گام‌سازیِ خودکار مستند است', /تشخیصِ گفتار/.test(src));
t('offset مستند است', /offset/.test(src));

console.log('\n' + '═'.repeat(66));
console.log(`RESULT pass=${pass} fail=${fail}`);
process.exit(fail === 0 ? 0 : 1);
