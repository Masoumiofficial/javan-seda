import fs from 'node:fs';
const mod=fs.readFileSync('tools/check-album-responsive.mjs','utf8');
const code=mod.slice(mod.indexOf('function stripComments'), mod.indexOf('/* ───────────────────────── سنجه‌ها'));
const f=new Function(code+'; return {parseBlock, rulesFor, resolve, padPair, px, allRules: parseBlock(stripComments(fs.readFileSync("taranehyar/css/tara-ui.css","utf8")),null)};');
