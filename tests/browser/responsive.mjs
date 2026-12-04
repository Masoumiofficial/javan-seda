import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || '/tmp/chromium', headless: true,
  args: ['--no-sandbox','--disable-setuid-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--mute-audio'],
  env: { ...process.env, LD_LIBRARY_PATH: process.env.CHROME_LIB || '/tmp/al2023/lib' }
});
const p = await b.newPage();
const WIDTHS = [360, 390, 768, 1280, 1440];
const out = [];

await p.goto(process.env.TARA_URL || 'http://127.0.0.1:8500/', { waitUntil: 'networkidle2' });

for (const w of WIDTHS) {
  await p.setViewport({ width: w, height: 900, deviceScaleFactor: 1 });
  await new Promise(r => setTimeout(r, 400));
  const m = await p.evaluate(() => {
    const card = document.querySelector('[data-test="normal"]');
    const bar = card.querySelector('.ty-video__bar');
    const rect = card.getBoundingClientRect();
    const barRect = bar.getBoundingClientRect();
    const doc = document.documentElement;

    // سرریزِ افقی روی کلِ صفحه
    const overflowX = doc.scrollWidth > doc.clientWidth + 1;

    // آیا فرزندانِ نوارِ کنترل از آن بیرون می‌زنند؟
    const kids = [...bar.children].filter(el => {
      /* عنصری که عمداً در این عرض پنهان شده، «سرریز» نیست */
      const cs = getComputedStyle(el);
      return cs.display !== 'none' && cs.visibility !== 'hidden';
    }).map(el => {
      const r = el.getBoundingClientRect();
      return { tag: el.tagName, cls: el.className.split(' ')[0],
               left: +r.left.toFixed(1), right: +r.right.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) };
    });
    const outOfBar = kids.filter(k => k.left < barRect.left - 1 || k.right > barRect.right + 1);

    // دکمه‌ها هنوز قابلِ لمس‌اند؟
    const btns = [...card.querySelectorAll('.ty-video__btn')].map(el => {
      const r = el.getBoundingClientRect();
      return { w: +r.width.toFixed(1), h: +r.height.toFixed(1) };
    });
    const tooSmall = btns.filter(x => x.w < 24 || x.h < 24);

    return {
      cardW: +rect.width.toFixed(1),
      barW: +barRect.width.toFixed(1),
      barH: +barRect.height.toFixed(1),
      overflowX,
      kids: kids.length,
      outOfBar,
      tooSmall,
      barWrap: getComputedStyle(bar).flexWrap,
      docW: doc.clientWidth, scrollW: doc.scrollWidth,
    };
  });
  out.push({ w, ...m });
  console.log(`[${String(w).padStart(4)}px] card=${m.cardW} bar=${m.barW}×${m.barH} scroll=${m.scrollW}/${m.docW} overflow=${m.overflowX} wrap=${m.barWrap} outside=${m.outOfBar.length} small=${m.tooSmall.length}`);
  if (m.outOfBar.length) console.log('   خارج از نوار:', JSON.stringify(m.outOfBar));
  if (m.tooSmall.length) console.log('   دکمهٔ کوچک:', JSON.stringify(m.tooSmall));
}

const pass = out.every(o => !o.overflowX && o.outOfBar.length === 0 && o.tooSmall.length === 0);
console.log('\nRESULT', pass ? 'ALL PASS' : 'FAILURES');
await b.close();
process.exit(pass ? 0 : 1);
