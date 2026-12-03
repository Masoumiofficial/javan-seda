/**
 * اجراکنندهٔ تست ۳.۱۷.۲۱ در php-wasm.
 * استفاده: node tools/run-31721.mjs
 */
import { PhpNode } from 'php-wasm/PhpNode';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const theme = path.join(root, 'taranehyar');
const files = [];
const add = (rel, parent) => {
  const p = path.join(theme, rel);
  if (fs.existsSync(p)) files.push({ parent, name: path.basename(rel), url: 'file://' + p });
};
add('style.css', '/tmp/root/taranehyar');
add('single.php', '/tmp/root/taranehyar');
add('css/tara-ui.css', '/tmp/root/taranehyar/css');
add('inc/tara-ui.php', '/tmp/root/taranehyar/inc');
add('js/tara-player.js', '/tmp/root/taranehyar/js');
files.push({ parent: '/tmp/root/tests', name: 'run-31721.php',
  url: 'file://' + path.join(root, 'tests/run-31721.php') });

const php = new PhpNode({ files });
let out = '';
php.onoutput = (t) => { out += t && t.detail !== undefined ? t.detail : String(t); };
await php.run('<?php putenv("TARA_ROOT=/tmp/root"); require "/tmp/root/tests/run-31721.php";');
process.stdout.write(out);
const pass = (out.match(/^PASS /gm) || []).length;
const fail = (out.match(/^FAIL /gm) || []).length;
console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail === 0 ? 0 : 1);
