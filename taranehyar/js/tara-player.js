/**
 * ترانه یار — موتور پخش «رادیو» + نوار چسبان + کادر فهرست + ویدیو
 * ==========================================================================
 * چرا از نو نوشته شد؟
 *   ۱) نسخه قبل برای هر کارت یک <audio> می‌ساخت و دکمه‌ها را تک‌تک bind می‌کرد؛
 *      اگر مارکاپ جابه‌جا می‌شد (کش صفحه، افزونه بهینه‌ساز، تب پویا) دکمه‌ها
 *      مرده می‌ماندند و کاربر می‌گفت «پلیر کار نمی‌کند».
 *   ۲) فهرست پخش داخل خود کارت بود و صفحه اصلی را بلند می‌کرد.
 *
 * معماری تازه:
 *   • یک موتور و یک <audio> برای تمام صفحه.
 *   • همه کلیک‌ها با delegation روی document گرفته می‌شوند ⇒ هر المانی که
 *     بعدا به صفحه اضافه شود هم کار می‌کند.
 *   • کارت، نوار چسبان و کادر فهرست فقط «نمایش» هستند و از یک وضعیت مشترک
 *     (same state) تغذیه می‌شوند ⇒ همیشه با هم هماهنگ‌اند.
 *   • صف پخش از `[data-tara-queue]` هر فهرست خوانده می‌شود، پس هر بخش صفحه
 *     (آهنگ‌ها، آلبوم‌ها، آرشیو) صف خودش را دارد.
 *
 * بدون jQuery و بدون وابستگی.
 *
 * @package Taranehyar
 */
(function () {
	'use strict';

	var FA = '۰۱۲۳۴۵۶۷۸۹';

	function toFa(value) {
		return String(value).replace(/[0-9]/g, function (d) {
			return FA.charAt(Number(d));
		});
	}

	function fmt(seconds) {
		if (!isFinite(seconds) || seconds < 0) {
			return '۰۰:۰۰';
		}
		var m = Math.floor(seconds / 60);
		var s = Math.floor(seconds % 60);
		return toFa((m < 10 ? '0' : '') + m) + ':' + toFa((s < 10 ? '0' : '') + s);
	}

	function clamp(n, min, max) {
		return Math.min(max, Math.max(min, n));
	}

	/* یک برداشتِ امن و خط‌به‌خط از متنِ HTML ترانه؛ برای پنلِ تمام‌صفحه
	   و پیش‌نمایشِ زندهٔ همان منبع مشترک استفاده می‌شود. */
	function lyricsHtmlToText(el) {
		if (!el) {
			return '';
		}
		var html = el.innerHTML || '';
		var hasBreak = /<br\s*\/?>/i.test(html) || /<\/(p|div|li|h[1-6])>/i.test(html);
		if (!hasBreak) {
			return el.textContent || '';
		}
		var flat = html
			.replace(/<br\s*\/?>/gi, '\n')
			.replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, '\n')
			.replace(/<[^>]+>/g, '');
		var holder = document.createElement('textarea');
		holder.innerHTML = flat;
		return holder.value;
	}

	function readJSON(node, attr) {
		if (!node) {
			return null;
		}
		var raw = node.getAttribute(attr);
		if (!raw) {
			return null;
		}
		try {
			return JSON.parse(raw);
		} catch (error) {
			return null;
		}
	}

	/* ==================================================================
	 * ۱) موتور پخش
	 * ================================================================== */
	var Engine = (function () {
		var audio = null;
		var queue = [];
		var index = 0;
		var owner = null;      /* کارتی که صف را شروع کرده */
		var listeners = [];
		var started = false;
		var lastVolume = 1;

		/* v4.1.0 — Shuffle و Repeat.
		   shuffleOrder یک جایگشتِ کامل است (نه انتخابِ تصادفیِ هر بار):
		   با random-per-step یک آهنگ می‌تواند دو بار بیاید و آهنگِ
		   دیگر هرگز. کاربر این را «گیر کردن» حس می‌کند.
		   shufflePos موقعیتِ ما در آن جایگشت است. */
		var shuffle = false;
		var shuffleOrder = [];
		var shufflePos = -1;
		var repeat = 'off';    /* off | all | one */
		var lastTrack = null;  /* برای تشخیصِ تغییرِ آهنگ در syncMediaSession */

		function emit(type, data) {
			for (var i = 0; i < listeners.length; i++) {
				try {
					listeners[i](type, data || {});
				} catch (error) {
					/* یک شنونده خراب نباید بقیه را بخواباند */
				}
			}
		}

		function ensure() {
			if (audio) {
				return audio;
			}

			audio = document.querySelector('audio[data-tara-audio]');

			if (!audio) {
				audio = document.createElement('audio');
				audio.setAttribute('data-tara-audio', '');
				audio.setAttribute('preload', 'none');
				audio.setAttribute('playsinline', '');
				audio.className = 'ty-player__audio';
				document.body.appendChild(audio);
			}

			audio.addEventListener('loadstart', function () {
				emit('loading');
			});
			audio.addEventListener('canplay', function () {
				emit('ready');
			});
			/* v4.1.0 — buffering.
			   `waiting` وقتی است که پخش شروع شده ولی داده نرسیده
			   (شبکه عقب افتاده). `playing` دوباره که بیاید، پایانش.
			   فقط وقتی پخش شروع شده اعلام می‌کنیم — وگرنه در لحظهٔ
			   انتخابِ آهنگ، کاربر دو پیامِ متفاوت پشتِ سر می‌بیند. */
			audio.addEventListener('waiting', function () {
				if (started) {
					emit('buffering');
				}
			});
			audio.addEventListener('playing', function () {
				started = true;
				emit('playing');
				syncMediaSession();
				setPlaybackState('playing');
			});
			audio.addEventListener('pause', function () {
				emit('paused');
				setPlaybackState('paused');
			});
			audio.addEventListener('timeupdate', function () {
				emit('time', { position: audio.currentTime || 0, duration: audio.duration || 0 });
				/* v4.1.0 — نوارِ صفحهٔ قفل دنبالِ صدا.
				   چرا این‌جا؟ چون تنها جایی است که موقعیت تغییر می‌کند
				   و ما از آن باخبریم. اگر نبود، نوارِ سیستم همیشه صفر
				   می‌ماند. paintPositionState خودش هر ۲۵۰ms یک‌بار
				   بیشتر نمی‌فرستد. */
				paintPositionState();
			});
			audio.addEventListener('durationchange', function () {
				emit('time', { position: audio.currentTime || 0, duration: audio.duration || 0 });
			});
			audio.addEventListener('progress', function () {
				var buffered = 0;
				if (audio.buffered && audio.buffered.length && audio.duration) {
					buffered = (audio.buffered.end(audio.buffered.length - 1) / audio.duration) * 100;
				}
				emit('buffer', { percent: buffered });
			});
			audio.addEventListener('ended', function () {
				var st = { index: index, shuffle: shuffle, repeat: repeat,
				           shuffleOrder: shuffleOrder, shufflePos: shufflePos };
				var target = handleEnded(st, queue.length);

				/* repeat-one: همان آهنگ از اول */
				if (target === index && repeat === 'one') {
					try {
						audio.currentTime = 0;
						play();
					} catch (error) {
						emit('paused');
					}
					emit('loop', { track: track() });
					return;
				}

				if (target < 0) {
					emit('paused');
					emit('queueend');
					return;
				}

				if (shuffle) {
					var p = shuffleOrder.indexOf(target);
					shufflePos = p >= 0 ? p : 0;
				}
				index = target;
				load(queue, index, owner, true);
			});
			audio.addEventListener('error', function () {
				emit('error', { src: audio && audio.src ? audio.src : '' });
			});

			return audio;
		}

		function track() {
			return queue[index] || null;
		}

		/* ── Shuffle ──────────────────────────────────────────────
		 * Fisher-Yates روی یک آرایهٔ اندیس. یک جایگشتِ کامل می‌سازد،
		 * پس در یک دور هیچ آهنگی دوبار نمی‌آید — چیزی که «random
		 * index در هر قدم» تضمین نمی‌کند.
		 *
		 * @param {number} n            تعدادِ آهنگ‌ها.
		 * @param {number} excludeIndex اندیسی که نباید اول بیاید.
		 * @return {number[]}
		 */
		function buildShuffle(n, excludeIndex) {
			var order = [];
			var i;
			for (i = 0; i < n; i++) {
				order.push(i);
			}
			for (i = n - 1; i > 0; i--) {
				var j = Math.floor(Math.random() * (i + 1));
				var tmp = order[i];
				order[i] = order[j];
				order[j] = tmp;
			}
			/* آهنگِ در حالِ پخش نباید بلافاصله دوباره بیاید —
			   مگر اینکه فقط یک آهنگ باشد. */
			if (typeof excludeIndex === 'number' && excludeIndex >= 0 && n > 1 && order[0] === excludeIndex) {
				var swapAt = 1 + Math.floor(Math.random() * (n - 1));
				order[0] = order[swapAt];
				order[swapAt] = excludeIndex;
			}
			return order;
		}

		/**
		 * روشن/خاموش کردنِ Shuffle.
		 *
		 * @param {boolean} on
		 * @return {boolean}
		 */
		function setShuffle(on) {
			shuffle = !!on;
			if (shuffle) {
				shuffleOrder = buildShuffle(queue.length, index);
				shufflePos = 0;
				/* آهنگِ جاری هم باید در جایگشت باشد؛ آن را از هر جای
				   دیگری برداشته و اول می‌گذاریم تا «بعدی» دقیقاً
				   آهنگِ بعد از جاری در جایگشت باشد. */
				var at = shuffleOrder.indexOf(index);
				if (at > 0) {
					shuffleOrder.splice(at, 1);
					shuffleOrder.unshift(index);
				}
				shufflePos = 0;
			} else {
				shuffleOrder = [];
				shufflePos = -1;
			}
			emit('mode', { shuffle: shuffle, repeat: repeat });
			return shuffle;
		}

		/**
		 * تعیینِ حالتِ تکرار.
		 *
		 * @param {string} mode off | all | one
		 * @return {string}
		 */
		function setRepeat(mode) {
			if (mode === 'off' || mode === 'all' || mode === 'one') {
				repeat = mode;
			}
			emit('mode', { shuffle: shuffle, repeat: repeat });
			return repeat;
		}

		/**
		 * اندیسِ آهنگِ بعدی — بدونِ تغییرِ حالت.
		 *
		 * چرا جدا از `next()`:
		 *   `next()` صدا را بار می‌کند. `nextIndex()` فقط حساب می‌کند.
		 *   همین جدایی اجازه می‌دهد آزمون منطق را بسنجد بدونِ DOM.
		 *
		 * @param {object}  st     {index, shuffle, repeat, shuffleOrder, shufflePos}
		 * @param {number}  n      تعدادِ آهنگ‌ها.
		 * @param {boolean} manual آیا کاربر دکمه را زد؟
		 * @return {number} اندیسِ بعدی، یا -1 یعنی «چیزی بعدی نیست».
		 */
		function nextIndex(st, n, manual) {
			if (!n) {
				return -1;
			}

			if (st.shuffle) {
				var pos = typeof st.shufflePos === 'number' ? st.shufflePos : -1;
				if (pos + 1 < st.shuffleOrder.length) {
					return st.shuffleOrder[pos + 1];
				}
				/* آخرِ جایگشت */
				if (st.repeat === 'all' || manual) {
					return st.shuffleOrder[0];
				}
				return -1;
			}

			var i = typeof st.index === 'number' ? st.index : 0;
			if (i + 1 < n) {
				return i + 1;
			}
			/* آخرِ صف */
			if (st.repeat === 'all') {
				return 0;
			}
			/* repeat-one: «بعدیِ دستی» باید جلو برود، وگرنه کاربر
			   در همان آهنگ گیر می‌کند. ولی `ended` نباید جلو برود. */
			if (st.repeat === 'one' && manual) {
				return 0;
			}
			return -1;
		}

		/**
		 * تصمیمِ پایانِ آهنگ.
		 *
		 * @param {object} st حالت.
		 * @param {number} n  تعداد.
		 * @return {number} اندیسِ بعدی، یا -1 یعنی متوقف کن.
		 */
		function handleEnded(st, n) {
			if (st.repeat === 'one') {
				return st.index;
			}
			return nextIndex(st, n, false);
		}

		/**
		 * جابه‌جایی/حذف/افزودن در صف.
		 *
		 * @param {object} st  {queue, index}
		 * @param {object} op  {op, index|from|to|item}
		 * @return {object} همان st
		 */
		function queueOp(st, op) {
			var q = st.queue || [];
			var cur = st.index || 0;

			if (op.op === 'remove') {
				var r = Number(op.index);
				if (r < 0 || r >= q.length) { return st; }
				if (q.length === 1) { return st; }   /* آخرین آهنگ حذف نمی‌شود */
				q.splice(r, 1);
				if (r < cur) { st.index = cur - 1; }
				else if (r === cur && st.index > q.length - 1) { st.index = q.length - 1; }
			} else if (op.op === 'move') {
				var from = Number(op.from);
				var to = Number(op.to);
				if (from < 0 || from >= q.length || to < 0 || to >= q.length || from === to) { return st; }
				var moved = q.splice(from, 1)[0];
				q.splice(to, 0, moved);
				/* اگر آهنگِ جاری جابه‌جا شد، index هم دنبالش برود.
				   وگرنه کاربر بعد از drag، آهنگِ دیگری می‌شنود. */
				if (from === cur) { st.index = to; }
				else if (from < cur && to >= cur) { st.index = cur - 1; }
				else if (from > cur && to <= cur) { st.index = cur + 1; }
			} else if (op.op === 'add') {
				var item = op.item;
				if (!item) { return st; }
				/* جلوگیری از تکرار: همان src دوبار در صف نباشد. */
				/* جلوگیری از تکرار. اول src (شناسهٔ واقعیِ فایل)،
				   و اگر نبود id — آهنگِ بدونِ src هم نباید دوبار بیاید. */
				var src = item.src || '';
				var itemId = item.id !== undefined ? String(item.id) : '';
				var dup = false;
				for (var k = 0; k < q.length; k++) {
					if (!q[k]) { continue; }
					if (src && q[k].src === src) { dup = true; break; }
					if (!src && itemId && String(q[k].id) === itemId) { dup = true; break; }
				}
				if (dup) { return st; }
				if (op.next && cur >= 0 && cur < q.length) {
					q.splice(cur + 1, 0, item);
				} else {
					q.push(item);
				}
			} else if (op.op === 'clear') {
				/* آهنگِ جاری بماند — پاک‌کردنِ صف نباید پخش را بکشد. */
				if (q[cur]) {
					st.queue = [q[cur]];
					st.index = 0;
				} else {
					st.queue = [];
					st.index = 0;
				}
			}
			return st;
		}

		function load(list, start, ownerNode, autoplay, initialDock) {
			queue = (list || []).slice();
			if (!queue.length) {
				return;
			}

			index = clamp(Number(start) || 0, 0, queue.length - 1);
			owner = ownerNode || null;

			/* v4.1.0 — صف عوض شد، جایگشتِ قبلی بی‌معناست. اگر Shuffle
			   روشن است، برای صفِ تازه یکی بساز که با آهنگِ جاری شروع شود. */
			if (shuffle) {
				shuffleOrder = buildShuffle(queue.length, index);
				var at = shuffleOrder.indexOf(index);
				if (at > 0) {
					shuffleOrder.splice(at, 1);
					shuffleOrder.unshift(index);
				}
				shufflePos = 0;
			}

			var el = ensure();
			var item = track();

			el.src = item.src;
			el.load();

			emit('load', { track: item, index: index, owner: owner, queue: queue, initialDock: !!initialDock });

			/* v4.1.0 — metadata را همین حالا بفرست، نه در اولین
			 * `playing`. چرا؟ اگر کاربر آهنگ را انتخاب کند و صفحه را
			 * قفل کند، تا اولین صدا صفحهٔ قفل «نامعلوم» نشان
			 * می‌داد. آزمونِ مرورگر همین را گرفت (metadata count=0
			 * بلافاصله بعد از load).
			 *
			 * syncMediaSession خودش زودهنگام‌بودن را تحمل می‌کند:
			 * اگر MediaMetadata نبود، برمی‌گردد. */
			syncMediaSession();

			if (autoplay) {
				play();
			}
		}

		function play() {
			if (!queue.length) {
				return;
			}

			var el = ensure();
			if (!el.src) {
				load(queue, index, owner, false);
			}

			var promise = el.play();
			if (promise && typeof promise.catch === 'function') {
				promise.catch(function () {
					emit('blocked');
				});
			}
		}

		function pause() {
			if (audio) {
				audio.pause();
			}
		}

		function toggle() {
			if (!audio || audio.paused) {
				play();
			} else {
				pause();
			}
		}

		/**
		 * رفتن به آهنگِ بعدی.
		 *
		 * @param {boolean} manual آیا کاربر زد؟ (نه پایانِ خودکار)
		 */
		function next(manual) {
			if (!queue.length) {
				return;
			}
			var st = { index: index, shuffle: shuffle, repeat: repeat,
			           shuffleOrder: shuffleOrder, shufflePos: shufflePos };
			var target = nextIndex(st, queue.length, !!manual);

			/* -1 یعنی آخرِ صف در حالتِ off — نباید بپرد. */
			if (target < 0) {
				if (audio) { audio.pause(); }
				return;
			}

			if (shuffle) {
				var p = shuffleOrder.indexOf(target);
				shufflePos = p >= 0 ? p : 0;
			}
			index = target;
			load(queue, index, owner, true);
		}

		function prev(manual) {
			if (!queue.length) {
				return;
			}
			/* رفتار استاندارد: اگر بیش از ۳ ثانیه گذشته، برگرد به اولِ همین قطعه.
			   ولی اگر کاربر دکمه را زد، همیشه عقب برو — این انتظارِ اوست. */
			if (!manual && audio && audio.currentTime > 3) {
				audio.currentTime = 0;
				return;
			}
			if (manual && audio && audio.currentTime > 3) {
				audio.currentTime = 0;
				return;
			}

			if (shuffle && shufflePos > 0) {
				shufflePos -= 1;
				index = shuffleOrder[shufflePos];
			} else {
				index = (index - 1 + queue.length) % queue.length;
				if (shuffle) { shufflePos = 0; }
			}
			load(queue, index, owner, true);
		}

		function seekPercent(percent) {
			var el = ensure();
			if (!el.duration) {
				return;
			}
			el.currentTime = (clamp(percent, 0, 100) / 100) * el.duration;
		}

		function volume(value) {
			var el = ensure();
			el.volume = clamp(value, 0, 1);
			el.muted = el.volume === 0;
			if (el.volume > 0) {
				lastVolume = el.volume;
			}
			emit('volume', { volume: el.volume, muted: el.muted });
		}

		function mute() {
			var el = ensure();
			el.muted = !el.muted;
			emit('volume', { volume: el.volume, muted: el.muted });
		}

		function stop() {
			if (audio) {
				audio.pause();
				audio.removeAttribute('src');
				audio.load();
			}
			queue = [];
			index = 0;
			owner = null;
			setPlaybackState('none');
			emit('stop');
		}

		/* ── Media Session ─────────────────────────────────────────────
		 * چرا این جدی است و نه یک «افزودنیِ قشنگ»؟
		 *   این تنها راهی است که کاربر می‌تواند وقتی صفحه را ترک
		 *   کرده — قفلِ گوشی، هندزفری، صفحه‌قفل — آهنگ را عوض کند
		 *   یا متوقف کند. بدونِ آن، پخش ادامه دارد ولی کنترلش از
		 *   دست رفته. برای پلیرِ موسیقی، این یک قابلیتِ اصلی است.
		 *
		 * چهار شکاف که پیش از این بود:
		 *   ۱) setPositionState نبود → نوارِ پیشرفت روی صفحهٔ قفل
		 *      همیشه صفر می‌ماند. کاربر فکر می‌کند پلیر خراب است.
		 *   ۲) artwork فقط یک اندازه و نوعِ ثابتِ image/jpeg بود؛
		 *      کاورهای SVG/WebP در بعضی سیستم‌ها دیده نمی‌شدند.
		 *   ۳) seekbackward/seekforward/seekto نبودند → دکمهٔ
		 *      «۱۵ ثانیه عقب» روی هدفون بی‌اثر بود.
		 *   ۴) stop نبود → بستنِ پخش از کنترلِ سیستم کار نمی‌کرد.
		 *
		 * چرا `Album` نامِ سایت نیست؟
		 *   ایندکسِ آهنگ است. `document.title` در صفحهٔ آهنگ نامِ
		 *   آهنگ است و تکرارِ آن در «آلبوم» بی‌معنا به نظر می‌رسد.
		 *   اگر آهنگ آلبوم داشته باشد همان؛ وگرنه نامِ سایت.
		 */
		var mediaHandlersBound = false;

		function bindMediaHandlers() {
			if (mediaHandlersBound || !navigator.mediaSession || !navigator.mediaSession.setActionHandler) {
				return;
			}
			mediaHandlersBound = true;
			var ms = navigator.mediaSession;
			var set = function (name, fn) {
				try {
					ms.setActionHandler(name, fn);
				} catch (error) {
					/* اکشنِ پشتیبانی‌نشده — بی‌خطر */
				}
			};

			set('play', play);
			set('pause', pause);
			set('stop', stop);
			set('previoustrack', function () { prev(true); });
			set('nexttrack', function () { next(true); });

			/* پرش: ۱۰ ثانیه — همان مقدارِ پیش‌فرضِ بیشترِ سیستم‌ها.
			   `seekoffset` را اگر دادند رعایت می‌کنیم. */
			set('seekbackward', function (d) {
				var off = (d && d.seekOffset) || 10;
				seekBy(-off);
			});
			set('seekforward', function (d) {
				var off = (d && d.seekOffset) || 10;
				seekBy(off);
			});
			/* seekto: سیستم می‌گوید دقیقاً چه زمانی. */
			set('seekto', function (d) {
				if (!d || !audio || !isFinite(audio.duration) || audio.duration <= 0) {
					return;
				}
				var t = d.seekTime;
				if (typeof t !== 'number') {
					return;
				}
				audio.currentTime = clamp(t, 0, audio.duration);
				paintPositionState();
			});
		}

		/* playbackState نه‌فقط برای نمایش: بعضی سیستم‌ها با آن
		   تعیین می‌کنند کدام دکمه (پخش یا توقف) را نشان دهند.
		   اگر تنظیم نشود، دکمهٔ پخش روی صفحهٔ قفل با وضعیت
		   ناهمخوان می‌ماند. */
		function setPlaybackState(value) {
			if (!navigator.mediaSession) {
				return;
			}
			try {
				navigator.mediaSession.playbackState = value;
			} catch (error) {
				/* بی‌خطر */
			}
		}

		function seekBy(delta) {
			if (!audio || !isFinite(audio.duration) || audio.duration <= 0) {
				return;
			}
			audio.currentTime = clamp(audio.currentTime + delta, 0, audio.duration);
			paintPositionState();
		}

		/* نوارِ پیشرفت روی صفحهٔ قفل / مرکزِ کنترل.
		   فراخوانیِ مکرر با مقدارِ یکسان بی‌خطر است، ولی برخی
		   مرورگرها هر فراخوانی را به UI می‌فرستند. پس فقط وقتی
		   تغییرِ معنا‌دار بود صدا می‌زنیم. */
		var lastPosState = -1;

		function paintPositionState() {
			if (!navigator.mediaSession || typeof navigator.mediaSession.setPositionState !== 'function') {
				return;
			}
			if (!audio || !isFinite(audio.duration) || audio.duration <= 0) {
				/* بدونِ مدتِ معتبر، setPositionState خطا می‌دهد. */
				return;
			}
			var d = audio.duration;
			var pos = clamp(audio.currentTime || 0, 0, d);
			/* هر ۲۵۰ms یک‌بار کافی است — نه در هر timeupdate. */
			if (Math.abs(pos - lastPosState) < 0.25 && lastPosState >= 0) {
				return;
			}
			lastPosState = pos;
			try {
				navigator.mediaSession.setPositionState({
					duration: d,
					playbackRate: audio.playbackRate || 1,
					position: pos
				});
			} catch (error) {
				/* مدت/موقعیتِ نامعتبر — بی‌خطر */
			}
		}

		function syncMediaSession() {
			if (!('mediaSession' in navigator) || !window.MediaMetadata) {
				return;
			}
			var item = track();
			if (!item) {
				return;
			}
			try {
				/* artwork: چند اندازه + نوعِ واقعی.
				 * چرا type را حدس نمی‌زنیم؟ سیستم‌عامل‌ها به آن تکیه
				 * می‌کنند و `image/jpeg` برای یک PNG معمولاً
				 * بی‌صدا رد می‌شود.
				 * چرا sizes تکراری با همان src؟ چون سیستم‌ها
				 * بهترین اندازه را انتخاب می‌کنند و اگر فقط یکی
				 * باشد ممکن است آن را برای صفحهٔ بزرگ کافی نداند. */
				var artwork = [];
				if (item.cover) {
					var type = /\.svg(\?|$)/i.test(item.cover) ? 'image/svg+xml'
						: /\.webp(\?|$)/i.test(item.cover) ? 'image/webp'
						: /\.png(\?|$)/i.test(item.cover) ? 'image/png'
						: 'image/jpeg';
					artwork = [
						{ src: item.cover, sizes: '96x96', type: type },
						{ src: item.cover, sizes: '256x256', type: type },
						{ src: item.cover, sizes: '512x512', type: type }
					];
				}

				navigator.mediaSession.metadata = new window.MediaMetadata({
					title: item.title || '',
					artist: item.artist || '',
					album: item.album || '',
					artwork: artwork
				});

				bindMediaHandlers();
				lastPosState = -1;
				paintPositionState();
			} catch (error) {
				/* مرورگرهای قدیمی */
			}
		}

		/**
		 * عملیاتِ صف روی صفِ همین Engine.
		 *
		 * چرا اینجا و نه در UI:
		 *   اگر UI خودش splice کند، `index` و `audio.src` از صف جدا
		 *   می‌شوند و کاربر آهنگِ دیگری می‌شنود. صف مالِ Engine است.
		 *
		 * @param {object} op {op:'remove'|'move'|'add'|'clear', ...}
		 * @return {object} state
		 */
		function queueApply(op) {
			var before = index;
			/* queueOp روی یک شیءِ نگه‌دارنده کار می‌کند، بعد نتیجه
			   برگردانده می‌شود. ⚠ این‌جا قبلاً دوبار صدا زده می‌شد و
			   هر حذف، دو آهنگ را برمی‌داشت — آزمونِ مرورگر گرفت
			   (۴ آهنگ → ۲ به‌جای ۳). */
			var holder = { queue: queue, index: index };
			queueOp(holder, op);
			queue = holder.queue;

			var changedTrack = holder.index !== before;
			index = clamp(holder.index, 0, Math.max(0, queue.length - 1));

			if (changedTrack && queue.length) {
				/* آهنگِ جاری حذف/جابه‌جا شد — همان‌جا که هستی بمان. */
				var el = ensure();
				var item = track();
				if (item && el.src !== item.src) {
					var wasPlaying = !el.paused;
					el.src = item.src;
					el.load();
					if (wasPlaying) { play(); }
				}
			}
			emit('queue', { queue: queue, index: index });
			return { queue: queue, index: index };
		}

		return {
			subscribe: function (fn) {
				listeners.push(fn);
			},
			load: load,
			play: play,
			pause: pause,
			toggle: toggle,
			next: next,
			prev: prev,
			seekPercent: seekPercent,
			volume: volume,
			mute: mute,
			stop: stop,
			on: ensure,
			setShuffle: setShuffle,
			setRepeat: setRepeat,
			queueOp: queueApply,
			/* v4.1.0 — انتشارِ رویداد برای ماژول‌های بیرونی (پنلِ
			   تمام‌صفحه). چرا نه دسترسی مستقیم؟ چون `listeners` و
			   `emit` خصوصیِ این IIFEاند و ماژولِ FS بیرونِ آن است.
			   فقط نوع و داده — نه دسترسی به شنونده‌ها. */
			emit: emit,
			/* v4.1.0 — state گسترش یافت.
			 * چرا این فیلدها و نه صرفاً `track`؟
			 *   پنلِ تمام‌صفحه به هر کدام جدا نیاز دارد و اگر از
			 *   `track` و `audio` بیرون می‌کشید، هر مصرف‌کننده باید
			 *   می‌دانست که `track()` ممکن است null باشد، `audio`
			 *   ممکن است وجود نداشته باشد، و زمان دقیقاً از کدام
			 *   فیلد می‌آید. این‌جا یک‌بار حل می‌شود.
			 *   `audio` عمداً هم می‌ماند: برای کدهای قدیمی‌تر و
			 *   دسترسیِ پیشرفته. */
			state: function () {
				var tr = track() || null;
				return {
					queue: queue,
					index: index,
					owner: owner,
					track: tr,
					/* فیلدهای تخت — مصرف‌کننده لازم نیست null-check کند */
					current: index >= 0 && queue.length ? queue[index] : null,
					title: tr ? (tr.title || '') : '',
					artist: tr ? (tr.artist || '') : '',
					cover: tr ? (tr.cover || '') : '',
					url: tr ? (tr.url || '') : '',
					duration: audio && isFinite(audio.duration) ? audio.duration : 0,
					currentTime: audio && isFinite(audio.currentTime) ? audio.currentTime : 0,
					volume: audio ? audio.volume : 1,
					muted: audio ? !!audio.muted : false,
					playing: !!(audio && !audio.paused && started),
					shuffle: shuffle,
					repeat: repeat,
					shuffleOrder: shuffleOrder,
					audio: audio
				};
			}
		};
	})();

	/* ==================================================================
	 * ۱.۵) پیش‌نمایشِ زندهٔ ترانه در صفحهٔ آهنگ
	 * ------------------------------------------------------------------
	 * منبع همان #taranehyar_lyrics_text است و زمان‌بندی را همان TaraLrc
	 * می‌سازد. فقط سه خطِ اطرافِ مصرعِ جاری رندر می‌شود؛ متنِ اصلیِ
	 * سروررندرشده برای کپی، دسترس‌پذیری و SEO دست‌نخورده می‌ماند.
	 * ================================================================== */
	var LyricsLive = (function () {
		var view = null;

		function hide(target) {
			if (!target || !target.container) {
				return;
			}
			if (!target.container.hidden) {
				target.container.hidden = true;
				target.container.setAttribute('aria-hidden', 'true');
				target.container.removeAttribute('data-before-start');
			}
			target.lastIndex = null;
		}

		function setLine(node, line, current) {
			if (!node) {
				return;
			}
			node.hidden = !line;
			node.textContent = line ? (line.text || '\u00a0') : '';
			if (current) {
				node.setAttribute('aria-current', 'true');
			} else {
				node.removeAttribute('aria-current');
			}
		}

		function sync(type) {
			if (!view || !window.TaraLrc) {
				return;
			}

			var st = Engine.state();
			if (!st.current || st.owner !== view.player || !view.player.isConnected || !view.source.isConnected) {
				hide(view);
				return;
			}

			/* مدتِ آهنگِ قبلی را برای متنِ ساده به آهنگِ تازه نچسبان. */
			if (type === 'load' && !view.exact) {
				view.lrc = null;
				view.duration = 0;
				view.awaitingDuration = true;
				view.lastIndex = null;
				hide(view);
				return;
			}

			if (!view.lrc) {
				if (view.awaitingDuration && type !== 'time') {
					hide(view);
					return;
				}
				var duration = Number(st.duration) || 0;
				if (duration <= 0) {
					hide(view);
					return;
				}
				view.duration = duration;
				view.lrc = window.TaraLrc.fromPlain(view.raw, duration);
				view.approx = true;
				view.awaitingDuration = false;
			}

			if (!view.lrc || !view.lrc.lines || !view.lrc.lines.length) {
				hide(view);
				return;
			}

			var index = window.TaraLrc.indexAt(view.lrc.lines, st.currentTime || 0);
			if (view.lastIndex === index && !view.container.hidden) {
				return;
			}

			var currentIndex = index >= 0 ? index : 0;
			var previous = view.lrc.lines[currentIndex - 1] || null;
			var current = view.lrc.lines[currentIndex] || null;
			var next = view.lrc.lines[currentIndex + 1] || null;
			setLine(view.previous, previous, false);
			setLine(view.current, current, index >= 0);
			setLine(view.next, next, false);

			if (view.status) {
				view.status.textContent = index < 0 ? 'در انتظارِ شروع' : 'مصرعِ جاری';
			}
			if (view.note) {
				view.note.hidden = !view.approx;
			}
			if (index < 0) {
				view.container.setAttribute('data-before-start', 'true');
			} else {
				view.container.removeAttribute('data-before-start');
			}
			view.container.hidden = false;
			view.container.setAttribute('aria-hidden', 'false');
			view.lastIndex = index;
		}

		function init() {
			var box = document.querySelector('.music_lyrics_box');
			var player = document.querySelector('[data-tara-player="single"]');
			var source = box && box.querySelector('#taranehyar_lyrics_text');
			var container = box && box.querySelector('[data-tara-lyrics-live]');
			var body = container && container.querySelector('[data-tara-lyrics-live-body]');
			if (!player || !source || !container || !body || !window.TaraLrc) {
				hide(view);
				view = null;
				return;
			}

			var raw = lyricsHtmlToText(source).replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
			if (!raw) {
				hide(view);
				view = null;
				return;
			}

			if (view && view.player === player && view.source === source && view.container === container && view.raw === raw) {
				sync();
				return;
			}
			hide(view);

			var exact = window.TaraLrc.looksLikeLrc(raw);
			view = {
				player: player,
				source: source,
				container: container,
				previous: container.querySelector('[data-tara-lyrics-live-previous]'),
				current: container.querySelector('[data-tara-lyrics-live-current]'),
				next: container.querySelector('[data-tara-lyrics-live-next]'),
				status: container.querySelector('[data-tara-lyrics-live-status]'),
				note: container.querySelector('[data-tara-lyrics-live-note]'),
				raw: raw,
				exact: exact,
				approx: false,
				lrc: exact ? window.TaraLrc.parse(raw) : null,
				duration: 0,
				awaitingDuration: false,
				lastIndex: null
			};
			container.hidden = true;
			container.setAttribute('aria-hidden', 'true');
			sync();
		}

		Engine.subscribe(function (type) {
			if (type === 'load' || type === 'time' || type === 'playing' || type === 'paused' || type === 'stop') {
				sync(type);
			}
		});

		return { init: init };
	})();

	/* ==================================================================
	 * ۲) کارت پلیر
	 * ================================================================== */
	function PlayerCard(root) {
		/* v3.17.17 — نشانه «وصل شده» تا rebindAfterNav دوباره وصلش نکند. */
		if (root.__taraCard) {
			return;
		}
		root.__taraCard = true;

		var tracks = [];

		try {
			tracks = JSON.parse((root.querySelector('.ty-player__data') || {}).textContent || '[]');
		} catch (error) {
			tracks = [];
		}

		/* v3.7.4 — اگر JSON کارت خالی/خراب بود، به‌جای «مردن» کل کارت، صف
		   اولین فهرست صفحه ([data-tara-queue]) را برمی‌داریم تا دکمه «فهرست
		   پخش» و پخش همان بخش همیشه کار کند. */
		if (!tracks || !tracks.length) {
			var holder = document.querySelector('[data-tara-queue]');
			tracks = readJSON(holder, 'data-tara-queue') || [];
			if (!tracks.length) {
				return;
			}
			root.__taraTracks = tracks;
		}

		var refs = {
			art: root.querySelector('[data-tara-art]'),
			title: root.querySelector('[data-tara-title]'),
			artist: root.querySelector('[data-tara-artist]'),
			link: root.querySelector('[data-tara-title-link]'),
			time: root.querySelector('[data-tara-time]'),
			fill: root.querySelector('[data-tara-fill]'),
			buffer: root.querySelector('[data-tara-buffer]'),
			seek: root.querySelector('[data-tara-seek]'),
			volume: root.querySelector('[data-tara-volume]'),
			count: root.querySelector('[data-tara-count]'),
			eyebrow: root.querySelector('.ty-player__eyebrow'),
			mute: root.querySelector('[data-tara-mute]'),
			error: root.querySelector('[data-tara-error]')
		};

		/* v3.7.8 — رنگ کاور روی پلیر */
		watchCoverTint(root, refs.art);

		var isOwner = function () {
			return Engine.state().owner === root;
		};

		/* v3.7.8 — «کاور/لینک آهنگ دیگر روی کارت»:
		   پیش از این اگر قطعه تازه کاور نداشت، src قبلی روی <img> می‌ماند و
		   تصویر آهنگ پیشین نمایش داده می‌شد. حالا کاور اصلی همین کارت
		   نگه داشته می‌شود و در نبود کاور، همان بازگردانده می‌شود؛ لینک هم
		   همیشه از قطعه جاری گرفته می‌شود. جست‌وجو هم فقط داخل خود کارت
		   انجام می‌شود تا کارت‌های دیگر دست‌نخورده بمانند. */
		var baseCover = refs.art ? (refs.art.getAttribute('src') || '') : '';

		function paintTrack(item) {
			if (!item) {
				return;
			}
			if (refs.title) {
				refs.title.textContent = item.title || '';
			}
			if (refs.artist) {
				refs.artist.textContent = item.artist || '';
			}
			if (refs.art) {
				var cover = item.cover || baseCover;
				if (cover) {
					refs.art.setAttribute('src', cover);
					tintFromCover(root, refs.art);
				}
			}
			var links = root.querySelectorAll('[data-tara-title-link]');
			for (var i = 0; i < links.length; i++) {
				if (item.link) {
					links[i].setAttribute('href', item.link);
				}
			}
		}

		function paintProgress(position, duration) {
			var percent = duration > 0 ? (position / duration) * 100 : 0;
			if (refs.fill) {
				refs.fill.style.width = percent + '%';
			}
			if (refs.time) {
				refs.time.textContent = fmt(position) + ' / ' + fmt(duration);
			}
			if (refs.seek && duration > 0 && document.activeElement !== refs.seek) {
				refs.seek.value = String(percent);
			}
		}

		Engine.subscribe(function (type, data) {
			if (!isOwner()) {
				root.classList.remove('is-playing', 'is-loading');
				return;
			}

			if (type === 'load') {
				root.__taraIndex = typeof data.index === 'number' ? data.index : 0;
				paintTrack(data.track);
				if (refs.count) {
					var total = (Engine.state().queue || []).length;
					if (total > 0) {
						refs.count.textContent = toFa(total) + ' قطعه';
					}
				}
				root.classList.remove('is-error');
				if (refs.error) {
					refs.error.hidden = true;
				}
			}

			if (type === 'loading') {
				root.classList.add('is-loading');
			}

			if (type === 'ready' || type === 'playing') {
				root.classList.remove('is-loading');
			}

			root.classList.toggle('is-playing', type === 'playing' ? true : (type === 'paused' ? false : root.classList.contains('is-playing')));

			if (type === 'time') {
				paintProgress(data.position, data.duration);
			}

			if (type === 'buffer' && refs.buffer) {
				refs.buffer.style.width = (data.percent || 0) + '%';
			}

			if (type === 'volume') {
				root.classList.toggle('is-muted', !!data.muted);
				if (refs.mute) {
					refs.mute.setAttribute('aria-pressed', data.muted ? 'true' : 'false');
				}
				if (refs.volume) {
					refs.volume.value = String(data.muted ? 0 : data.volume);
				}
			}

			if (type === 'error') {
				root.classList.remove('is-loading', 'is-playing');
				root.classList.add('is-error');
				if (refs.error) {
					refs.error.hidden = false;
				}
			}
		});

		/* مقدار اولیه */
		paintTrack(tracks[0]);

		/* دکمه‌های همین کارت — با delegation، پس اگر مارکاپ دوباره ساخته شود هم کار می‌کند */
		root.addEventListener('click', function (event) {
			var button = event.target.closest ? event.target.closest('[data-tara-toggle], [data-tara-prev], [data-tara-next], [data-tara-mute]') : null;
			if (!button) {
				return;
			}

			event.preventDefault();

			/* v3.7.8 — از همان قطعه‌ای ادامه بده که روی کارت دیده می‌شود،
			   نه از قطعه اول صف (باگ «کاور آهنگ دیگری بالا می‌آمد»). */
			var at = typeof root.__taraIndex === 'number' ? root.__taraIndex : 0;

			if (button.hasAttribute('data-tara-toggle')) {
				if (isOwner() && Engine.state().track) {
					Engine.toggle();
				} else {
					Engine.load(root.__taraTracks || tracks, at, root, true);
				}
				return;
			}

			if (!isOwner()) {
				Engine.load(root.__taraTracks || tracks, at, root, false);
			}

			if (button.hasAttribute('data-tara-prev')) {
				Engine.prev();
			} else if (button.hasAttribute('data-tara-next')) {
				Engine.next();
			} else if (button.hasAttribute('data-tara-mute')) {
				Engine.mute();
			}
		});

		if (refs.seek) {
			refs.seek.addEventListener('input', function () {
				if (isOwner()) {
					Engine.seekPercent(Number(refs.seek.value));
				}
			});
		}

		if (refs.volume) {
			refs.volume.addEventListener('input', function () {
				Engine.volume(Number(refs.volume.value));
			});
		}

		root.__taraTracks = tracks;
		root.__taraTitle = (root.querySelector('.ty-player__eyebrow') || {}).textContent || 'فهرست پخش';
	}

	/* ==================================================================
	 * ۳) نوار چسبان
	 * ================================================================== */
	function Dock(dock) {
		if (!dock) {
			return;
		}

		var refs = {
			title: dock.querySelector('[data-tara-dock-title]'),
			artist: dock.querySelector('[data-tara-dock-artist]'),
			art: dock.querySelector('[data-tara-dock-art]'),
			link: dock.querySelector('[data-tara-dock-link]'),
			fill: dock.querySelector('[data-tara-dock-fill]'),
			vol: dock.querySelector('[data-tara-dock-vol]'),
			mute: dock.querySelector('[data-tara-dock-mute]')
		};

		/* v3.7.7 — کنترل صدا روی همان نوار چسبان پایین صفحه */
		var lastVol = 1;

		function paintVolume(volume, muted) {
			var v = muted ? 0 : volume;
			if (typeof v !== 'number' || isNaN(v)) {
				v = 1;
			}
			if (refs.vol) {
				refs.vol.value = Math.round(v * 100);
				refs.vol.style.setProperty('--vol', Math.round(v * 100) + '%');
			}
			if (refs.mute) {
				refs.mute.classList.toggle('is-muted', v === 0);
				refs.mute.setAttribute('aria-pressed', v === 0 ? 'true' : 'false');
			}
		}

		if (refs.vol) {
			refs.vol.addEventListener('input', function () {
				var value = Number(refs.vol.value) / 100;
				if (value > 0) {
					lastVol = value;
				}
				Engine.volume(value);
			});
			refs.vol.style.setProperty('--vol', '100%');
		}

		if (refs.mute) {
			refs.mute.addEventListener('click', function (event) {
				event.stopPropagation();
				var state = Engine.state();
				if (state.audio && (state.audio.muted || state.audio.volume === 0)) {
					Engine.volume(lastVol || 0.8);
				} else {
					var current = state.audio ? state.audio.volume : lastVol;
					if (current > 0) {
						lastVol = current;
					}
					Engine.volume(0);
				}
			});
		}

		function show() {
			if (dock.hidden) {
				dock.hidden = false;
				window.requestAnimationFrame(function () {
					if (dock.hidden || !Engine.state().track) { return; }
					dock.classList.add('is-visible');
					document.body.classList.add('has-tara-dock');
				});
			}
		}

		function hide() {
			dock.classList.remove('is-visible');
			document.body.classList.remove('has-tara-dock');
			window.setTimeout(function () {
				if (!dock.classList.contains('is-visible')) {
					dock.hidden = true;
				}
			}, 260);
		}

		Engine.subscribe(function (type, data) {
			if (type === 'load' && data.track) {
				/* v3.7.5 — با یک قطعه، «فهرست پخش» بی‌معناست */
				var listBtn = dock.querySelector('[data-tara-dock-list]');
				if (listBtn) {
					listBtn.hidden = !(data.queue && data.queue.length > 1);
				}
				if (refs.title) {
					refs.title.textContent = data.track.title || '';
				}
				if (refs.artist) {
					refs.artist.textContent = data.track.artist || '';
				}
				if (refs.art && data.track.cover) {
					refs.art.setAttribute('src', data.track.cover);
				}
				if (refs.link) {
					refs.link.setAttribute('href', data.track.link || '#');
				}
				if (refs.fill) {
					refs.fill.style.width = '0%';
				}
				if (data.initialDock) { show(); }
			}

			if (type === 'playing') {
				dock.classList.add('is-playing');
				dock.classList.remove('is-loading', 'is-buffering');
				dock.removeAttribute('aria-busy');
				show();
			}

			if (type === 'paused') {
				dock.classList.remove('is-playing', 'is-loading', 'is-buffering');
				dock.removeAttribute('aria-busy');
			}

			/* ── v4.1.0: Loading / Buffering ──
			 * دو حالتِ متفاوت، دو پیامِ متفاوت:
			 *   loading  = فایل تازه انتخاب شد، هنوز داده نیامده.
			 *   buffering= پخش شروع شده ولی شبکه عقب افتاده.
			 * کاربر باید بداند «گیر نکرده، منتظر است». بدونِ این،
			 * روی اینترنتِ کند دکمه را چندبار می‌زند.
			 * aria-busy اعلامِ وضعیت به صفحه‌خوان است. */
			if (type === 'loading') {
				dock.classList.add('is-loading');
				dock.classList.remove('is-buffering');
				dock.setAttribute('aria-busy', 'true');
				show();
			}

			if (type === 'buffering') {
				dock.classList.add('is-buffering');
				dock.setAttribute('aria-busy', 'true');
			}

			if (type === 'ready') {
				dock.classList.remove('is-loading', 'is-buffering');
				dock.removeAttribute('aria-busy');
			}

			if (type === 'time' && refs.fill && data.duration > 0) {
				refs.fill.style.width = (data.position / data.duration) * 100 + '%';
			}

			if (type === 'volume') {
				paintVolume(data.volume, data.muted);
			}

			if (type === 'stop') {
				dock.classList.remove('is-playing');
				hide();
			}
		});

		dock.addEventListener('click', function (event) {
			if (event.target.closest && event.target.closest('[data-tara-dock-mute]')) {
				return; /* هندلر اختصاصی بالا */
			}
			var target = event.target.closest ? event.target.closest('[data-tara-dock-toggle], [data-tara-dock-prev], [data-tara-dock-next], [data-tara-dock-close], [data-tara-dock-list], [data-tara-dock-shuffle], [data-tara-dock-repeat]') : null;
			if (!target) {
				return;
			}

			if (target.hasAttribute('data-tara-dock-toggle')) {
				Engine.toggle();
			} else if (target.hasAttribute('data-tara-dock-prev')) {
				/* v4.1.0 — manual=true تا repeat-one دکمه را قفل نکند. */
				Engine.prev(true);
			} else if (target.hasAttribute('data-tara-dock-next')) {
				Engine.next(true);
			} else if (target.hasAttribute('data-tara-dock-list')) {
				Modal.open();
			} else if (target.hasAttribute('data-tara-dock-shuffle')) {
				Engine.setShuffle(!Engine.state().shuffle);
			} else if (target.hasAttribute('data-tara-dock-repeat')) {
				/* چرخهٔ سه‌حالته: off → all → one → off */
				var cur = Engine.state().repeat;
				Engine.setRepeat(cur === 'off' ? 'all' : (cur === 'all' ? 'one' : 'off'));
			} else if (target.hasAttribute('data-tara-dock-close')) {
				Engine.stop();
			}
		});

		/* v4.1.0 — نقاشیِ وضعیتِ Shuffle/Repeat.
		   از رویدادِ 'mode' استفاده می‌کنیم، نه از کلیک: اگر جایی
		   دیگر (پلیرِ کارت یا Media Session) حالت را عوض کند، دکمه‌ها
		   باید همان لحظه درست شوند. */
		function paintModes() {
			var st = Engine.state();
			var sh = dock.querySelector('[data-tara-dock-shuffle]');
			var rp = dock.querySelector('[data-tara-dock-repeat]');
			if (sh) {
				sh.classList.toggle('is-on', !!st.shuffle);
				sh.setAttribute('aria-pressed', st.shuffle ? 'true' : 'false');
			}
			if (rp) {
				rp.classList.toggle('is-on', st.repeat !== 'off');
				rp.classList.toggle('is-one', st.repeat === 'one');
				rp.setAttribute('aria-pressed', st.repeat !== 'off' ? 'true' : 'false');
				rp.setAttribute('aria-label',
					st.repeat === 'one' ? 'تکرار: همین قطعه'
						: (st.repeat === 'all' ? 'تکرار: همه' : 'تکرار: خاموش'));
				rp.setAttribute('title', rp.getAttribute('aria-label'));
			}
		}
		Engine.subscribe(function (type) {
			if (type === 'mode' || type === 'load' || type === 'stop') {
				paintModes();
			}
		});
		paintModes();
	}

	/* ==================================================================
	 * ۴) کادر فهرست پخش
	 * ================================================================== */
	var Modal = (function () {
		var node = null;
		var listNode = null;
		var searchNode = null;
		var emptyNode = null;
		var titleNode = null;
		var countNode = null;
		var metaNode = null;
		var lastFocus = null;
		var queue = [];
		var owner = null;

		function ensureNode() {
			if (node) {
				return node;
			}
			node = document.querySelector('[data-tara-modal]');
			return node;
		}

		function rowsFor(term) {
			var state = Engine.state();
			var currentQueue = owner && owner.__taraTracks ? owner.__taraTracks : state.queue;
			var currentIndex = (owner === state.owner) ? state.index : -1;
			var out = [];
			var needle = String(term || '').trim().toLowerCase();

			for (var i = 0; i < currentQueue.length; i++) {
				var item = currentQueue[i] || {};
				var haystack = (item.title || '') + ' ' + (item.artist || '');
				if (needle && haystack.toLowerCase().indexOf(needle) === -1) {
					continue;
				}
				out.push({ index: i, item: item, current: i === currentIndex });
			}

			return { rows: out, total: currentQueue.length, currentIndex: currentIndex };
		}

		function render(term) {
			if (!listNode) {
				return;
			}

			var data = rowsFor(term);
			listNode.innerHTML = '';

			for (var i = 0; i < data.rows.length; i++) {
				var row = data.rows[i];
				var li = document.createElement('li');
				li.className = 'ty-modal__row' + (row.current ? ' is-current' : '');

				var btn = document.createElement('button');
				btn.type = 'button';
				btn.className = 'ty-modal__row-btn';
				btn.setAttribute('data-tara-modal-play', String(row.index));
				if (row.current) {
					btn.setAttribute('aria-current', 'true');
				}

				var num = document.createElement('span');
				num.className = 'ty-modal__row-num';
				num.innerHTML = row.current
					? '<span class="ty-icon-eq" aria-hidden="true"><i></i><i></i><i></i></span>'
					: toFa(row.index + 1);
				btn.appendChild(num);

				if (row.item.cover) {
					var cover = document.createElement('img');
					cover.className = 'ty-modal__row-cover';
					cover.src = row.item.cover;
					cover.alt = '';
					cover.loading = 'lazy';
					cover.width = 40;
					cover.height = 40;
					btn.appendChild(cover);
				} else {
					var blank = document.createElement('span');
					blank.className = 'ty-modal__row-cover ty-modal__row-cover--empty';
					blank.setAttribute('aria-hidden', 'true');
					blank.textContent = '♪';
					btn.appendChild(blank);
				}

				var body = document.createElement('span');
				body.className = 'ty-modal__row-body';
				var title = document.createElement('span');
				title.className = 'ty-modal__row-title';
				title.textContent = row.item.title || '';
				var artist = document.createElement('span');
				artist.className = 'ty-modal__row-artist';
				artist.textContent = row.item.artist || '';
				body.appendChild(title);
				body.appendChild(artist);
				btn.appendChild(body);

				var dur = document.createElement('span');
				dur.className = 'ty-modal__row-state';
				dur.textContent = row.current ? 'در حال پخش' : 'پخش';
				btn.appendChild(dur);

				li.appendChild(btn);

				/* ── v4.1.0: عملیاتِ صف ──────────────────────────
				 * سه کار: «بعدی بپخش»، «حذف»، و جابه‌جایی با drag.
				 * دکمه‌ها بیرونِ <button> ردیف می‌نشینند — دکمهٔ
				 * تودرتو در HTML نامعتبر است و صفحه‌خوان گیج می‌شود. */
				var tools = document.createElement('span');
				tools.className = 'ty-modal__row-tools';

				if (!row.current) {
					var playNext = document.createElement('button');
					playNext.type = 'button';
					playNext.className = 'ty-modal__tool';
					playNext.setAttribute('data-tara-modal-next', String(row.index));
					playNext.setAttribute('aria-label', 'پخش بعدی');
					playNext.title = 'بعدی بپخش';
					playNext.textContent = '↑';
					tools.appendChild(playNext);
				}

				/* حذف — آهنگِ جاری حذف نمی‌شود.
				   دلیل: اگر جاری حذف شود، باید آهنگِ دیگری پخش شود و
				   کاربر ناگهان چیزِ دیگری می‌شنود. اول باید «بعدی»
				   برود، بعد حذف کند. */
				if (!row.current && data.total > 1) {
					var del = document.createElement('button');
					del.type = 'button';
					del.className = 'ty-modal__tool ty-modal__tool--del';
					del.setAttribute('data-tara-modal-remove', String(row.index));
					del.setAttribute('aria-label', 'حذف از فهرست');
					del.title = 'حذف';
					del.textContent = '×';
					tools.appendChild(del);
				}

				li.appendChild(tools);

				/* drag&drop — فقط با ماوس/لمسِ طولانی. در RTL باید
				   جهت را حساب کنیم؛ مرورگر خودش نمی‌داند. */
				li.setAttribute('draggable', 'true');
				li.setAttribute('data-tara-queue-index', String(row.index));

				listNode.appendChild(li);
			}

			if (emptyNode) {
				emptyNode.hidden = data.rows.length > 0;
			}

			if (countNode) {
				countNode.textContent = toFa(data.total) + ' قطعه';
			}

			if (metaNode) {
				metaNode.textContent = toFa(data.rows.length) + ' از ' + toFa(data.total) + ' قطعه';
			}

			var current = listNode.querySelector('.ty-modal__row.is-current');
			if (current) {
				window.setTimeout(function () {
					if (current.scrollIntoView) {
						current.scrollIntoView({ block: 'nearest' });
					}
				}, 40);
			}
		}

		/**
		 * همگام‌سازیِ صفِ کارت با صفِ Engine.
		 *
		 * چرا لازم است:
		 *   `open()` صف را از `owner.__taraTracks` می‌خواند. اگر Engine
		 *   صف را ویرایش کند و این آرایه به‌روز نشود، بستن و باز‌کردنِ
		 *   مودال نسخهٔ قدیمی را نشان می‌دهد — کاربر فکر می‌کند حذفش
		 *   کار نکرده.
		 */
		function syncOwnerQueue() {
			var card = owner || Engine.state().owner;
			if (card && Object.prototype.hasOwnProperty.call(card, '__taraTracks')) {
				card.__taraTracks = Engine.state().queue.slice();
			}
			queue = Engine.state().queue.slice();
		}

		function open(card) {
			if (!ensureNode()) {
				return;
			}

			owner = card || Engine.state().owner || null;
			queue = owner && owner.__taraTracks ? owner.__taraTracks : Engine.state().queue;

			/* پشتیبان: صف اولین فهرست صفحه (اگر کارت اصلی خالی بود) */
			if (!queue || !queue.length) {
				var holder = document.querySelector('[data-tara-queue]');
				queue = readJSON(holder, 'data-tara-queue') || [];
				if (holder && queue.length) {
					holder.__taraTitle = holder.getAttribute('data-tara-title') || 'فهرست پخش';
					owner = owner || holder;
				}
			}

			if (!queue || !queue.length) {
				/* هیچ صفی نیست ⇒ پیام روشن، نه سکوت */
				if (window.console && console.warn) {
					console.warn('[tara] فهرست پخش خالی است: نه JSON کارت و نه data-tara-queue.');
				}
				return;
			}

			lastFocus = document.activeElement;
			node.hidden = false;
			document.body.classList.add('has-tara-modal');
			window.requestAnimationFrame(function () {
				node.classList.add('is-open');
			});

			if (titleNode) {
				titleNode.textContent = (owner && owner.__taraTitle) ? owner.__taraTitle : 'فهرست پخش';
			}

			if (searchNode) {
				searchNode.value = '';
			}

			render('');

			var listButtons = document.querySelectorAll('[data-tara-list]');
			for (var i = 0; i < listButtons.length; i++) {
				listButtons[i].setAttribute('aria-expanded', 'true');
			}

			window.setTimeout(function () {
				if (searchNode) {
					searchNode.focus({ preventScroll: true });
				}
			}, 120);
		}

		function close() {
			if (!node || node.hidden) {
				return;
			}

			node.classList.remove('is-open');
			document.body.classList.remove('has-tara-modal');

			window.setTimeout(function () {
				if (!node.classList.contains('is-open')) {
					node.hidden = true;
				}
			}, 220);

			var listButtons = document.querySelectorAll('[data-tara-list]');
			for (var i = 0; i < listButtons.length; i++) {
				listButtons[i].setAttribute('aria-expanded', 'false');
			}

			if (lastFocus && lastFocus.focus) {
				lastFocus.focus({ preventScroll: true });
			}
		}

		function init() {
			if (!ensureNode()) {
				return;
			}

			listNode = node.querySelector('[data-tara-modal-list]');
			searchNode = node.querySelector('[data-tara-modal-search]');
			emptyNode = node.querySelector('[data-tara-modal-empty]');
			titleNode = node.querySelector('[data-tara-modal-title]');
			countNode = node.querySelector('[data-tara-modal-count]');
			metaNode = node.querySelector('[data-tara-modal-meta]');

			node.addEventListener('click', function (event) {
				var closer = event.target.closest ? event.target.closest('[data-tara-modal-close]') : null;
				if (closer) {
					close();
					return;
				}

				/* ── v4.1.0: «بعدی بپخش» ──
				 * آهنگ را بعد از جاری می‌گذارد (نه در انتها). */
				var nextBtn = event.target.closest ? event.target.closest('[data-tara-modal-next]') : null;
				if (nextBtn) {
					var ni = Number(nextBtn.getAttribute('data-tara-modal-next'));
					var st0 = Engine.state();
					var item0 = st0.queue[ni];
					if (item0) {
						/* اول از صف بردار، بعد بعد از جاری بگذار —
						   وگرنه queueOp به‌خاطرِ تکرار ردش می‌کند. */
						Engine.queueOp({ op: 'remove', index: ni });
						Engine.queueOp({ op: 'add', item: item0, next: true });
						syncOwnerQueue();
						render(searchNode ? searchNode.value : '');
					}
					return;
				}

				/* ── v4.1.0: حذف از صف ── */
				var delBtn = event.target.closest ? event.target.closest('[data-tara-modal-remove]') : null;
				if (delBtn) {
					var di = Number(delBtn.getAttribute('data-tara-modal-remove'));
					Engine.queueOp({ op: 'remove', index: di });
					syncOwnerQueue();
					render(searchNode ? searchNode.value : '');
					return;
				}

				var playBtn = event.target.closest ? event.target.closest('[data-tara-modal-play]') : null;
				if (playBtn) {
					var index = Number(playBtn.getAttribute('data-tara-modal-play'));
					var card = owner || Engine.state().owner;
					var list = card && card.__taraTracks ? card.__taraTracks : queue;
					Engine.load(list, index, card, true);
					window.setTimeout(function () {
						render(searchNode ? searchNode.value : '');
					}, 80);
				}
			});

			/* ── v4.1.0: drag&drop ──
			 * چرا `dragend` هم گوش می‌دهیم:
			 *   اگر رها کردن بیرونِ فهرست باشد، `drop` نمی‌رسد و
			 *   ردیف در حالتِ نیمه‌کشیده می‌ماند. `dragend` همیشه
			 *   می‌رسد و پاک‌سازی را تضمین می‌کند. */
			var dragFrom = -1;

			node.addEventListener('dragstart', function (event) {
				var row = event.target.closest ? event.target.closest('[data-tara-queue-index]') : null;
				if (!row) { return; }
				dragFrom = Number(row.getAttribute('data-tara-queue-index'));
				row.classList.add('is-dragging');
				if (event.dataTransfer) {
					try {
						event.dataTransfer.effectAllowed = 'move';
						event.dataTransfer.setData('text/plain', String(dragFrom));
					} catch (error) { /* مرورگرهای قدیمی */ }
				}
			});

			node.addEventListener('dragover', function (event) {
				var row = event.target.closest ? event.target.closest('[data-tara-queue-index]') : null;
				if (!row || dragFrom < 0) { return; }
				event.preventDefault();
				if (event.dataTransfer) {
					event.dataTransfer.dropEffect = 'move';
				}
				var prev = node.querySelector('.is-drop-target');
				if (prev && prev !== row) { prev.classList.remove('is-drop-target'); }
				row.classList.add('is-drop-target');
			});

			node.addEventListener('drop', function (event) {
				var row = event.target.closest ? event.target.closest('[data-tara-queue-index]') : null;
				if (!row || dragFrom < 0) { return; }
				event.preventDefault();
				var to = Number(row.getAttribute('data-tara-queue-index'));
				row.classList.remove('is-drop-target');
				if (to !== dragFrom) {
					Engine.queueOp({ op: 'move', from: dragFrom, to: to });
					syncOwnerQueue();
					render(searchNode ? searchNode.value : '');
				}
				dragFrom = -1;
			});

			node.addEventListener('dragend', function () {
				dragFrom = -1;
				var d = node.querySelector('.is-dragging');
				if (d) { d.classList.remove('is-dragging'); }
				var t = node.querySelector('.is-drop-target');
				if (t) { t.classList.remove('is-drop-target'); }
			});

			if (searchNode) {
				searchNode.addEventListener('input', function () {
					render(searchNode.value);
				});
			}

			document.addEventListener('keydown', function (event) {
				if (event.key === 'Escape' && node && !node.hidden) {
					close();
				}
			});

			/* با تغییر قطعه از هر جای دیگری، ردیف فعال کادر هم به‌روز شود */
			Engine.subscribe(function (type) {
				if (!node || node.hidden) {
					return;
				}
				if (type === 'load' || type === 'playing') {
					render(searchNode ? searchNode.value : '');
				}
			});
		}

		return { init: init, open: open, close: close, render: render };
	})();

	/* ==================================================================
	 * ۴.۴) رنگ کاور ⇒ گرادیانت سبک پلیر (v3.7.8)
	 * ------------------------------------------------------------------
	 * رنگ غالب تصویر با یک کنواس ۲۴×۲۴ خوانده می‌شود (میانگین پیکسل‌های
	 * رنگی، با حذف سفید/سیاه/خاکستری) و به‌صورت دو لایه شفاف روی پس‌زمینه
	 * کارت می‌نشیند: لایه اول پررنگ‌تر گوشه بالا، لایه دوم محو گوشه پایین.
	 * هیچ درخواست اضافه‌ای نیست (همان تصویر کاور). اگر مرورگر اجازه خواندن
	 * پیکسل نداد (تصویر از دامنه دیگر)، بی‌صدا رد می‌شود و طرح پیش‌فرض
	 * می‌ماند. شدت‌ها کم‌اند تا متن همیشه خوانا بماند.
	 * ================================================================== */
	function tintFromCover(root, img) {
		if (!root || !img || !img.naturalWidth) {
			return;
		}
		try {
			var size = 24;
			var canvas = document.createElement('canvas');
			canvas.width = size;
			canvas.height = size;
			var ctx = canvas.getContext && canvas.getContext('2d');
			if (!ctx) {
				return;
			}
			ctx.drawImage(img, 0, 0, size, size);
			var data = ctx.getImageData(0, 0, size, size).data;
			var r = 0, g = 0, b = 0, n = 0;
			for (var i = 0; i < data.length; i += 4) {
				var pr = data[i], pg = data[i + 1], pb = data[i + 2], pa = data[i + 3];
				if (pa < 200) { continue; }
				var max = Math.max(pr, pg, pb);
				var min = Math.min(pr, pg, pb);
				var sat = max === 0 ? 0 : (max - min) / max;
				var lum = (pr * 0.299 + pg * 0.587 + pb * 0.114) / 255;
				if (sat < 0.18 || lum > 0.94 || lum < 0.06) { continue; }
				r += pr; g += pg; b += pb; n++;
			}
			if (!n) {
				return;
			}
			r = Math.round(r / n);
			g = Math.round(g / n);
			b = Math.round(b / n);
			root.style.setProperty('--ty-cover-1', 'rgba(' + r + ',' + g + ',' + b + ',0.16)');
			root.style.setProperty('--ty-cover-2', 'rgba(' + r + ',' + g + ',' + b + ',0.07)');
			root.classList.add('has-cover-tint');
		} catch (e) {
			/* تصویر cross-origin یا کنواس غیرفعال ⇒ همان طرح پیش‌فرض */
		}
	}

	function watchCoverTint(root, img) {
		if (!root || !img) {
			return;
		}
		if (img.complete && img.naturalWidth) {
			tintFromCover(root, img);
			return;
		}
		img.addEventListener('load', function () { tintFromCover(root, img); });
	}

	/* ==================================================================
	 * ۴.۵) پاپ‌آپ تصویر کاور (v3.7.8)
	 * ------------------------------------------------------------------
	 * هر عنصری با `data-tara-zoom` (امروز: دکمه دوربین روی پلیر) نسخه
	 * اصلی تصویر را در یک لایه ساده نشان می‌دهد. هیچ کتابخانه‌ای اضافه
	 * نمی‌شود؛ تصویر تازه فقط هنگام باز شدن بار می‌گیرد (lazy).
	 * ================================================================== */
	var lbNode = null;
	var lbFocus = null;

	function lbKey(event) {
		if (event.key === 'Escape' || event.keyCode === 27) {
			event.stopPropagation();
			closeLightbox();
		}
	}

	function closeLightbox() {
		if (!lbNode) {
			return;
		}
		document.body.classList.remove('tara-lb-open');
		document.removeEventListener('keydown', lbKey, true);
		if (lbNode.parentNode) {
			lbNode.parentNode.removeChild(lbNode);
		}
		lbNode = null;
		if (lbFocus && typeof lbFocus.focus === 'function') {
			lbFocus.focus();
		}
	}

	function openLightbox(src) {
		if (!src) {
			return;
		}
		closeLightbox();
		lbFocus = document.activeElement;

		var box = document.createElement('div');
		box.className = 'ty-lightbox';
		box.setAttribute('role', 'dialog');
		box.setAttribute('aria-modal', 'true');
		box.setAttribute('aria-label', 'تصویر کاور');
		box.innerHTML = '<button type="button" class="ty-lightbox__close" aria-label="بستن">×</button>'
			+ '<img class="ty-lightbox__img" alt="" loading="lazy" decoding="async">'
			+ '<a class="ty-lightbox__open" target="_blank" rel="noopener">باز کردن اصل تصویر</a>';

		var img = box.querySelector('.ty-lightbox__img');
		img.src = src;
		box.querySelector('.ty-lightbox__open').setAttribute('href', src);

		box.addEventListener('click', function (event) {
			var t = event.target;
			if (t === box || (t.closest && t.closest('.ty-lightbox__close'))) {
				closeLightbox();
			}
		});

		document.body.appendChild(box);
		document.body.classList.add('tara-lb-open');
		document.addEventListener('keydown', lbKey, true);
		box.querySelector('.ty-lightbox__close').focus();
		lbNode = box;
	}

	function bindZoom() {
		document.addEventListener('click', function (event) {
			var btn = event.target && event.target.closest ? event.target.closest('[data-tara-zoom]') : null;
			if (!btn) {
				return;
			}
			event.preventDefault();
			openLightbox(btn.getAttribute('data-tara-zoom'));
		});
	}

	/* ==================================================================
	 * ۵) کلیک‌های عمومی: صف‌های صفحه، دکمه فهرست، ردیف‌های آهنگ
	 * ================================================================== */
	function bindGlobalClicks() {
		document.addEventListener('click', function (event) {
			if (!event.target.closest) {
				return;
			}

			/* دکمه «فهرست پخش» روی کارت یا نوار چسبان */
			var listBtn = event.target.closest('[data-tara-list]');
			if (listBtn) {
				event.preventDefault();
				var card = listBtn.closest('[data-tara-player]');
				Modal.open(card);
				return;
			}

			/* ردیف‌های آهنگ: صف از نزدیک‌ترین [data-tara-queue]، وگرنه اولین کارت */
			var playBtn = event.target.closest('[data-tara-play], [data-tara-track]');
			if (!playBtn || playBtn.closest('[data-tara-player]')) {
				return;
			}

			var index = playBtn.hasAttribute('data-tara-play') ? Number(playBtn.getAttribute('data-tara-play')) : -1;

			var holder = playBtn.closest('[data-tara-queue]');
			var queue = readJSON(holder, 'data-tara-queue');
			var owner = holder ? null : document.querySelector('[data-tara-player]');

			if (!queue || !queue.length) {
				queue = owner && owner.__taraTracks ? owner.__taraTracks : null;
			}

			if (index < 0 && playBtn.hasAttribute('data-tara-track')) {
				var want = String(playBtn.getAttribute('data-tara-track'));
				index = -1;
				for (var q = 0; queue && q < queue.length; q++) {
					if (String((queue[q] || {}).id) === want) {
						index = q;
						break;
					}
				}
			}

			/* v3.7.8 — اگر صف پیدا نشد یا شناسه دکمه در آن نبود، خود دکمه
			   داده کافی برای پخش دارد (`data-tara-src`) ⇒ یک صف تک‌قطعه‌ای
			   ساخته می‌شود تا دکمه هرگز «بی‌اثر» نماند. این همان باگی است که
			   در صفحه هنرمند، دکمه پخش را در پلیر رادیو به صدا درنمی‌آورد. */
			if ((isNaN(index) || index < 0) && playBtn.hasAttribute('data-tara-src')) {
				event.preventDefault();
				var single = [{
					id: playBtn.getAttribute('data-tara-track') || '',
					title: playBtn.getAttribute('data-tara-title') || '',
					artist: playBtn.getAttribute('data-tara-artist') || '',
					src: playBtn.getAttribute('data-tara-src'),
					cover: playBtn.getAttribute('data-tara-cover') || '',
					link: playBtn.getAttribute('data-tara-link') || ''
				}];
				var singleCard = document.querySelector('[data-tara-player]');
				if (singleCard) {
					singleCard.__taraTracks = single;
				}
				Engine.load(single, 0, singleCard, true);
				return;
			}

			if (isNaN(index) || index < 0) {
				return;
			}

			if (!queue || !queue.length) {
				return;
			}

			event.preventDefault();

			var title = holder ? (holder.getAttribute('data-tara-title') || 'فهرست پخش') : '';

			if (holder) {
				holder.__taraTitle = title;
			}

			/* کارت روی صفحه «مالک» می‌شود تا کارت و نوار چسبان هم‌زمان همان
			   قطعه را نشان دهند؛ صف فهرست هم داخل کارت می‌نشیند. */
			var cardNode = document.querySelector('[data-tara-player]');
			if (cardNode && cardNode.__taraTracks) {
				cardNode.__taraTracks = queue;
				cardNode.__taraTitle = title || cardNode.__taraTitle;
				Engine.load(queue, index, cardNode, true);
				return;
			}

			Engine.load(queue, index, holder || owner, true);
		});
	}

	/* ==================================================================
	 * ۶) پلیر ویدیو
	 * ================================================================== */
	/* v3.8.3 — برچسب دکمه تمام‌صفحه با وضعیت واقعی هم‌گام می‌شود.
	   آیکون توسط CSS عوض می‌شود (چهار گوشه بیرون/داخل)، ولی صفحه‌خوان
	   و tooltip باید بدانند الان «ورود» است یا «خروج». */
	function syncFsLabels() {
		var nodes = document.querySelectorAll('[data-tara-video]');
		for (var i = 0; i < nodes.length; i++) {
			var on = nodes[i].classList.contains('is-fullscreen') || nodes[i].classList.contains('is-pseudofs');
			var btn = nodes[i].querySelector('[data-tara-video-fs]');
			if (!btn) { continue; }
			var label = on ? 'خروج از تمام‌صفحه' : 'تمام‌صفحه';
			btn.setAttribute('aria-pressed', on ? 'true' : 'false');
			btn.setAttribute('aria-label', label);
			btn.setAttribute('title', label);
		}
	}

	function Video(root) {
		var video = root.querySelector('[data-tara-video-el]');
		if (!video) {
			return;
		}

		/* v3.17.17 — نشانه «وصل شده» برای rebindAfterNav. */
		if (root.__taraVideo) {
			return;
		}
		root.__taraVideo = true;

		var refs = {
			cover: root.querySelector('[data-tara-video-toggle]'),
			played: root.querySelector('[data-tara-video-played]'),
			loaded: root.querySelector('[data-tara-video-loaded]'),
			seek: root.querySelector('[data-tara-video-seek]'),
			time: root.querySelector('[data-tara-video-time]'),
			qualityLabel: root.querySelector('[data-tara-video-quality]'),
			pop: root.querySelector('[data-tara-video-pop]'),
			settings: root.querySelector('[data-tara-video-settings]'),
			/* v3.18.0 — ناحیه وضعیت و دکمه تلاش دوباره */
			status: root.querySelector('[data-tara-video-status]'),
			statusText: root.querySelector('[data-tara-video-status-text]'),
			spinner: root.querySelector('[data-tara-video-spinner]'),
			retry: root.querySelector('[data-tara-video-retry]'),
			pip: root.querySelector('[data-tara-video-pip]')
		};

		/* ==================================================================
		 * v3.18.0 — ماشین وضعیت پلیر ویدیو
		 * ==================================================================
		 * پیش از این هیچ بازخوردی از وضعیت واقعی بارگذاری نبود: کاربر روی
		 * پخش می‌زد و تا وقتی داده می‌رسید هیچ‌چیز اتفاق نمی‌افتاد؛ اگر
		 * اینترنت ضعیف بود یا فایل ۴۰۴ می‌داد، تصویر سیاه می‌ماند.
		 *
		 * حالا یک ماشین وضعیت کوچک داریم که از رویدادهای واقعی HTML5
		 * تغذیه می‌شود و پیام **انسانی** نشان می‌دهد — هرگز متن خام
		 * مرورگر (که چیزی مثل «MEDIA_ERR_SRC_NOT_SUPPORTED» است و برای
		 * کاربر بی‌معناست).
		 * ================================================================== */

		/* آستانه «اینترنت ضعیف»: اگر buffering بیش از این طول بکشد،
		   پیام متفاوتی نشان می‌دهیم که کاربر بداند مشکل از شبکه است. */
		var SLOW_MS = 4000;

		var state = 'idle';      /* idle|loading|ready|playing|paused|buffering|stalled|error */
		var slowTimer = null;
		var retrySrc = '';

		function setState(next, message) {
			state = next;
			root.setAttribute('data-video-state', next);

			if (!refs.status) {
				return;
			}

			var busy = (next === 'loading' || next === 'buffering' || next === 'stalled');
			var bad = (next === 'error');

			refs.status.hidden = !(busy || bad);
			if (refs.spinner) {
				refs.spinner.hidden = !busy;
			}
			if (refs.retry) {
				refs.retry.hidden = !bad;
			}
			/* v3.18.1 — پیام کهنه را پاک کن.
			   پیش از این شرط `&& message` بود، پس `setState('playing','')`
			   متن قبلی («در حال بارگذاری…») را در DOM نگه می‌داشت. element
			   مخفی می‌شد ولی صفحه‌خوان آن را می‌خواند و آزمون واقعی همین
			   را گرفت: پس از پخش، متن بارگذاری هنوز زنده بود. */
			if (refs.statusText) {
				refs.statusText.textContent = message || '';
			}

			/* کلاس‌های کمکی برای CSS (تاریک‌کردن تصویر هنگام بافرینگ) */
			root.classList.toggle('is-loading', busy);
			root.classList.toggle('is-error', bad);

			if (slowTimer) {
				window.clearTimeout(slowTimer);
				slowTimer = null;
			}
			if (next === 'buffering' || next === 'loading') {
				slowTimer = window.setTimeout(function () {
					if (state === 'buffering' || state === 'loading') {
						setState('stalled', 'اتصال اینترنت شما ضعیف است. لطفا صبر کنید…');
					}
				}, SLOW_MS);
			}
		}

		/* پیام انسانی برای هر کد خطای استاندارد HTML5 MediaError. */
		function errorMessage() {
			var err = video.error;
			if (!err) {
				return 'پخش ویدیو ممکن نشد. دوباره تلاش کنید.';
			}
			switch (err.code) {
				case 1:
					return 'پخش ویدیو لغو شد.';
				case 2:
					return 'خطا در دریافت ویدیو. اتصال اینترنت را بررسی کنید.';
				case 3:
					return 'فایل ویدیو خراب است و قابل پخش نیست.';
				case 4:
					return 'این ویدیو قابل پخش نیست یا آدرس آن معتبر نیست.';
				default:
					return 'پخش ویدیو ممکن نشد. دوباره تلاش کنید.';
			}
		}

		function paint() {
			var duration = video.duration || 0;
			var percent = duration > 0 ? (video.currentTime / duration) * 100 : 0;

			if (refs.played) {
				refs.played.style.width = percent + '%';
			}
			if (refs.seek && duration > 0 && document.activeElement !== refs.seek) {
				refs.seek.value = String(percent);
			}
			if (refs.time) {
				refs.time.textContent = fmt(video.currentTime) + ' / ' + fmt(duration);
			}
			if (refs.loaded && video.buffered && video.buffered.length && duration) {
				refs.loaded.style.width = (video.buffered.end(video.buffered.length - 1) / duration) * 100 + '%';
			}
		}

		function hideCover() {
			if (refs.cover) {
				refs.cover.classList.add('is-hidden');
			}
		}

		function showCover() {
			if (refs.cover) {
				refs.cover.classList.remove('is-hidden');
			}
		}

		/* ==================================================================
		 * v3.18.0 — اتصال رویدادهای واقعی به ماشین وضعیت
		 * ==================================================================
		 * نگاشت رویدادها (استاندارد HTML5):
		 *   loadstart      → loading   «در حال بارگذاری…»
		 *   loadedmetadata → ready     «آماده پخش»
		 *   canplay        → ready     (اگر در حال بافر بودیم)
		 *   waiting        → buffering «در حال بافرینگ…»
		 *   stalled        → stalled   (پس از آستانه زمانی)
		 *   playing        → playing   پیام پاک می‌شود
		 *   pause          → paused
		 *   ended          → idle + کاور برمی‌گردد
		 *   error          → error     پیام انسانی + دکمه تلاش دوباره
		 * ================================================================== */
		video.addEventListener('loadstart', function () {
			retrySrc = video.currentSrc || video.src || '';
			/* v3.18.1 — اگر همین حالا در وضعیت خطاییم، `loadstart`ی که
			   `play()` پس از شکست دوباره راه می‌اندازد نباید پیام خطا را
			   با «در حال بارگذاری» عوض کند. کاربر باید پیام واقعی و
			   دکمه «تلاش دوباره» را ببیند، نه یک انتظار بی‌پایان.
			   برای شروع دوباره آگاهانه، دکمه تلاش `setState('loading')`
			   را خودش صدا می‌زند و سپس علم را برمی‌دارد. */
			if (state === 'error') {
				return;
			}
			setState('loading', 'در حال بارگذاری ویدیو…');
		});

		video.addEventListener('loadedmetadata', function () {
			paint();
			/* v3.18.1 — رسیدن متادیتا همیشه پایان «بارگذاری» است.
			   پیش از این شرط روی `state === 'loading'` بود، ولی در
			   مرورگر واقعی `loadedmetadata` معمولا **پیش از** شنیده‌شدن
			   `loadstart` می‌رسد (چون پاسخ از کش یا بسیار سریع است)،
			   پس `state` هنوز `idle` بود و پیام «در حال بارگذاری…»
			   برای همیشه در DOM می‌ماند — مخفی، ولی زنده برای
			   صفحه‌خوان. حالا هر بار متادیتا رسید، حالت به ready
			   می‌رود و پیام پاک می‌شود. */
			if (state !== 'error') {
				setState(video.paused ? 'ready' : 'playing', '');
			}
		});

		video.addEventListener('canplay', function () {
			/* فقط حالت‌های انتظار را پایان می‌دهد؛ error را دست نمی‌زند. */
			if (state === 'buffering' || state === 'loading' || state === 'stalled' || state === 'idle') {
				setState(video.paused ? 'ready' : 'playing', '');
			}
		});

		/* v3.18.1 — وقتی داده واقعا رسید، هر پیام باقی‌مانده پاک شود. */
		video.addEventListener('loadeddata', function () {
			if (state === 'loading' || state === 'buffering' || state === 'stalled' || state === 'idle') {
				setState(video.paused ? 'ready' : 'playing', '');
			}
		});

		video.addEventListener('waiting', function () {
			/* v3.18.1 — خطا را با «بافر» عوض نکن. در Chromium پس از
			   ۴۰۴ هم `waiting` می‌آید و پیام خطا را می‌پوشاند. */
			if (state === 'error') {
				return;
			}
			/* اگر متوقف است، «بافر» معنا ندارد — کاربر خودش pause کرده */
			if (!video.paused) {
				setState('buffering', 'در حال بافرینگ…');
			}
		});

		video.addEventListener('stalled', function () {
			if (state === 'error') {
				return;
			}
			if (!video.paused) {
				setState('stalled', 'دریافت ویدیو کند شده است…');
			}
		});

		video.addEventListener('playing', function () {
			setState('playing', '');
		});

		/* ==================================================================
		 * v3.18.1 — خطای واقعی رسانه‌ای را از دست نده
		 * ==================================================================
		 * این باگ در تست مرورگر واقعی پیدا شد، نه در jsdom:
		 *
		 *   وقتی ویدیو با `<source>` داخل `<video>` تعریف می‌شود
		 *   (همان کاری که قالب می‌کند)، کروم خطای بارگذاری را **روی
		 *   عنصر `<source>`** می‌فرستد، نه روی `<video>`.
		 *
		 * نتیجه عینی در Chromium 158 با منبع ۴۰۴:
		 *   video.error            === null
		 *   video.networkState     === 3   (NETWORK_NO_SOURCE)
		 *   رویداد error روی <video> هرگز نیامد
		 *
		 * یعنی کد پیشین وقتی `error` روی ویدیو را گوش می‌داد، ۴۰۴ و
		 * ۵۰۰ و فایل خراب را **نمی‌دید** و کاربر تا ابد
		 * «در حال بافرینگ…» می‌ماند. بدترین نوع خطا: سکوت.
		 *
		 * راه‌حل سه‌لایه تا هیچ مرورگری خطا را قربانی نکند:
		 *   ۱) `error` روی خود `<source>`ها هم گوش می‌شود.
		 *   ۲) اگر شبکه به NO_SOURCE رسید و خطایی ثبت نشد، خطا
		 *      ساخته می‌شود.
		 *   ۳) یک نگهبان زمانی: اگر پس از تلاش برای پخش، تا ۱۲ ثانیه
		 *      نه داده‌ای رسید و نه خطایی، «منبع پاسخ نداد» اعلام می‌شود.
		 * ================================================================== */
		function failMedia(message) {
			if (state === 'error') {
				return;   /* پیام اول را با پیام بعدی عوض نکن */
			}
			setState('error', message || errorMessage());
		}

		video.addEventListener('error', function () {
			failMedia('');
		});

		/* لایه ۱ — خطای <source>.
		   پیام بر اساس کد خطای واقعی مرورگر انتخاب می‌شود اگر موجود
		   باشد؛ وگرنه پیام عمومی «منبع نامعتبر». */
		var sources = video.querySelectorAll('source');
		for (var s = 0; s < sources.length; s++) {
			sources[s].addEventListener('error', function () {
				failMedia(video.error ? errorMessage() : 'این ویدیو قابل پخش نیست یا آدرس آن معتبر نیست.');
			});
		}

		/* لایه ۲ — شبکه بدون منبع ماند ولی error نیامد */
		video.addEventListener('emptied', function () {
			if (video.networkState === 3 && !video.error) {
				failMedia('منبع ویدیو پاسخ نداد. اتصال را بررسی کنید.');
			}
		});

		/* لایه ۳ — نگهبان زمانی. فقط پس از درخواست واقعی پخش فعال
		   می‌شود تا با preload="metadata" بی‌اثر تداخل نکند. */
		var watchdog = null;
		var watchdogArmed = false;

		function armWatchdog() {
			if (watchdog) {
				window.clearTimeout(watchdog);
			}
			watchdogArmed = true;
			watchdog = window.setTimeout(function () {
				watchdog = null;
				if (!watchdogArmed || state === 'error' || state === 'playing') {
					return;
				}
				if (video.readyState >= 2) {
					return;   /* داده آمده؛ فقط کند است */
				}
				failMedia('منبع ویدیو پاسخ نداد. اتصال اینترنت را بررسی کنید.');
			}, 12000);
		}

		function disarmWatchdog() {
			watchdogArmed = false;
			if (watchdog) {
				window.clearTimeout(watchdog);
				watchdog = null;
			}
		}

		/* ==================================================================
		 * v3.18.1 — خطای «از قبل رخ‌داده»
		 * ==================================================================
		 * اسکریپت در پانوشت بار می‌شود، ولی مرورگر از لحظه پارس HTML
		 * شروع به بارگذاری `<source>` می‌کند. اگر منبع ۴۰۴ باشد،
		 * رویداد `error` روی `<source>` **پیش از** اجرای این کد رخ
		 * می‌دهد و هیچ listenerی آن را نمی‌شنود.
		 *
		 * جایگزین قابل اتکا: خود وضعیت عنصر. اگر تا این لحظه
		 * `networkState === NETWORK_NO_SOURCE (3)` است و خطایی هم
		 * ثبت نشده، یعنی هیچ منبعی قابل استفاده نبوده.
		 * ================================================================== */
		/* v3.19.0 — خطایی که **پیش از** اجرای این اسکریپت رخ داده.
		   ------------------------------------------------------------------
		   اسکریپت در پانوشت بار می‌شود، ولی مرورگر از لحظه پارس HTML
		   شروع به گرفتن `src` می‌کند. اگر منبع ۴۰۴ باشد یا فایل تا
		   اجرای این کد نرسیده باشد، `error` **قبل** از نصب listener
		   رخ می‌دهد و هیچ‌کس آن را نمی‌شنود. نتیجه‌ای که کاربر می‌دید:

		       «این ویدیو قابل پخش نیست یا آدرس آن معتبر نیست»
		       حتی وقتی فایل سالم بود،
		       و با «تلاش دوباره» درست می‌شد.

		   چرا «تلاش دوباره» جواب می‌داد؟ چون `video.load()` دوباره
		   درخواست می‌فرستاد و این بار فایل از کش می‌آمد و سریع
		   آماده می‌شد.

		   دو حالت را جدا می‌کنیم:

		     الف) `video.error` از قبل پر است ⇒ واقعا خطا داریم.
		          پیام می‌دهیم و دکمه تلاش را نشان می‌دهیم.

		     ب) `networkState === NO_SOURCE` ولی `video.error` خالی است
		          ⇒ مرورگر هنوز تصمیم نگرفته (یا در حال گرفتن است).
		          **پیام خطا نمی‌دهیم.** به‌جایش منتظر می‌مانیم؛ اگر
		          واقعا شکست خورد، `error` خودش می‌آید و listener
		          می‌گیردش.

		   این تفاوت مهم است: در حالت (ب) که فایل سالم است، پیام
		   دروغ «قابل پخش نیست» نشان داده نمی‌شود. */
		if (video.error) {
			failMedia(errorMessage());
		} else if (video.networkState === 3) {
			/* تلاش برای بارگذاری دوباره — بی‌صدا، بدون پیام خطا */
			try {
				video.load();
			} catch (e) { /* مرورگرهای قدیمی */ }
		}

		video.addEventListener('loadeddata', disarmWatchdog);
		video.addEventListener('playing', disarmWatchdog);
		video.addEventListener('error', disarmWatchdog);

		/* v3.19.0 — اگر پیام خطا نشان داده شده بود ولی داده واقعا رسید،
		   پیام را پاک کن. پیش از این اگر `error` یک‌بار می‌آمد، `state`
		   تا ابد روی `error` قفل می‌شد (چون `failMedia` پیام اول را
		   نگه می‌داشت) و حتی با رسیدن تصویر، پیام «قابل پخش نیست»
		   روی ویدیوی در حال پخش می‌ماند.
		   این حالت در عمل رخ می‌دهد: CDN یک ۵۰۳ لحظه‌ای می‌دهد،
		   مرورگر دوباره تلاش می‌کند، و فایل می‌آید. */
		video.addEventListener('canplay', function () {
			if (state === 'error' && !video.error && video.readyState >= 2) {
				setState(video.paused ? 'ready' : 'playing', '');
				root.classList.remove('is-error');
			}
		});

		/* درخواست پخش، نگهبان را مسلح می‌کند (پایین‌تر در هندلر کلیک
		   هم صدا زده می‌شود؛ این‌جا برای play()های برنامه‌ای). */
		var nativePlay = video.play;
		video.play = function () {
			armWatchdog();
			return nativePlay.apply(video, arguments);
		};

		/* دکمه «تلاش دوباره»: همان منبع را از نو بار می‌کند و پخش را
		   از صفر شروع می‌کند. بدون reload صفحه. */
		if (refs.retry) {
			refs.retry.addEventListener('click', function (event) {
				event.preventDefault();
				event.stopPropagation();
				var src = video.currentSrc || video.src || retrySrc;
				if (!src) {
					return;
				}
				/* از خطا بیرون بیا تا loadstart بعدی بتواند وضعیت را
				   به‌روز کند */
				state = 'idle';
				setState('loading', 'در حال بارگذاری مجدد…');
				try {
					video.load();
					var p3 = video.play();
					if (p3 && p3.catch) {
						p3.catch(function () {});
					}
				} catch (e) {
					setState('error', 'تلاش دوباره هم موفق نشد.');
				}
			});
		}

		video.addEventListener('timeupdate', paint);
		video.addEventListener('durationchange', paint);
		video.addEventListener('progress', paint);
		video.addEventListener('play', function () {
			root.classList.add('is-playing');
			hideCover();
		});
		video.addEventListener('pause', function () {
			root.classList.remove('is-playing');
			/* اگر در حال بارگذاری بودیم، pause را وضعیت نشان ندهیم */
			if (state === 'playing' || state === 'buffering' || state === 'stalled') {
				setState('paused', '');
			}
		});
		video.addEventListener('ended', function () {
			root.classList.remove('is-playing');
			showCover();
			setState('idle', '');
		});

		/* ==================================================================
		 * v3.18.0 — Picture in Picture
		 * ==================================================================
		 * پیش از این دکمه همیشه چاپ می‌شد و اگر مرورگر پشتیبانی نداشت،
		 * کلیک روی آن هیچ کاری نمی‌کرد — کاربر فکر می‌کرد دکمه خراب است.
		 * حالا فقط وقتی مرورگر واقعا پشتیبانی می‌کند نمایش داده می‌شود.
		 * ================================================================== */
		var pipSupported = !!(document.pictureInPictureEnabled && video.requestPictureInPicture);

		if (refs.pip && !pipSupported) {
			refs.pip.hidden = true;
		}

		if (pipSupported) {
			video.addEventListener('enterpictureinpicture', function () {
				if (refs.pip) {
					refs.pip.classList.add('is-active');
					refs.pip.setAttribute('aria-pressed', 'true');
				}
			});
			video.addEventListener('leavepictureinpicture', function () {
				if (refs.pip) {
					refs.pip.classList.remove('is-active');
					refs.pip.setAttribute('aria-pressed', 'false');
				}
			});
		}

		/* کنترل‌های بومی مرورگر را برمی‌داریم — ولی فقط وقتی مطمئنیم
		   پلیر سفارشی واقعا کار می‌کند (یعنی همین‌جا به آخر تابع رسیدیم). */
		video.removeAttribute('controls');

		root.addEventListener('click', function (event) {
			var target = event.target.closest ? event.target.closest('[data-tara-video-toggle], [data-tara-video-play], [data-tara-video-mute], [data-tara-video-fs], [data-tara-video-settings], [data-tara-video-src], [data-tara-video-rate], [data-tara-video-pip]') : null;
			if (!target) {
				return;
			}

			if (target.hasAttribute('data-tara-video-toggle') || target.hasAttribute('data-tara-video-play')) {
				/* v3.18.0 — ضد کلیک پیاپی
				   ----------------------------------------------------------
				   `play()` ناهمگام است؛ اگر کاربر سه بار پشت‌هم بزند، سه
				   Promise هم‌زمان ساخته می‌شود و در بعضی مرورگرها باعث
				   پرش/توقف عجیب می‌شود. پس شروع پخش هم‌زمان را قفل
				   می‌کنیم.
				   ⚠️ مهم: قفل **فقط** برای شروع پخش است. اگر قفل را روی
				   توقف هم بگذاریم و Promiseی `play()` هرگز حل نشود
				   (شبکه بسیار کند، منبع معلق)، کاربر هرگز نمی‌تواند
				   pause کند — دکمه پخش/توقف «یخ» می‌زند. توقف همیشه
				   باید فوری باشد. */
				if (video.paused) {
					if (root.__taraPlayBusy) {
						return;
					}
					root.__taraPlayBusy = true;
					var promise = video.play();
					if (promise && promise.then) {
						promise.then(function () {
							root.__taraPlayBusy = false;
						}).catch(function (err) {
							root.__taraPlayBusy = false;
							/* NotAllowedError = سیاست Autoplay مرورگر.
							   کاربر باید صریحا دوباره بزند؛ پیام راهنما
							   نشان می‌دهیم نه سکوت. */
							if (err && err.name === 'NotAllowedError') {
								setState('error', 'مرورگر اجازه پخش خودکار را نداد. دوباره روی پخش بزنید.');
							} else if (err && err.name === 'NotSupportedError') {
								/* v3.18.1 — اگر خود عنصر خطای دقیق‌تری دارد،
								   همان را نشان بده. مرورگر برای ۴۰۴/۵۰۰ و
								   فایل خراب همه را NotSupportedError می‌بیند،
								   ولی video.error کد ۴ می‌دهد که پیام
								   «منبع نامعتبر» می‌سازد — دقیق‌تر و
								   درست‌تر از «مرورگر پشتیبانی نمی‌کند». */
								failMedia(errorMessage());
							}
							/* AbortError وقتی pause وسط play صدا زده شود —
							   رفتار طبیعی است، پیام لازم ندارد. */
						});
					} else {
						root.__taraPlayBusy = false;
					}
				} else {
					video.pause();
				}
			} else if (target.hasAttribute('data-tara-video-mute')) {
				video.muted = !video.muted;
				target.classList.toggle('is-muted', video.muted);
				target.setAttribute('aria-pressed', video.muted ? 'true' : 'false');
			} else if (target.hasAttribute('data-tara-video-fs')) {
				/* v3.7.7 — تمام‌صفحه واقعی + چرخش خودکار روی موبایل.
				   * اگر مرورگر Fullscreen API دارد: خود کارت پلیر تمام‌صفحه
				     می‌شود و صفحه افقی قفل می‌شود (اندروید/دسکتاپ).
				   * iOS روی <video> فقط حالت بومی خودش را دارد؛ همان صدا
				     زده می‌شود که خودبه‌خود می‌چرخد.
				   * اگر هیچ‌کدام نبود (مرورگرهای قدیمی/وب‌ویو): حالت
				     «شبه‌تمام‌صفحه» با CSS؛ در حالت عمودی، تصویر ۹۰ درجه
				     می‌چرخد تا مثل پلیر افقی پر صفحه دیده شود. */
				var fsEl = document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement;

				function lockLandscape() {
					try {
						if (screen.orientation && screen.orientation.lock) {
							var p = screen.orientation.lock('landscape');
							if (p && p.catch) { p.catch(function () {}); }
						}
					} catch (e) {}
				}

				function unlockOrientation() {
					try {
						if (screen.orientation && screen.orientation.unlock) { screen.orientation.unlock(); }
					} catch (e) {}
				}

				function nativeVideo() {
					if (video.webkitEnterFullscreen) {
						video.webkitEnterFullscreen();
						root.classList.add('is-fullscreen');
					} else {
						pseudoFullscreen(!root.classList.contains('is-pseudofs'));
					}
				}

				/* شبه‌تمام‌صفحه: بدون Fullscreen API، با CSS کل صفحه را می‌گیریم. */
				function pseudoFullscreen(on) {
					root.classList.toggle('is-pseudofs', on);
					document.body.classList.toggle('tara-fs-open', on);
					var portrait = window.innerHeight > window.innerWidth;
					root.classList.toggle('is-rotated', on && portrait);
					if (on) { lockLandscape(); } else { unlockOrientation(); }
					try { video.play(); } catch (e) {}
				}

				if (root.classList.contains('is-pseudofs')) {
					pseudoFullscreen(false);
					return;
				}

				if (fsEl) {
					if (document.exitFullscreen) {
						document.exitFullscreen();
					} else if (document.webkitExitFullscreen) {
						document.webkitExitFullscreen();
					} else if (document.msExitFullscreen) {
						document.msExitFullscreen();
					}
					unlockOrientation();
					return;
				}

				/* iOS: تمام‌صفحه عنصری روی همه عناصر کار نمی‌کند؛ اگر فقط
				   ویدیو پشتیبانی می‌کند، مستقیم همان را می‌بریم. */
				if (!root.requestFullscreen && !root.webkitRequestFullscreen && !root.mozRequestFullScreen && !root.msRequestFullscreen) {
					nativeVideo();
					return;
				}

				var req = root.requestFullscreen || root.webkitRequestFullscreen || root.mozRequestFullScreen || root.msRequestFullscreen;
				var out;
				try {
					out = req.call(root, { navigationUI: 'hide' });
				} catch (err) {
					out = req.call(root);
				}

				if (out && out.then) {
					out.then(function () {
						root.classList.add('is-fullscreen');
						lockLandscape();
						/* v3.18.0 — برچسب صفحه‌خوان باید همین‌جا به‌روز شود.
						   پیش از این `syncFsLabels()` در پایان هندلر کلیک
						   صدا زده می‌شد، ولی کلاس `is-fullscreen` تازه در
						   همین `.then()` اضافه می‌شود ⇒ صفحه‌خوان هنوز
						   «تمام‌صفحه» می‌خواند در حالی که کاربر داخل
						   تمام‌صفحه بود. */
						syncFsLabels();
					}).catch(function () {
						nativeVideo();
						syncFsLabels();
					});
				} else {
					root.classList.add('is-fullscreen');
					lockLandscape();
					syncFsLabels();
				}
			} else if (target.hasAttribute('data-tara-video-settings')) {
				if (refs.pop) {
					refs.pop.hidden = !refs.pop.hidden;
					target.setAttribute('aria-expanded', refs.pop.hidden ? 'false' : 'true');
				}
			} else if (target.hasAttribute('data-tara-video-src')) {
				/* v3.18.0 — تغییر کیفیت با حفظ موقعیت و بدون listener تکراری
				   ----------------------------------------------------------
				   مشکل قبلی: اگر کاربر کیفیت را عوض می‌کرد و پیش از
				   `loadedmetadata` کیفیت سوم را می‌زد، دو listener `resume`
				   هم‌زمان روی یک عنصر می‌ماندند و هر دو `currentTime` را
				   ست می‌کردند ⇒ پرش تصویر. حالا listener قبلی صریحا
				   برداشته می‌شود. */
				if (root.__taraResume) {
					video.removeEventListener('loadedmetadata', root.__taraResume);
					root.__taraResume = null;
				}

				var wasPlaying = !video.paused;
				var at = video.currentTime || 0;
				var source = video.querySelector('source');
				var resume = function () {
					video.removeEventListener('loadedmetadata', resume);
					root.__taraResume = null;
					try {
						if (at > 0) {
							video.currentTime = at;
						}
					} catch (error) {}
					if (wasPlaying) {
						var p2 = video.play();
						if (p2 && p2.catch) {
							p2.catch(function () {});
						}
					}
				};
				if (source) {
					source.src = target.getAttribute('data-tara-video-src');
				} else {
					video.src = target.getAttribute('data-tara-video-src');
				}
				root.__taraResume = resume;
				video.addEventListener('loadedmetadata', resume);
				setState('loading', 'در حال تغییر کیفیت…');
				video.load();
				if (refs.qualityLabel) {
					refs.qualityLabel.textContent = target.getAttribute('data-tara-video-q') + 'p';
				}
				var qualities = root.querySelectorAll('[data-tara-video-src]');
				for (var i = 0; i < qualities.length; i++) {
					qualities[i].classList.toggle('is-active', qualities[i] === target);
				}
			} else if (target.hasAttribute('data-tara-video-rate')) {
				video.playbackRate = Number(target.getAttribute('data-tara-video-rate'));
				var rates = root.querySelectorAll('[data-tara-video-rate]');
				for (var r = 0; r < rates.length; r++) {
					rates[r].classList.toggle('is-active', rates[r] === target);
				}
			} else if (target.hasAttribute('data-tara-video-pip')) {
				if (document.pictureInPictureElement) {
					document.exitPictureInPicture();
				} else if (video.requestPictureInPicture) {
					video.requestPictureInPicture();
				}
			}

			/* بعد از هر کلیک (خصوصا تمام‌صفحه) برچسب/آیکون را هم‌گام کن */
			syncFsLabels();
		});

		if (refs.seek) {
			refs.seek.addEventListener('input', function () {
				if (video.duration) {
					video.currentTime = (Number(refs.seek.value) / 100) * video.duration;
				}
			});
		}

		/* کلیک بیرون منوی کیفیت آن را می‌بندد */
		document.addEventListener('click', function (event) {
			if (!refs.pop || refs.pop.hidden) {
				return;
			}
			if (!refs.pop.contains(event.target) && !(refs.settings && refs.settings.contains(event.target))) {
				refs.pop.hidden = true;
				if (refs.settings) {
					refs.settings.setAttribute('aria-expanded', 'false');
				}
			}
		});

		paint();
	}

	/* ==================================================================
	 * ۶.۵) پوسته سایت: هدر چسبان + دکمه «بالا»
	 * ================================================================== */
	function Chrome() {
		/* ---------------------------------------------------------------
		 * کلید شب/روز — v3.7.4
		 * چرا این‌جا؟ چون در بعضی نصب‌ها هندلر jQuery (scripts.js) اجرا
		 * نمی‌شد و دکمه «کار نمی‌کرد». این نسخه با capture صدا زده می‌شود
		 * تا هندلر قبلی دوباره اجرا نشود (وگرنه دو بار toggle = بی‌اثر).
		 * ------------------------------------------------------------ */
		var nightKey = 'tara-night';
		var setNight = function (on) {
			document.body.classList.toggle('night', on);
			var switches = document.querySelectorAll('.dark_light_mode, .toggle_modes');
			for (var n = 0; n < switches.length; n++) {
				if (switches[n].classList.contains('dark_light_mode')) {
					switches[n].classList.toggle('dark_active', on);
				} else {
					switches[n].classList.toggle('active', on);
				}
			}
			try {
				window.localStorage.setItem(nightKey, on ? '1' : '0');
			} catch (error) {}
			/* v4.0.1 — کوکی فقط برای هم‌گام‌سازی با درخواستِ بعدی؛ رندر به آن
			   وابسته نیست. در ۴.۰.۰ رندر وابسته بود و برای هم‌گام‌کردنش
			   `document.location.reload()` گذاشته بودند: اگر کوکی ذخیره
			   نمی‌شد (حالتِ خصوصی/مسدودی)، **هر بارگذاری یک رفرشِ اضافه**
			   می‌شد. حالا CSS همیشه هست و attribute تعیین‌کننده است. */
			try {
				document.cookie = 'tara_night=' + (on ? '1' : '0') +
					'; path=/; max-age=31536000; SameSite=Lax';
			} catch (error) {}
			/* attribute روی <html> — منبعِ حقیقتِ رندر. `body.night` هم برای
			   سازگاری با CSSِ قدیمی نگه داشته می‌شود. */
			if (on) {
				document.documentElement.setAttribute('data-tara-night', '1');
			} else {
				document.documentElement.removeAttribute('data-tara-night');
			}
		};

		try {
			var saved = window.localStorage.getItem(nightKey);
			if (saved === '1' || saved === '0') {
				setNight(saved === '1');
			}
		} catch (error) {}

		/* دکمه «بالا» — v3.7.4
		   اگر هندلر jQuery (scripts.js) اجرا نشده باشد، دکمه بی‌اثر می‌ماند.
		   این‌جا با capture می‌گیریم و از رسیدن رویداد به هندلر قبلی
		   جلوگیری می‌کنیم تا اسکرول دو بار اجرا نشود. */
		document.addEventListener('click', function (event) {
			/* اگر اسکریپت درون‌خطی قالب (v3.7.5) همین کار را انجام می‌دهد،
			   این‌جا تکرار نمی‌کنیم تا کلید دو بار toggle نشود. */
			if (document.documentElement.getAttribute('data-tara-chrome') === '1') {
				return;
			}
			var top = event.target.closest ? event.target.closest('.top_page') : null;
			if (!top) {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			try {
				window.scrollTo({ top: 0, behavior: 'smooth' });
			} catch (error) {
				window.scrollTo(0, 0);
			}
		}, true);

		document.addEventListener('click', function (event) {
			/* اگر اسکریپت درون‌خطی قالب (v3.7.5) همین کار را انجام می‌دهد،
			   این‌جا تکرار نمی‌کنیم تا کلید دو بار toggle نشود. */
			if (document.documentElement.getAttribute('data-tara-chrome') === '1') {
				return;
			}
			var target = event.target.closest ? event.target.closest('.dark_light_mode, .toggle_modes') : null;
			if (!target) {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			setNight(!document.body.classList.contains('night'));
		}, true);

		var header = document.getElementById('header');
		var mheader = document.getElementById('mobiles_header');
		if (header || mheader) {
			/* v3.11.0 — هدر با اسکرول به پایین پنهان می‌شود و با برگشتن به بالا
			   دوباره می‌آید (درخواست صریح: فضای خواندن صفحه آهنگ بیشتر شود).
			   آستانه‌ها عمدی‌اند: تا ۱۶۰ پیکسل هیچ‌وقت پنهان نمی‌شود تا کاربر
			   تازه‌وارد حس «هدر گم‌شده» نگیرد، و حرکت کمتر از ۶ پیکسل
			   (لرزش انگشت/ترک‌پد) نادیده گرفته می‌شود. */
			var lastY = window.scrollY || 0;
			var ticking = false;
			/* v3.11.0 — دکمه «باز/بستن منو»ی گوشی هم همان کلاس را می‌گیرد
			   (منوی کشویی داخل هدر موبایل است؛ پنهان‌شدن هدر با منوی باز
			   یعنی ناپدید شدن خود منو — این حالت را مسدود می‌کنیم). */
			var menuOpen = function () {
				var veil = document.querySelector('.bodydeactive');
				return !!(veil && window.getComputedStyle(veil).display !== 'none');
			};
			var setHidden = function (on) {
				if (header) {
					header.classList.toggle('is-hidden', on);
				}
				if (mheader && !menuOpen()) {
					mheader.classList.toggle('is-hidden', on);
				} else if (mheader) {
					mheader.classList.remove('is-hidden');
				}
			};
			var onChange = function () {
				var y = Math.max(0, window.scrollY || 0);
				if (header) {
					header.classList.toggle('is-stuck', y > 40);
				}

				if (Math.abs(y - lastY) > 6) {
					var goingDown = y > lastY;
					if (goingDown && y > 160) {
						setHidden(true);
					} else if (!goingDown) {
						setHidden(false);
					}
					lastY = y;
				}

				if (y <= 8) {
					setHidden(false);
					lastY = y;
				}

				ticking = false;
			};
			var onScroll = function () {
				if (ticking) {
					return;
				}
				ticking = true;
				window.requestAnimationFrame(onChange);
			};
			onChange();
			window.addEventListener('scroll', onScroll, { passive: true });

			/* باز شدن منو یا فوکوس روی هدر باید همیشه هدر را برگرداند */
			if (header) {
				header.addEventListener('focusin', function () {
					header.classList.remove('is-hidden');
				});
			}
			if (mheader) {
				mheader.addEventListener('focusin', function () {
					mheader.classList.remove('is-hidden');
				});
				/* باز شدن منو با کلیک روی همبرگر ⇒ هدر فورا برگردد */
				mheader.addEventListener('click', function (event) {
					var burger = event.target.closest ? event.target.closest('.navicon') : null;
					if (burger) {
						mheader.classList.remove('is-hidden');
					}
				});
			}
		}

		var top = document.querySelector('.top_page');
		if (top) {
			top.setAttribute('role', 'button');
			top.setAttribute('tabindex', '0');
			top.setAttribute('aria-label', 'بازگشت به بالای صفحه');
			var goTop = function (event) {
				if (event) {
					event.preventDefault();
				}
				window.scrollTo({ top: 0, behavior: 'smooth' });
			};
			top.addEventListener('click', goTop);
			top.addEventListener('keydown', function (event) {
				if (event.key === 'Enter' || event.key === ' ') {
					goTop(event);
				}
			});
		}
	}

	/* ==================================================================
	 * ۶.۶) ادامه پخش از همان‌جا که بود (v3.8.3)
	 * ==================================================================
	 * «آهنگ را نصفه رها کردم، برگشتم از اول شد» شکایت رایج است. این‌جا
	 * قطعه و ثانیه پخش در localStorage نگه داشته می‌شود و بار بعد که
	 * همان قطعه انتخاب شود، پخش از همان ثانیه ادامه می‌یابد.
	 *
	 * سه محدودیت عمدی:
	 *   • فقط بعد از ۱۵ ثانیه ذخیره/ادامه می‌دهد (۱۵ ثانیه اول «شروع» است).
	 *   • اگر تا ۳ ثانیه آخر رسیده باشیم، از ابتدا پخش می‌شود.
	 *   • بدون localStorage (حالت خصوصی) بی‌صدا کار نمی‌کند.
	 * ================================================================== */
	function Resume() {
		var key = 'tara:resume';
		var saved = null;
		try {
			saved = JSON.parse(window.localStorage.getItem(key) || 'null');
		} catch (error) {
			saved = null;
		}

		var pending = 0;
		var lastSave = 0;

		function save() {
			var state = Engine.state ? Engine.state() : null;
			if (!state || !state.queue || !state.queue[state.index]) {
				return;
			}
			var item = state.queue[state.index];
			var el = Engine.on();
			if (!item || !item.src || !el) {
				return;
			}
			try {
				window.localStorage.setItem(
					key,
					JSON.stringify({ src: item.src, time: Math.round(el.currentTime || 0), at: Date.now() })
				);
			} catch (error) {}
		}

		Engine.subscribe(function (type, data) {
			if (type === 'load') {
				var item = data && data.track;
				var el = Engine.on();
				if (!saved || !item || !el || saved.src !== item.src || !(saved.time > 15)) {
					pending = 0;
					return;
				}
				pending = saved.time;
				var apply = function () {
					if (!pending) {
						return;
					}
					if (el.duration && Math.abs(el.duration - pending) < 3) {
						pending = 0;
						return;
					}
					try {
						el.currentTime = pending;
					} catch (error) {}
					pending = 0;
				};
				el.addEventListener('loadedmetadata', apply);
				window.setTimeout(apply, 1200);
			} else if (type === 'time' && !pending) {
				var now = Date.now();
				if (now - lastSave > 5000) {
					lastSave = now;
					save();
				}
			} else if (type === 'paused' || type === 'stop') {
				save();
			}
		});
	}

	/* ==================================================================
	 * ۷) راه‌اندازی
	 * ================================================================== */
	function boot() {
		Chrome();

		var cards = document.querySelectorAll('[data-tara-player]');
		for (var i = 0; i < cards.length; i++) {
			PlayerCard(cards[i]);
		}

		var dock = document.querySelector('[data-tara-dock]');
		if (dock) {
			Dock(dock);
		}

		var videos = document.querySelectorAll('[data-tara-video]');
		for (var v = 0; v < videos.length; v++) {
			Video(videos[v]);
		}

		/* v3.17.21 — فهرست قطعه‌های آلبوم (پخش هر ردیف) */
		var sections = document.querySelectorAll('[data-tara-track-section]');
		for (var s = 0; s < sections.length; s++) {
			TrackSection(sections[s]);
		}

		Modal.init();
		bindGlobalClicks();
		Engine.on();
		LyricsLive.init();
		Resume();
		bindZoom();

		/* فقط صف همین صفحه، بدون پخش خودکار و پس از ثبت همه شنونده‌ها. */
		var single = document.querySelector('[data-tara-player="single"]');
		if (dock && single && single.__taraTracks && single.__taraTracks.length && !Engine.state().track) {
			Engine.load(single.__taraTracks, 0, single, false, true);
		}

		/* نشانه سلامت برای عیب‌یابی: اگر این صفت روی <html> نبود، یعنی همین فایل
		   اجرا نشده است (کش/CDN/خطای اسکریپت). */
		document.documentElement.setAttribute('data-tara-ready', '3.11.0');

		/* v3.7.7 — وقتی کاربر با دکمه Esc یا ژست بومی از تمام‌صفحه بیرون
		   می‌آید، کلاس‌ها و قفل چرخش باید پاک شوند؛ وگرنه صفحه سیاه/
		   افقی گیرکرده می‌ماند. */
		/* v3.18.0 — رفع خطای «پلیر پویا».
		   ----------------------------------------------------------------
		   پیش از این `fsNodes` **یک‌بار** در boot() گرفته و کش می‌شد. اگر
		   پلیر تازه‌ای بعدا به DOM اضافه شود (بارگذاری AJAX، لود بیشتر،
		   ناوبری داخلی)، آن پلیر در clearFs و در Escape **اصلا دیده
		   نمی‌شد** ⇒ کاربر با Esc از تمام‌صفحه بیرون می‌آمد ولی کلاس
		   `is-pseudofs` روی عنصر می‌ماند و صفحه سیاه/قفل می‌شد.
		   حالا هر بار زنده پرسیده می‌شود؛ هزینه‌اش ناچیز است (فقط هنگام
		   رویداد، نه در حلقه رندر). */
		function videoNodes() {
			return document.querySelectorAll('[data-tara-video]');
		}

		function clearFs() {
			var fsNodes = videoNodes();
			var on = document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement;
			for (var i = 0; i < fsNodes.length; i++) {
				if (!on) {
					fsNodes[i].classList.remove('is-fullscreen', 'is-pseudofs', 'is-rotated');
				}
			}
			if (!on) {
				document.body.classList.remove('tara-fs-open');
				try {
					if (screen.orientation && screen.orientation.unlock) { screen.orientation.unlock(); }
				} catch (e) {}
			}
			syncFsLabels();
		}
		document.addEventListener('fullscreenchange', clearFs);
		document.addEventListener('webkitfullscreenchange', clearFs);
		/* v3.18.1 — Escape در سه حالت:
		   ------------------------------------------------------------------
		   الف) شبه‌تمام‌صفحه (بدون Fullscreen API): کلاس‌ها را خودمان
		        پاک می‌کنیم. کلید به document می‌رسد و کار می‌کند.
		   ب) تمام‌صفحه واقعی در مرورگر: **مرورگر** کلید Escape را
		        مصرف می‌کند و `keydown` هرگز به صفحه نمی‌رسد (در
		        Chromium 158 با تست عینی تایید شد). پس این‌جا فقط
		        می‌توانیم مطمئن شویم که `fullscreenchange` واقعا
		        اجرا شده. اگر مرورگر اجرا نکند، پاک‌سازی ما هم
		        بی‌فایده است.
		   پ) بعضی مرورگرها Escape را نمی‌بلعند: همان مسیر الف.
		   برای هر حالتی که `keydown` می‌رسد، خروج صریح از تمام‌صفحه
		   را هم صدا می‌زنیم تا `clearFs` قطعا اجرا شود. */
		document.addEventListener('keydown', function (e) {
			if (e.key !== 'Escape' && e.keyCode !== 27) { return; }

			/* الف) شبه‌تمام‌صفحه */
			var fsNodes = videoNodes();
			var hadPseudo = false;
			for (var i = 0; i < fsNodes.length; i++) {
				if (fsNodes[i].classList.contains('is-pseudofs')) {
					fsNodes[i].classList.remove('is-pseudofs', 'is-rotated');
					document.body.classList.remove('tara-fs-open');
					hadPseudo = true;
				}
			}

			/* ب) تمام‌صفحه واقعی — خروج صریح */
			var wasFs = document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement;
			if (wasFs) {
				try {
					if (document.exitFullscreen) {
						document.exitFullscreen();
					} else if (document.webkitExitFullscreen) {
						document.webkitExitFullscreen();
					} else if (document.msExitFullscreen) {
						document.msExitFullscreen();
					}
				} catch (err) {}
			}
		});
		window.addEventListener('orientationchange', function () {
			/* v3.18.1 — این‌جا `fsNodes` بیرون از دامنه clearFs بود ⇒
			   در هر بار چرخش دستگاه `ReferenceError` پرتاب می‌شد و
			   بقیه کد چرخش اجرا نمی‌شد. (باگ خودم که در تست واقعی
			   با مرورگر پیدا شد؛ jsdom هرگز این را نشان نمی‌داد.) حالا
			   مثل بقیه جاها زنده پرسیده می‌شود. */
			var fsNodes = videoNodes();
			for (var i = 0; i < fsNodes.length; i++) {
				if (fsNodes[i].classList.contains('is-pseudofs')) {
					fsNodes[i].classList.toggle('is-rotated', window.innerHeight > window.innerWidth);
				}
			}
		});
	}

	/* ==================================================================
	 * v3.17.17 — وصل مجدد پس از ناوبری بدون ریلود
	 * ==================================================================
	 * وقتی js/tara-nav.js فقط <main> را عوض می‌کند، کارت <section
	 * data-tara-player> تازه می‌آید ولی شنونده‌ای ندارد: boot() قبلا
	 * اجرا شده و کارت‌های آن لحظه را گرفته بود. دوباره صدا زدن boot()
	 * هم درست نیست — نوار چسبان و مودال را دوباره می‌سازد.
	 *
	 * پس یک تابع کم‌هزینه فقط کارهای «روی DOM» را تکرار می‌کند:
	 *   • کارت‌های پلیر بی‌شنونده
	 *   • ویدیوهای تازه
	 *   • bindGlobalClicks اگر هنوز وصلیم (flag داخلی ندارد، پس یک‌بار
	 *     با __taraNavBound محافظت می‌کنیم)
	 *
	 * نوار چسبان، مودال و Engine عمدا دست نمی‌خورند: همان‌ها هستند که
	 * صدا را نگه داشته‌اند.
	 * ================================================================== */

	function rebindAfterNav() {
		/* کارت‌های تازه — با نشانه __taraCard تا دوبار وصله نشوند */
		var cards = document.querySelectorAll('[data-tara-player]');
		for (var i = 0; i < cards.length; i++) {
			if (!cards[i].__taraCard) {
				PlayerCard(cards[i]);
			}
		}

		var videos = document.querySelectorAll('[data-tara-video]');
		for (var v = 0; v < videos.length; v++) {
			if (!videos[v].__taraVideo) {
				Video(videos[v]);
			}
		}

		/* v3.17.21 — سکشن آلبوم صفحه تازه هم وصل شود */
		var sections = document.querySelectorAll('[data-tara-track-section]');
		for (var s = 0; s < sections.length; s++) {
			if (!sections[s].__taraTrackSection) {
				TrackSection(sections[s]);
			}
		}

		bindZoom();
		LyricsLive.init();

		/* کارت اصلی (single) در صفحه تازه: صفش را فقط اگر پلیر خالی
		   است بار کن — هرگز روی پخش جاری ننویس. */
		var dock = document.querySelector('[data-tara-dock]');
		var single = document.querySelector('[data-tara-player="single"]');
		if (dock && single && single.__taraTracks && single.__taraTracks.length) {
			var st = Engine.state ? Engine.state() : null;
			if (!st || !st.track) {
				Engine.load(single.__taraTracks, 0, single, false, true);
			}
		}

		/* dock یا پنل ممکن است در ناوبری بازسازی شده باشند. هر دو
		   init خودشان محافظِ «همان عنصر یا عنصرِ تازه» دارند، پس
		   صدا زدنشان ارزان و بی‌خطر است. */
		Mini.init();
		FS.init();

		document.documentElement.setAttribute('data-tara-rebind', String(Date.now()));
	}

	/* ==================================================================
	 * v3.17.21 — فهرست قطعه‌های آلبوم روی صفحه
	 * ==================================================================
	 * این بخش دو کار می‌کند و بس:
	 *   ۱) دکمه «پخش» هر ردیف را به موتور همین پلیر وصل می‌کند.
	 *   ۲) ردیف در حال پخش را نشان‌دار می‌کند (کلاس `is-current` +
	 *      تبدیل شماره به اکولایزر، که کاملا با CSS انجام می‌شود).
	 *
	 * چرا از راه رویداد و نه فراخوانی مستقیم Engine؟
	 * چون این بخش داده‌اش را از یک <script type="application/json">
	 * می‌خواند و به هیچ چیز داخلی پلیر وابسته نیست. اگر روزی پلیر
	 * عوض شود، فقط شنونده `tara:play-index` باید همان قرارداد را
	 * رعایت کند. و اگر پلیری روی صفحه نباشد، دکمه‌ها بی‌اثر می‌مانند
	 * ولی هیچ خطای اسکریپتی نمی‌دهند (بقیه صفحه سالم می‌ماند).
	 *
	 * چرا صف کامل را دوباره می‌سازیم و فقط `src` را عوض نمی‌کنیم؟
	 * چون `Engine.load(list, index)` است — با فرستادن کل صف، «بعدی»
	 * و «قبلی» هم درست کار می‌کنند و ردیف بعد، همان آلبوم را ادامه
	 * می‌دهد؛ دقیقا مثل رفتار پاپ‌آپ فهرست پخش.
	 */
	function TrackSection(section) {
		if (!section || section.__taraTrackSection) {
			return;
		}
		section.__taraTrackSection = true;

		/* داده داخل <script type="application/json"> است، نه در صفت؛
		   پس readJSON (که مخصوص صفت‌هاست) به کار نمی‌آید. */
		var queue = [];
		var holder = section.querySelector('.ty-album__data');
		if (holder) {
			try {
				queue = JSON.parse(holder.textContent || '[]');
			} catch (error) {
				queue = [];
			}
		}
		if (!queue || !queue.length) {
			return;
		}

		section.__taraQueue = queue;

		/* ردیف‌هایی که به‌دلیل نبود آدرس رد شده‌اند، ایندکس خود را
		   دارند؛ پس به‌جای شمارش DOM، از data-tara-track-index استفاده
		   می‌کنیم تا «پخش» همیشه همان قطعه را بزند. */
		section.addEventListener('click', function (event) {
			var btn = event.target.closest ? event.target.closest('[data-tara-track-play]') : null;
			if (!btn) {
				return;
			}
			var idx = Number(btn.getAttribute('data-tara-track-play'));
			if (!isFinite(idx) || idx < 0 || idx >= queue.length) {
				return;
			}
			event.preventDefault();

			var card = document.querySelector('[data-tara-player="single"]') ||
				document.querySelector('[data-tara-player]');

			if (card && card.__taraTracks && card.__taraTracks.length) {
				/* همان صف پلیر (با کاور و لینک کامل)، تا «بعدی» هم هم‌خوان باشد */
				Engine.load(card.__taraTracks, idx, card, true);
			} else {
				Engine.load(queue, idx, section, true);
			}

			/* اگر نوار چسبان هست، حالت پخش را هم هم‌گام کن */
			var dock = document.querySelector('[data-tara-dock]');
			if (dock) {
				dock.classList.add('is-live');
			}
		});

		/* وضعیت ردیف جاری — با هر بار load/playing تازه می‌شود.
		   تکیه بر `id` نمی‌کنیم چون ممکن است خالی باشد؛ به `src` که
		   در این صفحه یکتاست. */
		var sync = function () {
			var state = Engine.state ? Engine.state() : null;
			var item = state && state.track ? state.track : null;
			var src = item && item.src ? item.src : '';
			var rows = section.querySelectorAll('.ty-album__row, .ty-album__item');

			for (var i = 0; i < rows.length; i++) {
				var rowSrc = queue[Number(rows[i].getAttribute('data-tara-track-index'))];
				var on = !!(src && rowSrc && rowSrc.src === src);
				rows[i].classList.toggle('is-current', on);
				if (on) {
					rows[i].setAttribute('aria-current', 'true');
				} else {
					rows[i].removeAttribute('aria-current');
				}
			}

			if (section.classList.contains('is-live')) {
				section.classList.toggle('is-live', !!(state && state.playing));
			}
		};

		Engine.subscribe(function (type) {
			if (type === 'load' || type === 'playing' || type === 'paused' || type === 'stop') {
				sync();
			}
		});

		sync();
	}

	/* شنونده رویداد ناوبری — اگر tara-nav.js نبود، هیچ اتفاقی نمی‌افتد */
	document.addEventListener('tara:navigated', rebindAfterNav);


	/* هم‌چنین اگر کدی بیرونی DOM را عوض کرد */
	window.TaraPlayerReload = rebindAfterNav;

	/* ==================================================================
	 * v4.1.0 — Mini Playerِ شناور
	 * ==================================================================
	 * صورتِ مسئله:
	 *   dockِ چسبیده به پایین در همهٔ صفحه‌ها یک نوارِ ۶۴px از فضا
	 *   می‌گیرد. در صفحهٔ آهنگ که کاربر می‌خواهد متن را بخواند، این
	 *   نوار آزاردهنده است. Mini یعنی: بردارش، بگذارش کنار، همه‌جا
	 *   با خودت بیاورش.
	 *
	 * تصمیم‌ها:
	 *   ۱) موقعیت به صورتِ *درصد* ذخیره می‌شود، نه pixel.
	 *      اگر pixel ذخیره می‌شد، rotating گوشی یا تغییرِ اندازهٔ
	 *      پنجره نوار را بیرونِ صفحه می‌انداخت. درصد یعنی «۸۰٪ عرضِ
	 *      صفحه» — در هر اندازه معنا دارد.
	 *   ۲) ذخیره در localStorage با نسخه‌دار شدن.
	 *      اگر بعداً ساختار عوض شد، کلیدِ تازه می‌گذاریم و کلیدِ
	 *      کهنه را دور می‌ریزیم — به‌جای مهاجرت‌های پیچیده.
	 *   ۳) pointer events، نه touch/mouse جدا.
	 *      یک مسیر برای ماوس، انگشت و قلم. `setPointerCapture` هم
	 *      تضمین می‌کند اگر انگشت از نوار بیرون رفت، هنوز حرکت را
	 *      بگیریم — باگِ کلاسیکِ drag با touch.
	 *   ۴) آستانهٔ ۶px.
	 *      بدونِ آستانه، هر کلیکِ کوچکِ لرزان نوار را جابه‌جا می‌کند
	 *      و دکمه‌ها غیرقابلِ استفاده می‌شوند.
	 * ================================================================== */
	var Mini = (function () {
		var dock = null;
		var KEY = 'tara:mini:v1';
		var state = null;
		var bound = false;
		var drag = null;
		var THRESHOLD = 6;

		function clamp(v, min, max) {
			return Math.max(min, Math.min(max, v));
		}

		function load() {
			try {
				var raw = window.localStorage.getItem(KEY);
				if (!raw) {
					return null;
				}
				var o = JSON.parse(raw);
				if (!o || typeof o.x !== 'number' || typeof o.y !== 'number') {
					return null;
				}
				/* مقادیرِ خارج از محدوده (از نسخهٔ قدیمی یا دست‌کاریِ
				   کاربر) نادیده گرفته می‌شوند، نه اینکه نوار را
				   بیرونِ صفحه بیندازند. */
				return { x: clamp(o.x, 8, 92), y: clamp(o.y, 6, 94), edge: !!o.edge };
			} catch (e) {
				return null;
			}
		}

		function save(o) {
			try {
				window.localStorage.setItem(KEY, JSON.stringify(o));
			} catch (e) {
				/* حالتِ خصوصیِ سافاری یا سهمیهٔ پر — بی‌خطر. */
			}
		}

		function apply(o) {
			if (!dock) {
				return;
			}
			if (!o) {
				state = null;
				dock.classList.remove('is-floating', 'is-docked-edge');
				dock.style.removeProperty('--mini-x');
				dock.style.removeProperty('--mini-y');
				return;
			}
			dock.classList.add('is-floating');
			dock.classList.toggle('is-docked-edge', !!o.edge);

			/* ⚠ درسِ آزمون: x/y درصدی در ۱۰۲۴px معنا دارند، ولی همان
			 * درصد در ۳۹۰px یعنی نوارِ ۳۰۰px نیمه‌بیرون. درصد نسبت به
			 * عرضِ صفحه است، پس نیم‌عرضِ نوار هم درصدِ متفاوتی می‌شود.
			 *
			 * راهِ درست: پیش از نشان‌دادن، با ابعادِ *فعلی* clamp کن.
			 * این هم تغییرِ اندازه را پوشش می‌دهد، هم چرخش گوشی، هم
			 * مقدارِ کهنه در حافظه. */
			var rect = dock.getBoundingClientRect();
			var vw = window.innerWidth || 1;
			var vh = window.innerHeight || 1;
			var halfW = ((rect.width || 300) / 2 / vw) * 100;
			var halfH = ((rect.height || 70) / 2 / vh) * 100;
			var x = clamp(o.x, halfW + 1, 100 - halfW - 1);
			var y = clamp(o.y, halfH + 1, 100 - halfH - 1);
			if (x !== o.x || y !== o.y) {
				o = { x: x, y: y, edge: !!o.edge };
			}
			state = o;
			dock.style.setProperty('--mini-x', o.x + '%');
			dock.style.setProperty('--mini-y', o.y + '%');
		}

		/* آیا در حاشیه است؟ برای گردکردنِ گوشه و رهاکردنِ سایه. */
		function nearEdge(x) {
			return x < 15 || x > 85;
		}

		function fromEvent(ev) {
			var rect = dock.getBoundingClientRect();
			var vw = window.innerWidth;
			var vh = window.innerHeight;
			/* مرکزِ نوار بعد از حرکت. */
			var cx = ev.clientX;
			var cy = ev.clientY;
			var x = (cx / vw) * 100;
			var y = (cy / vh) * 100;
			/* نیمِ عرض/ارتفاع را کم کن تا نوار کامل در صفحه بماند. */
			var halfW = (rect.width / 2 / vw) * 100;
			var halfH = (rect.height / 2 / vh) * 100;
			return {
				x: clamp(x, halfW + 2, 100 - halfW - 2),
				y: clamp(y, halfH + 2, 100 - halfH - 2)
			};
		}

		function start(ev) {
			if (!dock || !dock.classList.contains('is-floating')) {
				return;
			}
			/* کلیک روی دکمه‌ها شروعِ کشیدن نیست — وگرنه هیچ دکمه‌ای
			   کار نمی‌کند.
			 *
			 * ⚠ درسِ آزمون: اول کاور را استثنا کردم تا «از کاور هم بشود
			 * کشید». نتیجه: pointerdown شروع به کشیدن می‌کرد، آستانه رد
			 * می‌شد، و کلیکِ پس از آن نادیده گرفته می‌شد — یعنی دکمهٔ
			 * کاور هرگز پنل را باز نمی‌کرد. آزمون گرفت.
			 * حالا هر <button> (کاور هم دکمه است) drag را شروع نمی‌کند.
			 * برای جابه‌جایی، کاربر نوار را از متن یا فضای خالی می‌گیرد —
			 * همان چیزی که در پلیرهای حرفه‌ای معمول است. */
			if (ev.target.closest && ev.target.closest('button, input, a')) {
				return;
			}
			drag = {
				id: ev.pointerId,
				startX: ev.clientX,
				startY: ev.clientY,
				moved: false
			};
			dock.classList.add('is-dragging');
			/* Capture: حرکت را حتی بیرون از نوار می‌گیریم. */
			if (ev.pointerId !== undefined && dock.setPointerCapture) {
				try {
					dock.setPointerCapture(ev.pointerId);
				} catch (e) {
					/* pointercancel شده — بی‌خطر. */
				}
			}
		}

		function move(ev) {
			if (!drag || ev.pointerId !== drag.id) {
				return;
			}
			var dx = ev.clientX - drag.startX;
			var dy = ev.clientY - drag.startY;
			if (!drag.moved && Math.abs(dx) < THRESHOLD && Math.abs(dy) < THRESHOLD) {
				return;
			}
			if (!drag.moved) {
				drag.moved = true;
				/* جلوگیری از اسکرولِ صفحه وقتی نوار کشیده می‌شود. */
				ev.preventDefault();
			}
			var pos = fromEvent(ev);
			/* پیش‌نمایشِ زنده — بدونِ ذخیره در هر فریم. */
			dock.style.setProperty('--mini-x', pos.x + '%');
			dock.style.setProperty('--mini-y', pos.y + '%');
			state = { x: pos.x, y: pos.y, edge: nearEdge(pos.x) };
		}

		function end(ev) {
			if (!drag) {
				return;
			}
			if (ev && ev.pointerId !== undefined && ev.pointerId !== drag.id) {
				return;
			}
			var moved = drag.moved;
			drag = null;
			if (!dock) {
				return;
			}
			dock.classList.remove('is-dragging');
			if (moved && state) {
				state.edge = nearEdge(state.x);
				apply(state);
				save(state);
				/* اعلام به بقیه که Mini جابه‌جا شد — برای آزمون و
				   برای کدهای آینده (مثلاً پنجرهٔ شعر). */
				Engine.emit('mini', { x: state.x, y: state.y });
			}
		}

		function toggle() {
			if (!dock) {
				return;
			}
			if (dock.classList.contains('is-floating')) {
				restore();
			} else {
				/* اولین بار: گوشهٔ پایین-راست (در RTL: پایین-چپ).
				   چرا گوشهٔ پایین؟ چون از dock می‌آید و چشم همان‌جا
				   را می‌شناسد؛ پریدن به بالا/وسط غافلگیرکننده است. */
				apply({ x: 78, y: 82, edge: true });
				save(state);
				Engine.emit('mini', { x: state.x, y: state.y });
			}
			/* اسکرول‌بارتیبیتی: نوار حالا روی محتواست؛ در صفحهٔ
			   آهنگ فاصلهٔ پایین لازم نیست چون شناور است. */
		}

		function restore() {
			apply(null);
			try {
				window.localStorage.removeItem(KEY);
			} catch (e) {
				/* بی‌خطر */
			}
			Engine.emit('mini', { floating: false });
		}

		function bind() {
			if (bound) {
				return;
			}
			bound = true;

			/* نقطهٔ شروع: بازگردانیِ موقعیتِ ذخیره‌شده. */
			var saved = load();
			if (saved) {
				apply(saved);
			}

			dock.addEventListener('pointerdown', start);
			dock.addEventListener('pointermove', move);
			dock.addEventListener('pointerup', end);
			dock.addEventListener('pointercancel', end);
			/* اگر اشاره‌گر گم شود (مثلاً تماس قطع شود) */
			window.addEventListener('blur', function () {
				if (drag) {
					drag = null;
					if (dock) {
						dock.classList.remove('is-dragging');
					}
				}
			});

			/* تغییرِ اندازه / چرخش: موقعیت را دوباره مطابقِ ابعادِ تازه
			 * تنظیم کن. بدونِ این، چرخشِ گوشی نوار را نیمه‌بیرون می‌گذارد. */
			var resizeTimer = 0;
			window.addEventListener('resize', function () {
				if (!dock || !dock.classList.contains('is-floating') || !state) {
					return;
				}
				window.clearTimeout(resizeTimer);
				resizeTimer = window.setTimeout(function () {
					if (state) {
						apply({ x: state.x, y: state.y, edge: state.edge });
					}
				}, 120);
			});

			var restoreBtn = dock.querySelector('[data-tara-dock-restore]');
			if (restoreBtn) {
				restoreBtn.addEventListener('click', function (e) {
					e.preventDefault();
					e.stopPropagation();
					restore();
				});
			}

			/* دکمهٔ کاور → پنلِ تمام‌صفحه.
			   چرا این‌جا و نه در FS؟ چون dock مالکِ دکمه است و Mini
			   مالکِ dock. FS فقط باز می‌کند. */
			var artBtn = dock.querySelector('[data-tara-dock-art-btn]');
			if (artBtn) {
				artBtn.addEventListener('click', function (e) {
					e.preventDefault();
					if (window.TaraPlayer && window.TaraPlayer.fullscreen) {
						window.TaraPlayer.fullscreen.open();
					}
				});
			}
		}

		/* شناورکنِ قطعی — نه toggle. برای «کوچک» از پنل. */
		function float() {
			if (!dock) {
				return;
			}
			if (!dock.classList.contains('is-floating')) {
				toggle();
			}
		}

		return {
			init: function () {
				var fresh = document.querySelector('[data-tara-dock]');
				if (!fresh) {
					return;
				}
				/* ⚠ اگر dock از DOM حذف و بازسازی شد (قالبِ دیگر،
				 * ناوبریِ تهاجمی، افزونهٔ کش)، `dock` ما به یک
				 * عنصرِ یتیم اشاره می‌کرد و همهٔ شنونده‌ها روی
				 * عنصری بودند که کاربر نمی‌بیند. نتیجه: Mini
				 * «کار نمی‌کند» بدونِ هیچ خطا.
				 *
				 * حالا اگر عنصرِ تازه با عنصرِ قبلی یکی نبود،
				 * شنونده‌ها از نو بسته می‌شوند. */
				if (dock && fresh !== dock) {
					bound = false;
					drag = null;
					dock = fresh;
				} else if (!dock) {
					dock = fresh;
				}
				bind();
			},
			toggle: toggle,
			float: float,
			restore: restore,
			isFloating: function () {
				return !!(dock && dock.classList.contains('is-floating'));
			},
			position: function () {
				return state ? { x: state.x, y: state.y } : null;
			}
		};
	})();

	/* ==================================================================
	 * v4.1.0 — پنلِ تمام‌صفحه
	 * ==================================================================
	 * چرا یک ماژولِ جدا داخلِ همین فایل و نه tara-fullscreen.js؟
	 *   چون به Engine، subscribe، و state() نیاز دارد و آن‌ها داخلِ
	 *   همین IIFE هستند. اگر فایلِ جدا می‌شد، یا باید Engine را
	 *   جهانی می‌کردیم (که نشتِ داخلی است) یا پنل بی‌محتوا می‌ماند.
	 *   یک IIFE، یک محدوده، بدونِ جهانیِ تازه.
	 *
	 * چرا focus trap دستی؟
	 *   <dialog> این را مجانی می‌داد ولی در Safariِ iOS تا ۱۵.۴
	 *   ناقص بود و ما هنوز آن‌ها را پشتیبانی می‌کنیم. علاوه بر این،
	 *   <dialog> یک لایهٔ جدیدِ stacking می‌سازد که با z-indexهای
	 *   موجودِ قالب درگیر می‌شود. پس یک div با role=dialog و
	 *   مدیریتِ دستیِ فوکوس.
	 * ================================================================== */
	var FS = (function () {
		var panel = null;
		var lastFocus = null;
		var isOpen = false;
		var bound = false;
		var unsub = null;
		var seekDragging = false;
		var selectedTab = null;
		/* آخرین درخواستِ موج — برای جلوگیری از لغوِ خودبه‌خود. */
		var waveRequest = null;

		function q(sel) {
			return panel ? panel.querySelector(sel) : null;
		}

		function qa(sel) {
			return panel ? Array.prototype.slice.call(panel.querySelectorAll(sel)) : [];
		}

		/* ── قالب‌بندی زمان ───────────────────────────────────────────
		 * ارقامِ فارسی، بدونِ صفرِ ابتداییِ ساعت وقتی لازم نیست.
		 * چرا نه toLocaleTimeString؟ چون خروجی‌اش بین مرورگرها
		 * («۰:۰۰» در برابر «۰:۰۰:۰۰») فرق می‌کند و آزمون را شکننده
		 * می‌کند. */
		var FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

		function fa(n) {
			return String(n).replace(/[0-9]/g, function (d) {
				return FA_DIGITS[+d];
			});
		}

		function fmt(sec, forceMinutes) {
			if (!isFinite(sec) || sec < 0) {
				sec = 0;
			}
			var total = Math.floor(sec);
			var m = Math.floor(total / 60);
			var ss = total % 60;
			var out = (forceMinutes || m >= 10 ? '' : '') + fa(m) + ':' + (ss < 10 ? '۰' : '') + fa(ss);
			if (m >= 60) {
				var h = Math.floor(m / 60);
				out = fa(h) + ':' + (m % 60 < 10 ? '۰' : '') + fa(m % 60) + ':' + (ss < 10 ? '۰' : '') + fa(ss);
			}
			return out;
		}

		/* ── کاور ─────────────────────────────────────────────────────
		 * تصویرِ پنل از state می‌آید. اگر کارت کاور نداشت، از آیکونِ
		 * نواختنیِ CSS استفاده می‌کنیم، نه یک تصویرِ شکسته. */
		function paintArt(st) {
			var img = q('[data-tara-fs-art]');
			if (!img) {
				return;
			}
			var src = st && st.cover ? st.cover : '';
			if (src) {
				if (img.getAttribute('src') !== src) {
					img.setAttribute('src', src);
				}
				img.alt = st.title ? ('کاورِ ' + st.title) : '';
				img.hidden = false;
			} else {
				img.removeAttribute('src');
				img.alt = '';
				img.hidden = true;
			}

			/* ⚠ v4.1.0 — باگِ کاورِ شکسته که در اسکرین‌شات دیدم.
			 *
			 * اگر تصویر شکست بخورد (۴۰۴، مسیرِ نسبیِ غلط، CDNِ
			 * مسدود)، مرورگر متنِ `alt` را در جای تصویر نشان
			 * می‌دهد. `alt` این‌جا «کاورِ شبِ بلند» است — یعنی یک
			 * خط متنِ فارسی به‌اندازهٔ کاور، در وسطِ پنل، روی
			 * یک مستطیلِ خاکستری. هیچ آزمونی این را نمی‌دید،
			 * چون `alt` را یک ویژگیِ درست می‌شمرد.
			 *
			 * رفع: هنگامِ شکست، خودِ تصویر را پنهان کن و آیکونِ
			 * نواختنیِ CSS را نشان بده — دقیقاً همان چیزی که
			 * کامنتِ بالای این تابع ادعا می‌کرد ولی پیاده نشده
			 * بود. `alt` هم خالی می‌شود، چون تصویری نیست که
			 * توصیف شود. */
			if (!img.getAttribute('data-tara-art-bound')) {
				img.setAttribute('data-tara-art-bound', '1');
				img.addEventListener('error', function () {
					img.hidden = true;
					img.alt = '';
					var wrap = img.parentNode;
					if (wrap) {
						wrap.classList.add('is-broken');
					}
				});
				img.addEventListener('load', function () {
					var wrap = img.parentNode;
					if (wrap) {
						wrap.classList.remove('is-broken');
					}
				});
			}

			tintFromCover(panel, img);
		}

		function paintMeta(st) {
			var title = q('[data-tara-fs-title]');
			var artist = q('[data-tara-fs-artist]');
			var link = q('[data-tara-fs-link]');
			if (title) {
				title.textContent = (st && st.title) || '—';
				if (st && st.artist) {
					document.title = st.title + ' — ' + st.artist;
				}
			}
			if (artist) {
				artist.textContent = (st && st.artist) || '';
				artist.hidden = !(st && st.artist);
			}
			if (link) {
				if (st && st.url) {
					link.setAttribute('href', st.url);
					link.hidden = false;
				} else {
					link.hidden = true;
				}
			}
		}

		/* ── پیشرفت ────────────────────────────────────────────────── */
		function paintTime(st) {
			var seek = q('[data-tara-fs-seek]');
			var now = q('[data-tara-fs-now]');
			var left = q('[data-tara-fs-left]');
			var dur = (st && st.duration) || 0;
			var cur = (st && st.currentTime) || 0;
			var pct = dur > 0 ? Math.min(100, Math.max(0, (cur / dur) * 100)) : 0;

			if (seek && !seekDragging) {
				seek.value = String(Math.round(pct * 10));
				/* جهتِ نوار: LTR است، پس مقدار از چپ پر می‌شود؛ ولی
				   متنِ فارسی راست‌چین می‌ماند. `--p` در گرادیان
				   به‌صورتِ درصدِ «از راست» تفسیر نمی‌شود — به‌صورتِ
				   طولِ رنگ است. با dir=ltr هر دو هم‌خوان‌اند. */
				seek.style.setProperty('--p', pct.toFixed(2) + '%');
				seek.setAttribute(
					'aria-valuetext',
					fmt(cur) + ' از ' + fmt(dur, true)
				);
			}
			/* موج هم دنبالِ صدا — ولی فقط اگر رسم شده باشد، وگرنه
			   هر timeupdate یک حلقهٔ بی‌نتیجه می‌زند. */
			var wh = waveHost();
			if (wh && wh.getAttribute('data-tara-wave-ready') === '1' && window.TaraWaveform) {
				window.TaraWaveform.setProgress(wh, pct);
			}
			if (now) {
				now.textContent = fmt(cur);
			}
			if (left) {
				/* زمانِ باقی‌مانده با علامتِ منفی — قراردادِ پلیرهای حرفه‌ای.
				   چرا منفی و نه «باقی: ۱:۲۰»؟ چون طولِ متن در هر ثانیه
				   عوض نمی‌شود و عدد ثابت می‌ماند؛ چشم نمی‌لرزد. */
				left.textContent = '−' + fmt(Math.max(0, dur - cur));
			}
		}

		/* ── وضعیت‌ها ──────────────────────────────────────────────────
		 * یک تابعِ واحد که همهٔ کلاس‌های پنل را از state می‌سازد.
		 * چرا؟ اگر هر رویداد جدا کلاسِ خودش را عوض کند، دیر یا زود
		 * یک رویداد جا می‌افتد و پنل با واقعیت ناهمخوان می‌شود. */
		function paintState() {
			var st = Engine.state();
			if (!panel) {
				return;
			}
			var playing = !!st.playing;
			panel.classList.toggle('is-playing', playing);
			panel.setAttribute('data-playback-state', playing ? 'playing' : 'paused');
			panel.classList.toggle('is-muted', !!st.muted);

			var main = q('[data-tara-fs-toggle]');
			if (main) {
				main.setAttribute('data-playback-state', playing ? 'playing' : 'paused');
				main.setAttribute('aria-label', playing ? 'مکث' : 'پخش');
			}

			var sh = q('[data-tara-fs-shuffle]');
			if (sh) {
				sh.setAttribute('aria-pressed', st.shuffle ? 'true' : 'false');
				sh.classList.toggle('is-on', !!st.shuffle);
				sh.setAttribute('aria-label', st.shuffle ? 'پخش تصادفی روشن' : 'پخش تصادفی خاموش');
			}

			var rp = q('[data-tara-fs-repeat]');
			if (rp) {
				rp.classList.toggle('is-on', st.repeat !== 'off');
				rp.classList.toggle('is-one', st.repeat === 'one');
				rp.setAttribute('aria-pressed', st.repeat !== 'off' ? 'true' : 'false');
				rp.setAttribute(
					'aria-label',
					st.repeat === 'one' ? 'تکرار: همین قطعه' : (st.repeat === 'all' ? 'تکرار: همه' : 'تکرار: خاموش')
				);
			}

			var vol = q('[data-tara-fs-vol]');
			if (vol) {
				var v = Math.round((st.volume || 0) * 100);
				vol.value = String(v);
				vol.style.setProperty('--p', v + '%');
				vol.setAttribute('aria-valuetext', fa(v) + ' درصد');
			}

			paintMeta(st);
			paintArt(st);
			paintTime(st);
			paintTools(st);
		}

		/* ── ابزارها: ذخیره/علاقه‌مندی از دکمه‌های موجودِ کارت می‌آیند ──
		 * چرا از دکمه‌های کارت و نه APIِ تازه؟
		 *   ذخیره و علاقه‌مندی منطقِ خودشان را دارند (fetch، nonce،
		 *   وضعیتِ ورود) و در js/tara-*.js پیاده شده‌اند. اگر این‌جا
		 *   دوباره می‌نوشتیم، دو مسیرِ متفاوت با دو باگِ متفاوت
		 *   می‌شد. در عوض، دکمهٔ متناظر در کارت را پیدا و کلیک می‌کنیم —
		 *   یک منبعِ حقیقت، یک رفتار. */
		function findCardButton(attr, st) {
			/* ⚠ درسِ آزمون: اول `st.card` را می‌جست. state() چنین فیلدی
			 * ندارد — نامش `owner` است (همان عنصرِ کارت). نتیجه: دکمهٔ
			 * ذخیره هیچ‌وقت پیدا نمی‌شد و کلیک کاری نمی‌کرد.
			 * آزمونِ مرورگر همین را گرفت: «ذخیره کلیکِ کارت را می‌زند» ۰ داد. */
			var card = null;
			if (st && st.owner && st.owner.querySelector) {
				card = st.owner;
			}
			if (card && !card.matches('[data-tara-player]')) {
				card = null;
			}
			if (!card) {
				/* کارتِ در حالِ پخش: Engine نشانه‌ای روی عنصر نمی‌گذارد،
				   پس از اولین کارتِ صفحه استفاده می‌کنیم — همان که
				   `data-tara-play`هم به آن وصل است. */
				card = document.querySelector('[data-tara-player]');
			}
			if (!card) {
				return null;
			}
			return card.querySelector(attr);
		}

		function paintTools(st) {
			var like = q('[data-tara-fs-like]');
			if (like) {
				var src = findCardButton('[data-tara-save], [data-tara-like]', st);
				var on = src ? (src.getAttribute('aria-pressed') === 'true' || src.classList.contains('is-on')) : false;
				like.setAttribute('aria-pressed', on ? 'true' : 'false');
				like.hidden = !src;
			}
			var fav = q('[data-tara-fs-fav]');
			if (fav) {
				var src2 = findCardButton('[data-tara-fav]', st);
				var on2 = src2 ? (src2.getAttribute('aria-pressed') === 'true' || src2.classList.contains('is-on')) : false;
				fav.setAttribute('aria-pressed', on2 ? 'true' : 'false');
				fav.hidden = !src2;
			}
			var queue = q('[data-tara-fs-queue]');
			if (queue) {
				queue.hidden = !document.querySelector('[data-tara-dock-list], .ty-modal__row');
			}
		}

		/* ── متنِ آهنگ ─────────────────────────────────────────────────
		 * در فاز ۲ با LRC پر می‌شود. الان اگر کارت متنِ ساده داشته
		 * باشد، همان را نشان می‌دهد؛ وگرنه دکمه پنهان است.
		 * چرا الان؟ چون اگر دکمه باشد و کاری نکند، کاربر فکر می‌کند
		 * پلیر خراب است. دکمهٔ بی‌عمل بدتر از دکمهٔ نبودن است. */
		/* ── منبعِ متن ─────────────────────────────────────────────────
		 * چرا `#taranehyar_lyrics_text` و نه فیلدِ تازه؟
		 *   این همان عنصری است که باکسِ «متن ترانه»ی صفحه را می‌سازد
		 *   و از فیلدِ `music_text` پر می‌شود. اگر از فیلدِ دیگری
		 *   می‌خواندیم، دو منبعِ حقیقت با دو باگِ متفاوت می‌داشتیم:
		 *   کاربر متن را در صفحه ویرایش می‌کرد و پنل چیزِ قدیمی
		 *   نشان می‌داد.
		 *
		 * چرا از innerText و نه innerHTML؟
		 *   متنِ LRC باید خط‌به‌خط باشد. innerText تگ‌ها را حذف
		 *   می‌کند و <br>/<p> را به خطِ تازه تبدیل می‌کند — دقیقاً
		 *   چیزی که LRC می‌خواهد. مزیتِ جانبی: هیچ HTMLِ صفحه‌ای در
		 *   پنل تزریق نمی‌شود. */
		/* HTML → متنِ خط‌به‌خط.
		 *
		 * ⚠ باگِ واقعی که آزمون گرفت:
		 *   اول از `innerText` می‌خواندم. برای متنی که با `<br>` ذخیره
		 *   شده درست بود، ولی برای متنی که با `\n` آمده (فیلدِ
		 *   textarea — کاملاً ممکن) `innerText` همه را **یک خط**
		 *   می‌داد، چون `\n` در یک عنصر با `white-space: normal`
		 *   به فاصله تبدیل می‌شود. نتیجه: کلِ ترانه یک «خط» می‌شد
		 *   و هم‌گام‌سازی بی‌معنا.
		 *
		 * راهِ درست: از HTML شروع کن، `<br>` و بستنِ بلوک‌ها را به
		 * `\n` تبدیل کن، تگ‌ها را بردار، و entityها را با textarea
		 * decode کن (الگوی استاندارد — محتوای textarea هرگز به
		 * عنوان HTML پارس نمی‌شود، پس امن است).
		 *
		 * @param {HTMLElement} el
		 * @return {string}
		 */
		function htmlToText(el) {
			return lyricsHtmlToText(el);
		}

		function plainLyricsText() {
			var src = document.getElementById('taranehyar_lyrics_text');
			if (!src) {
				src = document.querySelector('[data-tara-lyrics], .music_lyrics_text, .ty-player__lyrics');
			}
			if (!src) {
				return '';
			}
			var raw = htmlToText(src);
			if (/\[\d{1,3}:\d{1,2}/.test(raw)) {
				return raw;
			}
			return raw.replace(/\n{3,}/g, '\n\n').trim();
		}

		/* متغیرهای شعر — اسکرولِ خودکار با کشیدنِ کاربر قطع می‌شود. */
		var lrcLines = null;
		var lrcActive = -1;
		var lrcUserScrolledUntil = 0;
		var lrcHost = null;

		function buildLrc() {
			if (!window.TaraLrc) {
				return null;
			}
			var raw = plainLyricsText();
			if (!raw) {
				return null;
			}
			if (window.TaraLrc.looksLikeLrc(raw)) {
				return window.TaraLrc.parse(raw);
			}
			var st = Engine.state();
			var dur = st.duration || 0;
			if (dur > 0) {
				return window.TaraLrc.fromPlain(raw, dur);
			}
			return null;
		}

		function openLyrics() {
			var box = q('[data-tara-fs-lyrics-panel]');
			var body = q('[data-tara-fs-lyrics-body]');
			if (!box || !body) {
				return;
			}

			var lrc = buildLrc();
			lrcHost = body;
			lrcActive = -1;
			lrcUserScrolledUntil = 0;

			if (lrc && window.TaraLrc) {
				window.TaraLrc.render(body, lrc, {});
				lrcLines = lrc.lines;
				/* هشدارِ صادقانه: اگر LRC از متنِ ساده ساخته شده،
				   زمان‌ها تخمینی‌اند. */
				var note = q('[data-tara-fs-lyrics-note]');
				if (note) {
					note.hidden = !(lrc.meta && lrc.meta.auto === '1');
				}
			} else {
				lrcLines = null;
				var raw = plainLyricsText();
				body.textContent = '';
				var p = document.createElement('p');
				p.className = 'ty-lrc__plain';
				p.textContent = raw || 'متنی برای این آهنگ ثبت نشده است.';
				body.appendChild(p);
				var note2 = q('[data-tara-fs-lyrics-note]');
				if (note2) {
					note2.hidden = true;
				}
			}

			box.hidden = false;
			var close = q('[data-tara-fs-lyrics-close]');
			if (close) {
				close.focus();
			}
			syncLyrics();
		}

		/* در هر timeupdate: جست‌وجوی دودویی + دو تغییرِ کلاس. */
		/* ارتفاعِ کادرِ شعر عوض شده؟ پدینگِ بالا/پایین را با نصفِ
		   ارتفاعِ دید به‌روز کن، تا هر خطی بتواند در وسط بنشیند.
		   بدونِ این، خطِ آخر هرگز به وسط نمی‌رسد — نه اینکه کد
		   اشتباه حساب کند، بلکه فضای اسکرول وجود ندارد. */
		function fitLyricsPadding() {
			if (!lrcHost) {
				return;
			}
			var h = lrcHost.clientHeight || 0;
			if (h > 0) {
				lrcHost.style.setProperty('--ty-lrc-pad', Math.round(h / 2) + 'px');
			}
		}

		function syncLyrics() {
			if (!lrcLines || !lrcHost || !window.TaraLrc) {
				return;
			}
			if (Date.now() < lrcUserScrolledUntil) {
				return;
			}
			var st = Engine.state();
			var idx = window.TaraLrc.indexAt(lrcLines, st.currentTime || 0);
			if (idx === lrcActive) {
				return;
			}
			lrcActive = idx;
			var el = window.TaraLrc.setActive(lrcHost, idx);
			if (el) {
				/* ارتفاع ثابت نیست: پنل باز/بسته می‌شود، گوشی
				   می‌چرخد، نوارِ صدا اضافه/کم می‌شود. */
				fitLyricsPadding();
				window.TaraLrc.scrollTo(lrcHost, el, true);
			}
		}

		function closeLyrics() {
			var box = q('[data-tara-fs-lyrics-panel]');
			if (box) {
				box.hidden = true;
			}
			lrcLines = null;
			lrcHost = null;
			lrcActive = -1;
			var btn = q('[data-tara-fs-lyrics]');
			if (btn) {
				btn.focus();
			}
		}

		/* ── موجِ صدا ──────────────────────────────────────────────────
		 * فقط وقتی پنل باز است محاسبه می‌شود. چرا؟
		 *   خواندنِ کاملِ فایل صوتی برای هر بازدیدِ صفحه، پهنای
		 *   باند را هدر می‌دهد. کاربری که پنل را باز نمی‌کند نباید
		 *   هزینه‌اش را بدهد.
		 *
		 * اگر TaraWaveform نبود (فایلِ جدا بار نشد)، بی‌صدا رد
		 * می‌شویم و نوارِ خطی می‌ماند. */
		function paintWave() {
			var host = q('[data-tara-fs-wave]');
			if (!host) {
				return;
			}
			var st = Engine.state();
			if (!st.current || !st.current.src) {
				host.classList.remove('is-ready', 'is-loading');
				host.classList.add('is-unavailable');
				if (host.parentNode) {
					host.parentNode.classList.remove('has-wave');
				}
				return;
			}
			if (!window.TaraWaveform) {
				host.classList.add('is-unavailable');
				return;
			}
			/* ⚠ درسِ آزمون: paintWave از دو جا صدا زده می‌شد — یک‌بار
			 * در open() و یک‌بار با رویدادِ load. فراخوانیِ دوم
			 * کارِ اول را لغو می‌کرد (AbortController)، پس .thenِ
			 * اول با null برمی‌گشت و has-wave ست نمی‌شد. موج رسم
			 * می‌شد (فراخوانی دوم موفق) ولی نوارِ range روی همان
			 * خطِ قدیمی می‌ماند.
			 *
			 * راهِ درست: برای یک src، یک درخواست. اگر همان src
			 * در حالِ پردازش است، دوباره شروع نکن — `load` خودش
			 * کش می‌کند و همان Promise را می‌دهد. */
			if (waveRequest && waveRequest.src === st.current.src) {
				waveRequest.promise.then(function (peaks) {
					if (peaks && host.parentNode) {
						host.parentNode.classList.add('has-wave');
					}
				});
				return;
			}

			var wrapper = host.parentNode;
			var req = { src: st.current.src, promise: null };
			waveRequest = req;
			req.promise = window.TaraWaveform.load(host, st.current.src, wavePercent());
			req.promise.then(function (peaks) {
				/* ⚠ `peaks` می‌تواند null باشد (لغو یا شکست) — ولی
				 * `load` خودش در شکست `.is-unavailable` می‌گذارد.
				 * با این حال، اگر عکسِ حالت باشد، has-wave را باید
				 * برداشت تا نوارِ خطی برگردد. */
				if (!wrapper) {
					return;
				}
				if (peaks) {
					wrapper.classList.add('has-wave');
				} else {
					wrapper.classList.remove('has-wave');
				}
			});
		}

		function waveHost() {
			return q('[data-tara-fs-wave]');
		}

		/* درصدِ پیشرفت روی موج — از همان نسبتی که نوارِ seek دارد. */
		function wavePercent() {
			var st = Engine.state();
			var d = st.duration || 0;
			var c = st.currentTime || 0;
			return d > 0 ? Math.min(100, Math.max(0, (c / d) * 100)) : 0;
		}

		/* ── باز و بسته ──────────────────────────────────────────────── */
		function focusables() {
			return qa('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
				.filter(function (el) {
					return !el.disabled && !el.hidden && el.offsetParent !== null;
				});
		}

		/* inert: وقتی پنل باز است، بقیهٔ صفحه نباید فوکوس‌پذیر باشد.
		   چرا هم inert و هم focusin-trap؟ inert در مرورگرهای قدیمی
		   نیست و خودِ پنل هم نباید inert شود. trap پوششِ کامل است؛
		   inert لایهٔ کمکی برای صفحه‌خوان‌هاست. */
		/* عناصری که خودمان inert کردیم — تا فقط همان‌ها را برگردانیم. */
		var inerted = [];

		function setInert(on) {
			var i, el;

			if (!on) {
				/* ⚠ فقط چیزی را برگردان که خودمان دست زدیم.
				 * نسخهٔ اول `removeAttribute('aria-hidden')` را روی
				 * *همهٔ* فرزندانِ body می‌زد — و هر aria-hidden="true"
				 * را که قالب خودش گذاشته بود (آیکونِ تزئینی، پنلِ
				 * مخفی، منوی بسته) نابود می‌کرد. یک رگرسیونِ
				 * دسترس‌پذیری که هیچ آزمونِ تک‌ماژولی نمی‌دید.
				 *
				 * حالا فقط عناصری که خودمان inert کردیم برمی‌گردند،
				 * و فقط اگر هنوز همان مقدارِ ما را دارند. */
				for (i = 0; i < inerted.length; i++) {
					el = inerted[i];
					if (!el || !el.removeAttribute) {
						continue;
					}
					if (el.getAttribute('data-tara-inerted') === '1') {
						el.removeAttribute('inert');
						/* ⚠ باگِ ظریف که آزمون گرفت: نسخهٔ اول این‌جا
						 * `removeAttribute('aria-hidden')` می‌زد. برای
						 * عنصری که از قبل aria-hidden نداشت درست بود،
						 * ولی برای آیکونِ تزئینیِ قالب که *از قبل*
						 * aria-hidden="true" داشت، مقدارش را نابود
						 * می‌کرد — صفحه‌خوان ناگهان آیکونِ تزئینی را
						 * «★» می‌خواند.
						 *
						 * راهِ درست: مقدارِ قبلی را نگه دار و همان را
						 * برگردان. اگر نداشت، همان نداشتن. */
						/* ⚠ دومین باگِ همین چند خط: کامنتِ بالا می‌گفت
						 * «فقط اگر هنوز همان مقدارِ ما را دارند» ولی کد
						 * این را چک نمی‌کرد. اگر قالب در فاصلهٔ باز
						 * بودنِ پنل aria-hidden را عوض کند (منوی
						 * موبایل که باز/بسته می‌شود)، ما مقدارِ کهنه را
						 * روی تغییرِ تازه می‌نوشتیم — یعنی منوی بسته
						 * دوباره برای صفحه‌خوان باز می‌شد.
						 *
						 * پس فقط وقتی برمی‌گردانیم که مقدارِ فعلی هنوز
						 * همان 'true'ِ ماست. اگر عوض شده، مالِ ما نیست. */
						if (el.getAttribute('aria-hidden') !== 'true') {
							el.removeAttribute('data-tara-aria');
							el.removeAttribute('data-tara-inerted');
							continue;
						}
						var prevAria = el.getAttribute('data-tara-aria');
						if (prevAria === null || prevAria === '\u0000') {
							el.removeAttribute('aria-hidden');
						} else {
							el.setAttribute('aria-hidden', prevAria);
						}
						el.removeAttribute('data-tara-aria');
						el.removeAttribute('data-tara-inerted');
					}
				}
				inerted = [];
				return;
			}

			inerted = [];
			var nodes = document.body ? document.body.children : [];
			for (i = 0; i < nodes.length; i++) {
				el = nodes[i];
				if (!el.tagName || el === panel) {
					continue;
				}
				/* ⚠ پنل می‌تواند *داخلِ* یکی از این عناصر باشد
				 * (قالب‌هایی که wp_footer را داخلِ <div id="page">
				 * می‌گذارند). اگر لفافِ پنل را inert کنیم، خودِ
				 * پنل هم inert می‌شود و همهٔ دکمه‌هایش می‌میرند —
				 * دوباره بی‌صدا. پس هر عنصری که پنل را در خود
				 * دارد کنار گذاشته می‌شود. */
				if (el.contains && el.contains(panel)) {
					continue;
				}
				/* اگر خودِ صفحه از inert استفاده کرده، دست نزن. */
				if (el.hasAttribute('inert')) {
					continue;
				}
				/* مقدارِ aria-hidden را قبل از دست‌زدن ذخیره کن.
				   `null` یعنی «داشت نداشت» — با یک نشانهٔ جدا
				   نگه می‌داریم تا با رشتهٔ خالی اشتباه نشود. */
				var had = el.getAttribute('aria-hidden');
				el.setAttribute('data-tara-aria', had === null ? '\u0000' : had);
				el.setAttribute('inert', '');
				el.setAttribute('aria-hidden', 'true');
				el.setAttribute('data-tara-inerted', '1');
				inerted.push(el);
			}
		}

		function lockScroll(on) {
			var root = document.documentElement;
			if (on) {
				/* عرضِ نوارِ اسکرول را نگه می‌داریم تا محتوا نپرد. */
				var sbw = window.innerWidth - root.clientWidth;
				root.style.setProperty('--ty-fs-scrollbar', sbw + 'px');
				root.classList.add('ty-fs-locked');
			} else {
				root.classList.remove('ty-fs-locked');
				root.style.removeProperty('--ty-fs-scrollbar');
			}
		}

		function open() {
			if (isOpen || !panel) {
				return;
			}
			isOpen = true;
			lastFocus = document.activeElement;
			panel.hidden = false;
			panel.classList.add('is-opening');
			paintWave();
			lockScroll(true);
			setInert(true);
			paintState();

			/* فوکوس به دکمهٔ بستن، نه به پخش.
			   چرا؟ اگر کاربر با صفحه‌خوان وارد شود، اول باید راهِ
			   خروج را بشنود؛ فوکوس روی «پخش» او را گیر می‌اندازد. */
			var close = q('[data-tara-fs-close]');
			window.setTimeout(function () {
				if (close && isOpen) {
					close.focus();
				}
			}, 60);

			panel.dispatchEvent(new CustomEvent('tara:fs-open', { bubbles: true }));
			if (window.TaraPlayer && typeof window.TaraPlayer.subscribe === 'function') {
				/* subscribe خودِ Engine را دوباره به‌کار نمی‌بریم؛ از
				   رشتهٔ بیرونی emit استفاده می‌کنیم. */
			}
			Engine.emit('fullscreen', { open: true });
		}

		function close() {
			if (!isOpen || !panel) {
				return;
			}
			isOpen = false;
			panel.classList.remove('is-opening');
			panel.hidden = true;
			/* ⚠ ترتیب مهم است: اول inert را بردار، بعد فوکوس را برگردان.
			 * اگر برعکس باشد، عنصرِ مقصد هنوز inert است و focus() بی‌اثر
			 * می‌ماند — آزمون همین را گرفت. */
			setInert(false);
			lockScroll(false);
			/* متنِ شعر را هم ببند تا دفعهٔ بعد باز نماند. */
			var lb = q('[data-tara-fs-lyrics-panel]');
			if (lb) {
				lb.hidden = true;
			}
			if (lastFocus && lastFocus.focus) {
				try {
					lastFocus.focus();
				} catch (e) {
					/* عنصر از DOM رفته — بی‌خطر. */
				}
			}
			lastFocus = null;
			panel.dispatchEvent(new CustomEvent('tara:fs-close', { bubbles: true }));
			Engine.emit('fullscreen', { open: false });
		}

		function toggle() {
			if (isOpen) {
				close();
			} else {
				open();
			}
		}

		/* ── bind ────────────────────────────────────────────────────── */
		function bind() {
			if (bound || !panel) {
				return;
			}
			bound = true;

			/* کلیک‌های داخلِ پنل — تفویض، تا دکمه‌های تازه هم کار کنند. */
			panel.addEventListener('click', function (e) {
				var t = e.target;
				if (!t || !t.closest) {
					return;
				}
				if (t.closest('[data-tara-fs-close]')) {
					close();
					return;
				}
				if (t.closest('[data-tara-fs-toggle]')) {
					Engine.toggle();
					/* مکث در وضعیتِ رسانه‌ای همان لحظه ثبت می‌شود؛ play موفق
					   نیز با رویدادِ playing تایید و دوباره از Engine خوانده می‌شود. */
					paintState();
					return;
				}
				if (t.closest('[data-tara-fs-prev]')) {
					Engine.prev(true);
					return;
				}
				if (t.closest('[data-tara-fs-next]')) {
					Engine.next(true);
					return;
				}
				if (t.closest('[data-tara-fs-shuffle]')) {
					Engine.setShuffle(!Engine.state().shuffle);
					return;
				}
				if (t.closest('[data-tara-fs-repeat]')) {
					var order = { off: 'all', all: 'one', one: 'off' };
					var cur = Engine.state().repeat || 'off';
					Engine.setRepeat(order[cur] || 'off');
					return;
				}
				if (t.closest('[data-tara-fs-mute]')) {
					Engine.mute();
					return;
				}
				if (t.closest('[data-tara-fs-lyrics-close]')) {
					closeLyrics();
					return;
				}
				if (t.closest('[data-tara-fs-lyrics]')) {
					/* دکمهٔ «شعر» — نه پنل. پنل data-tara-fs-lyrics-panel دارد. */
					openLyrics();
					return;
				}
				if (t.closest('[data-tara-fs-mini]')) {
					/* کوچک‌کردن: پنل ببند، نوار شناور شود.
					 * ⚠ درسِ آزمون: اول Mini.toggle() صدا زدم. اگر نوار
					 * از قبل شناور بود، toggle آن را برمی‌گرداند —
					 * یعنی دقیقاً برعکسِ خواسته. «کوچک» باید idempotent
					 * باشد: همیشه شناور کند. */
					close();
					Mini.float();
					return;
				}
				if (t.closest('[data-tara-fs-queue]')) {
					/* پنل را ببند و صف را باز کن — کاربر می‌خواهد صف را ببیند،
					   نه اینکه رویِ پنلِ تمام‌صفحه بماند. */
					close();
					var list = document.querySelector('[data-tara-dock-list]');
					if (list) {
						window.setTimeout(function () { list.click(); }, 80);
					}
					return;
				}

				/* ابزارهای پروکسی: دکمهٔ متناظرِ کارت را کلیک کن. */
				var proxyMap = [
					['[data-tara-fs-like]', '[data-tara-save], [data-tara-like]'],
					['[data-tara-fs-fav]', '[data-tara-fav]']
				];
				for (var i = 0; i < proxyMap.length; i++) {
					if (t.closest(proxyMap[i][0])) {
						var btn = findCardButton(proxyMap[i][1], Engine.state());
						if (btn && btn.click) {
							btn.click();
							/* وضعیتِ دکمه ممکن است async عوض شود؛ کمی بعد بخوان. */
							window.setTimeout(paintState, 220);
						}
						return;
					}
				}
			});

			/* کشیدنِ نوارِ پیشرفت.
			 * touchstart/touchend لازم نیست — input[type=range] خودش
			 * رویدادِ input را در لمس می‌دهد. فقط باید موقعِ کشیدن،
			 * paintTime مقدار را برنگرداند وگرنه دستگیره می‌پرد. */
			var seek = q('[data-tara-fs-seek]');
			if (seek) {
				var startSeek = function () { seekDragging = true; };
				var endSeek = function () { seekDragging = false; };
				seek.addEventListener('pointerdown', startSeek);
				seek.addEventListener('pointerup', endSeek);
				seek.addEventListener('pointercancel', endSeek);
				seek.addEventListener('blur', endSeek);
				seek.addEventListener('input', function () {
					seekDragging = true;
					var pct = Number(seek.value) / 10;
					seek.style.setProperty('--p', pct.toFixed(2) + '%');
					Engine.seekPercent(pct);
				});
				seek.addEventListener('change', function () {
					seekDragging = false;
				});
			}

			/* کاربر اسکرولِ متن را کشید → خودکار نپر، ۴ ثانیه. */
			var lbody = q('[data-tara-fs-lyrics-body]');
			if (lbody) {
				lbody.addEventListener('pointerdown', function () {
					lrcUserScrolledUntil = Date.now() + 4000;
				});
				lbody.addEventListener('wheel', function () {
					lrcUserScrolledUntil = Date.now() + 4000;
				}, { passive: true });
			}

			var vol = q('[data-tara-fs-vol]');
			if (vol) {
				vol.addEventListener('input', function () {
					var v = Math.max(0, Math.min(100, Number(vol.value)));
					vol.style.setProperty('--p', v + '%');
					Engine.volume(v / 100);
				});
			}

			/* صفحه‌کلید: Escape می‌بندد، Tab در پنل می‌چرخد.
			 * چرا فقط وقتی باز است؟ چون شنوندهٔ سراسری روی کلِ سند
			 * است؛ اگر شرط نباشد، Escape در هر جای صفحه پنل را
			 * جست‌وجو می‌کند. */
			/* ── دامِ فوکوس برای فوکوسِ برنامه‌نویسی‌شده ────────────────
			 * ⚠ درسِ آزمون: اول فقط Tab را مهار کردم. آزمون دکمه‌های
			 * بیرون را با `.focus()` صدا زد و همه فوکوس گرفتند —
			 * یعنی دامِ من ناقص بود. یک کاربرِ صفحه‌خوان یا اسکریپتِ
			 * بیرونی (یا ترکیبِ aria-live) می‌تواند همین کار را بکند.
			 *
			 * راهِ درست: `focusin` را بگیر؛ اگر فوکوس بیرونِ پنل رفت،
			 * به داخلش برگردان. این پوششِ هر دو حالت است.
			 * `inert` هم اگر پشتیبانی شود، بهترین راه است — ولی
			 * برای سازگاری با iOSِ قدیمی، هر دو را داریم. */
			document.addEventListener('focusin', function (e) {
				if (!isOpen) {
					return;
				}
				if (panel.contains(e.target)) {
					return;
				}
				var f = focusables();
				if (f.length) {
					f[0].focus();
				}
			}, true);

			document.addEventListener('keydown', function (e) {
				if (!isOpen) {
					return;
				}
				if (e.key === 'Escape' || e.key === 'Esc') {
					/* اگر متن باز است، اول متن را ببند — دو لایهٔ Escape. */
					var lb = q('[data-tara-fs-lyrics-panel]');
					if (lb && !lb.hidden) {
						e.preventDefault();
						closeLyrics();
						return;
					}
					e.preventDefault();
					close();
					return;
				}
				if (e.key === 'Tab') {
					var f = focusables();
					if (!f.length) {
						return;
					}
					var first = f[0];
					var last = f[f.length - 1];
					if (e.shiftKey && document.activeElement === first) {
						e.preventDefault();
						last.focus();
					} else if (!e.shiftKey && document.activeElement === last) {
						e.preventDefault();
						first.focus();
					}
				}
			});

			/* سواپ جهت: اگر کاربر با Media Session وارد شد و کارت
			   دیگری شروع شد، پنل باید خودش را به‌روز کند — که با
			   subscribe انجام می‌شود، نه با این. */

			unsub = Engine.subscribe(function (type) {
				if (!isOpen) {
					return;
				}
				if (type === 'time') {
					paintTime(Engine.state());
					syncLyrics();
					return;
				}
				if (type === 'load') {
					paintState();
					paintWave();
					return;
				}
				/* Engine رویدادهای واقعیِ رسانه را با «playing/paused» می‌فرستد؛
				   گوش‌دادن به play/pause باعث می‌شد آیکون و aria-label کهنه بمانند. */
				if (type === 'mode' || type === 'playing' || type === 'paused' || type === 'stop' || type === 'volume') {
					paintState();
				}
			});
		}

		return {
			init: function () {
				/* ⚠ اگر پنل بازسازی شد، اشاره‌گرِ کهنه را رها کن. */
				var wasOpen = isOpen;
				var fresh = document.getElementById('tara-fullscreen') || document.querySelector('[data-tara-fs]');
				/* wp_footer بعضی وقت‌ها داخلِ یک wrapperِ transform/overflow می‌آید؛
				   در آن صورت position:fixed دیگر نسبت به viewport نیست و صفحه بزرگ/بریده
				   دیده می‌شود. پنل را مستقیم زیر body بگذار تا واقعاً تمام viewport را بگیرد. */
				if (fresh && document.body && fresh.parentNode !== document.body) {
					document.body.appendChild(fresh);
				}
				if (panel && fresh && fresh !== panel) {
					bound = false;
					panel = fresh;
					/* اگر پنلِ قبلی باز بود و از DOM رفت، صفحه
					   نباید قفل بماند. */
					if (wasOpen) {
						isOpen = false;
						lockScroll(false);
					}
				}
				/* ⚠ چرا هم id و هم data-attribute؟
				 * اول فقط getElementById بود. آزمونِ waveform مارک‌آپ را
				 * دستی ساخته بود و id را جا انداخته بود — نتیجه:
				 * پنل هرگز باز نشد، بدونِ هیچ خطایی. این یک ضعفِ
				 * واقعی بود، نه فقط ضعفِ آزمون: اگر قالب یا افزونه‌ای
				 * id را عوض کند (که کاملاً ممکن است)، کلِ پنل
				 * بی‌صدا از کار می‌افتد.
				 * حالا data-attribute هم پذیرفته می‌شود — همان
				 * چیزی که بقیهٔ کد از آن استفاده می‌کند. */
				if (!panel) {
					panel = fresh;
				}
				if (!panel) {
					return;
				}
				bind();
			},
			open: open,
			close: close,
			toggle: toggle,
			isOpen: function () {
				return isOpen;
			}
		};
	})();

	/* ── بوتِ پنلِ تمام‌صفحه ────────────────────────────────────────
	 * ⚠ درسِ باگ: اول این بلوک را *قبل از* تعریفِ FS گذاشته بودم.
	 * `var FS` hoist می‌شود ولی مقدارش تا رسیدن به خطِ `= (function`
	 * undefined است. نتیجه: `Cannot read properties of undefined
	 * (reading 'init')` و کلِ این فایل می‌مرد — یعنی TaraPlayer هم
	 * ساخته نمی‌شد و هیچ آزمونی اجرا نمی‌شد. آزمون همین را گرفت.
	 *
	 * این‌جا، بعد از بسته‌شدنِ IIFE، FS حتماً مقدار دارد. */
	FS.init();

	/* Mini Player — بازگردانیِ موقعیت و بستنِ شنونده‌ها */
	Mini.init();

	/* دکمهٔ expand در dock — تفویض روی سند تا با رندرِ دوبارهٔ dock هم کار کند */
	document.addEventListener('click', function (e) {
		var t = e.target;
		if (!t || !t.closest) {
			return;
		}
		if (t.closest('[data-tara-dock-expand]') || t.closest('[data-tara-expand]')) {
			e.preventDefault();
			FS.open();
		}
	});

	/* کلیدِ F — فقط وقتی کاربر در فیلدِ متنی نیست و پخش در جریان است */
	document.addEventListener('keydown', function (e) {
		if (e.key !== 'f' && e.key !== 'F') {
			return;
		}
		if (e.ctrlKey || e.metaKey || e.altKey) {
			return;
		}
		var el = document.activeElement;
		var tag = el && el.tagName ? el.tagName.toLowerCase() : '';
		if (tag === 'input' || tag === 'textarea' || tag === 'select' || (el && el.isContentEditable)) {
			return;
		}
		/* F در صفحهٔ بدونِ پلیر نباید یک پنلِ خالی باز کند. */
		if (!Engine.state().current) {
			return;
		}
		e.preventDefault();
		FS.toggle();
	});

	/* v4.1.0 — API عمومیِ Engine.
	 *
	 * چرا حالا لازم شد:
	 *   تا ۴.۰.۱، پلیر فقط از دکمه‌های خودش کنترل می‌شد و هیچ‌کس
	 *   بیرون از این فایل به Engine دست نمی‌زد. با آمدنِ Shuffle/Repeat
	 *   و صفِ قابلِ ویرایش، آزمون و قابلیت‌های آینده (شعر همگام،
	 *   Fullscreen) به یک نقطهٔ ورودِ پایدار نیاز دارند.
	 *
	 * فقط‌خواندنی‌ها + کنترل‌ها. هیچ چیزِ درونی (queue، audio) مستقیم
	 * لو نمی‌رود — همه از طریقِ state() و متدها.
	 */
	window.TaraPlayer = {
		__v: '4.4.4',
		mini: {
			toggle: function () { Mini.init(); Mini.toggle(); },
			float: function () { Mini.init(); Mini.float(); },
			restore: function () { Mini.restore(); },
			isFloating: function () { return Mini.isFloating(); },
			position: function () { return Mini.position(); }
		},
		fullscreen: {
			open: function () { FS.init(); FS.open(); },
			close: function () { FS.close(); },
			toggle: function () { FS.init(); FS.toggle(); },
			isOpen: function () { return FS.isOpen(); }
		},
		load: Engine.load,
		play: Engine.play,
		pause: Engine.pause,
		toggle: Engine.toggle,
		next: Engine.next,
		prev: Engine.prev,
		seekPercent: Engine.seekPercent,
		volume: Engine.volume,
		mute: Engine.mute,
		stop: Engine.stop,
		setShuffle: Engine.setShuffle,
		setRepeat: Engine.setRepeat,
		queueOp: Engine.queueOp,
		subscribe: Engine.subscribe,
		state: Engine.state
	};

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', boot);
	} else {
		boot();
	}
})();
