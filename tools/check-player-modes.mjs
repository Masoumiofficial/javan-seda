/**
 * tools/check-player-modes.mjs — Shuffle · Repeat · Queue
 * ==========================================================================
 * چرا این آزمون؟
 *   Shuffle/Repeat منطقِ ترتیبی دارند که «تصادفی» به‌نظر می‌رسند ولی
 *   سه باگِ کلاسیک دارند که هیچ‌کدام در UI دیده نمی‌شوند:
 *
 *     ۱) آهنگِ تکراری در یک دورِ Shuffle
 *        الگوریتمِ سادهٔ «random index» می‌تواند یک آهنگ را دوبار پخش
 *        کند و آهنگِ دیگر را هرگز. کاربر فقط حس می‌کند «یک‌جا گیر
 *        کرده». آزمون: در N پخش، هر آهنگ دقیقاً یک‌بار.
 *
 *     ۲) آخرِ صف در حالتِ off نباید بپرد
 *        اگر `next()` همیشه `% queue.length` بزند، بعد از آخرین آهنگ
 *        به اول برمی‌گردد — یعنی «Repeat All»ِ پنهان. آزمون: index
 *        باید در آخر بماند (یا پخش قطع شود).
 *
 *     ۳) Repeat-one نباید دکمهٔ «بعدیِ دستی» را قفل کند
 *        `ended` باید همان آهنگ را تکرار کند، ولی کاربر که «بعدی» را
 *        می‌زند باید به آهنگِ بعد برود. اگر `next()` پارامترِ
 *        `manual` نداشته باشد، این دو یکی می‌شوند و کاربر گیر می‌کند.
 *
 * راهبرد: توابع از فایلِ واقعی استخراج و در یک sandbox اجرا می‌شوند.
 *   Engine به DOM وابسته است، پس کلِ آن را اجرا نمی‌کنیم — فقط
 *   منطقِ ترتیبی را با همان کدی که در مرورگر اجرا می‌شود.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SRC = path.join(ROOT, 'taranehyar', 'js', 'tara-player.js');

let pass = 0;
let fail = 0;
const t = (name, ok, detail = '') => {
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const src = fs.readFileSync(SRC, 'utf8');

/* ═══════════════════════════════════════════════════════════════
 * ۱) قراردادهای ساختاری
 * ═══════════════════════════════════════════════════════════════ */
{
  t('setShuffle در Engine تعریف شده', /function setShuffle\s*\(on\)/.test(src));
  t('setRepeat در Engine تعریف شده', /function setRepeat\s*\(mode\)/.test(src));
  t('buildShuffle وجود دارد', /function buildShuffle\s*\(/.test(src));
  t('next پارامترِ manual دارد', /function next\s*\(manual\)/.test(src));
  t('prev پارامترِ manual دارد', /function prev\s*\(manual\)/.test(src));

  /* state باید shuffle/repeat را برگرداند */
  /* ⚠ ۶۰۰ کاراکتر کافی نبود: با اضافه‌شدنِ فیلدهای پنلِ تمام‌صفحه
   * (v4.1.0)، بلوکِ state بلندتر شد و `repeat` بیرونِ پنجره افتاد.
   * آزمون سبز بود ولی کور — پنجره را تا انتهای بلوک می‌بریم. */
  const _stStart = src.indexOf('state: function ()');
  const _stEnd = src.indexOf('};', src.indexOf('audio: audio', _stStart));
  const stateBlock = src.slice(_stStart, _stEnd > _stStart ? _stEnd : _stStart + 1600);
  t('state() مقدار shuffle را برمی‌گرداند', /shuffle\s*:/.test(stateBlock));
  t('state() مقدار repeat را برمی‌گرداند', /repeat\s*:/.test(stateBlock));

  /* ended باید تصمیم را به Engine بسپارد، نه به if ساده */
  const ended = src.slice(src.indexOf("addEventListener('ended'"), src.indexOf("addEventListener('ended'") + 400);
  t('رویداد ended تصمیم را به Engine می‌سپارد', /handleEnded\s*\(|onEnded\s*\(/.test(ended));

  /* API عمومی */
  t('setShuffle در API عمومی هست', /setShuffle\s*:\s*setShuffle/.test(src));
  t('setRepeat در API عمومی هست', /setRepeat\s*:\s*setRepeat/.test(src));
  t('queueOp در API عمومی هست', /queueOp\s*:\s*(queueApply|queueOp)/.test(src));
}

/* ═══════════════════════════════════════════════════════════════
 * ۲) استخراج و اجرای منطقِ واقعی
 * ═══════════════════════════════════════════════════════════════ */
function extract(name) {
  const start = src.indexOf(`function ${name}(`);
  if (start < 0) return null;
  let i = src.indexOf('{', start);
  let depth = 0;
  let inStr = null;
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    const prev = src[j - 1];
    if (inStr) {
      if (c === inStr && prev !== '\\') inStr = null;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') { inStr = c; continue; }
    if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) return src.slice(start, j + 1);
    }
  }
  return null;
}

const fns = {};
for (const n of ['buildShuffle', 'setShuffle', 'setRepeat', 'nextIndex', 'handleEnded']) {
  fns[n] = extract(n);
  t(`تابعِ ${n} قابلِ استخراج است`, !!fns[n]);
}

if (Object.values(fns).every(Boolean)) {
  /* sandbox: state و queue را خودمان می‌دهیم */
  const sandbox = `
${fns.buildShuffle}
${fns.setShuffle}
${fns.setRepeat}
${fns.nextIndex}
${fns.handleEnded}

return { buildShuffle, setShuffle, setRepeat, nextIndex, handleEnded };
`;

  /* state باید به شکلِ آبجکتی باشد که این توابع می‌خوانند */
  const stateFactory = `
/* emit و متغیرهای closure در sandbox لازم‌اند — setShuffle/setRepeat
   هم رویداد می‌فرستند و هم به shuffle/repeat دست می‌زنند. در Engine
   واقعی این‌ها closure‌اند؛ این‌جا همان نقش را دارند. */
function emit() {}
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
var shuffle = false;
var repeat = 'off';
var shuffleOrder = [];
var shufflePos = -1;

function makeState(n) {
  return {
    queue: Array.from({ length: n }, (_, i) => ({ id: i, title: 't' + i })),
    index: 0,
    shuffle: false,
    shuffleOrder: [],
    shufflePos: -1,
    repeat: 'off',
    lastPlayed: null
  };
}
`;

  const run = (body) => {
    /* eslint-disable no-new-func */
    const fn = new Function(`${stateFactory}\n${body}`);
    return fn();
  };

  /* ── Shuffle: بدونِ تکرار در یک دور ── */
  {
    const order = run(`
      var s = makeState(10);
      ${fns.buildShuffle}
      var out = buildShuffle(10, -1);
      return out;
    `);
    t('buildShuffle طولِ درست دارد', order.length === 10, String(order.length));
    t('buildShuffle تکراری ندارد', new Set(order).size === 10, JSON.stringify(order));
    t('buildShuffle همهٔ اندیس‌ها را دارد',
      order.slice().sort((a, b) => a - b).every((v, i) => v === i));

    /* شروعِ تصادفی باید با excludeIndex شروع نشود */
    const o2 = run(`
      ${fns.buildShuffle}
      return buildShuffle(10, 3);
    `);
    t('buildShuffle اندیسِ جاری را اول نمی‌گذارد', o2[0] !== 3, JSON.stringify(o2.slice(0, 3)));
  }

  /* ── Fisher-Yates درست است؟ (توزیع) ── */
  {
    const dist = run(`
      ${fns.buildShuffle}
      var counts = {};
      for (var r = 0; r < 400; r++) {
        var o = buildShuffle(4, -1);
        counts[o[0]] = (counts[o[0]] || 0) + 1;
      }
      return counts;
    `);
    const keys = Object.keys(dist);
    t('buildShuffle هر ۴ اندیس را در جایگاهِ اول می‌آورد', keys.length === 4, JSON.stringify(dist));
    const vals = Object.values(dist);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    /* با ۴۰۰ نمونه، انتظارِ هر کدام ۱۰۰ است. اجازهٔ انحرافِ زیاد. */
    t('توزیعِ جایگاهِ اول متعادل است', min > 40 && max < 180, `min=${min} max=${max}`);
  }

  /* ── nextIndex: حالتِ off در آخر می‌ماند ── */
  {
    const cases = [
      { i: 0, n: 5, repeat: 'off', shuffle: false, want: 1, label: 'وسطِ صف → بعدی' },
      /* -1 یعنی «بعدی‌ای نیست؛ متوقف کن». این با «ماندن روی همان»
         یکی نیست: اگر ۴ برگرداند، next() دوباره همان آهنگ را load
         می‌کند و صدا از اول پخش می‌شود — یعنی Repeat Oneِ پنهان. */
      { i: 4, n: 5, repeat: 'off', shuffle: false, want: -1, label: 'آخر + off → متوقف' },
      { i: 4, n: 5, repeat: 'all', shuffle: false, want: 0, label: 'آخر + all → اول' },
      { i: 0, n: 5, repeat: 'all', shuffle: false, want: 1, label: 'اول + all → دوم' },
    ];
    for (const c of cases) {
      const got = run(`
        var st = { index: ${c.i}, shuffle: ${c.shuffle}, repeat: '${c.repeat}',
                   shuffleOrder: [], shufflePos: -1 };
        ${fns.nextIndex}
        return nextIndex(st, ${c.n}, false);
      `);
      t(`nextIndex: ${c.label}`, got === c.want, `گرفت ${got}، انتظار ${c.want}`);
    }
  }

  /* ── nextIndex: manual در repeat-one باید جلو برود ── */
  {
    const manual = run(`
      var st = { index: 2, shuffle: false, repeat: 'one', shuffleOrder: [], shufflePos: -1 };
      ${fns.nextIndex}
      return nextIndex(st, 5, true);
    `);
    t('nextIndex: repeat-one + دکمهٔ دستی → جلو می‌رود', manual === 3, String(manual));
  }

  /* ── handleEnded: repeat-one همان را تکرار می‌کند ── */
  {
    const r = run(`
      var st = { index: 2, shuffle: false, repeat: 'one', shuffleOrder: [], shufflePos: -1 };
      ${fns.nextIndex}
      ${fns.handleEnded}
      return handleEnded(st, 5);
    `);
    t('handleEnded: repeat-one → همان اندیس', r === 2, JSON.stringify(r));

    const off = run(`
      var st = { index: 4, shuffle: false, repeat: 'off', shuffleOrder: [], shufflePos: -1 };
      ${fns.nextIndex}
      ${fns.handleEnded}
      return handleEnded(st, 5);
    `);
    t('handleEnded: آخر + off → متوقف می‌شود', off === null || off === -1, JSON.stringify(off));
  }

  /* ── Shuffle در nextIndex: ترتیبِ ساخته‌شده را طی می‌کند ── */
  {
    /* nextIndex خالص است و state را تغییر نمی‌دهد — Engine خودش
       shufflePos را بعد از هر پخش ست می‌کند. پس این‌جا هم باید
       دستی جلو ببریم، وگرنه آزمون چیزی را می‌سنجد که کد ادعا
       نمی‌کند (و همان اشتباه باعث شد اولش [2,2,2] بگیرم). */
    const seq = run(`
      var st = { index: 0, shuffle: true, repeat: 'all',
                 shuffleOrder: [5, 2, 9, 1], shufflePos: 0 };
      ${fns.nextIndex}
      var out = [];
      for (var c = 0; c < 3; c++) {
        var nx = nextIndex(st, 10, true);
        out.push(nx);
        st.shufflePos = st.shuffleOrder.indexOf(nx);
      }
      return out;
    `);
    t('nextIndex: shuffle ترتیبِ shuffleOrder را دنبال می‌کند',
      JSON.stringify(seq) === JSON.stringify([2, 9, 1]), JSON.stringify(seq));
  }

  /* ── setRepeat: مقدارِ نامعتبر پذیرفته نشود ── */
  {
    /* setRepeat روی متغیرِ closure کار می‌کند، نه روی شیءِ st.
       پس حالتِ قبلی را با صدازدنِ مقدارِ معتبر می‌سازیم، بعد
       مقدارِ نامعتبر را می‌دهیم و می‌بینیم رد می‌شود یا نه. */
    const bad = run(`
      ${fns.setRepeat}
      setRepeat('all');
      return setRepeat('garbage');
    `);
    /* setRepeat مقدارِ نهایی را برمی‌گرداند (رشته). */
    t('setRepeat مقدارِ نامعتبر را رد می‌کند', bad === 'all', JSON.stringify(bad));
  }
}

/* ═══════════════════════════════════════════════════════════════
 * ۳) Queue — عملیاتِ صف
 * ═══════════════════════════════════════════════════════════════ */
{
  t('queueOp تعریف شده', /function queueOp\s*\(/.test(src));
  const fn = extract('queueOp');
  t('queueOp قابلِ استخراج است', !!fn);

  if (fn) {
    const factory = `
function makeQ() {
  return { queue: [{id:1},{id:2},{id:3},{id:4}], index: 0 };
}
`;
    const runQ = (body) => new Function(`${factory}\n${fn}\n${body}`)();

    /* حذف */
    const rr = runQ(`var q = makeQ(); queueOp(q, {op:'remove', index:2}); return {len:q.queue.length, ids:q.queue.map(function(x){return x.id;})};`);
    t('حذفِ آهنگ از صف', rr.len === 3 && JSON.stringify(rr.ids) === '[1,2,4]', JSON.stringify(rr));

    /* حذفِ اندیسِ جاری، اندیس را تنظیم می‌کند */
    const rc = runQ(`var q = makeQ(); q.index = 2; queueOp(q, {op:'remove', index:2}); return {index:q.index, len:q.queue.length};`);
    t('حذفِ آهنگِ جاری، اندیس را نگه می‌دارد', rc.len === 3 && rc.index === 2, JSON.stringify(rc));

    /* حرکت */
    const mv = runQ(`var q = makeQ(); queueOp(q, {op:'move', from:0, to:2}); return q.queue.map(function(x){return x.id;});`);
    t('جابه‌جاییِ آهنگ', JSON.stringify(mv) === '[2,3,1,4]', JSON.stringify(mv));

    /* جابه‌جایی با index باید همان آهنگ را دنبال کند */
    const mvIdx = runQ(`var q = makeQ(); q.index = 0; queueOp(q, {op:'move', from:0, to:3}); return {index:q.index, ids:q.queue.map(function(x){return x.id;})};`);
    t('جابه‌جاییِ آهنگِ جاری، index را دنبال می‌کند',
      mvIdx.index === 3 && JSON.stringify(mvIdx.ids) === '[2,3,4,1]', JSON.stringify(mvIdx));

    /* افزودن */
    const ad = runQ(`var q = makeQ(); queueOp(q, {op:'add', item:{id:9}, next:true}); return q.queue.map(function(x){return x.id;});`);
    t('افزودنِ «بعدی» بعد از جاری می‌نشیند', JSON.stringify(ad) === '[1,9,2,3,4]', JSON.stringify(ad));

    /* افزودن به انتها */
    const ad2 = runQ(`var q = makeQ(); queueOp(q, {op:'add', item:{id:9}}); return q.queue.map(function(x){return x.id;});`);
    t('افزودن به انتهای صف', JSON.stringify(ad2) === '[1,2,3,4,9]', JSON.stringify(ad2));

    /* پاک‌کردن — آهنگِ جاری باید بماند */
    const cl = runQ(`var q = makeQ(); q.index = 1; queueOp(q, {op:'clear'}); return {len:q.queue.length, index:q.index, id:q.queue[0].id};`);
    t('پاک‌کردنِ صف، آهنگِ جاری را نگه می‌دارد', cl.len === 1 && cl.index === 0 && cl.id === 2, JSON.stringify(cl));

    /* حذفِ تکراری */
    const dup = runQ(`var q = {queue:[{id:1},{id:2}], index:0}; queueOp(q, {op:'add', item:{id:1}, next:true}); return q.queue.length;`);
    t('آهنگِ تکراری دوبار اضافه نمی‌شود', dup === 2, String(dup));
  }
}

console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
