#!/usr/bin/env node
/**
 * آزمونِ هم‌سان‌سازیِ تاریخِ انتشار — v4.1.3
 * =================================================================
 * چه چیزی را می‌سنجد؟
 *
 *   ۱) هم‌سان‌سازی `post_date` را از تاریخِ واقعی می‌نویسد، ساعت را
 *      نگه می‌دارد و فقط برای نوشته‌های منتشرشده کار می‌کند.
 *   ۲) حلقهٔ `wp_update_post` → `save_post` بی‌نهایت نمی‌شود.
 *   ۳) `posts_clauses` از LEFT JOIN استفاده می‌کند، نه INNER — وگرنه
 *      آهنگ‌های بدونِ تاریخ ناپدید می‌شوند.
 *   ۴) هوکِ ترتیب فقط روی کوئریِ اصلیِ خانه/آرشیو اجرا می‌شود.
 *   ۵) ابزارِ پیشخوان پیش‌فرض هیچ چیزی نمی‌نویسد.
 *
 * چرا این آزمون لازم است؟
 *   این قابلیت `post_date` را عوض می‌کند — برگشت‌ناپذیرترین چیزی که
 *   یک قالب می‌تواند لمس کند. یک باگِ کوچک این‌جا یعنی تاریخِ انتشارِ
 *   کلِ آرشیو غلط می‌شود. پس باید با stub اجرا شود، نه فقط خوانده.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PhpNode } = require('php-wasm/PhpNode');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const THEME = path.join(ROOT, 'taranehyar');

let pass = 0;
let fail = 0;
const t = (name, ok, detail = '') => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const read = (p) => fs.readFileSync(path.join(THEME, p), 'utf8');
const dateSrc = read('inc/tara-release-date.php');
const toolsSrc = read('inc/tara-date-tools.php');

/* ═══════════ ۱) ایستا: چیزهایی که باید در کد باشند ═══════════ */

t('تابعِ هم‌سان‌سازی وجود دارد', /function tara_p1_date_sync_post_date\s*\(/.test(dateSrc));
t('از save_post صدا زده می‌شود', /tara_p1_date_sync_post_date\(\s*\$post_id,\s*\$iso\s*\)/.test(dateSrc));
t('نگهبانِ حلقه هست', /\$GLOBALS\['tara_p1_syncing'\]/.test(dateSrc));
t('فقط publish/future', /array\(\s*'publish',\s*'future'\s*\)/.test(dateSrc));
t('ساعت را از post_date نگه می‌دارد', /preg_match\(\s*'\/\(\\d\{2\}:\\d\{2\}:\\d\{2\}\)\/'/.test(dateSrc));

t('ابزار: اسکن', /function tara_date_sync_scan\s*\(/.test(toolsSrc));
t('ابزار: اعمال', /function tara_date_sync_apply\s*\(/.test(toolsSrc));
t('ابزار: بازگردانی', /function tara_date_sync_restore\s*\(/.test(toolsSrc));
t('ابزار: پشتیبان می‌نویسد', /_tara_date_sync_backup/.test(toolsSrc));
t('ابزار: nonce دارد', /check_admin_referer\(\s*'tara_date_sync'\s*\)/.test(toolsSrc));
/* ⚠ درس: تستِ اولم `/tara_date_sync_confirm/.test(...)` بود. حذفِ
   بررسیِ واقعی، آزمون را سبز نگه داشت — چون همان نام در <input>ِ فرم
   هم هست. حالا خودِ شرط سنجیده می‌شود، نه وجودِ رشته. */
const confirmGuard = /if \(\s*empty\(\s*\$_POST\['tara_date_sync_confirm'\]\s*\)\s*\)\s*\{\s*\n?\s*wp_safe_redirect/.test(toolsSrc);
t('ابزار: تیکِ تأیید واقعاً جلوی نوشتن را می‌گیرد', confirmGuard);

/* ⚠ باگِ ۴.۱.۳: کارت را با `replace(..., 1)` روی اولین «ty-columns»
   گذاشتم — که در صفحهٔ **پیشخوان** بود، نه ابزارها. کاربر کارت را
   پیدا نکرد. هیچ‌یک از ۲۹ assert نمی‌پرسید «این کارت کجا رندر
   می‌شود؟». حالا می‌پرسند. */
const viewsSrc = read('inc/admin-panel-views.php');
const callAt = viewsSrc.indexOf('tara_date_sync_render');
const toolsAt = viewsSrc.indexOf('function taranehyar_render_tools');
const dashAt = viewsSrc.indexOf('function taranehyar_render_dashboard');
t('کارت در تابعِ «ابزارها» رندر می‌شود', toolsAt > 0 && callAt > toolsAt);
t('کارت در «پیشخوان» نیست', !(dashAt >= 0 && callAt > dashAt && callAt < toolsAt));

/* ترتیب */
t('هوکِ pre_get_posts', /add_action\(\s*'pre_get_posts'/.test(toolsSrc));
t('فقط کوئریِ اصلی', /\$q->is_main_query\(\)/.test(toolsSrc));
t('در پیشخوان اجرا نمی‌شود', /is_admin\(\)/.test(toolsSrc));
t('JOINها برای حفظ آثار بی‌متا LEFT هستند', /LEFT JOIN/.test(toolsSrc) && !/INNER JOIN[^\n]*tara_rd/.test(toolsSrc));
t('تاریخِ متا در SQL اعتبارسنجیِ تقویمی می‌شود', toolsSrc.includes('function tara_date_sync_meta_date_key') && /% 400 = 0/.test(toolsSrc) && /BETWEEN 1900 AND 2100/.test(toolsSrc));
t('مرتب‌سازی برای متای نامعتبر به post_date برمی‌گردد', /COALESCE\(\{\$meta_expr\}, \{\$sort_fallback\}\)/.test(toolsSrc));
t('بدون هیچ متایی، ترتیب native وردپرس حفظ می‌شود', toolsSrc.includes('! $has_meta && $needs_order'));

/* ═══════════ ۲) اجرای واقعی: هم‌سان‌سازی ═══════════ */

const php = new PhpNode();
let out = '';
php.onoutput = (x) => {
  out += x && x.detail !== undefined ? x.detail : String(x);
};
php.onerror = (x) => {
  out += x && x.detail !== undefined ? x.detail : String(x);
};

/* stubِ وردپرس — کمینه، فقط چیزی که تابع لازم دارد. */
const stub = `
class WP_Error { public function __construct(public $c='', public $m=''){} }
function is_wp_error($x){ return $x instanceof WP_Error; }

$GLOBALS['POSTS'] = array();
function mk($id,$date,$status='publish'){ $GLOBALS['POSTS'][$id]=(object)array('ID'=>$id,'post_date'=>$date,'post_status'=>$status); }
function get_post($id){ return isset($GLOBALS['POSTS'][$id]) ? $GLOBALS['POSTS'][$id] : null; }
function get_gmt_from_date($d){ return $d; }

$GLOBALS['UPDATES'] = array();
function wp_update_post($arr,$err=false){
  $id = (int)$arr['ID'];
  $GLOBALS['UPDATES'][] = $arr;
  if (!isset($GLOBALS['POSTS'][$id])) return $err ? new WP_Error('x','y') : 0;
  if (isset($arr['post_date'])) $GLOBALS['POSTS'][$id]->post_date = $arr['post_date'];
  return $id;
}
$GLOBALS['META'] = array();
function get_post_meta($id,$k,$single=false){ return isset($GLOBALS['META'][$id][$k]) ? $GLOBALS['META'][$id][$k] : ''; }
function update_post_meta($id,$k,$v){ $GLOBALS['META'][$id][$k]=$v; return true; }
function delete_post_meta($id,$k){ unset($GLOBALS['META'][$id][$k]); return true; }
function ot_get_option($k,$d=''){ return $d; }
function apply_filters($t,$v){ return $v; }

/* فقط تابعِ هم‌سان‌سازی را لازم داریم — بقیهٔ فایل هوک دارد. */
`;

/* تابع را از فایل بیرون بکش. */
const grab = (src, name) => {
  const start = src.indexOf(`function ${name}(`);
  if (start < 0) return '';
  let depth = 0;
  let i = src.indexOf('{', start);
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) {
        i++;
        break;
      }
    }
  }
  return src.slice(start, i);
};

const syncFn = grab(dateSrc, 'tara_p1_date_sync_post_date');
const enabledFn = grab(dateSrc, 'tara_p1_sync_enabled');
t('تابعِ هم‌سان‌سازی استخراج شد', syncFn.length > 300, `${syncFn.length} بایت`);

let booted = false;
const run = async (code) => {
  out = '';
  await php.run(`<?php ${booted ? '' : stub}${booted ? '' : enabledFn + '\n' + syncFn} ${code}`);
  booted = true;
  return out.trim();
};

const cases = [
  [
    'تاریخ عوض می‌شود، ساعت می‌ماند',
    `mk(1,'2026-10-15 09:34:21'); echo 'R'.(tara_p1_date_sync_post_date(1,'1999-08-02')?'Y':'N').'R';
     echo '|'.get_post(1)->post_date.'|';`,
    'RYR|1999-08-02 09:34:21|',
  ],
  [
    'اگر یکی است هیچ نوشتنی نمی‌شود',
    `$GLOBALS['UPDATES']=array(); mk(2,'1999-08-02 12:00:00');
     echo 'R'.(tara_p1_date_sync_post_date(2,'1999-08-02')?'Y':'N').'R'.count($GLOBALS['UPDATES']);`,
    'RNR0',
  ],
  [
    'پیش‌نویس دست‌نخورده می‌ماند',
    `$GLOBALS['UPDATES']=array(); mk(3,'2026-10-15 12:00:00','draft');
     echo 'R'.(tara_p1_date_sync_post_date(3,'1999-08-02')?'Y':'N').'R'.count($GLOBALS['UPDATES']);`,
    'RNR0',
  ],
  [
    'تاریخ نامعتبر رد می‌شود',
    `mk(4,'2026-10-15 12:00:00');
     echo 'R'.(tara_p1_date_sync_post_date(4,'bogus')?'Y':'N').'R'.get_post(4)->post_date;`,
    'RNR2026-10-15 12:00:00',
  ],
  [
    'نگهبانِ حلقه جلوی بازگشت را می‌گیرد',
    `mk(5,'2026-10-15 12:00:00'); $GLOBALS['tara_p1_syncing']=true;
     echo 'R'.(tara_p1_date_sync_post_date(5,'1999-08-02')?'Y':'N').'R';`,
    'RNR',
  ],
  [
    'پستِ ناموجود رد می‌شود',
    `echo 'R'.(tara_p1_date_sync_post_date(999,'1999-08-02')?'Y':'N').'R';`,
    'RNR',
  ],
];

for (const [name, code, expected] of cases) {
  const got = await run(code);
  t(name, got === expected, `«${got}»${got === expected ? '' : ` ≠ «${expected}»`}`);
}

/* ═══════════ ۳) اجرای واقعی: بندهای کوئری ═══════════ */

const clausesFn = grab(toolsSrc, 'tara_date_sync_clauses');
t('تابعِ clauses استخراج شد', clausesFn.length > 300, `${clausesFn.length} بایت`);

const qHelpers = [
  grab(toolsSrc, 'tara_date_sync_meta_keys'),
  grab(toolsSrc, 'tara_date_sync_meta_present'),
  grab(toolsSrc, 'tara_date_sync_meta_date_key'),
  grab(toolsSrc, 'tara_date_sync_day_key'),
  grab(toolsSrc, 'tara_release_date_valid_iso'),
  grab(toolsSrc, 'tara_release_date_valid_gmt_datetime'),
].join('\n');

const qStub = `
$GLOBALS['wpdb'] = new class {
  public $posts = 'wp_posts'; public $postmeta = 'wp_postmeta';
  public $has = null;
  public function prepare($s, ...$a){
    if (count($a)===1 && is_array($a[0])) $a=$a[0];
    foreach ($a as $v) {
      $replacement = is_int($v) ? (string)$v : "'".addslashes((string)$v)."'";
      $s = preg_replace('/%[sd]/', $replacement, $s, 1);
    }
    return $s;
  }
  public function get_var($s){ return $this->has; }
};
class WP_Query { private $d; function __construct($d=array()){ $this->d=$d; }
  function get($k){ return isset($this->d[$k]) ? $this->d[$k] : ''; } }
`;

const runQ = async (hasMeta, code) => {
  out = '';
  const pre = definedQ ? '' : qStub + qHelpers + clausesFn;
  await php.run(`<?php ${pre} unset($GLOBALS['tara_date_meta_presence_cache']); $GLOBALS['wpdb']->has = ${hasMeta ? 1 : 'null'}; ${code}`);
  definedQ = true;
  return out.trim();
};
let definedQ = false;

const q1 = await runQ(true, `$c=array('join'=>'','orderby'=>'wp_posts.post_date DESC'); $r=tara_date_sync_clauses($c,new WP_Query(array('tara_date_order'=>1,'order'=>'DESC'))); echo 'R'.$r['orderby'].'R';`);
t('ORDER BY uses valid release-date expression then WP fallback', /COALESCE\(COALESCE\(CASE WHEN/.test(q1) && q1.includes('wp_posts.post_date') && q1.endsWith('R'), q1.slice(0, 100));

const q2 = await runQ(true, `$c=array('join'=>'','orderby'=>'x'); $r=tara_date_sync_clauses($c,new WP_Query(array('tara_date_order'=>1))); echo 'R'.( strpos($r['join'],'LEFT JOIN')!==false && strpos($r['join'],'MIN(meta_id)')!==false ? 'LEFT-UNIQUE':'OTHER' ).'R';`);
t('JOIN چپ است و تکرار meta را به یک ردیف محدود می‌کند', q2 === 'RLEFT-UNIQUER', q2);

const q3 = await runQ(false, `$c=array('join'=>'BASE','orderby'=>'ORIG'); $r=tara_date_sync_clauses($c,new WP_Query(array('tara_date_order'=>1))); echo 'R'.$r['join'].'|'.$r['orderby'].'R';`);
t('بدون متا، ترتیب native (fallback WordPress) حفظ می‌شود', q3 === 'RBASE|ORIGR', q3);

const q4 = await runQ(true, `$c=array('join'=>'BASE','orderby'=>'ORIG'); $r=tara_date_sync_clauses($c,new WP_Query(array())); echo 'R'.$r['join'].'|'.$r['orderby'].'R';`);
t('کوئریِ بدونِ پرچم دست‌نخورده', q4 === 'RBASE|ORIGR', q4);

const q5 = await runQ(true, `$c=array('join'=>'','orderby'=>'','where'=>'WHERE 1=1'); $r=tara_date_sync_clauses($c,new WP_Query(array('tara_release_date_range'=>array('after'=>'2024-02-29','before'=>'2024-03-01','inclusive'=>1,'column'=>'post_date_gmt')))); echo 'R'.$r['where'].'R';`);
t('بازهٔ تاریخ، هر دو کران و ستونِ fallback را اعمال می‌کند', q5.includes('>= 20240229') && q5.includes('<= 20240301') && q5.includes('wp_posts.post_date_gmt'), q5.slice(0, 180));

const q6 = await runQ(false, `$c=array('join'=>'','orderby'=>'','where'=>'WHERE 1=1'); $r=tara_date_sync_clauses($c,new WP_Query(array('tara_release_date_required'=>1))); echo 'R'.$r['where'].'R';`);
t('فیلترِ فقط‌تاریخ‌واقعی بدون متا هیچ ردیفی برنمی‌گرداند', q6.includes('AND 1 = 0'), q6);

const q7 = await runQ(true, `$c=array('join'=>'','orderby'=>'','where'=>'WHERE 1=1'); $r=tara_date_sync_clauses($c,new WP_Query(array('tara_release_date_range'=>array('after'=>'2024-02-29','after_gmt'=>'2024-02-29 12:30:00','inclusive'=>false,'column'=>'post_date_gmt')))); echo 'R'.$r['where'].'R';`);
t('cursor زمانی، تاریخِ متا و post_date_gmt fallback را با دقت جداگانه می‌سنجد', q7.includes('> 20240229') && q7.includes("wp_posts.post_date_gmt > '2024-02-29 12:30:00'"), q7.slice(-180));

console.log(`\n${pass} pass · ${fail} fail`);
process.exit(fail ? 1 : 0);
