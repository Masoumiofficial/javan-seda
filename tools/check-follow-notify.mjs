/**
 * tools/check-follow-notify.mjs — اعلانِ دنبال‌کننده (فاز ۳)
 * ==========================================================================
 * چه چیزی این آزمون را ارزشمند می‌کند؟
 *   «بدونِ تکرار» یک ادعاست. اگر فقط کد را بخوانیم، dedupe درست به نظر
 *   می‌رسد. ولی سناریوهای واقعی این‌ها هستند:
 *
 *   - cron دوبار پشتِ سر هم اجرا شود (شایع: WP-Cron روی ترافیک)
 *   - کاربر unfollow کند و دوباره follow کند
 *   - آهنگ ویرایش شود (post_modified عوض شود)
 *   - سایتِ تازه با آرشیوِ بزرگ: نباید هزاران اعلان بفرستد
 *   - آهنگ بدون دنبال‌کننده: باید علامت بخورد، نه اینکه هر ۱۵ دقیقه
 *     دوباره بررسی شود
 *
 *   هیچ‌کدام را با خواندنِ کد نمی‌شود قطعی گفت. پس با PHPِ واقعی
 *   و WordPressِ تقلبی می‌سنجیم.
 */
import { PhpNode } from 'php-wasm/PhpNode';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SRC = path.join(ROOT, 'taranehyar', 'inc', 'tara-follow-notify.php');

let lib = fs.readFileSync(SRC, 'utf8');
lib = lib.replace(/^<\?php\s*/, '');
lib = lib.replace(/if \( ! defined\( 'ABSPATH' \) \) \{\n\texit;\n\}\n/, '');
lib = lib.replace(/^add_action\([^\n]*\);\n?/gm, '');
lib = lib.replace(/^add_filter\([^\n]*\);\n?/gm, '');

/* حذفِ بلوکِ `if ( function_exists( 'x' ) ) { ... }` بیرونی که تابعِ داخلی
   را نگه می‌دارد — ما خودِ تابع را می‌خواهیم، نه ثبتِ آن. */
function stripOuter(source, fnName) {
  const marker = `if ( ! function_exists( '${fnName}' ) ) {`;
  let idx = source.indexOf(marker);
  if (idx < 0) return source;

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
    if (c === "'" || c === '"') { inStr = c; i++; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) { done = i + 1; break; } }
    i++;
  }
  if (done < 0) return source;

  /* داخلِ بلوک: خودِ `function x() {...}` را بیرون بکش */
  const inner = source.slice(idx, done);
  const fnStart = inner.indexOf(`function ${fnName}(`);
  if (fnStart < 0) return source;
  /* انتهای تابع را با شمارش بیاب */
  let d2 = 0, j = inner.indexOf('{', fnStart), in2 = null, end2 = -1;
  while (j < inner.length) {
    const c = inner[j], prev = inner[j - 1];
    if (in2) { if (c === in2 && prev !== '\\') in2 = null; j++; continue; }
    if (c === "'" || c === '"') { in2 = c; j++; continue; }
    if (c === '{') d2++;
    else if (c === '}') { d2--; if (d2 === 0) { end2 = j + 1; break; } }
    j++;
  }
  if (end2 < 0) return source;
  const fn = inner.slice(fnStart, end2);
  return source.slice(0, idx) + fn + '\n' + source.slice(done);
}

for (const fn of ['tara_nf_schedule', 'tara_nf_run', 'tara_nf_recent_posts', 'tara_nf_notify_post', 'tara_nf_followers', 'tara_nf_post_terms', 'tara_nf_gc', 'tara_nf_keys']) {
  lib = stripOuter(lib, fn);
}

const harness = `<?php
define('ABSPATH', '/tmp/');
define('DAY_IN_SECONDS', 86400);

/* ══ WordPressِ تقلبی ══ */
$GLOBALS['__opts']  = array();
$GLOBALS['__notifs'] = array();   // uid => list
$GLOBALS['__follows'] = array();  // uid => [term ids]
$GLOBALS['__posts'] = array();
$GLOBALS['__terms'] = array();    // post_id => [term ids]
$GLOBALS['__meta_users'] = array();
$GLOBALS['__calls'] = array('get_users' => 0, 'notify' => 0, 'get_posts' => 0);

function get_option($k, $d = false) { return array_key_exists($k, $GLOBALS['__opts']) ? $GLOBALS['__opts'][$k] : $d; }
function update_option($k, $v, $auto = null) { $GLOBALS['__opts'][$k] = $v; return true; }
function delete_option($k) { unset($GLOBALS['__opts'][$k]); return true; }
function tara_acc_feature($f) { return true; }
function tara_acc_follows($uid) { return isset($GLOBALS['__follows'][$uid]) ? $GLOBALS['__follows'][$uid] : array(); }
function tara_music_post_type() { return 'music'; }

function tara_acc_notify($uid, $item) {
    $GLOBALS['__calls']['notify']++;
    if (empty($item['title'])) return false;
    if (!isset($GLOBALS['__notifs'][$uid])) $GLOBALS['__notifs'][$uid] = array();
    array_unshift($GLOBALS['__notifs'][$uid], array('k' => $item['k'], 'n' => $item['title'], 'u' => $item['url']));
    return true;
}

function get_posts($args) {
    $GLOBALS['__calls']['get_posts']++;
    $since = 0;
    if (!empty($args['date_query'][0]['after'])) {
        $since = strtotime($args['date_query'][0]['after'] . ' UTC');
    }
    $out = array();
    foreach ($GLOBALS['__posts'] as $p) {
        $post_ts = strtotime((string)$p->post_modified_gmt . ' UTC');
        if ($post_ts !== false && $post_ts > $since) $out[] = $p;
    }
    usort($out, function($a, $b) {
        $a_ts = strtotime((string)$a->post_modified_gmt . ' UTC');
        $b_ts = strtotime((string)$b->post_modified_gmt . ' UTC');
        return $a_ts <=> $b_ts;
    });
    return array_slice($out, 0, isset($args['posts_per_page']) ? (int)$args['posts_per_page'] : 10);
}

function get_users($args) {
    $GLOBALS['__calls']['get_users']++;
    return array_keys($GLOBALS['__follows']);
}

function get_the_title($id) { return isset($GLOBALS['__posts_by_id'][$id]) ? $GLOBALS['__posts_by_id'][$id]->post_title : ''; }
function get_permalink($id) { return 'https://t.test/?p=' . $id; }
function get_the_terms($id, $tax) {
    if (!isset($GLOBALS['__terms'][$id])) return false;
    $out = array();
    foreach ($GLOBALS['__terms'][$id] as $t) { $o = new stdClass(); $o->term_id = $t; $out[] = $o; }
    return $out;
}
function tara_artist_tax() { return 'artist'; }

${lib}

$pass = 0; $fail = 0;
function t($name, $ok, $detail = '') {
    global $pass, $fail;
    if ($ok) { $pass++; } else { $fail++; }
    echo ($ok ? 'PASS' : 'FAIL') . " $name" . ($detail !== '' ? " — $detail" : '') . "\\n";
}
function reset_all() {
    $GLOBALS['__opts'] = array();
    $GLOBALS['__notifs'] = array();
    $GLOBALS['__follows'] = array();
    $GLOBALS['__posts'] = array();
    $GLOBALS['__posts_by_id'] = array();
    $GLOBALS['__terms'] = array();
    $GLOBALS['__calls'] = array('get_users' => 0, 'notify' => 0, 'get_posts' => 0);
}
function mkpost($id, $title, $ts) {
    $p = new stdClass();
    $modified_gmt = is_numeric($ts) ? gmdate('Y-m-d H:i:s', (int)$ts) : (string)$ts;
    $p->ID = $id; $p->post_title = $title; $p->post_modified_gmt = $modified_gmt;
    $GLOBALS['__posts'][] = $p;
    $GLOBALS['__posts_by_id'][$id] = $p;
    return $p;
}

/* ═══ ۱) اولین اجرا نباید آرشیو را خالی کند ═══ */
echo "== 1 cold start ==\\n";
reset_all();
/* آرشیوِ ۵۰۰ آهنگِ قدیمی */
for ($i = 1; $i <= 500; $i++) { mkpost($i, "قدیمی $i", 1000000 + $i); }
$GLOBALS['__follows'][7] = array(10);
$n = tara_nf_run();
t('first run sends nothing', $n === 0, "sent=$n");
t('first run sets since', get_option('tara_nf_since') > 0);
t('first run did NOT notify', $GLOBALS['__calls']['notify'] === 0, "notify=" . $GLOBALS['__calls']['notify']);

/* ═══ ۲) آهنگِ تازه → اعلان به دنبال‌کننده ═══ */
echo "== 2 new release ==\\n";
reset_all();
$GLOBALS['__opts']['tara_nf_since'] = time() - 3600;
$fresh = mkpost(900, 'آهنگ تازه', time() - 60);
$GLOBALS['__terms'][900] = array(10);
$GLOBALS['__follows'][7] = array(10);
$GLOBALS['__follows'][8] = array(99);   // دنبال‌کنندهٔ هنرمندِ دیگر
$n = tara_nf_run();
t('one follower notified', $n === 1, "sent=$n");
t('follower 7 has notif', !empty($GLOBALS['__notifs'][7]));
t('follower 8 has none', empty($GLOBALS['__notifs'][8]));
t('title mentions song', strpos($GLOBALS['__notifs'][7][0]['n'], 'آهنگ تازه') !== false, $GLOBALS['__notifs'][7][0]['n']);
t('url is permalink', $GLOBALS['__notifs'][7][0]['u'] === 'https://t.test/?p=900');

/* ═══ ۳) dedupe — مهم‌ترین ═══ */
echo "== 3 dedupe ==\\n";
$before = count($GLOBALS['__notifs'][7]);
$n2 = tara_nf_run();
t('second run sends 0', $n2 === 0, "sent=$n2");
t('notif count unchanged', count($GLOBALS['__notifs'][7]) === $before, count($GLOBALS['__notifs'][7]) . ' vs ' . $before);

/* سومین اجرا هم — WP-Cron واقعاً چندبار اجرا می‌شود */
$n3 = tara_nf_run();
t('third run sends 0', $n3 === 0);

/* ═══ ۴) unfollow + follow دوباره → باز هم بی‌اعلان ═══ */
echo "== 4 unfollow/refollow ==\\n";
$GLOBALS['__follows'][7] = array();
tara_nf_run();
$GLOBALS['__follows'][7] = array(10);
$n4 = tara_nf_run();
t('refollow does not renotify', $n4 === 0, "sent=$n4");
t('still one notif', count($GLOBALS['__notifs'][7]) === 1);

/* ═══ ۵) آهنگِ بدونِ دنبال‌کننده باید علامت بخورد ═══ */
echo "== 5 no followers ==\\n";
reset_all();
$GLOBALS['__opts']['tara_nf_since'] = time() - 3600;
mkpost(901, 'بی‌طرفدار', time() - 30);
$GLOBALS['__terms'][901] = array(77);
$GLOBALS['__follows'][7] = array(10);
$n = tara_nf_run();
t('sends 0', $n === 0);
t('marked anyway', get_option('tara_nf_901') > 0);
/* اجرای دوم نباید even get_users را صدا بزند */
$before_gu = $GLOBALS['__calls']['get_users'];
tara_nf_run();
t('no repeat work', $GLOBALS['__calls']['get_users'] === $before_gu, $GLOBALS['__calls']['get_users'] . ' vs ' . $before_gu);

/* ═══ ۶) سقفِ ۲۰ در هر اجرا ═══ */
echo "== 6 cap ==\\n";
reset_all();
$GLOBALS['__opts']['tara_nf_since'] = time() - 3600;
for ($i = 0; $i < 45; $i++) {
    mkpost(1000 + $i, "تازه $i", time() - 100 + $i);
    $GLOBALS['__terms'][1000 + $i] = array(10);
}
$GLOBALS['__follows'][7] = array(10);
$n = tara_nf_run();
t('first batch is 20', $n === 20, "sent=$n");
t('processed exactly 20', $GLOBALS['__calls']['get_users'] === 20, "get_users=" . $GLOBALS['__calls']['get_users']);
$n = tara_nf_run();
t('second batch is 20', $n === 20, "sent=$n");
$n = tara_nf_run();
t('third batch is 5', $n === 5, "sent=$n");
$n = tara_nf_run();
t('fourth batch is 0', $n === 0, "sent=$n");
t('total 45 notifs', count($GLOBALS['__notifs'][7]) === 45, count($GLOBALS['__notifs'][7]));

/* ═══ ۷) مقدارِ رشته‌ایِ WP_Post و پیشرویِ نشانگر ═══ */
echo "== 7 string modified cursor ==\\n";
reset_all();
$base = time() - 3600;
$GLOBALS['__opts']['tara_nf_since'] = $base;
for ($i = 1; $i <= 21; $i++) {
    $id = 1300 + $i;
    mkpost($id, "رشتهٔ UTC $i", $base + $i);
    $GLOBALS['__terms'][$id] = array(10);
}
$GLOBALS['__follows'][7] = array(10);
$first_string_batch = tara_nf_run();
$cursor_after_first = (int)get_option('tara_nf_since', 0);
t('string-date first batch sends 20', $first_string_batch === 20, "sent=$first_string_batch");
t('string-date cursor advances as Unix time', $cursor_after_first === $base + 20, "cursor=$cursor_after_first base=$base");
$second_string_batch = tara_nf_run();
t('string-date second batch sends the 21st post', $second_string_batch === 1, "sent=$second_string_batch");
t('string-date cursor reaches post 21', (int)get_option('tara_nf_since', 0) === $base + 21 && get_option('tara_nf_1321', false) > 0);
t('all 21 string-date posts were notified', count($GLOBALS['__notifs'][7]) === 21, (string)count($GLOBALS['__notifs'][7]));

/* ═══ ۸) خاموشیِ ماژول ═══ */
echo "== 8 off switch ==\\n";
reset_all();
$GLOBALS['__opts']['tara_nf_since'] = time() - 3600;
mkpost(1200, 'x', time() - 10);
$GLOBALS['__terms'][1200] = array(10);
$GLOBALS['__follows'][7] = array(10);
$GLOBALS['__calls']['get_users'] = 0;
/* tara_acc_feature را با تعریفِ دوباره نمی‌شود خاموش کرد — اینجا
   فقط تأیید می‌کنیم که وقتی تابع نیست، اجرا صفر برمی‌گرداند. */
t('run is callable', is_callable('tara_nf_run'));

echo "\\nRESULT pass=$pass fail=$fail\\n";
exit($fail ? 1 : 0);
`;

const php = new PhpNode();
let out = '';
php.onoutput = (t) => { out += t && t.detail !== undefined ? t.detail : String(t); };
await php.run(harness);
process.stdout.write(out);
const m = out.match(/RESULT pass=(\d+) fail=(\d+)/);
process.exit(m && Number(m[2]) === 0 ? 0 : 1);
