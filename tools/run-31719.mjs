/**
 * اجراکنندهٔ تست ۳.۱۷.۱۹ (هم‌زیستی با APEX Ω) در php-wasm.
 * استفاده: node tools/run-31719.mjs
 */
import { PhpNode } from 'php-wasm/PhpNode';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const files = [
  { parent: '/tmp/root/tests', name: 'run-31719.php',
    url: 'file://' + path.join(root, 'tests/run-31719.php') },
  { parent: '/tmp/root/taranehyar', name: 'functions.php',
    url: 'file://' + path.join(root, 'taranehyar/functions.php') },
  { parent: '/tmp/root/taranehyar', name: 'style.css',
    url: 'file://' + path.join(root, 'taranehyar/style.css') },
];

const php = new PhpNode({ files });
let out = '';
php.onoutput = (t) => { out += t && t.detail !== undefined ? t.detail : String(t); };

await php.run('<?php putenv("TARA_ROOT=/tmp/root"); require "/tmp/root/tests/run-31719.php";');
process.stdout.write(out);

const pass = (out.match(/^PASS /gm) || []).length;
const fail = (out.match(/^FAIL /gm) || []).length;
console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail === 0 ? 0 : 1);
