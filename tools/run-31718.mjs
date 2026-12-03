/**
 * اجراکنندهٔ تست ۳.۱۷.۱۸ در php-wasm.
 * ساختار مسیرها را در /tmp/root شبیه‌سازی می‌کند تا run-31718.php
 * بتواند فایل‌های واقعیِ قالب را بخواند.
 *
 * استفاده: node tools/run-31718.mjs
 */
import { PhpNode } from 'php-wasm/PhpNode';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const theme = path.join(root, 'taranehyar');
const T = '/tmp/root/taranehyar';

const files = [];
const add = (src, parent, name) => {
  if (fs.existsSync(src)) files.push({ parent, name, url: 'file://' + src });
};

const need = [
  'inc/option-tree/includes/ot-settings-api.php',
  'inc/option-tree/includes/ot-functions-admin.php',
  'inc/ab-memory-guard.php',
  'inc/tara-nav.php',
  'tara-query-hunter.php',
  'style.css',
  'functions.php',
  'header.php',
];
for (const rel of need) {
  add(path.join(theme, rel), (T + '/' + path.dirname(rel)).replace(/\/$/, ''), path.basename(rel));
}
add(path.join(root, 'tests/run-31718.php'), '/tmp/root/tests', 'run-31718.php');

const php = new PhpNode({ files });
let out = '';
php.onoutput = (t) => { out += t && t.detail !== undefined ? t.detail : String(t); };

await php.run('<?php putenv("TARA_ROOT=/tmp/root"); require "/tmp/root/tests/run-31718.php";');
process.stdout.write(out);

const pass = (out.match(/^PASS /gm) || []).length;
const fail = (out.match(/^FAIL /gm) || []).length;
console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail === 0 ? 0 : 1);
