/**
 * استخراجِ dock از PHPِ واقعی — برای همهٔ آزمون‌های مرورگر
 * =================================================================
 * چرا این فایل وجود دارد؟
 *
 * سه بار در سشنِ v4.1.0 یک آزمون سبز بود ولی باگ را نمی‌دید، و هر
 * سه بار علت یکی بود: **آزمون مارک‌آپِ خودش را می‌ساخت.**
 *
 *   ۱) `lyrics-v410` پنلِ شعر را داخلِ `.ty-fs__stage` هاردکد
 *      کرده بود. وقتی در PHP پنل را بیرون بردم، آزمون متوجه نشد.
 *   ۲) `touch-audit` یک dock ساده‌شده داشت که نه
 *      `ty-dock__restore` را داشت و نه `is-floating` را فعال
 *      می‌کرد — و دقیقاً همان دو چیز باگ داشتند (۲۴×۲۴ و ۸۴×۲۲).
 *   ۳) `player-modes-v410` هم dockِ دستی داشت با کامنتِ «dockِ
 *      واقعی».
 *
 * بارِ چهارم که همین الگو را دیدم (شش فایل دیگر)، به‌جای شش کپیِ
 * دیگر این ماژول را نوشتم.
 *
 * قاعده: **مارک‌آپ را از منبعش بخوان، نه از حافظه.**
 */

/**
 * برشِ یک بلوکِ `<div>` از منبع، با شمارشِ عمق.
 *
 * چرا regex نه؟ dock ده‌ها `</div>`ِ داخلی دارد و regexِ غیرحریص
 * زودهنگام می‌بُرد — همان اشتباهی که در `extractPanel` هم باید
 * مراقبش بود.
 *
 * @param {string} src      متنِ PHP یا HTML
 * @param {string} selector رشتهٔ شروع، مثل `'<div class="ty-dock"'`
 * @returns {string} بلوکِ کامل، از تگِ شروع تا `</div>`ِ متناظر
 */
export function sliceElement(src, selector) {
  const start = src.indexOf(selector);
  if (start < 0) throw new Error(`«${selector}» در منبع پیدا نشد`);
  let depth = 0;
  let end = start;
  const re = /<div\b|<\/div>/g;
  re.lastIndex = start;
  let m;
  while ((m = re.exec(src))) {
    depth += m[0] === '</div>' ? -1 : 1;
    if (depth === 0) {
      end = re.lastIndex;
      break;
    }
  }
  if (depth !== 0) throw new Error(`بلوکِ «${selector}» بسته نشد`);
  return src.slice(start, end);
}

/**
 * PHP را از مارک‌آپ پاک می‌کند و جاهای خالی را با مقدارِ آزمونی پر
 * می‌کند، تا مارک‌آپ در مرورگر قابلِ استفاده باشد.
 *
 * @param {string} html
 * @param {object} [opts]
 * @param {string} [opts.cover]  تصویرِ جانشین وقتی `src` خالی ماند
 */
export function phpToHtml(html, opts = {}) {
  const cover =
    opts.cover ||
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='44' height='44'%3E%3Crect width='44' height='44' fill='%23264653'/%3E%3C/svg%3E";
  return html
    .replace(/<\?php[\s\S]*?\?>/g, '')
    .replace(/\$first\['cover'\]/g, '')
    .replace(/\$first\['title'\]/g, 'عنوانِ نمونه')
    .replace(/\$first\['artist'\]/g, 'هنرمند')
    .replace(/\$first\['link'\]/g, '#')
    /* `src=""` باعث می‌شود `naturalWidth` صفر بماند و آزمون‌های
       تصویر گمراه شوند. */
    .replace(/\ssrc=""/g, ` src="${cover}"`);
}

/**
 * dock را از `tara-ui.php` می‌گیرد و آمادهٔ درج می‌کند.
 *
 * @param {string} uiPhp  محتوای `taranehyar/inc/tara-ui.php`
 * @param {object} [opts]
 * @param {boolean} [opts.visible]  `hidden` را بردارد (آزمون‌ها معمولاً خودشان می‌کنند)
 * @returns {string}
 */
export function dockFromPhp(uiPhp, opts = {}) {
  let html = sliceElement(uiPhp, '<div class="ty-dock"');
  html = phpToHtml(html);
  if (opts.visible) html = html.replace(/\shidden(?=[\s>])/, '');
  return html;
}
