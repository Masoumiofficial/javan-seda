/**
 * Waveform — v4.1.0، فاز ۱
 * ==========================================================================
 * صورتِ مسئله:
 *   نوارِ پیشرفتِ خطی به کاربر نمی‌گوید «کجای آهنگ هستم» به معنای
 *   موسیقایی. انسان از روی شکلِ موج می‌فهمد کجاست — کجایش آرام است،
 *   کجایش کوبیده. یک خطِ صاف این را نمی‌دهد.
 *
 * چرا سمتِ کلاینت و نه پیش‌پردازشِ سرور؟
 *   ۱) پیش‌پردازشِ سرور یعنی این‌که هر آپلودِ آینده باید از یک خطِ
 *      لوله‌ایِ ffmpeg بگذرد. اگر نیامد (یا شکست خورد)، باید یک
 *      waveformِ خالی نشان دهیم — بدتر از نداشتنِ آن.
 *   ۲) peak‌های موجود در سایت ما وجود ندارد. عددی که امروز بسازیم،
 *      برای ~هزار آهنگِ قدیمی هم باید ساخته می‌شد — یعنی یک اسکریپتِ
 *      دسته‌ای که هیچ‌وقت با آپلودهای تازه هم‌گام نمی‌ماند.
 *   ۳) Web Audio API می‌تواند همان الان از فایل بخواند. هزینه‌اش
 *      پهنای‌باند است (فایل کامل را می‌کشد)، ولی فقط وقتی کاربر
 *      پنلِ تمام‌صفحه را باز کند — نه برای هر بازدیدِ صفحه.
 *
 * تصمیمِ سازش:
 *   waveform **کش** می‌شود در sessionStorage با کلیدِ نسخه‌دار +
 *   آدرس + اندازه. تا زمانی که تب باز است، یک‌بار محاسبه می‌شود.
 *   در بارگذاریِ بعدی، دوباره. این هزینه را می‌پذیریم چون جایگزینش
 *   یک اسکریپتِ دسته‌ایِ سرور است که با آپلودهای تازه هم‌گام
 *   نمی‌ماند.
 *
 * چرا CORS را «تلاش» می‌کنیم و اگر نشد برمی‌گردیم؟
 *   فایل‌های صوتی معمولاً از همان دامنه می‌آیند. اگر از CDN باشند و
 *   Access-Control-Allow-Origin نداشته باشند، decodeAudioData خطا
 *   می‌دهد. در آن حالت، به نوارِ خطیِ فعلی برمی‌گردیم — نه اینکه
 *   چیزِ شکسته نشان دهیم.
 *
 * چرا ۶۴ ستون و نه ۲۰۰؟
 *   شکلِ موج باید در چشم «شکل» باشد، نه نویز. ۶۴ ستون در عرضِ
 *   ۵۶۰px پنل یعنی هر ستون ~۸px. بیشتر از این، ریز و بی‌معنا
 *   می‌شود. تعداد در موبایل کاهش پیدا می‌کند (با CSS، نه JS).
 *
 * ⚠ این ماژول هیچ‌وقت جای <audio> را نمی‌گیرد.
 *   فقط می‌خواند. پخش مالِ Engine است.
 * ==========================================================================
 */
(function () {
	'use strict';

	if (typeof window === 'undefined') {
		return;
	}

	var COLUMNS = 64;
	var VERSION = 'v1';
	var CACHE_PREFIX = 'tara:wave:' + VERSION + ':';

	/* آیا مرورگر Web Audio دارد؟ */
	var AC = window.AudioContext || window.webkitAudioContext;

	/* وضعیتِ سراسری — یک بلاب در هر زمان، برای یک آهنگ.
	   چرا global؟ چون اگر کاربر بین دو آهنگ سریع جابه‌جا شود،
	   باید محاسبهٔ قبلی لغو شود. */
	var currentJob = null;
	var cache = {};
	var memory = {};

	/**
	 * هشِ سادهٔ رشته — برای کلیدِ کش.
	 *
	 * @param {string} s
	 * @return {string}
	 */
	function hash(s) {
		var h = 5381;
		var i;
		for (i = 0; i < s.length; i++) {
			h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
		}
		return h.toString(36);
	}

	/**
	 * کاهشِ بافرِ صدا به N ستون (حداکثرِ دامنه در هر بخش).
	 *
	 * چرا حداکثر و نه میانگین؟
	 *   میانگین، شکلِ موج را صاف می‌کند و تفاوتِ بیت و آرام را از
	 *   بین می‌برد. حداکثر، «پاکتِ» صدا را نگه می‌دارد — همان چیزی
	 *   که چشم به‌عنوانِ شکل می‌شناسد.
	 *
	 * چرا فقط کانالِ صفر؟
	 *   برای شکلِ موج، کافی است. میانگینِ دو کانال فقط محاسبه را
	 *   طولانی‌تر می‌کند بدونِ تفاوتِ دیدنی. (در موسیقیِ استریو،
	 *   دو کانال تقریباً همیشه هم‌بسته‌اند.)
	 *
	 * @param {Float32Array} data
	 * @param {number} columns
	 * @return {number[]} مقادیر ۰..۱
	 */
	function reduce(data, columns) {
		var out = [];
		var block = Math.floor(data.length / columns);
		if (block < 1) {
			block = 1;
		}
		var c, i, peak;
		for (c = 0; c < columns; c++) {
			peak = 0;
			var start = c * block;
			var end = Math.min(data.length, start + block);
			for (i = start; i < end; i += 1) {
				var v = data[i] < 0 ? -data[i] : data[i];
				if (v > peak) {
					peak = v;
				}
			}
			out.push(peak);
		}

		/* نرمال‌سازی: بلندترین ستون = ۱.
		   چرا؟ آهنگ‌های مسترِ کم‌صدا (مثلاً ضبط‌های قدیمی) بدونِ این
		   یک نوارِ تخت نشان می‌دهند و کاربر فکر می‌کند波形 خراب است. */
		var max = 0;
		for (i = 0; i < out.length; i++) {
			if (out[i] > max) {
				max = out[i];
			}
		}
		if (max > 0.0001) {
			for (i = 0; i < out.length; i++) {
				/* حداقلِ ۲٪ تا ستون‌های سکوت کاملاً محو نشوند —
				   وگرنه نوار تکه‌تکه به نظر می‌رسد. */
				out[i] = Math.round((out[i] / max) * 100) / 100;
				if (out[i] < 0.02) {
					out[i] = 0.02;
				}
			}
		}
		return out;
	}

	/**
	 * از کش (حافظه → sessionStorage) بگیر.
	 *
	 * @param {string} key
	 * @return {number[]|null}
	 */
	function fromCache(key) {
		if (memory[key]) {
			return memory[key];
		}
		try {
			var raw = window.sessionStorage.getItem(CACHE_PREFIX + key);
			if (!raw) {
				return null;
			}
			var arr = JSON.parse(raw);
			if (!Array.isArray(arr) || !arr.length) {
				return null;
			}
			memory[key] = arr;
			return arr;
		} catch (e) {
			return null;
		}
	}

	/**
	 * @param {string} key
	 * @param {number[]} arr
	 */
	function toCache(key, arr) {
		memory[key] = arr;
		try {
			window.sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify(arr));
		} catch (e) {
			/* سهمیه پر یا حالتِ خصوصی — بی‌خطر. */
		}
	}

	/**
	 * محاسبهٔ peakها از آدرسِ صدا.
	 *
	 * @param {string} src
	 * @param {{signal: AbortSignal}=} opts
	 * @return {Promise<number[]>}
	 */
	function compute(src, opts) {
		var key = hash(src) + ':' + COLUMNS;
		var cached = fromCache(key);
		if (cached) {
			return Promise.resolve(cached);
		}

		if (!AC) {
			return Promise.reject(new Error('no-webaudio'));
		}

		if (typeof fetch !== 'function') {
			return Promise.reject(new Error('no-fetch'));
		}

		var signal = opts && opts.signal;

		return fetch(src, {
			credentials: 'same-origin',
			signal: signal
		})
			.then(function (res) {
				if (!res.ok) {
					throw new Error('http-' + res.status);
				}
				return res.arrayBuffer();
			})
			.then(function (buf) {
				var ctx = new AC();
				return new Promise(function (resolve, reject) {
					/* Promise‌دار‌کردنِ decodeAudioData.
					   سافاریِ قدیمی callback می‌خواهد؛ هر دو را می‌دهیم. */
					var done = false;
					var ok = function (audioBuf) {
						if (done) {
							return;
						}
						done = true;
						try {
							var ch = audioBuf.getChannelData(0);
							var peaks = reduce(ch, COLUMNS);
							/* ctx را ببند — نگه‌داشتنِ AudioContext
							   بی‌مصرف، در مرورگرهای موبایل حافظه
							   می‌خورد و تعدادشان محدود است. */
							if (ctx.close) {
								try { ctx.close(); } catch (e) { /* بی‌خطر */ }
							}
							resolve(peaks);
						} catch (err) {
							reject(err);
						}
					};
					var fail = function (err) {
						if (done) {
							return;
						}
						done = true;
						if (ctx.close) {
							try { ctx.close(); } catch (e) { /* بی‌خطر */ }
						}
						reject(err || new Error('decode-failed'));
					};
					try {
						var p = ctx.decodeAudioData(buf, ok, fail);
						if (p && typeof p.then === 'function') {
							p.then(ok, fail);
						}
					} catch (err) {
						fail(err);
					}
				});
			})
			.then(function (peaks) {
				toCache(key, peaks);
				return peaks;
			});
	}

	/**
	 * رسمِ peakها روی یک عنصر.
	 *
	 * چرا از innerHTML استفاده نمی‌کنیم؟
	 *   چون میانگینِ ۶۴ عنصر در هر باز کردنِ پنل، پارسِ HTML است.
	 *   createDocumentFragment یک‌بار می‌سازد و یک‌بار می‌چسباند.
	 *
	 * @param {HTMLElement} host
	 * @param {number[]} peaks
	 * @param {number=} progress درصد ۰..۱۰۰
	 */
	function paint(host, peaks, progress) {
		if (!host) {
			return;
		}
		var frag = document.createDocumentFragment();
		var i;
		var pct = typeof progress === 'number' ? progress : 0;
		for (i = 0; i < peaks.length; i++) {
			var bar = document.createElement('span');
			bar.className = 'ty-wave__bar';
			/* ارتفاع به‌صورتِ درصدِ ارتفاعِ میزبان. */
			bar.style.height = Math.max(2, peaks[i] * 100) + '%';
			/* روشن/تیره بر اساسِ نسبت به کل — نه ستون‌به‌ستون با
			   درصدِ پیکسل، چون کاربر نوار را می‌کشد و باید زنده
			   عوض شود؛ کلاس روی میزبان ارزان‌تر است. */
			var at = (i / peaks.length) * 100;
			if (at <= pct) {
				bar.className += ' is-played';
			}
			frag.appendChild(bar);
		}
		host.textContent = '';
		host.appendChild(frag);
		host.setAttribute('data-tara-wave-ready', '1');
		host.setAttribute('aria-hidden', 'true');
	}

	/**
	 * به‌روزرسانیِ پیشرفتِ رسم‌شده — بدونِ بازسازیِ میله‌ها.
	 *
	 * @param {HTMLElement} host
	 * @param {number} progress
	 */
	function setProgress(host, progress) {
		if (!host || host.getAttribute('data-tara-wave-ready') !== '1') {
			return;
		}
		var bars = host.children;
		var n = bars.length;
		if (!n) {
			return;
		}
		var cut = Math.round((progress / 100) * n);
		var i;
		for (i = 0; i < n; i++) {
			var el = bars[i];
			var should = i < cut;
			var has = el.classList.contains('is-played');
			if (should !== has) {
				el.classList.toggle('is-played', should);
			}
		}
	}

	/**
	 * محاسبه و رسم، با لغوِ کارِ قبلی.
	 *
	 * @param {HTMLElement} host
	 * @param {string} src
	 * @param {number=} progress
	 * @return {Promise<number[]|null>}
	 */
	function load(host, src, progress) {
		if (!host || !src) {
			return Promise.resolve(null);
		}

		/* لغوِ کارِ قبلی — کاربر می‌تواند سریع آهنگ عوض کند و
		   ما نباید waveformِ آهنگِ قبلی را روی آهنگِ تازه بکشیم. */
		if (currentJob && currentJob.abort) {
			try {
				currentJob.abort();
			} catch (e) {
				/* بی‌خطر */
			}
		}
		var controller = typeof AbortController === 'function' ? new AbortController() : null;
		currentJob = controller;

		host.removeAttribute('data-tara-wave-ready');
		host.classList.add('is-loading');

		return compute(src, { signal: controller ? controller.signal : undefined })
			.then(function (peaks) {
				/* اگر کارِ دیگری شروع شده، این نتیجه را دور بریز. */
				if (currentJob !== controller) {
					return null;
				}
				host.classList.remove('is-loading');
				host.classList.add('is-ready');
				paint(host, peaks, progress);
				return peaks;
			})
			.catch(function (err) {
				if (currentJob !== controller) {
					return null;
				}
				host.classList.remove('is-loading');
				/* شکست = برگشت به نوارِ خطی. نه پیامِ خطا، نه چیزِ
				   شکسته: کاربر باید فقط یک نوارِ ساده ببیند. */
				host.classList.add('is-unavailable');
				host.setAttribute('data-tara-wave-error', String(err && err.message ? err.message : err));
				if (host.parentNode) {
					host.parentNode.classList.remove('has-wave');
				}
				return null;
			});
	}

	window.TaraWaveform = {
		__v: '4.1.0',
		COLUMNS: COLUMNS,
		compute: compute,
		paint: paint,
		setProgress: setProgress,
		load: load,
		/* برای آزمون: پاک‌کردنِ حافظهٔ کش */
		_clear: function () {
			cache = {};
			memory = {};
			try {
				var keys = [];
				var i;
				for (i = 0; i < window.sessionStorage.length; i++) {
					var k = window.sessionStorage.key(i);
					if (k && k.indexOf(CACHE_PREFIX) === 0) {
						keys.push(k);
					}
				}
				for (i = 0; i < keys.length; i++) {
					window.sessionStorage.removeItem(keys[i]);
				}
			} catch (e) {
				/* بی‌خطر */
			}
		}
	};
})();
