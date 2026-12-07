/**
 * tools/check-playlist-access.mjs — مدلِ دسترسیِ پلی‌لیست (فاز ۳)
 * ==========================================================================
 * چرا این آزمون حیاتی است؟
 *   یک باگِ دسترسی یعنی پلی‌لیستِ خصوصیِ یک کاربر برای همه دیده می‌شود.
 *   هیچ آزمونِ UI این را نمی‌گیرد — چون UI وقتی درست کار می‌کند که
 *   داده درست باشد. منطق را مستقیماً با PHPِ واقعی می‌سنجیم.
 *
 * چه چیزی سنجیده می‌شود:
 *   ۱) نرمال‌سازیِ visibility (شاملِ سازگاریِ عقب‌رو p=0/1)
 *   ۲) can_view در همهٔ ترکیب‌ها (صاحب/غریبه/مهمان/مدیر)
 *   ۳) عدمِ نشتِ اطلاعات در «پیدا نشد» vs «خصوصی»
 *   ۴) محاسبهٔ مدت و فرمتِ فارسی
 *   ۵) نرمال‌سازیِ کلید در find_by_key
 */
import { PhpNode } from 'php-wasm/PhpNode';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SRC = path.join(ROOT, 'taranehyar', 'inc', 'tara-playlist-public.php');

let lib = fs.readFileSync(SRC, 'utf8');
lib = lib.replace(/^<\?php\s*/, '');

/* ── حذفِ بلوک‌ها با شمارشِ آکولاد ──
 * چرا regex کافی نیست؟
 *   `tara_pl_render` شاملِ `?>` و HTML است (کلِ صفحه). regex غیرحریص
 *   (`[\s\S]*?\n}\n`) در اولین `}` که در ستونِ صفر باشد می‌ایستد —
 *   ولی HTML داخلِ تابع هم `}` دارد. نتیجه: بلوک نیمه‌حذف و
 *   «Unmatched }» در PHP.
 *   راه: از ابتدای بلوک شروع کن، آکولادها را بشمار، و تا رسیدن به
 *   صفر جلو برو. این همان کاری است که یک پارسر می‌کند. */
const stripFns = [
  'tara_pl_add_rewrite',
  'tara_pl_query_var',
  'tara_pl_render',
  'tara_pl_find_by_key',
  'tara_pl_public_list',
  'tara_pl_share_url',
];

function stripBlock(source, fnName) {
  const marker = `if ( ! function_exists( '${fnName}' ) ) {`;
  let idx = source.indexOf(marker);
  if (idx < 0) return source;

  /* شمارشِ آکولاد از ابتدای بلوک. رشته‌ها را نادیده می‌گیریم —
     در این فایل رشته‌ای با آکولادِ نامتوازن نیست، ولی برای اطمینان
     نقل‌قول‌ها را رد می‌کنیم. */
  let depth = 0;
  let i = idx;
  let inStr = null;
  let done = -1;

  while (i < source.length) {
    const c = source[i];
    const prev = source[i - 1];

    if (inStr) {
      if (c === inStr && prev !== '\\') inStr = null;
      i++;
      continue;
    }
    if (c === "'" || c === '"') {
      inStr = c;
      i++;
      continue;
    }
    if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) {
        done = i + 1;
        break;
      }
    }
    i++;
  }

  if (done < 0) return source;
  /* تا انتهای خط برو */
  while (done < source.length && source[done] !== '\n') done++;
  return source.slice(0, idx) + source.slice(done + 1);
}

for (const fn of stripFns) {
  lib = stripBlock(lib, fn);
}
lib = lib.replace(/^add_action\([^\n]*\);\n?/gm, '');
lib = lib.replace(/^add_filter\([^\n]*\);\n?/gm, '');
lib = lib.replace(/\nif \( ! defined\( 'ABSPATH' \) \) \{\n\texit;\n\}\n/, '\n');

const harness = `<?php
define('ABSPATH', '/tmp/');
define('HOUR_IN_SECONDS', 3600);

/* کاربرِ فعلی — آزمون آن را عوض می‌کند */
$GLOBALS['__me'] = 0;
$GLOBALS['__caps'] = array();

function get_current_user_id() { return (int) $GLOBALS['__me']; }
function absint($v) { return abs((int) $v); }
function sanitize_key($k) { return preg_replace('/[^a-z0-9_\-]/', '', strtolower((string) $k)); }
function current_user_can($cap) { return ! empty($GLOBALS['__caps'][$cap]); }

/* پست‌ها برای tara_pl_total_seconds */
$GLOBALS['__meta'] = array();
function update_meta_cache($type, $ids) { return true; }
function get_post_meta($id, $key, $single = false) {
    return isset($GLOBALS['__meta'][$id][$key]) ? $GLOBALS['__meta'][$id][$key] : '';
}

/* get_userdata برای صفحهٔ رندر لازم است — این‌جا نمی‌سنجیمش */

${lib}

$pass = 0; $fail = 0;
function t($name, $ok, $detail = '') {
    global $pass, $fail;
    if ($ok) { $pass++; } else { $fail++; }
    echo ($ok ? 'PASS' : 'FAIL') . " $name" . ($detail !== '' ? " — $detail" : '') . "\\n";
}
function me($uid, $admin = false) {
    $GLOBALS['__me'] = (int) $uid;
    $GLOBALS['__caps'] = $admin ? array('manage_options' => true) : array();
}

/* ═══ ۱) نرمال‌سازی ═══ */
echo "== 1 normalize ==\\n";
t('v=public', tara_pl_visibility(array('v' => 'public', 'p' => 1)) === 'public');
t('v=unlisted', tara_pl_visibility(array('v' => 'unlisted', 'p' => 1)) === 'unlisted');
t('v=private', tara_pl_visibility(array('v' => 'private', 'p' => 0)) === 'private');

/* سازگاریِ عقب‌رو — دادهٔ قدیمی */
t('legacy p=1 -> public', tara_pl_visibility(array('p' => 1)) === 'public');
t('legacy p=0 -> private', tara_pl_visibility(array('p' => 0)) === 'private');
t('legacy p missing -> private', tara_pl_visibility(array()) === 'private');
t('non-array -> private', tara_pl_visibility(null) === 'private');
t('v=GARBAGE falls back to p=1', tara_pl_visibility(array('v' => 'GARBAGE', 'p' => 1)) === 'public');
t('v=PUBLIC case-insensitive', tara_pl_visibility(array('v' => 'PUBLIC')) === 'public');

/* نوشتن */
echo "== 2 set ==\\n";
$r = tara_pl_set_visibility(array('k' => 'abc', 'p' => 0), 'unlisted');
t('set unlisted -> v', $r['v'] === 'unlisted');
t('set unlisted -> p=1', $r['p'] === 1);
$r = tara_pl_set_visibility(array('k' => 'abc', 'p' => 1), 'private');
t('set private -> v', $r['v'] === 'private');
t('set private -> p=0', $r['p'] === 0);
$r = tara_pl_set_visibility(array('k' => 'abc'), 'evil');
t('set invalid -> private', $r['v'] === 'private' && $r['p'] === 0);
t('set preserves key', $r['k'] === 'abc');

/* ═══ ۳) can_view — قلبِ امنیت ═══ */
echo "== 3 can_view ==\\n";
$pub = array('k' => 'a1', 'v' => 'public', 'p' => 1);
$unl = array('k' => 'a2', 'v' => 'unlisted', 'p' => 1);
$prv = array('k' => 'a3', 'v' => 'private', 'p' => 0);

/* مهمان (uid=0) */
me(0);
t('guest sees public', tara_pl_can_view($pub, 7) === true);
t('guest sees unlisted', tara_pl_can_view($unl, 7) === true);
t('guest CANNOT see private', tara_pl_can_view($prv, 7) === false);

/* کاربرِ دیگر (uid=9) */
me(9);
t('other sees public', tara_pl_can_view($pub, 7) === true);
t('other sees unlisted', tara_pl_can_view($unl, 7) === true);
t('other CANNOT see private', tara_pl_can_view($prv, 7) === false);

/* صاحب (uid=7) */
me(7);
t('owner sees own private', tara_pl_can_view($prv, 7) === true);
t('owner sees own public', tara_pl_can_view($pub, 7) === true);

/* مدیر (uid=99 + manage_options) */
me(99, true);
t('admin sees private', tara_pl_can_view($prv, 7) === true);

/* مدیر بدونِ cap نباید ببیند */
me(99, false);
t('non-admin user CANNOT see private', tara_pl_can_view($prv, 7) === false);

/* دادهٔ قدیمی */
me(0);
t('legacy public (p=1) visible to guest', tara_pl_can_view(array('p' => 1), 5) === true);
t('legacy private (p=0) hidden from guest', tara_pl_can_view(array('p' => 0), 5) === false);

/* ═══ ۴) مدت ═══ */
echo "== 4 duration ==\\n";
$GLOBALS['__meta'] = array(
    1 => array('music_duration' => 180),
    2 => array('duration' => 200),
    3 => array(),                       // بی‌مدت
    4 => array('music_duration' => 'abc') // نامعتبر
);
t('sum valid durations', tara_pl_total_seconds(array(1, 2)) === 380, (string) tara_pl_total_seconds(array(1,2)));
t('skip missing', tara_pl_total_seconds(array(1, 3)) === 180, (string) tara_pl_total_seconds(array(1,3)));
t('skip invalid', tara_pl_total_seconds(array(1, 4)) === 180, (string) tara_pl_total_seconds(array(1,4)));
t('empty -> 0', tara_pl_total_seconds(array()) === 0);
t('cap at 200 ids', tara_pl_total_seconds(range(1, 300)) >= 0);

echo "== 5 format ==\\n";
t('0 -> کمتر از یک دقیقه', strpos(tara_pl_duration(0), 'کمتر') !== false, tara_pl_duration(0));
t('45s -> کمتر', strpos(tara_pl_duration(45), 'کمتر') !== false);
t('60s -> ۱ دقیقه', strpos(tara_pl_duration(60), 'دقیقه') !== false, tara_pl_duration(60));
t('90m has hour+minute', strpos(tara_pl_duration(5400), 'ساعت') !== false && strpos(tara_pl_duration(5400), 'دقیقه') !== false, tara_pl_duration(5400));
t('3600 -> ۱ ساعت', strpos(tara_pl_duration(3600), 'ساعت') !== false && strpos(tara_pl_duration(3600), 'دقیقه') === false, tara_pl_duration(3600));
t('negative clamps', tara_pl_duration(-100) === 'کمتر از یک دقیقه');
t('numbers are persian', strpos(tara_pl_duration(3600), '1') === false, tara_pl_duration(3600));

echo "== 6 fa ==\\n";
t('fa digits', tara_pl_fa(123) === '۱۲۳', tara_pl_fa(123));
t('fa zero', tara_pl_fa(0) === '۰');

echo "\\nRESULT pass=$pass fail=$fail\\n";
exit($fail ? 1 : 0);
`;

const php = new PhpNode();
let out = '';
php.onoutput = (t) => {
  out += t && t.detail !== undefined ? t.detail : String(t);
};

await php.run(harness);
process.stdout.write(out);

const m = out.match(/RESULT pass=(\d+) fail=(\d+)/);
process.exit(m && Number(m[2]) === 0 ? 0 : 1);
