/**
 * ترانه‌یار — ناوبری بدون ریلود (نسخه ۳.۱۷.۱۷)
 * ===========================================================================
 * چیست؟
 *   کلیک روی لینک‌های داخلی را می‌گیرد، صفحه بعد را با fetch می‌آورد و
 *   فقط <main> را عوض می‌کند. هدر، فوتر و — مهم‌تر از همه — نوار چسبان
 *   و المان صوتی دست‌نخورده می‌مانند، پس **موسیقی قطع نمی‌شود**.
 *
 * چرا این کار درست است؟
 *   برای سایتی که محصولش «گوش دادن» است، هر بار ریلود یعنی هر بار سکوت.
 *   کاربر از ژانر A به B می‌رود تا آهنگ بعدی را ببیند؛ اگر آهنگ در حال
 *   پخش بمیرد، کل جریان قطع می‌شود.
 *
 * چه چیزی را عمدا نمی‌گیرد؟
 *   • لینک بیرونی (میزبان دیگر)
 *   • target="_blank" و rel="external"
 *   • دانلود (download)
 *   • #anchor در همان صفحه
 *   • mailto: tel: javascript:
 *   • هر لینکی که data-tara-nav="off" دارد
 *   • مسیرهای مسدود (پرداخت، ورود، حساب) از TaraNav.blocked
 *   • کلیک با Ctrl/Cmd/Shift/Alt یا دکمه میانی (تب تازه)
 *
 * و اگر چیزی خطا داد؟
 *   همان لینک را با location.href باز می‌کنیم. کاربر هیچ‌وقت گیر نمی‌کند.
 *
 * رویدادها:
 *   tara:navstart    {url}   — بلافاصله با شروع درخواست، پیش از fetch
 *   tara:navigating  {url}   — درست پیش از تعویض DOM (برای پاک‌سازیِ وابسته‌ها)
 *   tara:navigated   {url}   — بعد از تعویض DOM
 *   tara:navfailed   {url}   — در خطا (بعدش ریلود کامل می‌شود)
 *
 * وابستگی: هیچ. بدون jQuery.
 */

(function () {
	'use strict';

	var CFG = (window.TaraNav && typeof window.TaraNav === 'object') ? window.TaraNav : {};
	var MAIN = CFG.main || 'tara-main';
	var MAX = Number(CFG.maxBytes) || 2097152;
	var BLOCKED = Array.isArray(CFG.blocked) ? CFG.blocked : [];

	if (!window.fetch || !window.history || !window.history.pushState || !window.DOMParser) {
		return;
	}

	/* ===================================================================
	 * ۰) حالت
	 * ================================================================= */

	var busy = false;
	var cache = new Map();       /* url -> {title, main, at} — کش کوتاه */
	var CACHE_TTL = 45000;       /* ۴۵ ثانیه: رفت‌وبرگشت سریع، بدون کهنگی */
	var CACHE_MAX = 12;

	var currentUrl = location.href;

	/* ===================================================================
	 * ۱) ابزارهای کوچک
	 * ================================================================= */

	function emit(name, detail) {
		try {
			document.dispatchEvent(new CustomEvent(name, { detail: detail || {} }));
		} catch (e) {}
	}

	function absUrl(href) {
		try {
			return new URL(href, location.href);
		} catch (e) {
			return null;
		}
	}

	function sameOrigin(u) {
		return u && u.origin === location.origin;
	}

	function isBlocked(pathAndQuery) {
		for (var i = 0; i < BLOCKED.length; i++) {
			var pat = String(BLOCKED[i] || '');
			if (pat && pathAndQuery.indexOf(pat) !== -1) {
				return true;
			}
		}
		return false;
	}

	function trimCache() {
		if (cache.size <= CACHE_MAX) {
			return;
		}
		/* قدیمی‌ترین‌ها را بیرون می‌بریم (Map ترتیب درج را نگه می‌دارد) */
		var keys = Array.from(cache.keys());
		var drop = keys.slice(0, cache.size - CACHE_MAX);
		for (var i = 0; i < drop.length; i++) {
			cache.delete(drop[i]);
		}
	}

	/* ===================================================================
	 * ۲) آیا این لینک را بگیریم؟
	 * ================================================================= */

	function shouldIntercept(a, event) {
		if (!a || !a.getAttribute) {
			return false;
		}
		if (a.hasAttribute('download')) {
			return false;
		}
		if (a.getAttribute('data-tara-nav') === 'off') {
			return false;
		}
		var target = (a.getAttribute('target') || '').toLowerCase();
		if (target && target !== '_self') {
			return false;
		}
		var rel = (a.getAttribute('rel') || '').toLowerCase();
		if (rel.indexOf('external') !== -1 || rel.indexOf('nofollow-external') !== -1) {
			return false;
		}
		/* کلیک اصلاح‌شده = تب تازه */
		if (event && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)) {
			return false;
		}

		var href = a.getAttribute('href') || '';
		if (!href || href.charAt(0) === '#') {
			return false;
		}
		if (/^(mailto:|tel:|javascript:|blob:|data:)/i.test(href)) {
			return false;
		}

		var u = absUrl(href);
		if (!u || !sameOrigin(u)) {
			return false;
		}

		var path = u.pathname + u.search;
		if (isBlocked(path)) {
			return false;
		}

		/* همان صفحه: پارامترهای تازه ممکن است محتوا را عوض کنند، ولی
		   anchor نه. اگر فقط hash تفاوت دارد، مرورگر خودش می‌رود. */
		if (u.pathname === location.pathname && u.search === location.search) {
			return false;
		}

		/* خود فایل‌های رسانه */
		if (/\.(mp3|mp4|m4a|ogg|wav|flac|zip|rar|pdf|jpg|jpeg|png|gif|webp|svg|woff2?)$/i.test(u.pathname)) {
			return false;
		}

		return true;
	}

	/* ===================================================================
	 * ۳) آوردن صفحه تازه
	 * ================================================================= */

	function fetchPage(url) {
		var hit = cache.get(url);
		if (hit && (Date.now() - hit.at) < CACHE_TTL) {
			return Promise.resolve(hit);
		}

		var ctrl = null;
		var opts = {
			credentials: 'same-origin',
			headers: { 'X-Requested-With': 'tara-nav' }
		};
		try {
			ctrl = new AbortController();
			opts.signal = ctrl.signal;
		} catch (e) {}

		/* سقف زمانی: اگر سرور پاسخ نداد، ریلود معمولی. */
		var timer = window.setTimeout(function () {
			if (ctrl) {
				try { ctrl.abort(); } catch (e) {}
			}
		}, 12000);

		return fetch(url, opts).then(function (res) {
			window.clearTimeout(timer);
			if (!res || !res.ok) {
				throw new Error('HTTP ' + (res ? res.status : '?'));
			}
			/* سقف اندازه: اگر صفحه غول بود، نگیریم */
			var len = Number(res.headers.get('content-length') || 0);
			if (len && len > MAX) {
				throw new Error('too large');
			}
			return res.text();
		}).then(function (html) {
			var doc = new DOMParser().parseFromString(html, 'text/html');
			var main = doc.getElementById(MAIN);
			if (!main) {
				throw new Error('no main');
			}
			var title = doc.querySelector('title') ? doc.querySelector('title').textContent : '';

			var out = {
				title: title,
				main: main.innerHTML,
				/* کلاس body را هم برمی‌داریم jusqu'à بدانیم در کدام صفحه‌ایم
				   (بعضی استایل‌ها به body.class وابسته‌اند) */
				bodyClass: doc.body ? doc.body.className : '',
				at: Date.now()
			};

			cache.set(url, out);
			trimCache();
			return out;
		});
	}

	/* ===================================================================
	 * ۴) نشاندن صفحه تازه
	 * ================================================================= */

	function applyPage(page) {
		var host = document.getElementById(MAIN);
		if (!host) {
			return false;
		}

		/* پیش از تعویض: به هر کدی که به DOM وابسته است خبر بده تا
		   خودش را جمع کند (مثلا observer روی ردیف‌های فهرست). */
		emit('tara:navigating', { url: currentUrl });

		host.innerHTML = page.main;

		if (page.title) {
			document.title = page.title;
		}

		/* کلاس‌های body: آن‌هایی که مربوط به صفحه بوده‌اند را نگه می‌داریم
		   فقط اگر هنوز باید باشند. محافظه‌کار: کلاس‌های تاره را نگه می‌داریم
		   تا تم شب و «پخش‌کننده» نشکند. */
		if (page.bodyClass) {
			var keep = ['night', 'tara-night', 'tara-nav-instant', 'admin-bar', 'logged-in'];
			var want = String(page.bodyClass).split(/\s+/);
			var have = String(document.body.className || '').split(/\s+/);
			var merged = have.slice();

			for (var i = 0; i < want.length; i++) {
				var c = want[i];
				if (!c) { continue; }
				if (c.charAt(0) === 't' && c.indexOf('tara-') === 0) {
					if (merged.indexOf(c) === -1) { merged.push(c); }
				}
			}
			/* کلاس‌های «پیشه» صفحه‌ای را پاک کنیم (مثل archive/tax/artist) */
			var pageScoped = /^(archive|page-template|tax-|category|tag-|single|home|blog|search|error404|paged|artist-)/;
			merged = merged.filter(function (c) {
				if (keep.indexOf(c) !== -1) { return true; }
				return !pageScoped.test(c);
			});
			for (var j = 0; j < want.length; j++) {
				var w = want[j];
				if (w && merged.indexOf(w) === -1) {
					merged.push(w);
				}
			}
			document.body.className = merged.join(' ');
		}

		/* فوکوس را به ابتدای محتوا ببر (page-reader / screen-reader) */
		try {
			host.setAttribute('tabindex', '-1');
			host.focus({ preventScroll: true });
		} catch (e) {}

		emit('tara:navigated', { url: currentUrl });
		return true;
	}

	function scrollTarget(u) {
		if (u.hash) {
			var el = null;
			try {
				el = document.querySelector(u.hash);
			} catch (e) {}
			if (el) {
				return el;
			}
		}
		return null;
	}

	/* ===================================================================
	 * ۵) ناوبری
	 * ================================================================= */

	function go(url, opts) {
		opts = opts || {};
		if (busy) {
			/* v3.17.17 — Promise برمی‌گردانیم، نه undefined. کدی که
			   go() را await می‌کند نباید معلق بماند. */
			return Promise.resolve(false);
		}
		var u = absUrl(url);
		if (!u) {
			location.href = url;
			return Promise.resolve(false);
		}

		busy = true;
		document.documentElement.classList.add('tara-nav-busy');
		/* بازخوردِ انتظار باید پیش از شروعِ شبکه برسد؛ `tara:navigating`
		   پایین‌تر عمداً برای درست پیش از تعویض DOM نگه داشته شده است. */
		emit('tara:navstart', { url: u.href });

		return fetchPage(u.href).then(function (page) {
			var ok = applyPage(page);
			if (!ok) {
				throw new Error('apply failed');
			}

			/* آدرس و تاریخچه */
			if (!opts.replace) {
				try {
					history.pushState({ taraNav: 1 }, '', u.href);
				} catch (e) {
					location.href = u.href;
					return;
				}
			}
			currentUrl = u.href;

			/* اسکرول: اگر anchor داشت، به آن؛ وگرنه بالا */
			var hit = scrollTarget(u);
			if (hit) {
				try {
					hit.scrollIntoView({ behavior: 'auto', block: 'start' });
				} catch (e) {
					hit.scrollIntoView();
				}
			} else {
				var top = 0;
				var header = document.querySelector('#header');
				if (header) {
					var r = header.getBoundingClientRect();
					if (r.height > 0) { top = 0; }
				}
				window.scrollTo(0, top);
			}

			/* اسکریپت‌های ناوبری بعد از تعویض */
			rebindLazy();
		}).catch(function () {
			emit('tara:navfailed', { url: u.href });
			location.href = u.href;
		}).then(function () {
			busy = false;
			document.documentElement.classList.remove('tara-nav-busy');
			return true;
		});
	}

	/* ===================================================================
	 * ۶) وصل‌کردن ردیف‌های تازه
	 *
	 *    پلیر اصلی و رادیو، شنونده کلیک خودشان را روی document دارند
	 *    (delegation)، پس ردیف‌های تازه خودکار کار می‌کنند. ولی اگر
	 *    روزی کدی مستقیم به عنصر وصل شود، این‌جا جایش است.
	 * ================================================================= */

	function rebindLazy() {
		/* lazy-load تصاویر: مرورگر خودش با loading=lazy کار می‌کند،
		   ولی اگر تصویری data-src داشت (کد قدیمی) فعالش می‌کنیم. */
		var imgs = document.querySelectorAll('img[data-src]:not([src])');
		for (var i = 0; i < imgs.length; i++) {
			var im = imgs[i];
			im.src = im.getAttribute('data-src');
		}
	}

	/* ===================================================================
	 * ۷) شنونده‌ها
	 * ================================================================= */

	document.addEventListener('click', function (event) {
		/* اگر روی دکمه‌ای داخل لینک زده شد، نزدیک‌ترین a را پیدا کن */
		var a = event.target && event.target.closest ? event.target.closest('a[href]') : null;
		if (!a) {
			return;
		}
		if (!shouldIntercept(a, event)) {
			return;
		}
		/* اگر داخل <main> نیست (مثلا منوی هدر)، بازهم می‌گیریم —
		   چون هدف همان است: پخش قطع نشود. */
		event.preventDefault();
		go(a.href, {});
	}, false);

	/* دکمه «بازگشت» مرورگر */
	window.addEventListener('popstate', function () {
		go(location.href, { replace: true });
	}, false);

	/* پیش‌واکشی سبک: وقتی کاربر روی لینک نگه می‌دارد یا فوکوس می‌دهد،
	   صفحه را از قبل بیاور تا کلیک فوری شود. اختیاری و بی‌صدا. */
	var prefetchTimer = null;
	function maybePrefetch(a) {
		if (!a || !a.href) { return; }
		if (a.getAttribute('data-tara-nav') === 'off') { return; }
		var u = absUrl(a.href);
		if (!u || !sameOrigin(u)) { return; }
		if (isBlocked(u.pathname + u.search)) { return; }
		if (cache.has(u.href)) { return; }
		prefetchTimer = window.setTimeout(function () {
			fetchPage(u.href).catch(function () {});
		}, 120);
	}
	document.addEventListener('pointerenter', function (event) {
		var a = event.target && event.target.closest ? event.target.closest('a[href]') : null;
		if (a) { maybePrefetch(a); }
	}, true);
	document.addEventListener('focusin', function (event) {
		var a = event.target && event.target.closest ? event.target.closest('a[href]') : null;
		if (a) { maybePrefetch(a); }
	}, true);
	document.addEventListener('pointerleave', function () {
		if (prefetchTimer) {
			window.clearTimeout(prefetchTimer);
			prefetchTimer = null;
		}
	}, true);

	/* ===================================================================
	 * ۸) API عمومی — برای کدهای دیگر
	 * ================================================================= */

	window.TaraNavEngine = {
		go: go,
		clearCache: function () { cache.clear(); },
		config: CFG
	};

	/* ===================================================================
	 * ۹) شروع
	 * ================================================================= */

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', function () {
			document.documentElement.classList.add('tara-nav-ready');
		});
	} else {
		document.documentElement.classList.add('tara-nav-ready');
	}

})();
