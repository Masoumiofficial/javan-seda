/**
 * ab-loader.js — پنلِ بارگذاریِ شیشه‌ایِ آهنگ بان (۴.۳.۰)
 * -------------------------------------------------------------------------
 * پنل فقط برای «صفحه در حالِ عوض‌شدن است» می‌آید: ناوبریِ کامل،
 * ناوبریِ AJAXِ TaraNav، و Back/Forward. برای AJAXهای کوچک هرگز —
 * آن‌ها اسکلتِ محلی دارند (window.TaraSkeleton).
 *
 * برای بارگذاریِ آغازین، «آماده» یعنی DOMContentLoaded؛ منابعِ مستقل
 * مثلِ تصویر، فونت و اسکریپتِ async منتظر نمی‌مانند. سقفِ ۳ ثانیه فقط
 * fail-safeِ نمایش است و جدا از علامتِ آمادگی نگه داشته می‌شود.
 * ناوبریِ AJAX با رویدادهای TaraNav پایان می‌یابد.
 *
 * وابستگی: هیچ. تاخیرِ نمایش: ۲۵۰ms. fail-safe: ۳s.
 */
(function () {
	'use strict';

	var CFG = window.TaraLoaderCfg || {};
	var DELAY = num(CFG.delay, 250);
	var MAX = num(CFG.max, 3000);
	var SETTLE = num(CFG.settle, 90);
	var MIN_SHOW = num(CFG.minShow, 0);
	var SKELETON = CFG.skeleton !== false;

	function num(v, d) {
		v = Number(v);
		return isFinite(v) && v >= 0 ? v : d;
	}

	/* ===================================================================
	 * ۰) اگر مرورگر چیزی ندارد، هیچ‌کاری نکن
	 * ================================================================= */
	var doc = document;
	var root = doc.documentElement;
	if (!root || !window.addEventListener) {
		return;
	}
	/* بدونِ promise/fetch هم پنل کار می‌کند؛ ناوبریِ AJAX خودش
	   جداگانه بررسی می‌کند. */
	var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };

	/* ===================================================================
	 * ۱) ساختِ پنل — یک‌بار، تنبل
	 * ===================================================================
	 * چرا تنبل؟ چون اگر صفحه در ۲۰۰ms آماده شود (اکثرِ بازدیدها)،
	 * هیچ DOMی ساخته نمی‌شود. هزینهٔ ساخت فقط در مسیرِ کند پرداخت
	 * می‌شود.
	 */
	var panel = null;
	var built = false;

	function build() {
		if (built) { return panel; }
		built = true;

		var el = doc.createElement('div');
		el.id = 'ab-loader';
		el.setAttribute('data-ab', 'off');
		/* role=status + aria-live=polite: صفحه‌خوان «در حال بارگذاری»
		   را می‌خواند بدونِ اینکه فوکوس را بدزدد. modal نیست. */
		el.setAttribute('role', 'status');
		el.setAttribute('aria-live', 'polite');
		el.setAttribute('aria-atomic', 'true');

		var html = '';
		html += '<div class="abl-panel">';

		/* لوگو — همان فایلِ قالب، هیچ نسخهٔ ساختگی */
		if (CFG.logoDay) {
			/* `is-plate` فقط وقتی که لوگوی شبِ جدا نداریم: لوگوی روز
			   پس‌زمینهٔ روشن دارد و روی پنلِ تیره یک مستطیلِ سفیدِ
			   تصادفی می‌شود. قابِ روشن آن را عمدی نشان می‌دهد. */
			html += '<div class="abl-logo' + (CFG.logoNight ? '' : ' is-plate') + '">';
			html += '<img class="abl-logo--day" src="' + esc(CFG.logoDay) + '" alt="" decoding="async" fetchpriority="low">';
			if (CFG.logoNight) {
				html += '<img class="abl-logo--night" src="' + esc(CFG.logoNight) + '" alt="" decoding="async" fetchpriority="low" aria-hidden="true">';
			}
			html += '</div>';
		}

		/* شعار */
		html += '<p class="abl-slogan">' + esc(CFG.slogan || 'آهنگ بان - موسیقی همیشه همراهته') + '</p>';

		/* نشانگر */
		html += '<div class="abl-ring" aria-hidden="true"></div>';

		/* متن برای صفحه‌خوان */
		html += '<span class="abl-sr">در حال بارگذاری صفحه…</span>';
		html += '</div>';

		el.innerHTML = html;
		/* پیش از هر رنگ‌آمیزی وارد DOM می‌شود ولی display:none است. */
		el.setAttribute('aria-hidden', 'true');
		(document.body || root).appendChild(el);

		panel = el;
		return el;
	}

	/* escapeِ حداقلی برای صفت‌ها — مقادیر از PHP می‌آیند ولی
	   فرضِ امن‌بودن نمی‌کنیم. */
	function esc(s) {
		return String(s == null ? '' : s)
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&#39;');
	}

	/* ===================================================================
	 * ۲) وضعیتِ نمایش
	 * ===================================================================
	 * یک «دوره» = یک بارگذاری. هر دوره شناسه دارد. اگر دورهٔ تازه‌ای
	 * شروع شود، تایمرهای دورهٔ قبل لغو می‌شوند — این همان چیزی است
	 * که race condition را می‌بندد.
	 */
	var phase = 0;          // شناسهٔ دورهٔ جاری
	var shown = false;      // آیا پنل واقعاً دیده شد؟
	var shownAt = 0;        // کِی دیده شد (برای MIN_SHOWِ فیلترپذیر)
	var timers = {};        // تایمرهای دورهٔ جاری
	var settled = true;     // آیا پنل بسته/دوره تمام شده است؟
	var ready = false;      // فقط سیگنالِ واقعیِ آمادگی این را true می‌کند
	var initialPhase = 0;
	var initialReady = false;

	function clearTimers() {
		for (var k in timers) {
			if (Object.prototype.hasOwnProperty.call(timers, k)) {
				clearTimeout(timers[k]);
			}
		}
		timers = {};
	}

	/** نمایشِ پنل — بعد از تاخیر. */
	function show(why) {
		var my = phase;
		if (settled) { return; }

		var el = build();
		shown = true;
		shownAt = Date.now();
		el.setAttribute('data-ab', 'on');
		el.setAttribute('aria-hidden', 'false');
		/* aria-busy روی <html> برای صفحه‌خوان و ابزارها */
		root.setAttribute('aria-busy', 'true');

		/* یک فریم صبر کن تا display:grid اعمال شود، بعد opacity
		   را روشن کن — وگرنه transition اجرا نمی‌شود. */
		raf(function () {
			if (my !== phase) { return; }
			el.classList.remove('is-out');
			el.classList.add('is-in');
		});
	}

	/** جمع‌کردنِ پنل؛ timeout آن را می‌بندد ولی آمادگی را جعل نمی‌کند. */
	function finish(reason, isReady) {
		clearTimers();
		settled = true;
		ready = isReady !== false;

		/* علتِ پایان و آمادگی دو وضعیتِ جدا هستند. */
		try {
			root.setAttribute('data-ab-done', String(reason || 'ready'));
			root.setAttribute('data-ab-ready', ready ? 'true' : 'false');
		} catch (e) {}

		root.removeAttribute('aria-busy');

		if (!shown || !panel) {
			/* هرگز دیده نشد ⇒ هیچ اثری نماند. */
			if (panel) {
				panel.setAttribute('data-ab', 'off');
				panel.setAttribute('aria-hidden', 'true');
				panel.classList.remove('is-in', 'is-out');
			}
			return;
		}

		shown = false;
		var wait = 0;
		/* حداقلِ زمانِ نمایش: اگر پنل تازه آمده و صفحه فوراً آماده شد،
		   پرشِ یک‌فریمی نبینیم. */
		var age = Date.now() - shownAt;
		if (age < MIN_SHOW) {
			wait = MIN_SHOW - age;
		}

		var my = phase;
		timers.out = setTimeout(function () {
			if (!panel) { return; }
			panel.classList.remove('is-in');
			panel.classList.add('is-out');
			timers.hide = setTimeout(function () {
				if (my !== phase) { return; }
				if (panel) {
					panel.setAttribute('data-ab', 'off');
					panel.setAttribute('aria-hidden', 'true');
					panel.classList.remove('is-out');
				}
			}, 240);
		}, wait + SETTLE);

	}

	/** شروعِ دورهٔ تازه (بارگذاریِ صفحه یا ناوبری). */
	function begin(why) {
		phase++;
		clearTimers();
		settled = false;
		ready = false;
		shown = false;
		root.removeAttribute('data-ab-done');
		root.setAttribute('data-ab-ready', 'false');

		var my = phase;
		/* اگر پنل از دورهٔ قبل باز مانده، همان را نگه دار و busy را حفظ کن. */
		if (panel && panel.getAttribute('data-ab') === 'on') {
			shown = true;
			shownAt = Date.now();
			root.setAttribute('aria-busy', 'true');
		}

		timers.delay = setTimeout(function () {
			if (my !== phase || settled) { return; }
			show(why);
		}, DELAY);

		/* سقف فقط یک پنجرهٔ ایمنی از زمانِ شروع است؛ آماده‌شدن را ثابت نمی‌کند. */
		timers.guard = setTimeout(function () {
			if (my !== phase || settled) { return; }
			if (why === 'first-paint' && CFG.domReady === true) {
				onInitialReady();
				return;
			}
			finish('timeout', false);
		}, Math.max(500, MAX));
	}

	/* ===================================================================
	 * ۳) چرخهٔ عمرِ بارگذاریِ آغازین
	 * ===================================================================
	 * رویدادِ اصلی DOMContentLoaded است؛ منابعِ مستقل شرطِ آمادگی نیستند.
	 * PHP در head همان رویداد را هم ثبت می‌کند تا اسکریپتی که دیر اجرا
	 * می‌شود، آن را از دست ندهد. اگر نشانگر در دسترس نبود، readyState
	 * fallback می‌دهد؛ سقفِ begin فقط پنل را می‌بندد، نه اینکه آماده اعلام کند.
	 */
	begin('first-paint');
	initialPhase = phase;

	function onInitialReady() {
		if (initialReady) { return; }
		initialReady = true;
		try { CFG.domReady = true; } catch (e) {}
		if (phase === initialPhase) {
			finish('domcontentloaded', true);
		}
	}

	var readyState = '';
	try { readyState = doc.readyState; } catch (e) {}

	if (CFG.domReady === true || readyState === 'complete') {
		/* اجرای دیرهنگام: آمادگی را همین حالا ثبت کن، نه در window.load. */
		onInitialReady();
	} else if (typeof doc.addEventListener === 'function') {
		try {
			doc.addEventListener('DOMContentLoaded', onInitialReady, { once: true });
		} catch (e) {
			/* guardِ begin در نبودِ شنونده، فقط timeout را ثبت خواهد کرد. */
		}
		/* stateِ نامعلوم نیز فقط با رویداد یا timeout تمام می‌شود. */
	}

	/* pagehide فقط ظاهر را جمع می‌کند، تایمرها را نگه می‌دارد: در بعضی
	   چرخه‌های عمر بدونِ رفتنِ واقعیِ صفحه هم شلیک می‌شود و اگر تایمرها
	   پاک شوند پنل هرگز نمی‌آید. pageshow با persisted آن‌ها را پاک می‌کند. */
	function hideVisual() {
		if (panel) {
			panel.classList.remove('is-in', 'is-out');
			panel.setAttribute('data-ab', 'off');
			panel.setAttribute('aria-hidden', 'true');
		}
		shown = false;
		root.removeAttribute('aria-busy');
	}

	window.addEventListener('pagehide', function () {
		/* فقط ظاهر. تایمرها می‌مانند — دلیلش بالا. */
		hideVisual();
	});

	/* بازگشت از BFCache: صفحه همان‌طور که بود برمی‌گردد. این‌جا
	   **باید** تایمرها پاک شوند، چون آن‌ها از درخواستِ قبلی‌اند و
	   اگر شلیک کنند پنلِ کهنه روی صفحهٔ آماده می‌آید. */
	window.addEventListener('pageshow', function (e) {
		var persisted = !!(e && e.persisted);
		if (persisted) {
			clearTimers();
			settled = true;
			ready = true;
			root.setAttribute('data-ab-done', 'bfcache');
			root.setAttribute('data-ab-ready', 'true');
			hideVisual();
		}
		/* اگر persisted نیست، بارگذاریِ عادی است و تایمرها باید
		   کارشان را بکنند — دست نمی‌زنیم. */
	});

	/* ===================================================================
	 * ۵) ناوبری — لینک‌های واقعی
	 * ===================================================================
	 * فقط کلیک‌هایی که **واقعاً** صفحه را عوض می‌کنند. با TaraNav
	 * فعال، خودِ آن `tara:navstart` را پیش از fetch می‌فرستد و این‌جا
	 * دوباره شروع نمی‌کنیم (وگرنه دو بار).
	 */
	var navActive = !!window.TaraNav;

	function isRealNav(a, ev) {
		if (!a || !a.href) { return false; }
		if (ev && (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button)) { return false; }
		if (a.target && a.target !== '_self') { return false; }
		if (a.hasAttribute('download')) { return false; }
		if (a.getAttribute('data-tara-nav') === 'off') { return false; }
		if (a.getAttribute('data-ab-no-loader') === 'on') { return false; }
		var rel = a.getAttribute('rel') || '';
		if (/\bexternal\b/.test(rel)) { return false; }
		var proto = a.protocol;
		if (proto !== 'http:' && proto !== 'https:') { return false; }
		if (a.host !== location.host) { return false; }
		/* همان صفحه با هش فقط: صفحه عوض نمی‌شود. */
		if (a.pathname === location.pathname && a.search === location.search && a.hash) {
			return false;
		}
		return true;
	}

	doc.addEventListener('click', function (ev) {
		if (ev.defaultPrevented) { return; }
		/* اگر TaraNav هست، خودش رویدادش را می‌دهد. */
		if (navActive) { return; }
		var a = ev.target && ev.target.closest ? ev.target.closest('a') : null;
		if (!isRealNav(a, ev)) { return; }
		begin('link');
	}, true);

	/* submitِ فرم (ناوبریِ کامل) */
	doc.addEventListener('submit', function (ev) {
		if (ev.defaultPrevented) { return; }
		if (navActive) { return; }
		var f = ev.target;
		if (!f || f.tagName !== 'FORM') { return; }
		var t = (f.getAttribute('target') || '').toLowerCase();
		if (t && t !== '_self') { return; }
		begin('form');
	}, true);

	/* Back/Forward: صفحه از کش یا شبکه می‌آید. `popstate` تنها
	   نشانه‌ای است که داریم. */
	window.addEventListener('popstate', function () {
		if (navActive) { return; }
		begin('history');
	});

	/* ===================================================================
	 * ۶) TaraNav — ناوبریِ AJAX
	 * ===================================================================
	 * همان پنل، چون <main> عوض می‌شود. پلیر دست‌نخورده می‌ماند
	 * (TaraNav فقط #tara-main را می‌شمارد).
	 */
	if (navActive) {
		doc.addEventListener('tara:navstart', function () {
			begin('taranav');
		});

		doc.addEventListener('tara:navigated', function () {
			/* محتوای تازه در DOM است — همین «آماده» است. */
			finish('taranav');
		});

		doc.addEventListener('tara:navfailed', function () {
			/* این پایانِ آمادگی نیست؛ TaraNav اکنون ریلودِ کامل را آغاز می‌کند. */
			finish('navfailed', false);
		});
	}

	/* ===================================================================
	 * ۷) اسکلتِ محلی — فقط برای AJAXهای کوچک
	 * ===================================================================
	 * API عمومی: window.TaraSkeleton.show(host) / .hide(host)
	 *
	 * هیچ‌جا خودکار اجرا نمی‌شود: قالب فعلی محتوای خودش را سمتِ
	 * سرور رندر می‌کند و جای‌گذاریِ اسکلت روی محتوایِ از قبل موجود
	 * فقط پرش می‌سازد (بند ۹.۵).
	 */
	var skel = {
		show: function (host, count) {
			if (!SKELETON || !host) { return null; }
			var n = Math.max(1, Math.min(24, Number(count) || 6));
			var ul = doc.createElement('ul');
			ul.className = 'ab-sk-list';
			ul.setAttribute('aria-hidden', 'true');
			for (var i = 0; i < n; i++) {
				var li = doc.createElement('li');
				li.className = 'ab-sk ab-sk-card';
				ul.appendChild(li);
			}
			host.setAttribute('aria-busy', 'true');
			host.appendChild(ul);
			return ul;
		},
		hide: function (host, node) {
			if (node && node.parentNode) { node.parentNode.removeChild(node); }
			if (host) { host.removeAttribute('aria-busy'); }
		}
	};
	window.TaraSkeleton = skel;

	/* ===================================================================
	 * ۸) API برای کدهای دیگر
	 * ===================================================================
	 * اگر جایی واقعاً نیاز داشت پنل را دستی ببرد:
	 *   TaraLoader.begin('why')  /  TaraLoader.finish()
	 */
	window.TaraLoader = {
		begin: function (why) { begin(why || 'manual'); },
		finish: function () { finish('manual'); },
		/* فقط برای آزمون‌ها — بدونِ اثرِ جانبی. */
		_state: function () {
			return {
				shown: shown,
				settled: settled,
				ready: ready,
				phase: phase,
				hasPanel: !!panel,
				mode: panel ? panel.getAttribute('data-ab') : 'none'
			};
		}
	};
})();
