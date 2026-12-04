/**
 * تولیدِ مدیای آزمون با ffmpeg
 * =================================================================
 * آزمون‌های مرورگرِ واقعی به فایل‌های ویدیوی قابلِ پخشِ واقعی نیاز
 * دارند — نه data-URI و نه فایلِ ساختگی. این اسکریپت با ffmpeg
 * (از `imageio-ffmpeg` که با pip نصب می‌شود) سه کیفیت + پوستر می‌سازد.
 *
 * چرا ffmpeg و نه فایلِ آماده در مخزن؟
 *   سه فایلِ MP4 در سه کیفیت حدود ۱۳ مگابایت می‌شوند. مخزن زیپِ
 *   توزیع است و نباید با مدیای آزمون سنگین شود. تولید در محل،
 *   هم سبک‌تر است هم قابلِ بازتولید.
 *
 * پیش‌نیاز:
 *   pip install imageio-ffmpeg
 *   (یا هر ffmpeg ای که در PATH باشد)
 *
 * اجرا:
 *   node tests/browser/make-media.mjs [خروجی]
 *   پیش‌فرضِ خروجی: tests/browser/media
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const OUT = path.resolve(process.argv[2] || path.join('tests', 'browser', 'media'));

/* ── پیدا کردنِ ffmpeg ── */
function findFfmpeg() {
  // ۱) بستهٔ pip به نامِ imageio-ffmpeg (باینری در dist-packages است،
  //    پس از Node با require قابلِ دسترسی نیست؛ مسیر را از پایتون می‌پرسیم)
  try {
    const r = spawnSync('python3', ['-c',
      'import imageio_ffmpeg,sys; sys.stdout.write(imageio_ffmpeg.get_ffmpeg_exe())'
    ], { encoding: 'utf8' });
    if (r.status === 0) {
      const bin = (r.stdout || '').trim();
      if (bin && fs.existsSync(bin)) return bin;
    }
  } catch { /* نصب نیست */ }

  // ۲) PATH
  const candidates = process.platform === 'win32'
    ? ['ffmpeg.exe']
    : ['/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/opt/homebrew/bin/ffmpeg'];
  for (const c of candidates) if (fs.existsSync(c)) return c;

  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return 'ffmpeg';
  } catch { /* نه */ }

  console.error(
    'ffmpeg پیدا نشد.\n' +
    '  نصب: pip install imageio-ffmpeg\n' +
    '  یا:  apt install ffmpeg'
  );
  process.exit(1);
}

const ffmpeg = findFfmpeg();
fs.mkdirSync(OUT, { recursive: true });

/* الگوی تصویر: نوارهای رنگیِ متحرک با شمارندهٔ فریمِ درونی.
   `testsrc2` خودش شمارندهٔ زمان و نوارِ متحرک دارد، پس فریم‌ها
   یکسان نیستند و می‌شود در آزمون ثابت کرد تصویر عوض شده.
   عمداً از `drawtext` استفاده نمی‌کنیم: فونت‌کانفیگ در محیط‌های
   بدونِ فونت (مثل CI) نیست و ساخت شکست می‌خورد. */
const FILTER = 'testsrc2=size=1280x720:rate=25:duration=30';

const QUALITIES = [
  { name: 'q720',  scale: 'scale=1280:720',  vb: '2500k', ab: '128k' },
  { name: 'q480',  scale: 'scale=854:480',   vb: '1200k', ab: '96k'  },
  { name: 'q1080', scale: 'scale=1920:1080', vb: '4500k', ab: '160k' },
];

const run = (args) => {
  execFileSync(ffmpeg, args, { stdio: ['ignore', 'pipe', 'pipe'] });
};

console.log('ffmpeg:', ffmpeg);
console.log('خروجی:', OUT);
console.log('');

let made = 0, skipped = 0;

for (const q of QUALITIES) {
  const file = path.join(OUT, `${q.name}.mp4`);
  if (fs.existsSync(file) && fs.statSync(file).size > 100_000) {
    console.log(`  ↷ ${q.name}.mp4 از قبل هست — رد شد`);
    skipped++;
    continue;
  }
  process.stdout.write(`  … ${q.name}.mp4`);
  run([
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', FILTER,
    '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
    '-shortest',
    '-vf', q.scale,
    '-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', 'main',
    '-pix_fmt', 'yuv420p', '-b:v', q.vb,
    '-c:a', 'aac', '-b:a', q.ab,
    '-movflags', '+faststart',
    file,
  ]);
  const size = fs.statSync(file).size;
  console.log(`\r  ✓ ${q.name}.mp4 — ${(size / 1048576).toFixed(1)} MB`);
  made++;
}

/* پوستر: فریمِ ۲ ثانیه از q720 */
const poster = path.join(OUT, 'poster.jpg');
if (!fs.existsSync(poster)) {
  run([
    '-hide_banner', '-loglevel', 'error', '-y',
    '-ss', '2', '-i', path.join(OUT, 'q720.mp4'),
    '-frames:v', '1', '-q:v', '3', poster,
  ]);
  console.log(`  ✓ poster.jpg — ${(fs.statSync(poster).size / 1024).toFixed(0)} KB`);
  made++;
} else {
  console.log('  ↷ poster.jpg از قبل هست — رد شد');
  skipped++;
}

console.log('');
console.log(`ساخته: ${made}  · رد‌شده: ${skipped}`);
console.log('حالا اجرا کنید: node tests/browser/run-browser-tests.mjs');
