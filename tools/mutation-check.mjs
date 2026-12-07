#!/usr/bin/env node
/**
 * آزمونِ «آیا آزمون‌ها واقعاً می‌سنجند؟» — mutation testing
 * =================================================================
 * چرا این فایل وجود دارد؟
 *
 * در سشنِ v4.1.0 چهار بار پیش آمد که یک آزمون سبز بود ولی باگ را
 * نمی‌دید. هر بار دستی یک باگ را برمی‌گرداندم و می‌دیدم آزمون
 * می‌شکند یا نه. آن کار درست بود، ولی دستی و پرتکرار.
 *
 * این اسکریپت همان کار را خودکار می‌کند:
 *
 *   ۱) یک تغییرِ عمدی (mutation) در کدِ production می‌دهد.
 *   ۲) آزمونِ مربوطه را اجرا می‌کند.
 *   ۳) اگر آزمون **سبز** ماند، یعنی آن تغییر را نمی‌بیند — و این
 *      یک شکاف است، نه یک موفقیت.
 *   ۴) فایل را در هر حالت — شکست، خطا، یا اتمامِ وقت — برمی‌گرداند.
 *
 * قاعدهٔ ایمنی: فایلِ اصلی قبل از هر تغییر در حافظه نگه داشته
 * می‌شود و در `finally` بازنویسی می‌شود. اگر پروسه با SIGINT بسته
 * شود هم `finally` اجرا می‌شود.
 *
 * اجرا:
 *   node tools/mutation-check.mjs            # همه
 *   node tools/mutation-check.mjs dock       # فقط dock
 *   node tools/mutation-check.mjs --list     # فهرست
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const CSS = path.join(ROOT, 'taranehyar/css/tara-ui.css');
const PHP_UI = path.join(ROOT, 'taranehyar/inc/tara-ui.php');
const PHP_FS = path.join(ROOT, 'taranehyar/inc/tara-fullscreen.php');

/**
 * هر mutation: فایل، رشتهٔ «قبل»، رشتهٔ «بعد»، و آزمونی که *باید*
 * بشکند.
 *
 * `before` باید در فایل یکتا باشد — وگرنه mutation جای اشتباهی
 * اعمال می‌شود و نتیجه بی‌معناست. اسکریپت این را بررسی می‌کند.
 */
const MUTATIONS = [
  {
    id: 'dock-restore-touch',
    file: CSS,
    desc: 'دکمهٔ بازگرداندن به ۲۴×۲۴ برگردد',
    before: '\ttop: -22px;\n\tinset-inline-start: -18px;\n\twidth: 44px;\n\theight: 44px;',
    after: '\ttop: -12px;\n\tinset-inline-start: -8px;\n\twidth: 24px;\n\theight: 24px;',
    test: 'tests/browser/touch-audit.mjs',
    expectFail: 'همهٔ هدف‌ها',
  },
  {
    id: 'dock-volrange-touch',
    file: CSS,
    desc: 'ارتفاعِ اسلایدرِ صدا به ۲۲px برگردد',
    before: '\theight: 44px;\n\tbackground: transparent;\n\tcursor: pointer;\n\taccent-color: var(--ty-accent);',
    after: '\theight: 22px;\n\tbackground: transparent;\n\tcursor: pointer;\n\taccent-color: var(--ty-accent);',
    test: 'tests/browser/touch-audit.mjs',
    expectFail: 'اسلایدرِ صدا',
  },
  {
    id: 'fs-panel-back-in-stage',
    file: PHP_FS,
    desc: 'پنلِ شعر دوباره داخلِ .ty-fs__stage برود',
    /* این mutation پیچیده است: جابه‌جاییِ بلوک. با نشانگر انجام
       می‌شود، نه با رشتهٔ ساده. */
    movePanelIntoStage: true,
    test: 'tests/browser/lyrics-v410.mjs',
    expectFail: '≥۹۹٪',
  },
  {
    id: 'lyrics-max-width',
    file: CSS,
    desc: 'سقفِ عرضِ خطِ شعر برداشته شود',
    before: '\tmax-width: min(100%, 46rem);\n\tmargin: 0 auto;',
    after: '\tmargin: 0 auto;',
    test: 'tests/browser/lyrics-v410.mjs',
    expectFail: 'از کادر بیرون نمی‌زند',
  },
  {
    id: 'engine-ignores-index',
    file: path.join(ROOT, 'taranehyar/js/tara-player.js'),
    desc: 'Engine همیشه آهنگِ اولِ صف را بردارد (اندیس را نادیده بگیرد)',
    /* لنگرِ بلندتر — `el.src = item.src;` دو بار در فایل هست
       (یکی در load، یکی در next/prev). ابزار همین را گرفت. */
    before: '\t\t\tvar el = ensure();\n\t\t\tvar item = track();\n\n\t\t\tel.src = item.src;',
    after: '\t\t\tvar el = ensure();\n\t\t\tvar item = track();\n\n\t\t\tel.src = queue[0] ? queue[0].src : item.src;',
    test: 'tests/browser/double-player.mjs',
    expectFail: 'ب-۲',
  },
  {
    id: 'dock-shuffle-removed',
    file: PHP_UI,
    desc: 'دکمهٔ Shuffle از dock حذف شود',
    removeLine: 'data-tara-dock-shuffle',
    test: 'tests/browser/player-modes-v410.mjs',
    expectFail: 'Shuffle',
  },
];

const CHROME = process.env.CHROME_PATH || '';
const LIB = process.env.CHROME_LIB || '';

function runTest(rel) {
  const r = spawnSync(process.execPath, [path.join(ROOT, rel)], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 240_000,
    env: { ...process.env, CHROME_PATH: CHROME, CHROME_LIB: LIB },
  });
  const out = `${r.stdout || ''}\n${r.stderr || ''}`;
  /* آزمون‌ها الگوی متفاوتی دارند؛ هر دو را می‌پذیریم. */
  const failMatch = out.match(/fail=(\d+)/) || out.match(/RESULT pass=\d+ fail=(\d+)/);
  const failed = failMatch ? Number(failMatch[1]) > 0 : r.status !== 0;
  return { failed, out, status: r.status };
}

/** اعمالِ mutation؛ تابعِ بازگردانی برمی‌گرداند. */
function apply(m) {
  const file = m.file;
  const original = fs.readFileSync(file, 'utf8');
  let mutated = original;

  if (m.movePanelIntoStage) {
    const blockRe = /\n\t\t\t<!-- پنلِ شعر[\s\S]*?\n\t\t\t<\/div>\n/;
    const block = original.match(blockRe);
    if (!block) throw new Error('بلوکِ پنلِ شعر پیدا نشد');
    mutated = original.replace(blockRe, '\n');
    const anchor = '\t\t\t\t<!-- صدا ------------------------------------------------------- -->';
    if (!mutated.includes(anchor)) throw new Error('لنگرِ صدا پیدا نشد');
    mutated = mutated.replace(
      anchor,
      block[0].replace(/\n\t\t\t/g, '\n\t\t\t\t') + '\n' + anchor,
    );
  } else if (m.removeLine) {
    const lines = original.split('\n');
    const i = lines.findIndex((l) => l.includes(m.removeLine));
    if (i < 0) throw new Error(`خطی با «${m.removeLine}» پیدا نشد`);
    lines.splice(i, 1);
    mutated = lines.join('\n');
  } else {
    const count = original.split(m.before).length - 1;
    if (count !== 1) {
      throw new Error(`رشتهٔ «before» باید یکتا باشد، ولی ${count} بار پیدا شد`);
    }
    mutated = original.replace(m.before, m.after);
  }

  if (mutated === original) throw new Error('mutation اعمال نشد');
  fs.writeFileSync(file, mutated);
  return () => fs.writeFileSync(file, original);
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--list')) {
    for (const m of MUTATIONS) console.log(`${m.id.padEnd(26)} ${m.desc}`);
    return 0;
  }
  const only = args.filter((a) => !a.startsWith('-'));
  const list = only.length ? MUTATIONS.filter((m) => only.some((o) => m.id.includes(o))) : MUTATIONS;
  if (!list.length) {
    console.error('هیچ mutation‌ای با این فیلتر پیدا نشد.');
    return 2;
  }

  if (!CHROME || !fs.existsSync(CHROME)) {
    console.error('CHROME_PATH تنظیم نشده — آزمون‌های مرورگر اجرا نمی‌شوند.');
    return 2;
  }

  const rows = [];
  let gaps = 0;

  for (const m of list) {
    process.stdout.write(`\n▶ ${m.id}\n  ${m.desc}\n`);
    let restore;
    try {
      restore = apply(m);
      const { failed, out } = runTest(m.test);
      const sawExpected = m.expectFail ? out.includes(m.expectFail) : failed;
      if (failed && sawExpected) {
        console.log(`  ✓ آزمون شکست — باگ دیده شد (${m.test})`);
        rows.push({ id: m.id, ok: true });
      } else if (failed) {
        console.log(`  ~ شکست، ولی نه با پیامِ موردِ انتظار («${m.expectFail}») — مرور کن`);
        rows.push({ id: m.id, ok: false, note: 'پیامِ دیگر' });
        gaps++;
      } else {
        console.log(`  ✗ سبز ماند — این تغییر را نمی‌بیند! (${m.test})`);
        rows.push({ id: m.id, ok: false, note: 'سبز ماند' });
        gaps++;
      }
    } catch (e) {
      console.log(`  ! خطا: ${e.message}`);
      rows.push({ id: m.id, ok: false, note: e.message });
      gaps++;
    } finally {
      if (restore) restore();
      process.stdout.write('');
    }
  }

  console.log('\n' + '─'.repeat(60));
  for (const r of rows) {
    console.log(`${r.ok ? '✓' : '✗'} ${r.id}${r.note ? `  (${r.note})` : ''}`);
  }
  console.log(`\n${rows.length - gaps}/${rows.length} mutation دیده شد.`);
  return gaps === 0 ? 0 : 1;
}

/* ⚠ اگر mutation روی CSS اعمال شده باشد، `min.css` هم باید
 * بازسازی شود — وگرنه `run-all --fast` بعدش «کهنه» می‌دهد.
 * این را بارِ اول که ابزار را اجرا کردم دیدم. */
function rebuildMin() {
  if (!MUTATIONS.some((m) => m.file === CSS)) return;
  spawnSync('python3', [path.join(ROOT, 'tools/minify-css.py')], { cwd: ROOT, stdio: 'ignore' });
}

process.exitCode = main();
rebuildMin();
