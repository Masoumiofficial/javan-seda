#!/usr/bin/env node
/** Regression test: settings search opens matching collapsed groups and restores their state. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const js = fs.readFileSync(path.join(ROOT, 'taranehyar/js/admin-settings.js'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'taranehyar/css/admin-settings.css'), 'utf8');
const html = `<!doctype html><html lang="fa" dir="rtl"><body>
  <div id="option-tree-sub-header"><button data-tara-save>ذخیره</button></div>
  <div class="wrap settings-wrap">
    <form id="option-tree-settings-api">
      <div class="ui-tabs">
        <ul class="ui-tabs-nav"><li><a href="#section_general">همگانی</a></li></ul>
        <div id="section_general" class="ui-tabs-panel">
          <div class="inside">
            <details id="fold-closed" class="tara-fold">
              <summary class="tara-fold__sum"><div class="format-settings">گروه جمع‌شده</div></summary>
              <div class="format-settings" id="needle-setting">این تنظیمِ ویژه باید پیدا شود</div>
            </details>
            <details id="fold-open" class="tara-fold" open>
              <summary class="tara-fold__sum"><div class="format-settings">گروه باز</div></summary>
              <div class="format-settings" id="other-setting">گزینهٔ دیگر</div>
            </details>
          </div>
        </div>
      </div>
    </form>
  </div>
</body></html>`;

const dom = new JSDOM(html, {
  url: 'https://example.test/wp-admin/admin.php?page=ot-theme-options',
  runScripts: 'outside-only',
  pretendToBeVisual: true,
});
const { window } = dom;
window.taraSettings = {
  sections: { general: { title: 'همگانی', icon: 'dashicons-admin-generic', hint: '' } },
  i18n: { find: 'جست‌وجوی تنظیم…', found: 'تنظیم پیدا شد', none: 'چیزی پیدا نشد.' },
};

let pass = 0;
let fail = 0;
function check(name, condition, detail = '') {
  if (condition) pass++;
  else fail++;
  console.log(`${condition ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}
const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

try {
  window.eval(js);
  await wait(110); // admin-settings.js waits briefly for OptionTree's tabs
  const search = window.document.querySelector('.tara-find input[type="search"]');
  check('کادر جست‌وجوی صفحه ساخته می‌شود', !!search);

  if (search) {
    const closed = window.document.getElementById('fold-closed');
    const open = window.document.getElementById('fold-open');
    search.value = 'ویژه';
    search.dispatchEvent(new window.Event('input', { bubbles: true }));
    await wait(150);
    check('نتیجهٔ داخل گروه جمع‌شده دیده می‌شود', closed.open === true && !window.document.getElementById('needle-setting').classList.contains('is-tara-hidden'));
    check('گروه‌هایی که نتیجه ندارند بی‌دلیل باز نمی‌شوند', open.open === true);

    search.value = '';
    search.dispatchEvent(new window.Event('input', { bubbles: true }));
    await wait(150);
    check('پاک‌کردن جست‌وجو وضعیتِ قبلی را برمی‌گرداند', closed.open === false && open.open === true);
    check('نشانهٔ موقت جست‌وجو پاک می‌شود', !closed.hasAttribute('data-tara-search-open') && !open.hasAttribute('data-tara-search-open'));
  }

  check('فهرست بخش‌ها برای صفحه‌کلید focus-visible دارد', css.includes('.ui-tabs .ui-tabs-nav li a:focus-visible'));
} finally {
  window.close();
}

console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
