/**
 * آزمونِ کدک — آیا waveform با MP3 و M4A هم درست است؟
 * =================================================================
 * §۸ سند می‌گفت: «کدکِ MP3/M4A برای waveform — آزمون WAV است؛
 * `decodeAudioData` مسیرِ متفاوتی برای کدک‌ها دارد».
 *
 * این ادعا آزمون‌پذیر بود: Chromium هر سه کدک را decode می‌کند و
 * ffmpeg در محیط هست.
 *
 * ── درسِ نسخهٔ اول ────────────────────────────────────────────────
 * اول یک سینوسِ ۴۴۰Hz با دامنهٔ ثابت ساختم و RMS ≈ ۰٫۳۵ انتظار
 * داشتم. شکست خورد: RMS واقعی ۰٫۰۶ بود. **باگِ کد نبود، assertِ
 * من بود** — فیلترِ `sine` در ffmpeg دامنهٔ ۰٫۵ نمی‌دهد، و
 * `volume=0.1` هم که گذاشتم یعنی ۰٫۱.
 *
 * بدتر: سینوسِ ثابت یک آزمونِ بی‌معنا است. موجِ تخت برای هر
 * کدکی «min=1 max=1» می‌دهد — آزمونی که نمی‌تواند شکست بخورد.
 *
 * ── نسخهٔ دوم ─────────────────────────────────────────────────────
 * سینوس با پاکتِ چهارپله‌ای (۰٫۱ → ۱ → ۰٫۴ → ۰٫۰۵). حالا
 * *شکل* سنجیده می‌شود، نه فقط «خطا نداد»:
 *
 *   ۱) نسبتِ بلندیِ پله‌ها در موجِ decode‌شده حفظ شده؟
 *   ۲) همان نسبت در خروجیِ `TaraWaveform.compute` دیده می‌شود؟
 *   ۳) سه کدک به هم نزدیک‌اند؟ (اختلافِ کوچک = ذاتِ کدک)
 *
 * اگر کدکی پشتیبانی نشود، شکست می‌خورد — که خودش یافتهٔ ارزشمندی
 * است، نه چیزی که پنهان شود.
 *
 * اجرا:
 *   FFMPEG_PATH=/مسیر/ffmpeg CHROME_PATH=... CHROME_LIB=... node tests/browser/codec-audio.mjs
 *   پیش‌فرض: .cache-bin/ffmpeg (در صورت وجود)
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const FFMPEG = process.env.FFMPEG_PATH
  ? path.resolve(process.env.FFMPEG_PATH)
  : path.join(ROOT, '.cache-bin', 'ffmpeg');
const TMP = path.join(ROOT, '.arena-codec-tmp');

let pass = 0;
let fail = 0;
const t = (name, ok, detail = '') => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
};

/* پاکتِ چهارپله‌ای: هر پله ۰٫۵ ثانیه. نسبت‌ها عمداً ساده‌اند تا
   مقایسه در خروجیِ کدک‌دار معنا داشته باشد. */
const STEPS = [0.1, 1.0, 0.4, 0.05];
const DURATION = 2.0; // ۴ پله × ۰٫۵

function buildSamples() {
  if (!fs.existsSync(FFMPEG)) {
    console.log(`⚠ ffmpeg پیدا نشد: ${FFMPEG} — این آزمون اجرا نمی‌شود (نه اینکه سبز شود).`);
    console.log('  مسیرِ executable را با FFMPEG_PATH=/path/to/ffmpeg تنظیم کنید.');
    process.exit(2);
  }
  fs.mkdirSync(TMP, { recursive: true });
  const wav = path.join(TMP, 'env.wav');
  if (!fs.existsSync(wav)) {
    /* `volume` با `eval=frame` پاکتِ پله‌ای می‌سازد. */
    const expr = `if(lt(t,0.5),${STEPS[0]},if(lt(t,1),${STEPS[1]},if(lt(t,1.5),${STEPS[2]},${STEPS[3]})))`;
    execFileSync(FFMPEG, [
      '-y', '-loglevel', 'error',
      '-f', 'lavfi', '-i', `sine=frequency=440:duration=${DURATION}`,
      '-af', `volume='${expr}':eval=frame`,
      '-ac', '2', '-ar', '44100', wav,
    ], { stdio: 'pipe' });
  }
  const specs = [
    ['wav', null],
    ['mp3', ['-c:a', 'libmp3lame', '-b:a', '192k']],
    ['m4a', ['-c:a', 'aac', '-b:a', '192k']],
  ];
  const made = [];
  for (const [ext, codec] of specs) {
    const out = path.join(TMP, `env.${ext}`);
    if (codec && !fs.existsSync(out)) {
      execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', wav, ...codec, out], { stdio: 'pipe' });
    }
    made.push({ ext, file: out, bytes: fs.statSync(out).size });
  }
  return made;
}

const SAMPLES = buildSamples();
const MIME = { wav: 'audio/wav', mp3: 'audio/mpeg', m4a: 'audio/mp4' };

const server = http.createServer((req, res) => {
  /* صفحهٔ خالیِ same-origin. `setContent` روی صفحهٔ مدیا قفل
     می‌کند — تجربه شد. */
  if (req.url === '/' || req.url.startsWith('/?')) {
    const html = '<!doctype html><meta charset="utf-8"><title>codec</title><p>ready</p>';
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': Buffer.byteLength(html) });
    return res.end(html);
  }
  const m = req.url.match(/^\/env\.(wav|mp3|m4a)(\?.*)?$/);
  if (!m) {
    res.writeHead(404);
    return res.end();
  }
  const s = SAMPLES.find((x) => x.ext === m[1]);
  const buf = fs.readFileSync(s.file);
  const range = req.headers.range;
  if (range) {
    const [a, b] = range.replace(/bytes=/, '').split('-');
    const start = Number(a) || 0;
    const end = b ? Number(b) : buf.length - 1;
    res.writeHead(206, {
      'Content-Type': MIME[m[1]],
      'Accept-Ranges': 'bytes',
      'Content-Range': `bytes ${start}-${end}/${buf.length}`,
      'Content-Length': end - start + 1,
    });
    return res.end(buf.slice(start, end + 1));
  }
  res.writeHead(200, {
    'Content-Type': MIME[m[1]],
    'Accept-Ranges': 'bytes',
    'Content-Length': buf.length,
  });
  res.end(buf);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

const CHROME = process.env.CHROME_PATH || '';
if (!CHROME || !fs.existsSync(CHROME)) {
  console.log('⚠ CHROME_PATH نیست — اجرا نمی‌شود.');
  process.exit(2);
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  env: { ...process.env, LD_LIBRARY_PATH: process.env.CHROME_LIB || '' },
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage();
await page.goto(`${BASE}/`, { waitUntil: 'load' });

console.log('\n── decodeAudioData: نسبتِ پله‌ها ──');
console.log(`   انتظار: ${STEPS.map((x) => x.toFixed(2)).join(' → ')}`);

const decoded = {};
for (const s of SAMPLES) {
  const r = await page.evaluate(async (url, steps) => {
    const res = await fetch(url);
    if (!res.ok) return { err: `HTTP ${res.status}` };
    const buf = await res.arrayBuffer();
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    try {
      const audio = await new Promise((resolve, reject) => {
        const p = ctx.decodeAudioData(buf, resolve, reject);
        if (p && typeof p.then === 'function') p.then(resolve, reject);
      });
      const ch = audio.getChannelData(0);
      /* RMS در هر پله — نه میانگینِ کل، چون پله‌ها اندازهٔ متفاوت
         دارند و میانگین شکل را نابود می‌کند. */
      const n = steps.length;
      const per = Math.floor(ch.length / n);
      const rms = [];
      for (let k = 0; k < n; k++) {
        let sq = 0;
        for (let i = k * per; i < (k + 1) * per; i++) sq += ch[i] * ch[i];
        rms.push(+Math.sqrt(sq / per).toFixed(4));
      }
      await ctx.close();
      return {
        duration: +audio.duration.toFixed(3),
        rate: audio.sampleRate,
        channels: audio.numberOfChannels,
        rms,
      };
    } catch (e) {
      try { await ctx.close(); } catch {}
      return { err: String((e && e.message) || e) };
    }
  }, `${BASE}/env.${s.ext}`, STEPS);

  if (r.err) {
    t(`${s.ext.toUpperCase()}: decode می‌شود`, false, r.err);
    continue;
  }
  decoded[s.ext] = r;
  t(`${s.ext.toUpperCase()}: decode بدونِ خطا`, true, `${s.bytes}B`);
  t(`${s.ext.toUpperCase()}: مدت ≈۲s`, Math.abs(r.duration - DURATION) < 0.08, `${r.duration}s`);
  t(`${s.ext.toUpperCase()}: ۴۴٫۱kHz استریو`, r.rate === 44100 && r.channels === 2, `${r.rate}Hz ×${r.channels}`);

  /* نسبت به پلهٔ بلندترین، تا دامنهٔ مطلق مهم نباشد. */
  const rel = r.rms.map((x) => +(x / r.rms[1]).toFixed(3));
  const want = STEPS.map((x) => +(x / STEPS[1]).toFixed(3));
  const err = rel.map((x, i) => Math.abs(x - want[i]));
  t(
    `${s.ext.toUpperCase()}: نسبتِ پله‌ها حفظ شده (خطا<۰٫۰۸)`,
    err.every((e) => e < 0.08),
    `شد ${rel.join(' / ')} — خطا ${err.map((e) => e.toFixed(3)).join(' / ')}`,
  );
  /* بلندترین پله باید واضح بلندتر از کوتاه‌ترین باشد — وگرنه موج
     تخت است و آزمون بی‌معنا. */
  t(`${s.ext.toUpperCase()}: موج تخت نیست`, rel[1] / rel[3] > 5, `نسبت ${(rel[1] / rel[3]).toFixed(1)}×`);
}

/* ── خودِ TaraWaveform ────────────────────────────────────────────── */
console.log('\n── TaraWaveform.compute روی هر کدک ──');
const waveJs = fs.readFileSync(path.join(ROOT, 'taranehyar/js/tara-waveform.js'), 'utf8');
await page.evaluate((js) => {
  const el = document.createElement('script');
  el.textContent = js;
  document.head.appendChild(el);
}, waveJs);

const hasWave = await page.evaluate(() => !!(window.TaraWaveform && window.TaraWaveform.compute));
t('TaraWaveform.compute هست', hasWave);

const computed = {};
if (hasWave) {
  for (const s of SAMPLES) {
    const r = await page.evaluate(async (url) => {
      try {
        if (window.TaraWaveform._clear) window.TaraWaveform._clear();
        const peaks = await window.TaraWaveform.compute(url);
        if (!Array.isArray(peaks)) return { err: 'آرایه نبود: ' + typeof peaks };
        const nums = peaks.map((b) => (typeof b === 'number' ? b : b && (b.v !== undefined ? b.v : b.peak)));
        const n = nums.length;
        const per = Math.floor(n / 4);
        /* میانگینِ هر یک‌چهارم — همان چهار پله، در فضای ستون‌ها. */
        const quarters = [0, 1, 2, 3].map((k) => {
          let sum = 0;
          for (let i = k * per; i < (k + 1) * per; i++) sum += nums[i];
          return +(sum / per).toFixed(3);
        });
        return {
          n,
          min: Math.min(...nums),
          max: Math.max(...nums),
          allFinite: nums.every((x) => Number.isFinite(x)),
          quarters,
        };
      } catch (e) {
        return { err: String((e && e.message) || e) };
      }
    }, `${BASE}/env.${s.ext}`);

    if (r.err) {
      t(`${s.ext.toUpperCase()}: compute کار می‌کند`, false, r.err);
      continue;
    }
    computed[s.ext] = r.quarters;
    t(`${s.ext.toUpperCase()}: compute ستون می‌دهد`, r.n > 0, `${r.n} ستون`);
    t(`${s.ext.toUpperCase()}: همهٔ مقادیر در ۰..۱`, r.allFinite && r.min >= 0 && r.max <= 1, `${r.min}..${r.max}`);
    /* همان آزمونِ شکل، این بار روی ستون‌های رسم‌شدنی. */
    const down = r.quarters[1] - r.quarters[3];
    t(`${s.ext.toUpperCase()}: ستون‌ها پله‌ها را نشان می‌دهند`, down > 0.15, `پله۲=${r.quarters[1]} پله۴=${r.quarters[3]}`);
    console.log(`   quarters=[${r.quarters.join(', ')}]`);
  }
}

/* ── مقایسهٔ بینِ کدک‌ها ─────────────────────────────────────────────
 * MP3 و AAC هر دو lossy‌اند، پس اختلاف طبیعی است — ولی نه بزرگ.
 * اگر کدکی مسیرِ کاملاً متفاوتی می‌رفت، اینجا دیده می‌شد. */
if (Object.keys(computed).length === 3) {
  console.log('\n── اختلافِ بینِ کدک‌ها (ستون‌ها) ──');
  for (const ext of ['mp3', 'm4a']) {
    const a = computed.wav;
    const b = computed[ext];
    const d = a.map((x, i) => Math.abs(x - b[i]));
    t(`WAV vs ${ext.toUpperCase()}: اختلافِ ستون‌ها <۰٫۱۵`, d.every((x) => x < 0.15), d.map((x) => x.toFixed(3)).join(' / '));
  }
}

await browser.close();
server.close();
if (!process.argv.includes('--keep')) fs.rmSync(TMP, { recursive: true, force: true });

console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exitCode = fail === 0 ? 0 : 1;
