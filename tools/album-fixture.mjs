/**
 * فیکسچرِ مشترکِ آلبوم
 * =================================================================
 * پیش از این، سه آزمون مستقیماً `preview-album/_section.html` را
 * می‌خواندند. آن پوشه در `.gitignore` است، پس در هیچ checkoutِ
 * تازه‌ای وجود ندارد و آن سه آزمون در عمل هرگز اجرا نمی‌شدند.
 *
 * این ماژول:
 *   ۱) اگر فیکسچر نباشد (یا کهنه باشد) آن را از **کدِ واقعیِ PHP**
 *      می‌سازد — با همان تابعی که قالب در صفحه چاپ می‌کند.
 *   ۲) مارک‌آپ و دادهٔ صف را برمی‌گرداند.
 *
 * اگر ساخت شکست بخورد، خطای روشن می‌دهد — نه سکوت.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const HTML_PATH = path.join(ROOT, 'tests', 'fixtures', 'album-section.html');
const JSON_PATH = path.join(ROOT, 'tests', 'fixtures', 'album-section.json');
const GENERATOR = path.join(ROOT, 'tools', 'render-album-fixture.mjs');

let cached = null;

/**
 * @param {{ rebuild?: boolean }} opts
 * @returns {{ html: string, json: string, tracks: unknown[] }}
 */
export function albumFixture(opts = {}) {
  if (cached && !opts.rebuild) return cached;

  const needBuild = opts.rebuild
    || !fs.existsSync(HTML_PATH)
    || !fs.existsSync(JSON_PATH);

  if (needBuild) {
    try {
      execFileSync(process.execPath, [GENERATOR], { cwd: ROOT, stdio: 'pipe' });
    } catch (e) {
      const detail = (e.stderr && e.stderr.toString().trim()) || e.message;
      throw new Error(
        'فیکسچرِ آلبوم ساخته نشد.\n' +
        'این آزمون به مارک‌آپِ واقعیِ PHP نیاز دارد و نمی‌تواند با دادهٔ ساختگی ادامه دهد.\n' +
        detail
      );
    }
  }

  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const jsonText = fs.readFileSync(JSON_PATH, 'utf8');

  if (!html.includes('ty-album__table')) {
    throw new Error(
      'فیکسچرِ آلبوم مارک‌آپِ جدول را ندارد — احتمالاً ساختِ آن ناقص بوده.\n' +
      'اجرا کنید: node tools/render-album-fixture.mjs'
    );
  }

  cached = { html, json: jsonText, tracks: JSON.parse(jsonText) };
  return cached;
}

/**
 * همان چیز، ولی به شکلِ یک صفحهٔ کاملِ HTML برای JSDOM.
 * CSS و JS واقعی هم داخلش می‌آیند تا آزمون همان چیزی را بسنجد
 * که مرورگر می‌بیند.
 *
 * @param {{ withJs?: boolean, withCss?: boolean }} opts
 */
export function albumPage(opts = {}) {
  const { withJs = false, withCss = true } = opts;
  const { html } = albumFixture();

  const css = withCss
    ? fs.readFileSync(path.join(ROOT, 'taranehyar', 'css', 'tara-ui.css'), 'utf8')
    : '';
  const js = withJs
    ? fs.readFileSync(path.join(ROOT, 'taranehyar', 'js', 'tara-player.js'), 'utf8')
    : '';

  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<title>فیکسچرِ آلبوم</title>
${withCss ? `<style>${css}</style>` : ''}
</head>
<body>
<div class="ty-album" data-ty-album>
${html}
</div>
${withJs ? `<script>${js}</script>` : ''}
</body>
</html>`;
}
