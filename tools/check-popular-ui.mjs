#!/usr/bin/env node
/** JSDOM integration check for the period tabs and cached-page beacon. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';

const src = fs.readFileSync(new URL('../taranehyar/js/tara-popular.js', import.meta.url), 'utf8');
const popularPhp = fs.readFileSync(new URL('../taranehyar/inc/tara-popular.php', import.meta.url), 'utf8');
const homePhp = fs.readFileSync(new URL('../taranehyar/home.php', import.meta.url), 'utf8');
const optionsPhp = fs.readFileSync(new URL('../taranehyar/inc/theme-options.php', import.meta.url), 'utf8');
const popularCss = fs.readFileSync(new URL('../taranehyar/css/tara-popular.css', import.meta.url), 'utf8');
const hamza = new RegExp(`[ءأؤإئٕٔ]`, 'u');
const html = `<!doctype html><html><body>
<div dir="rtl" data-tara-popular data-context="sidebar" data-limit="7" data-new-tab="1" data-active-period="day">
  <div role="tablist">
    <button id="tab-day" role="tab" aria-controls="panel-day" aria-selected="true" tabindex="0" data-tara-popular-tab data-period="day">روز</button>
    <button id="tab-week" role="tab" aria-controls="panel-week" aria-selected="false" tabindex="-1" data-tara-popular-tab data-period="week">هفته</button>
  </div>
  <div id="panel-day" role="tabpanel" data-tara-popular-panel data-period="day" data-loaded="0" aria-live="polite"><p>Server-rendered fallback</p></div>
  <div id="panel-week" role="tabpanel" data-tara-popular-panel data-period="week" data-loaded="0" aria-live="polite" hidden></div>
</div>
</body></html>`;
const dom = new JSDOM(html, { url: 'https://example.test/song/sample', pretendToBeVisual: true, runScripts: 'outside-only' });
const { window } = dom;
const requests = [];
const beacons = [];
window.TaraPopularConfig = {
  ajaxUrl: 'https://example.test/wp-admin/admin-ajax.php',
  periodAction: 'tara_popular_period',
  trackAction: 'tara_popular_track_view',
};
window.TaraPopularTracker = { postId: 42, signature: 'signed-test-value' };
Object.defineProperty(window.navigator, 'sendBeacon', {
  configurable: true,
  value(url, body) {
    beacons.push({ url, body: body.toString() });
    return true;
  },
});
window.fetch = async (url, options) => {
  requests.push({ url, options });
  const form = new URLSearchParams(options.body);
  const period = form.get('period') || 'day';
  return {
    ok: true,
    json: async () => ({ success: true, data: { html: `<p class="loaded-period">Loaded ${period}</p>` } }),
  };
};

let pass = 0;
let fail = 0;
function t(name, ok) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`);
  if (ok) pass++;
  else fail++;
}

try {
  const optionsStart = optionsPhp.indexOf("'id'=>'index_pv'");
  const optionsEnd = optionsPhp.indexOf("'id'=>'home_sec_guide'", optionsStart);
  const popularOptions = optionsPhp.slice(optionsStart, optionsEnd);
  const slots = ['before_new', 'after_new', 'bottom'];
  const oneCallPerSlot = slots.every((slot) => (homePhp.match(new RegExp(`tara_popular_home_render_at\\(\\s*'${slot}'\\s*\\)`, 'g')) || []).length === 1);

  t('homepage keeps one insertion point for each supported placement', oneCallPerSlot);
  t('admin settings expose a safe placement selector with the existing slot as default', popularOptions.includes("'id'=>'index_pv_position'") && popularOptions.includes("'std'=>'after_new'") && slots.every((slot) => popularOptions.includes(`'value'=>'${slot}'`)));
  t('popular section labels and settings avoid hamza marks', !hamza.test(popularPhp) && !hamza.test(popularOptions));
  t('home cards use the shared responsive song-list wrapper', popularPhp.includes('<div class="song_boxs_posts tara-popular__home-posts">') && popularPhp.includes('<ul class="tara-popular__home-list"') && popularPhp.indexOf('<div class="song_boxs_posts tara-popular__home-posts">') < popularPhp.indexOf('<ul class="tara-popular__home-list"'));
  t('home rail stays compact and scrollable across screen sizes', popularCss.includes('grid-auto-flow:column') && popularCss.includes('grid-auto-columns:clamp(150px,20vw,210px)') && popularCss.includes('scroll-snap-type:x mandatory'));
  t('inactive period panels stay hidden until selected', popularPhp.includes("<?php echo $is_active ? '' : ' hidden'; ?>") && popularCss.includes('.tara-popular__panel[hidden]{display:none!important}'));

  window.eval(src);
  if (window.document.readyState === 'loading') {
    window.document.dispatchEvent(new window.Event('DOMContentLoaded', { bubbles: true }));
  }
  t('post-view beacon uses the configured same-origin AJAX endpoint', beacons.length === 1 && beacons[0].url === window.TaraPopularConfig.ajaxUrl);
  const beaconData = new URLSearchParams(beacons[0] ? beacons[0].body : '');
  t('beacon carries post ID and signature without changing total-view metadata', beaconData.get('action') === 'tara_popular_track_view' && beaconData.get('post_id') === '42' && beaconData.get('signature') === 'signed-test-value');

  const root = window.document.querySelector('[data-tara-popular]');
  const dayPanel = window.document.getElementById('panel-day');
  const week = window.document.getElementById('tab-week');
  const weekPanel = window.document.getElementById('panel-week');
  await new Promise((resolve) => setTimeout(resolve, 0));
  t('cached active panel refreshes from the current period endpoint', requests.length === 1 && requests[0].options.body.includes('period=day') && dayPanel.dataset.loaded === '1' && dayPanel.textContent.includes('Loaded day'));
  week.click();
  await new Promise((resolve) => setTimeout(resolve, 0));
  t('period tab fetches the selected period with sidebar settings', requests.length === 2 && requests[1].url === window.TaraPopularConfig.ajaxUrl && requests[1].options.body.includes('period=week') && requests[1].options.body.includes('context=sidebar') && requests[1].options.body.includes('new_tab=1'));
  t('loaded panel becomes visible, cached, and selected', week.getAttribute('aria-selected') === 'true' && root.dataset.activePeriod === 'week' && !weekPanel.hidden && weekPanel.dataset.loaded === '1' && weekPanel.textContent.includes('Loaded week'));

  week.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
  t('RTL ArrowRight moves to the visually adjacent tab', window.document.activeElement.id === 'tab-day' && window.document.getElementById('tab-day').getAttribute('aria-selected') === 'true');
  week.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }));
  t('Home key returns focus and selection to the first tab', window.document.activeElement.id === 'tab-day' && window.document.getElementById('tab-day').getAttribute('aria-selected') === 'true');
} catch (error) {
  console.error(error);
  fail++;
}

dom.window.close();
console.log(`RESULT pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
