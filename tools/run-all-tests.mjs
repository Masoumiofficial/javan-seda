/**
 * اجراکنندهٔ همهٔ آزمون‌های پروژه
 * =================================================================
 * پیش از این هر آزمون دستی و جدا اجرا می‌شد و ترتیبشان مهم بود
 * (minify باید آخرین قدم پیش از ساختِ زیپ باشد). نتیجه: فراموشی.
 *
 * این اسکریپت:
 *   ۱) همهٔ آزمون‌ها را به ترتیبِ درست اجرا می‌کند.
 *   ۲) خروجیِ هرکدام را خلاصه می‌کند (فقط خطِ RESULT).
 *   ۳) اگر یکی شکست بخورد، بقیه را ادامه می‌دهد و در پایان گزارش
 *      کامل می‌دهد — نه اینکه در اولین خطا متوقف شود.
 *   ۴) با `--fast` آزمون‌های مرورگر را رد می‌کند.
 *
 * اجرا:
 *   node tools/run-all-tests.mjs
 *   node tools/run-all-tests.mjs --fast
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const ROOT = process.cwd();
const FAST = process.argv.includes('--fast');
/* ⚠ mutation-testing بخشی از اجرای عادی نیست: ۴۰ ثانیه اضافه
 * می‌کند و کدِ production را موقتاً تغییر می‌دهد. برای اجرا:
 *   node tools/run-all-tests.mjs --mutation
 * یا مستقیماً: node tools/mutation-check.mjs */
const MUTATION = process.argv.includes('--mutation');

/* ترتیب مهم است: minify پیش از زیپ، lint پیش از بقیه */
const SUITES = [
  { name: 'php-lint',             kind: 'node', file: 'tools/php-lint.mjs', args: ['taranehyar'] },
  { name: 'minify (تازه‌بودن)',   kind: 'py',   file: 'tools/minify-css.py', args: ['--check'] },
  { name: 'run-31721',            kind: 'node', file: 'tools/run-31721.mjs' },
  { name: 'run-3180-video',       kind: 'php',  file: 'tests/run-3180-video.php' },
  { name: 'run-3181-probe-guard', kind: 'php',  file: 'tests/run-3181-probe-guard.php' },
  { name: 'popular-periods',       kind: 'php',  file: 'tests/run-popular.php' },
  { name: 'popular-ui',             kind: 'node', file: 'tools/check-popular-ui.mjs' },
  { name: 'check-video-player',   kind: 'node', file: 'tools/check-video-player.mjs' },
  { name: 'album-theme-battle',   kind: 'node', file: 'tools/check-album-theme-battle.mjs' },
  { name: 'album-contrast',       kind: 'node', file: 'tools/check-album-contrast.mjs' },
  { name: 'album-js',             kind: 'node', file: 'tools/check-album-js.mjs' },
  { name: 'album-responsive',     kind: 'node', file: 'tools/check-album-responsive.mjs' },
  { name: 'probe-guard',          kind: 'node', file: 'tools/check-probe-guard.mjs' },
  { name: 'player-modes',         kind: 'node', file: 'tools/check-player-modes.mjs' },
  { name: 'fullscreen',           kind: 'node', file: 'tools/check-fullscreen.mjs' },
  { name: 'mini-player',          kind: 'node', file: 'tools/check-mini.mjs' },
  { name: 'media-session',        kind: 'node', file: 'tools/check-media-session.mjs' },
  { name: 'waveform',             kind: 'node', file: 'tools/check-waveform.mjs' },
  { name: 'lrc',                  kind: 'node', file: 'tools/check-lrc.mjs' },
  { name: 'integration',          kind: 'node', file: 'tools/check-integration.mjs' },
  { name: 'php-render',           kind: 'node', file: 'tools/check-php-render.mjs' },
  { name: '3190-fixes',           kind: 'node', file: 'tools/check-3190-fixes.mjs' },
  { name: 'input-hardening',      kind: 'node', file: 'tools/check-input.mjs' },
  { name: 'core-assets-360',       kind: 'php',  file: 'tests/run-360.php' },
  { name: 'account-security',     kind: 'php',  file: 'tests/run-account-security.php' },
  { name: 'option-tree-security', kind: 'php',  file: 'tests/run-option-tree-security.php' },
  { name: 'account-workflows',    kind: 'php',  file: 'tests/run-391.php' },
  { name: 'direct-messages',      kind: 'php',  file: 'tests/run-312-dm.php' },
  { name: 'release-core',         kind: 'php',  file: 'tests/run-release-core.php' },
  { name: 'release-files',        kind: 'php',  file: 'tests/run-release-files.php' },
  { name: 'release-http',         kind: 'php',  file: 'tests/run-release-http.php' },
  { name: 'release-live',         kind: 'php',  file: 'tests/run-release-live.php' },
  { name: 'release-sms',          kind: 'php',  file: 'tests/run-release-sms.php' },
  { name: 'release-storage',      kind: 'php',  file: 'tests/run-release-storage.php' },
  { name: 'release-ui',           kind: 'php',  file: 'tests/run-release-ui.php' },
  { name: 'night-reload',         kind: 'node', file: 'tools/check-night-reload.mjs' },
  { name: 'playlist-access',      kind: 'node', file: 'tools/check-playlist-access.mjs' },
  { name: 'follow-notify',        kind: 'node', file: 'tools/check-follow-notify.mjs' },
  { name: 'version',              kind: 'node', file: 'tools/check-version.mjs' },
  { name: 'playlist-visibility',   kind: 'node', file: 'tools/check-playlist-visibility.mjs' },
  { name: 'release-prices',      kind: 'node', file: 'tools/check-release-prices.mjs' },
  { name: 'release-date-sync',   kind: 'node', file: 'tools/check-release-date-sync.mjs' },
  { name: 'fouc-lyrics-sync',    kind: 'node', file: 'tools/check-fouc-and-lyrics-sync.mjs' },
  { name: 'artist-grid-static',  kind: 'node', file: 'tools/check-artist-grid.mjs' },
  { name: 'search-420',           kind: 'php',  file: 'tests/run-420-search.php' },
  { name: 'verified-431',         kind: 'php',  file: 'tests/run-431-verified.php' },
  { name: 'loader-static',        kind: 'node', file: 'tools/check-loader.mjs' },
  { name: 'artist-marks',        kind: 'node', file: 'tools/check-artist-marks.mjs' },
  { name: 'artist-cache-420',     kind: 'php',  file: 'tests/run-420-artist-cache.php' },
  { name: 'performance-guards',   kind: 'php',  file: 'tests/run-performance-guards.php' },
  { name: 'settings-search',      kind: 'node', file: 'tools/check-admin-settings-search.mjs' },
  { name: 'probe-guard',          kind: 'node', file: 'tools/check-probe-guard.mjs' },
];

/* فقط با `--mutation`. کدِ production را موقتاً می‌شکند تا ببیند
   آزمون‌ها واقعاً می‌سنجند یا نه — «assertی که نمی‌تواند شکست
   بخورد، assert نیست». */
if (MUTATION) {
  SUITES.push({ name: 'mutation-check', kind: 'node', file: 'tools/mutation-check.mjs' });
}

const BROWSER = { name: 'browser (مرورگر واقعی)', kind: 'node', file: 'tests/browser/run-browser-tests.mjs' };

const run = (s) => {
  const cmd = s.kind === 'php' ? 'tools/php-test.mjs' : s.file;
  const args = s.kind === 'php' ? [s.file] : (s.args || []);
  const bin = s.kind === 'py' ? 'python3' : process.execPath;
  const realArgs = s.kind === 'php' ? [path.join(ROOT, 'tools', 'php-test.mjs'), ...args] : args;

  const r = spawnSync(bin, s.kind === 'php'
    ? ['tools/php-test.mjs', s.file]
    : [s.file, ...args], {
    cwd: ROOT, encoding: 'utf8', timeout: 300000,
  });

  const out = (r.stdout || '') + (r.stderr || '');
  const resultLine =
    (out.match(/RESULT[^\n]*/) || [])[0] ||
    (out.match(/^check:[^\n]*/m) || [])[0] ||
    (out.match(/^files=\d+ ok=\d+ bad=\d+/m) || [])[0] ||
    out.trim().split('\n').pop() ||
    '';

  return { ok: r.status === 0, line: (resultLine || '').trim(), raw: out };
};

console.log('═'.repeat(66));
console.log('اجرای آزمون‌های پروژه');
console.log('═'.repeat(66));

const results = [];
const suites = FAST ? SUITES : [...SUITES, BROWSER];

for (const s of suites) {
  process.stdout.write(s.name.padEnd(26) + ' ');
  const r = run(s);
  console.log((r.ok ? '✓ ' : '✗ ') + r.line.slice(0, 70));
  results.push({ ...s, ...r });
}

const failed = results.filter((r) => !r.ok);

console.log('═'.repeat(66));
console.log(`${results.length - failed.length}/${results.length} سوئیت پاس`);

if (failed.length) {
  console.log('\n✗ شکست‌ها:\n');
  for (const f of failed) {
    console.log(`── ${f.name}  (${f.file})`);
    console.log(f.raw.split('\n').filter((l) => l.includes('FAIL')).slice(0, 12).join('\n'));
    console.log('');
  }
  process.exit(1);
}

console.log('\nهمهٔ آزمون‌ها پاس شدند.');
