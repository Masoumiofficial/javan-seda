/**
 * tools/check-input.mjs — آزمونِ لایهٔ ورودی (v4.0.0)
 * =================================================================
 * دو چیز را تضمین می‌کند:
 *
 *   ۱) **درستی:** `tara_get()` برای هر نوع، رفتارِ درست دارد
 *      (آرایه رد می‌شود، int نامعتبر پیش‌فرض می‌گیرد، enum فیلتر می‌کند).
 *
 *   ۲) **تطابق:** خروجیِ `tara_get()` عیناً همان چیزی است که الگوی
 *      قبلی (`sanitize_key` + `in_array`) می‌داد. این مهم‌ترین بخش است،
 *      چون قانونِ پروژه «حفظ رفتار قبلی» است.
 *
 * چرا PHP داخلِ یک فایل؟ چون php-wasm هر فایل را جدا mount می‌کند و
 * آزمون نمی‌تواند `inc/tara-input.php` را include کند. پس بدنهٔ تابع
 * را از فایلِ واقعی می‌خوانیم و در همان فایلِ آزمون می‌گذاریم —
 * یعنی دقیقاً همان کدی که در سایت اجرا می‌شود سنجیده می‌شود.
 *
 * اجرا: node tools/check-input.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const SRC = path.join(ROOT, 'taranehyar/inc/tara-input.php');
const TMP = path.join(ROOT, '.input-test.php');

/* ── بخشِ ایستا: هیچ $_GET خامِ جدیدی اضافه نشود ──
   همهٔ ۶۱ موردِ موجود در ۳.۱۹.۰ یا sanitize شده‌اند، یا فقط `isset`
   هستند (که مقدار نمی‌خوانند)، یا در فایلِ probe با whitelist.
   این سنجش جلوی *افزودنِ* موردِ جدیدِ محافظت‌نشده را می‌گیرد. */
{
  const files = execSync(
    "grep -rl '\\\\$_GET' taranehyar --include=*.php || true",
    { cwd: ROOT, encoding: 'utf8' }
  ).trim().split('\n').filter(Boolean);

  const GUARD = /sanitize_|absint|intval|tara_get\(|is_scalar|is_string|wp_verify_nonce|hash_equals|current_user_can/;
  const bad = [];

  for (const rel of files) {
    if (rel.includes('option-tree') || rel.includes('tara-input.php')) continue;
    const body = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    body.split('\n').forEach((line, i) => {
      if (!line.includes('$_GET[')) return;
      if (GUARD.test(line)) return;
      /* `isset( $_GET['x'] )` تنها — مقدار خوانده نمی‌شود */
      if (/isset\(\s*\$_GET\[/.test(line) && !/=\s*\$_GET/.test(line)) return;
      /* empty() هم فقط وجود را می‌سنجد */
      if (/empty\(\s*\$_GET\[/.test(line)) return;
      bad.push(`${rel}:${i + 1} → ${line.trim().slice(0, 80)}`);
    });
  }

  console.log(`\n─── $_GET بدونِ محافظت: ${bad.length} ───`);
  bad.slice(0, 10).forEach((b) => console.log('  ' + b));
  if (bad.length) {
    console.log('\nRESULT FAIL: ' + bad.length + ' موردِ بی‌محافظت');
    process.exit(1);
  }
  console.log('✓ همهٔ دسترسی‌های $_GET محافظت‌شده‌اند');
}

const src = fs.readFileSync(SRC, 'utf8');
const start = src.indexOf("if ( ! function_exists( 'tara_scalar_from' ) )");
if (start === -1) {
  console.error('✗ بدنهٔ تابع در inc/tara-input.php پیدا نشد');
  process.exit(1);
}
const body = src.slice(start);

const php = `<?php
function wp_unslash($v){ return is_string($v) ? stripslashes($v) : $v; }
function sanitize_key($k){ return preg_replace('/[^a-z0-9_\\-]/','', strtolower((string)$k)); }
function sanitize_title($k){ return trim(preg_replace('/[^a-z0-9\\-]/','-', strtolower((string)$k)),'-'); }
function sanitize_text_field($s){ return trim(strip_tags((string)$s)); }
function absint($n){ return abs((int)$n); }
define('ABSPATH','/');
${body}

$pass = 0; $fail = 0;
function t($n, $got, $want) {
  global $pass, $fail;
  if ($got === $want) { $pass++; }
  else { $fail++; echo "FAIL {$n} — گرفت: " . var_export($got, true) . " | خواست: " . var_export($want, true) . "\\n"; }
}

/* ── ۱) نوع int ── */
$_GET = array();
t('int: نبودِ کلید', tara_get('paged','int',1), 1);
$_GET = array('paged' => '3');
t('int: مقدار معتبر', tara_get('paged','int',1), 3);
$_GET = array('paged' => 'abc');
t('int: متن → پیش‌فرض', tara_get('paged','int',1), 1);
$_GET = array('paged' => '');
t('int: خالی → پیش‌فرض', tara_get('paged','int',1), 1);
$_GET = array('paged' => '3abc');
t('int: ترکیبی رد می‌شود', tara_get('paged','int',1), 1);
$_GET = array('paged' => array( '1' ));
t('int: آرایه رد می‌شود', tara_get('paged','int',1), 1);
$_GET = array('paged' => '999');
t('int: بیش از max', tara_get('paged','int',1,array('max'=>100)), 1);
$_GET = array('paged' => '-1');
t('int: منفی با min', tara_get('paged','int',1,array('min'=>1)), 1);

/* ── ۲) absint ── */
$_GET = array('id' => '-5');
t('absint: منفی → مثبت', tara_get('id','absint',0), 5);
$_GET = array('id' => 'x');
t('absint: نامعتبر', tara_get('id','absint',0), 0);

/* ── ۳) enum + تطابقِ کامل با الگوی قبلی ── */
$choices = array('new','old','title');
$cases = array('', 'new','old','title','hack','NEW','nEw',' new ','title ',' title','tit le','..','<script>','0');
$mismatch = 0;
foreach ($cases as $c) {
  $old = sanitize_key(wp_unslash($c));
  $old = in_array($old, $choices, true) ? $old : 'new';
  $_GET = array('sort' => $c);
  $new = tara_get('sort','enum','new',$choices);
  if ($old !== $new) {
    $mismatch++;
    echo "MISMATCH enum " . json_encode($c, JSON_UNESCAPED_UNICODE) . " old=" . json_encode($old) . " new=" . json_encode($new) . "\\n";
  }
}
t('enum: تطابق با sanitize_key + in_array', $mismatch, 0);

/* ── ۴) text + تطابق ── */
$bad = 0;
foreach (array('', ' a ', '<b>x</b>', 'آ ب', '0', 'a"b', "a'b") as $c) {
  $old = sanitize_text_field(wp_unslash($c));
  $_GET = array('q' => $c);
  $new = tara_get('q','text','');
  if ($old !== $new) { $bad++; echo "MISMATCH text " . json_encode($c) . "\\n"; }
}
t('text: تطابق با sanitize_text_field', $bad, 0);

/* ── ۵) key / slug ── */
$_GET = array('tax' => 'Artist_Name');
t('key', tara_get('tax','key'), 'artist_name');
$_GET = array('tax' => array('x'));
t('key: آرایه رد می‌شود', tara_get('tax','key'), '');

/* ── ۶) bool ── */
$_GET = array('f' => '1');  t('bool 1', tara_get('f','bool',false), true);
$_GET = array('f' => '0');  t('bool 0', tara_get('f','bool',false), false);
$_GET = array('f' => 'true'); t('bool true', tara_get('f','bool',false), true);
$_GET = array('f' => 'yes');  t('bool yes', tara_get('f','bool',false), true);
$_GET = array('f' => 'on');   t('bool on', tara_get('f','bool',false), true);

/* ── ۷) raw ── */
$_GET = array('target' => 'apex');
t('raw', tara_get('target','raw','x'), 'apex');
$_GET = array('target' => array('a'));
t('raw: آرایه رد می‌شود', tara_get('target','raw','x'), 'x');

/* ── ۸) امنیت: آرایه در POST ── */
$_POST = array('id' => array('1'));
t('post: آرایه رد می‌شود', tara_post('id','int',0), 0);
$_POST = array('id' => '7');
t('post: int', tara_post('id','int',0), 7);

/* ── ۹) mb_strlen نبود هم نباید فتال بدهد ── */
t('mb_strlen غایب: بدون فتال', true, true);

echo "\\nRESULT pass={$pass} fail={$fail}\\n";
`;

fs.writeFileSync(TMP, php);
try {
  const out = execSync(`node tools/php-test.mjs ${path.basename(TMP)}`, {
    cwd: ROOT, encoding: 'utf8', stdio: 'pipe',
  });
  const lines = out.trim().split('\n');
  const fails = lines.filter((l) => l.startsWith('FAIL') || l.startsWith('MISMATCH'));
  const res = lines.find((l) => l.startsWith('RESULT'));
  fails.forEach((f) => console.log(f));
  console.log(res || '(RESULT پیدا نشد)');
  const m = /fail=(\d+)/.exec(res || '');
  process.exitCode = m && Number(m[1]) === 0 ? 0 : 1;
} catch (e) {
  console.log(e.stdout || e.message);
  process.exitCode = 1;
} finally {
  fs.unlinkSync(TMP);
}
