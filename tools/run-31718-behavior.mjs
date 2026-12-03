/**
 * اجراکنندهٔ آزمونِ رفتاریِ add_sections در php-wasm.
 * استفاده: node tools/run-31718-behavior.mjs
 */
import { PhpNode } from 'php-wasm/PhpNode';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const files = [
  {
    parent: '/tmp/root/tests',
    name: 'run-31718-behavior.php',
    url: 'file://' + path.join(root, 'tests/run-31718-behavior.php'),
  },
  {
    parent: '/tmp/root/taranehyar/inc/option-tree/includes',
    name: 'ot-settings-api.php',
    url: 'file://' + path.join(root, 'taranehyar/inc/option-tree/includes/ot-settings-api.php'),
  },
];

const php = new PhpNode({ files });
let out = '';
php.onoutput = (t) => { out += t && t.detail !== undefined ? t.detail : String(t); };

await php.run('<?php require "/tmp/root/tests/run-31718-behavior.php";');
process.stdout.write(out);

const pass = (out.match(/^PASS /gm) || []).length;
const fail = (out.match(/^FAIL /gm) || []).length;
console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail === 0 ? 0 : 1);
