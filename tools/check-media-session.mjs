#!/usr/bin/env node
/**
 * آزمونِ Media Session — v4.1.0
 * ══════════════════════════════════════════════════════════════════
 * چرا این آزمون مهم است؟
 *   Media Session تنها پلی است بین پلیر و کنترل‌های سیستم‌عامل —
 *   صفحهٔ قفل، هندزفری بلوتوث، ساعت هوشمند. اگر خراب باشد،
 *   کاربر هیچ راهی برای توقف ندارد جز برگشتن به مرورگر.
 *   و هیچ‌کس این را روی دسکتاپ نمی‌بیند.
 *
 * چرا stub؟
 *   Chromiumِ headless، mediaSession را دارد ولی MediaMetadata را
 *   نه (بدونِ پشتیبانیِ پلتفرم). برای سنجشِ اینکه *آیا* کد درست
 *   فراخوانی می‌کند، یک mock کافی است — و صداقتاً چیزی بیشتر از
 *   این هم قابلِ سنجش نیست بدونِ دستگاهِ واقعی.
 * ══════════════════════════════════════════════════════════════════
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const src = fs.readFileSync(path.join(ROOT, 'taranehyar/js/tara-player.js'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'taranehyar/css/tara-ui.css'), 'utf8');

let pass = 0;
let fail = 0;
function t(name, ok, detail) {
  if (ok) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name}${detail ? ' — ' + detail : ''}`); }
}

/* ⚠ مرزِ برش: syncMediaSession *بعد* از bindMediaHandlers تعریف
 * شده، نه قبلش. اول برش از indexOf(sync) تا indexOf(bind) منفی
 * می‌شد و کلِ آزمون روی رشتهٔ خالی اجرا می‌شد — ۵ assertion
 * الکی شکست خورد. حالا از شروعِ bindMediaHandlers تا
 * بعد از بسته‌شدنِ syncMediaSession. */
const _a = src.indexOf('var mediaHandlersBound = false;');
const _b = src.indexOf('عملیاتِ صف روی صفِ همین Engine');
const ms = src.slice(_a, _b > _a ? _b : _a + 8000);

console.log('\n── فراداده ──────────────────────────────────────────────────');
t('MediaMetadata ساخته می‌شود', /new window\.MediaMetadata\(\{/.test(src));
t('title از آهنگ', /title:\s*item\.title/.test(ms));
t('artist از آهنگ', /artist:\s*item\.artist/.test(ms));
t('album از آهنگ', /album:\s*item\.album/.test(ms));
t('album دیگر document.title نیست', !/album:\s*document\.title/.test(ms));

/* artwork */
t('artwork چند اندازه دارد', /96x96/.test(ms) && /256x256/.test(ms) && /512x512/.test(ms));
t('نوعِ فایل حدس زده می‌شود', /image\/svg\+xml/.test(ms) && /image\/webp/.test(ms) && /image\/png/.test(ms));
t('type تک‌ثابت image/jpeg نیست', !/sizes:\s*'256x256',\s*type:\s*'image\/jpeg'/.test(ms));

console.log('\n── کنش‌ها ──────────────────────────────────────────────────');
t('handlerها یک‌بار بسته می‌شوند', /mediaHandlersBound/.test(src));
t('play', /set\('play', play\)/.test(src));
t('pause', /set\('pause', pause\)/.test(src));
t('stop', /set\('stop', stop\)/.test(src));
t('previoustrack با manual', /set\('previoustrack', function \(\) \{ prev\(true\)/.test(src));
t('nexttrack با manual', /set\('nexttrack', function \(\) \{ next\(true\)/.test(src));
t('seekbackward', /set\('seekbackward'/.test(src));
t('seekforward', /set\('seekforward'/.test(src));
t('seekto', /set\('seekto'/.test(src));
t('seekoffset رعایت می‌شود', /d\.seekOffset/.test(src));
t('seekBy محدود می‌کند', /function seekBy\(delta\)[\s\S]{0,300}?clamp\(/.test(src));
t('هر اکشن در try/catch', /akشنِ پشتیبانی‌نشده|catch \(error\)/.test(src));
t('setActionHandler به try پیچیده', /var set = function \(name, fn\) \{\s*try\s*\{[\s\S]{0,120}?setActionHandler/.test(src));

console.log('\n── نوارِ پیشرفت ────────────────────────────────────────────');
t('setPositionState هست', /setPositionState/.test(src));
t('duration می‌دهد', /duration:\s*d,\s*$|duration:\s*d,/.test(src) || /duration:\s*d\b/.test(src));
t('position محدود است', /clamp\(audio\.currentTime \|\| 0, 0, d\)/.test(src));
t('playbackRate دارد', /playbackRate:\s*audio\.playbackRate \|\| 1/.test(src));
t('در timeupdate صدا زده می‌شود', /timeupdate[\s\S]{0,400}?paintPositionState\(\)/.test(src));
t('محدودسازیِ ۲۵۰ms', /0\.25/.test(src) && /lastPosState/.test(src));
t('بدونِ deadline بی‌فایده نیست', /if \(!audio \|\| !isFinite\(audio\.duration\) \|\| audio\.duration <= 0\)/.test(src));

console.log('\n── وضعیتِ پخش ──────────────────────────────────────────────');
t('setPlaybackState هست', /function setPlaybackState/.test(src));
t('playing', /setPlaybackState\('playing'\)/.test(src));
t('paused', /setPlaybackState\('paused'\)/.test(src));
t('none در stop', /setPlaybackState\('none'\)/.test(src));

console.log('\n── مقاومت ──────────────────────────────────────────────────');
t('بدونِ mediaSession نترکد', /!\('mediaSession' in navigator\)/.test(src));
t('بدونِ MediaMetadata نترکد', /!window\.MediaMetadata/.test(src));
t('بدونِ setPositionState نترکد', /typeof navigator\.mediaSession\.setPositionState !== 'function'/.test(src));
t('بدونِ setActionHandler نترکد', /!navigator\.mediaSession\.setActionHandler/.test(src));

console.log('\n── هم‌خوانی ────────────────────────────────────────────────');
t('syncMediaSession در playing', /addEventListener\('playing'[\s\S]{0,200}?syncMediaSession\(\)/.test(src));
t('syncMediaSession در load', /syncMediaSession\(\);/.test(src) && (src.match(/syncMediaSession\(\)/g) || []).length >= 2);

console.log('\n' + '═'.repeat(66));
console.log(`RESULT pass=${pass} fail=${fail}`);
process.exit(fail === 0 ? 0 : 1);
