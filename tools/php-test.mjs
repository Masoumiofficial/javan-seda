/**
 * php-test.mjs — اجرای آزمونِ PHP با PHPِ واقعیِ WASM و شبیه‌سازِ وردپرس
 * استفاده: node tools/php-test.mjs tests/run-352.php
 */
import { PhpNode } from 'php-wasm/PhpNode';
import fs from 'node:fs';
import path from 'node:path';

const file = process.argv[2] || 'tests/run-352.php';
const root = process.cwd();
const theme = path.join(root, 'taranehyar');

const incFiles = [
  'ab-artist-fields.php',
  'ab-cat-desc.php',
  'ab-terms-admin.php',
  'ab-post-artist.php',
  'ab-home-meta.php',
  'ab-artist-cards.php',
  'artist_slider.php',
  'ab-comments.php',
  'tara-popular.php',
];
const files = incFiles.map((name) => ({
  parent: '/tmp/theme/inc',
  name,
  url: 'file://' + path.join(theme, 'inc', name),
}));
/* فایل‌های ریشهٔ قالب (آزمونِ سرچشمه: اینکه <title> دستی برنگشته باشد) */
for (const name of ['functions.php', 'header.php', 'myfunctions.php', 'style.css', 'comments.php']) {
  files.push({ parent: '/tmp/theme', name, url: 'file://' + path.join(theme, name) });
}
files.push({ parent: '/tmp/theme/inc', name: 'theme-options.php', url: 'file://' + path.join(theme, 'inc', 'theme-options.php') });
for (const name of ['ot-functions-admin.php', 'ot-settings-api.php', 'ot-meta-box-api.php', 'ot-functions-option-types.php']) {
  const p = path.join(theme, 'inc', 'option-tree', 'includes', name);
  files.push({ parent: '/tmp/theme/inc/option-tree/includes', name, url: 'file://' + p });
}
files.push({ parent: '/tmp/theme/inc/option-tree', name: 'ot-loader.php', url: 'file://' + path.join(theme, 'inc', 'option-tree', 'ot-loader.php') });
files.push({ parent: '/tmp/theme/inc', name: 'ab-controls.php', url: 'file://' + path.join(theme, 'inc', 'ab-controls.php') });
files.push({ parent: '/tmp/theme/css', name: 'ab-352.css', url: 'file://' + path.join(theme, 'css', 'ab-352.css') });
files.push({ parent: '/tmp/theme/css', name: 'icofont.min.css', url: 'file://' + path.join(theme, 'css', 'icofont.min.css') });
for (const js of ['owl.carousel.js', 'scripts.js']) {
  files.push({ parent: '/tmp/theme/js', name: js, url: 'file://' + path.join(theme, 'js', js) });
}
files.push({ parent: '/tmp/theme/inc', name: 'widgets.php', url: 'file://' + path.join(theme, 'inc', 'widgets.php') });
files.push({ parent: '/tmp/theme/inc', name: 'tarlanweb_player.php', url: 'file://' + path.join(theme, 'inc', 'tarlanweb_player.php') });
for (const name of ['admin-panel.php', 'admin-panel-views.php', 'ab-admin-ui.php']) {
  files.push({ parent: '/tmp/theme/inc', name, url: 'file://' + path.join(theme, 'inc', name) });
}
for (const css of ['admin-panel.css']) {
  files.push({ parent: '/tmp/theme/css', name: css, url: 'file://' + path.join(theme, 'css', css) });
}
for (const js of ['admin-panel.js', 'ab-cat-desc.js', 'tara-nav.js']) {
  files.push({ parent: '/tmp/theme/js', name: js, url: 'file://' + path.join(theme, 'js', js) });
}
/* فایل‌های تازهٔ ۳.۷.۰ — آزمون run-370 */
for (const name of ['tara-nav.php', 'ab-memory-guard.php', 'tara-taxonomies.php', 'tara-ui.php', 'tara-critical.php', 'tara-brand.php', 'admin-settings-shell.php', 'tax-listing.php', 'ab-credits.php', 'vip_slider.php', 'ab-seo.php', 'ab-logo-setting.php', 'ab-post-extras.php', 'ab-vip-image.php', 'tara-assets.php', 'ab-glass.php', 'ab-ui-guard.php', 'tara-radio.php', 'tara-radio-ui.php', 'tara-tax-hero.php', 'tara-playlists.php', 'tara-comments-more.php', 'tara-release-core.php', 'tara-release-files.php', 'tara-release-ui.php', 'tara-release-storage.php', 'tara-release-actions.php', 'tara-release-sms.php', 'tara-release-live.php']) {
  files.push({ parent: '/tmp/theme/inc', name, url: 'file://' + path.join(theme, 'inc', name) });
}
for (const name of ['tara-ui.css', 'tara-artist.css', 'tara-home.css', 'admin-settings.css', 'ab-glass.css', 'ab-ui.css', 'ab-vip-image.css', 'tara-ui.min.css', 'style.min.css', 'ab-glass.min.css', 'ab-logo-card.css', 'tara-radio.css', 'tara-tax.css']) {
  files.push({ parent: '/tmp/theme/css', name, url: 'file://' + path.join(theme, 'css', name) });
}
/* v3.10.0 — حسابِ کاربری، ورودِ پیامکی و ربات */
/* v3.17.14 — acf-compat.php باید در فهرست باشد: tara-ui و دیگران به
   tara_get_field/tara_music_field تکیه می‌کنند و نبودِ این فایل باعث
   «Call to undefined function tara_get_field» در آزمون می‌شد. */
for (const name of ['acf-compat.php', 'tara-account.php', 'tara-account-ui.php', 'tara-trust.php', 'tara-dm.php', 'tara-artisthub.php']) {
  files.push({ parent: '/tmp/theme/inc', name, url: 'file://' + path.join(theme, 'inc', name) });
}
for (const name of ['page-account.php', 'page-login.php']) {
  files.push({ parent: '/tmp/theme', name, url: 'file://' + path.join(theme, name) });
}
files.push({ parent: '/tmp/theme/css', name: 'tara-account.css', url: 'file://' + path.join(theme, 'css', 'tara-account.css') });
files.push({ parent: '/tmp/theme/js', name: 'tara-account.js', url: 'file://' + path.join(theme, 'js', 'tara-account.js') });
for (const name of ['tara-player.js', 'hero-slider.js', 'admin-settings.js', 'ab-vip-image.js', 'tara-radio.js']) {
  files.push({ parent: '/tmp/theme/js', name, url: 'file://' + path.join(theme, 'js', name) });
}
/* v3.16.0 — فقط فایل‌های موجودِ قالب؛ نبودِ یک فایل نباید کل آزمون را بیاندازد. */
for (const name of ['inc/tara-p1.php', 'inc/tara-release-date.php', 'inc/tara-artist-profile.php', 'inc/tara-playlists-p1.php', 'inc/tara-related-p1.php', 'inc/tara-p0.php', 'inc/ab-seo.php', 'inc/ab-credits.php', 'inc/vip_slider.php', 'header.php', 'home.php', 'single.php', 'category.php', 'footer.php', '404.php', 'taxonomy-artist.php', 'taxonomy-tara_genre.php', 'search.php', 'page-radio.php', 'page-playlists.php', 'inc/songs_post.php', 'inc/mobiles_header.php', 'inc/no-content.php'].filter((n) => fs.existsSync(path.join(theme, n)))) {
  const parent = name.includes('/') ? '/tmp/theme/inc' : '/tmp/theme';
  const base = name.includes('/') ? name.split('/')[1] : name;
  if (files.some((f) => f.parent === parent && f.name === base)) continue;
  files.push({ parent, name: base, url: 'file://' + path.join(theme, name) });
}
/* v4.2.0 — موتورِ جست‌وجو */
for (const name of ['ab-search-normalize.php', 'ab-search-index.php', 'ab-search-query.php', 'ab-search-ui.php', 'ab-search-admin.php']) {
  const p = path.join(theme, 'inc', name);
  if (fs.existsSync(p)) files.push({ parent: '/tmp/theme/inc', name, url: 'file://' + p });
}
files.push({ parent: '/preload/tests', name: 'stubs-wp.php', url: 'file://' + path.join(root, 'tests', 'stubs-wp.php') });
files.push({ parent: '/preload/tests', name: path.basename(file), url: 'file://' + path.resolve(file) });
/* v3.10.0 — دامِ ساختگیِ حساب، مشترک بینِ run-391 و dump-391 */
files.push({ parent: '/preload/tests', name: 'run-391-fixtures.php', url: 'file://' + path.join(root, 'tests', 'run-391-fixtures.php') });

const php = new PhpNode({ files });
let out = '';
php.onoutput = (t) => { out += t && t.detail !== undefined ? t.detail : String(t); };
let err='';
php.onerror = (e) => { err += e && e.detail !== undefined ? e.detail : String(e); };
const code = '<?php require "/preload/tests/' + path.basename(file) + '";';
const rc = await php.run(code);
process.stdout.write(out);
if (err) process.stderr.write('\n--- stderr ---\n' + err + '\n');
const ok = /RESULT pass=\d+ fail=0/.test(out);
process.exit(ok ? 0 : 1);
