/**
 * آماده‌سازیِ Chromium برای آزمونِ مرورگرِ واقعی
 * =================================================================
 * چرا این اسکریپت لازم است؟
 *   Puppeteer به‌طور پیش‌فرض Chromiumِ خودش را از
 *   `storage.googleapis.com` / `cdn.playwright.dev` دانلود می‌کند.
 *   آن دامنه‌ها در محیطِ ساخت بسته‌اند. `@sparticuz/chromium` همان
 *   باینری را از **npm** می‌دهد (که باز است) به‌صورت فشرده با brotli.
 *
 * کاری که می‌کند:
 *   ۱) بستهٔ `@sparticuz/chromium` را (اگر نباشد) نصب می‌کند.
 *   ۲) فایلِ `al2023.tar.br` را باز می‌کند در `.cache-chromium/lib`.
 *   ۳) باینریِ `chromium` را کنارش می‌گذارد.
 *   ۴) با یک اجرای آزمایشی (`--version`) تأیید می‌کند کار می‌کند.
 *
 * پیش‌نیاز:  pip install brotli
 * اجرا:      node tests/browser/ensure-chromium.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const CACHE = path.join(ROOT, '.cache-chromium');
const LIB = path.join(CACHE, 'lib');
const BIN = path.join(CACHE, 'chromium');

const log = (m) => console.log('  ' + m);

/* ── ۰) از قبل آماده است؟ ── */
if (fs.existsSync(BIN)) {
  const r = spawnSync(BIN, ['--version'], {
    env: { ...process.env, LD_LIBRARY_PATH: LIB }, encoding: 'utf8',
  });
  if (r.status === 0) {
    log('Chromium از قبل آماده است: ' + r.stdout.trim());
    process.exit(0);
  }
  log('باینریِ موجود کار نمی‌کند — از نو ساخته می‌شود.');
  fs.rmSync(BIN, { force: true });
}

fs.mkdirSync(CACHE, { recursive: true });
fs.mkdirSync(LIB, { recursive: true });

/* ── ۱) بستهٔ @sparticuz/chromium ── */
/* بسته `package.json` را در exports منتشر نمی‌کند، پس با resolve
   مستقیم نمی‌شود مسیرش را گرفت. از node_modules می‌خوانیم. */
const pkgDir = path.join(ROOT, 'node_modules', '@sparticuz', 'chromium');

if (!fs.existsSync(pkgDir)) {
  log('نصبِ @sparticuz/chromium از npm…');
  /* نکته: `--no-save` بدونِ نامِ بستهٔ دیگر، درخت را کامل بازنویسی
     می‌کند و بسته‌های موجود (مثلِ puppeteer-core) را حذف می‌کند.
     پس صریحاً هر دو را با هم نصب می‌کنیم. */
  const r = spawnSync('npm', ['install', '--no-save',
    '@sparticuz/chromium', 'puppeteer-core@26'], {
    cwd: ROOT, stdio: 'inherit',
  });
  if (r.status !== 0 || !fs.existsSync(pkgDir)) {
    console.error('نصب شکست خورد.');
    process.exit(1);
  }
}

/* ── ۲) باز کردنِ آرشیوِ brotli ── */
const archives = [
  path.join(pkgDir, 'bin', 'al2023.tar.br'),
  path.join(pkgDir, 'bin', 'chromium.br'),
];

const al2023 = archives[0];
if (!fs.existsSync(al2023)) {
  console.error('آرشیوِ al2023.tar.br پیدا نشد در: ' + path.join(pkgDir, 'bin'));
  process.exit(1);
}

log('باز کردنِ کتابخانه‌های سیستم (al2023.tar.br)…');
{
  const r = spawnSync('python3', ['-c', `
import brotli, tarfile, io, sys, os
raw = brotli.decompress(open(sys.argv[1],'rb').read())
tf = tarfile.open(fileobj=io.BytesIO(raw))
dest = sys.argv[2]
tf.extractall(dest)
# آرشیو یک پوشهٔ lib/ تو در تو دارد؛ محتوایش را بالا می‌آوریم
nested = os.path.join(dest, 'lib')
if os.path.isdir(nested):
    for name in os.listdir(nested):
        src = os.path.join(nested, name)
        dst = os.path.join(dest, name)
        if not os.path.exists(dst):
            os.rename(src, dst)
    try: os.rmdir(nested)
    except OSError: pass
print('   ', len([f for f in os.listdir(dest) if os.path.isfile(os.path.join(dest,f))]), 'فایل')
`, al2023, LIB], { stdio: 'inherit' });
  if (r.status !== 0) {
    console.error('باز کردن شکست خورد. آیا brotli نصب است؟  pip install brotli');
    process.exit(1);
  }
}

/* ── ۳) باینریِ Chromium ── */
const chromiumBr = archives[1];
if (fs.existsSync(chromiumBr)) {
  log('باز کردنِ باینریِ Chromium…');
  const r = spawnSync('python3', ['-c', `
import brotli, sys
data = brotli.decompress(open(sys.argv[1],'rb').read())
open(sys.argv[2],'wb').write(data)
import os; os.chmod(sys.argv[2], 0o755)
`, chromiumBr, BIN], { stdio: 'inherit' });
  if (r.status !== 0) {
    console.error('باز کردنِ باینری شکست خورد.');
    process.exit(1);
  }
} else {
  /* بسته‌های تازه‌تر باینری را داخلِ آرشیوِ اصلی دارند */
  const found = fs.readdirSync(LIB).find((f) => /^chromium/.test(f));
  if (found) {
    fs.copyFileSync(path.join(LIB, found), BIN);
    fs.chmodSync(BIN, 0o755);
  } else {
    console.error('باینریِ Chromium در بسته پیدا نشد.');
    process.exit(1);
  }
}

/* ── ۴) تأیید ── */
const v = spawnSync(BIN, ['--version'], {
  env: { ...process.env, LD_LIBRARY_PATH: LIB }, encoding: 'utf8',
});
if (v.status !== 0) {
  console.error('باینری اجرا نشد:\n' + (v.stderr || ''));
  process.exit(1);
}
console.log('');
log('✓ ' + v.stdout.trim());
log('مسیر: ' + BIN);
log('کتابخانه‌ها: ' + LIB);
