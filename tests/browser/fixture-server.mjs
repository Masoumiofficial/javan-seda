/**
 * سرور تست محلی برای پذیرش v3.18.0
 * =================================================================
 * چرا Node و نه http.server؟
 *   • پشتیبانیِ واقعیِ Range Requests (206) لازم است، وگرنه Seek در
 *     ویدیو کار نمی‌کند و تست بی‌معنا می‌شود.
 *   • باید بتوانم ۴۰۴، ۵۰۰، اینترنتِ کند و قطعِ ناگهانی را بازتولید کنم.
 *   • باید صفحهٔ واقعیِ قالب را از ZIPِ منتشرشده سرو کنم، نه یک mock.
 *
 * مسیرها:
 *   /                      → هارنسِ تستِ پلیر (از ZIP)
 *   /media/q{1080,720,480}.mp4 → فایل‌های واقعی با Range
 *   /poster.jpg            → پوستر واقعی
 *   /cdn/slow.mp4          → با throttle (۲۰KB/s)
 *   /cdn/abort.mp4         → اتصال پس از ۱۵۰KB قطع می‌شود
 *   /cdn/404               → ۴۰۴
 *   /cdn/500.mp4           → ۵۰۰
 *   /cdn/bad.mp4           → ۲۰۰ با محتوای غیرِویدیو
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MEDIA = path.resolve(process.env.TARA_MEDIA || path.join(HERE, 'media'));
const ROOT = path.resolve(process.env.TARA_FIXTURE || path.join(HERE, '..', 'fixtures', 'browser'));
const PORT = Number(process.env.TARA_PORT || 8500);

const MIME = {
  '.mp4': 'video/mp4',
  '.jpg': 'image/jpeg',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
};

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost');
  const p = decodeURIComponent(u.pathname);
  const t0 = Date.now();
  const log = (code, extra = '') =>
    console.log(`${String(code).padEnd(4)} ${p}${extra}  ${Date.now() - t0}ms`);

  /* ── رسانهٔ عادی با Range واقعی ── */
  if (p.startsWith('/media/')) {
    const file = path.join(MEDIA, path.basename(p));
    if (!fs.existsSync(file)) {
      res.writeHead(404);
      res.end('not found');
      return log(404);
    }
    const st = fs.statSync(file);
    const range = req.headers.range;

    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      let start = m[1] ? parseInt(m[1], 10) : 0;
      let end = m[2] ? parseInt(m[2], 10) : st.size - 1;
      if (end >= st.size) end = st.size - 1;
      const len = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${st.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': len,
        'Content-Type': 'video/mp4',
        'Cache-Control': 'no-store',
      });
      fs.createReadStream(file, { start, end }).pipe(res);
      return log(206, ` range=${range} len=${len}`);
    }

    res.writeHead(200, {
      'Accept-Ranges': 'bytes',
      'Content-Length': st.size,
      'Content-Type': 'video/mp4',
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(file).pipe(res);
    return log(200, ` len=${st.size}`);
  }

  if (p === '/poster.jpg') {
    const f = path.join(MEDIA, 'poster.jpg');
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': fs.statSync(f).size });
    fs.createReadStream(f).pipe(res);
    return log(200);
  }

  /* ── اینترنتِ کند: ۲۰KB/s ── */
  if (p === '/cdn/slow.mp4') {
    const file = path.join(MEDIA, 'q720.mp4');
    const st = fs.statSync(file);
    res.writeHead(200, {
      'Content-Type': 'video/mp4',
      'Content-Length': st.size,
      'Accept-Ranges': 'none',
      'Cache-Control': 'no-store',
    });
    const stream = fs.createReadStream(file, { highWaterMark: 20480 });
    stream.on('data', (chunk) => {
      stream.pause();
      setTimeout(() => {
        if (!res.writableEnded) {
          res.write(chunk);
          stream.resume();
        }
      }, 1000);
    });
    stream.on('end', () => res.end());
    res.on('close', () => stream.destroy());
    return log(200, ' slow 20KB/s');
  }

  /* ── قطعِ اتصال پس از ۱۵۰KB ── */
  if (p === '/cdn/abort.mp4') {
    const file = path.join(MEDIA, 'q720.mp4');
    const st = fs.statSync(file);
    res.writeHead(200, {
      'Content-Type': 'video/mp4',
      'Content-Length': st.size,
      'Cache-Control': 'no-store',
    });
    const rs = fs.createReadStream(file, { start: 0, end: 150000 });
    rs.pipe(res);
    rs.on('end', () => {
      /* بستنِ ناگهانیِ سوکت بدونِ پایانِ پاسخ — همان چیزی که در
         اینترنتِ ناپایدار رخ می‌دهد */
      setTimeout(() => res.destroy(), 60);
    });
    return log(200, ' will abort at 150KB');
  }

  if (p === '/cdn/404' || p === '/cdn/404.mp4') {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('gone');
    return log(404);
  }
  if (p === '/cdn/500.mp4') {
    res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end('server error');
    return log(500);
  }
  /* ۲۰۰ اما محتوای غیرِویدیو ⇒ باید MEDIA_ERR_SRC_NOT_SUPPORTED بدهد */
  if (p === '/cdn/bad.mp4') {
    res.writeHead(200, { 'Content-Type': 'video/mp4' });
    res.end('this is definitely not an mp4 file at all');
    return log(200, ' garbage body');
  }

  /* ── فایل‌های استاتیک از ZIP ── */
  const file = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404');
    return log(404);
  }
  const ext = path.extname(file);
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-store',
  });
  fs.createReadStream(file).pipe(res);
  log(200);
});

if (!fs.existsSync(MEDIA)) {
  console.error('پوشهٔ مدیا نیست: ' + MEDIA);
  console.error('اول اجرا کنید: node tests/browser/make-media.mjs');
  process.exit(1);
}
if (!fs.existsSync(ROOT)) {
  console.error('پوشهٔ فیکسچر نیست: ' + ROOT);
  console.error('اول اجرا کنید: node tests/browser/build-harness.mjs');
  process.exit(1);
}

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`پورتِ ${PORT} در حال استفاده است — احتمالاً یک سرورِ قدیمی هنوز زنده است.`);
    console.error('آن را ببندید یا TARA_PORT=… بدهید.');
    process.exit(1);
  }
  console.error(e);
  process.exit(1);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('media : ' + MEDIA);
  console.log('fixture: ' + ROOT);
  console.log('listening on 0.0.0.0:' + PORT);
});
