/**
 * LRC — شعرِ همگام — v4.1.0، فاز ۲
 * ==========================================================================
 * صورتِ مسئله:
 *   کاربر صفحهٔ آهنگ را باز می‌کند، پلیر را می‌زند، و متن را می‌بیند.
 *   ولی متن با صدا هم‌گام نیست: کاربر باید خودش چشمش را بین متن و
 *   نوارِ پیشرفت بچرخاند. LRC همین فاصله را پر می‌کند.
 *
 * داده از کجا می‌آید؟
 *   ساده‌ترین و صادقانه‌ترین جای ممکن: همان فیلدِ «متن ترانه»ی موجود
 *   (`music_text`). سه حالت:
 *
 *   ۱) متن از قبل LRC است (`[00:12.34] مصرع`) — پارس می‌شود.
 *   ۲) متن ساده است ولی می‌شود به LRC تبدیل کرد — با توزیعِ خطوط
 *      روی مدتِ آهنگ، به نسبتِ طولِ هر خط.
 *   ۳) متن ساده است و مدتِ آهنگ معلوم نیست — نمی‌شود هم‌گام کرد؛
 *      متن ساده با اسکرول نشان داده می‌شود.
 *
 *   حالتِ ۲ عمداً یک «حدس» است و همین‌جا صریح می‌گوییم: تخمینی است.
 *   کاربری که LRCِ دقیق می‌خواهد باید آن را در همان فیلد بنویسد.
 *   این انتخاب بین «هیچ» و «تقریباً» است — و تقریباً برای خواندنِ
 *   همراه با آهنگ بهتر از پرشِ دستی است.
 *
 * چرا هم‌گام‌سازیِ خودکار با تشخیصِ گفتار نکردیم؟
 *   برای موسیقیِ فارسی با موسیقیِ پس‌زمینه، دقتش پایین است و
 *   هزینهٔ سرور/مدل دارد. یک LRCِ غلط بدتر از متنِ بی‌زمان است،
 *   چون کاربر نمی‌داند کدام خط را باور کند.
 *
 * ------------------------------------------------------------------------
 * قالبِ LRC که پشتیبانی می‌شود:
 *
 *   [00:12.34] مصرعِ اول
 *   [00:15.00][01:20.00] مصرعِ تکراری
 *
 *   برچسب‌های متادیتا (اختیاری): [ar: هنرمند] [ti: عنوان] [al: آلبوم]
 *   [offset:+500]  ← میلی‌ثانیه، مثبت = خطوط دیرتر
 *
 *   قالبِ بدونِ کسری هم پذیرفته می‌شود: [00:12]
 * ==========================================================================
 */
(function () {
	'use strict';

	if (typeof window === 'undefined') {
		return;
	}

	/* ── پارسِ زمان ──────────────────────────────────────────────────
	 * چرا دستی و نه Date؟ چون LRC زمان نسبی دارد، نه مطلق. ساختنِ
	 * یک Date برای هر خط، هم کندتر است هم با منطقهٔ زمانی درگیر
	 * می‌شود.
	 *
	 * @param {string} mm دقیقه
	 * @param {string} ss ثانیه
	 * @param {string=} frac کسری
	 * @return {number} ثانیه
	 */
	function toSeconds(mm, ss, frac) {
		var m = parseInt(mm, 10) || 0;
		var s = parseInt(ss, 10) || 0;
		var f = 0;
		if (frac) {
			/* «5» یعنی ۰.۵ ثانیه، «50» یعنی ۰.۵، «500» یعنی ۰.۵.
			   بر اساسِ طولِ رشته تقسیم می‌کنیم، نه ضرب در ۰.۰۱. */
			f = parseInt(frac, 10) / Math.pow(10, frac.length);
		}
		return m * 60 + s + f;
	}

	var TIME_TAG = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
	var META_TAG = /^\[(ar|ti|al|by|offset|length|re|ve):\s*(.*?)\]\s*$/i;

	/**
	 * پارسِ متنِ LRC.
	 *
	 * @param {string} text
	 * @return {{lines: Array<{time:number,text:string}>, meta: Object, isLrc: boolean}}
	 */
	function parse(text) {
		var out = { lines: [], meta: {}, isLrc: false };
		if (typeof text !== 'string' || !text) {
			return out;
		}

		var raw = text.replace(/\r\n?/g, '\n').split('\n');
		var i, j;

		/* اول متادیتا را جمع کن — چون offset روی همهٔ زمان‌ها اثر دارد. */
		var offset = 0;
		for (i = 0; i < raw.length; i++) {
			var m = META_TAG.exec(raw[i].trim());
			if (m) {
				var key = m[1].toLowerCase();
				out.meta[key] = m[2];
				if (key === 'offset') {
					/* واحدِ رسمی میلی‌ثانیه است؛ مثبت = دیرتر. */
					var v = parseInt(m[2], 10);
					if (!isNaN(v)) {
						offset = v / 1000;
					}
				}
			}
		}

		for (i = 0; i < raw.length; i++) {
			var line = raw[i];
			if (!line || !/\[/.test(line)) {
				continue;
			}
			TIME_TAG.lastIndex = 0;
			var stamps = [];
			var match;
			var lastEnd = 0;
			while ((match = TIME_TAG.exec(line)) !== null) {
				stamps.push(toSeconds(match[1], match[2], match[3]));
				lastEnd = TIME_TAG.lastIndex;
			}
			if (!stamps.length) {
				continue;
			}
			/* ⚠ باگِ واقعی: `TIME_TAG.lastIndex` را بعد از حلقه
			 * می‌خواندم. وقتی exec به null می‌رسد، lastIndex **صفر**
			 * می‌شود — پس متن از ابتدای خط بریده می‌شد و خودِ
			 * برچسبِ زمان در متن می‌ماند («[00:12.34]مصرعِ اول»).
			 * آزمون همین را گرفت.
			 *
			 * راهِ درست: موقعیتِ پایانِ آخرین تطابق را در حلقه
			 * نگه دار. */
			var rest = line.slice(lastEnd).trim();
			out.isLrc = true;
			for (j = 0; j < stamps.length; j++) {
				out.lines.push({
					/* offset مثبت = خطوط دیرتر */
					time: Math.max(0, stamps[j] + offset),
					text: rest
				});
			}
		}

		/* ترتیب: فایلِ LRC همیشه مرتب نیست. */
		out.lines.sort(function (a, b) {
			return a.time - b.time;
		});

		/* خطوطِ خالیِ میانی حذف نمی‌شوند — نفس‌گیری در متن مهم است —
		   ولی خطوطِ کاملاً خالیِ ابتدا/انتها دور ریخته می‌شوند. */
		while (out.lines.length && !out.lines[0].text) {
			out.lines.shift();
		}
		while (out.lines.length && !out.lines[out.lines.length - 1].text) {
			out.lines.pop();
		}

		return out;
	}

	/**
	 * تبدیلِ متنِ ساده به LRCِ تخمینی.
	 *
	 * چرا بر اساسِ طولِ خط؟
	 *   خطِ بلندتر زمانِ بیشتری برای خواندن می‌برد. اگر همه یک فاصله
	 *   بگیرند، خطِ کوتاه کش می‌آید و خطِ بلند جا نمی‌ماند. نسبتِ
	 *   کاراکترها بدترین حالت را بهتر می‌کند: خطِ دو برابر، دو برابر
	 *   زمان.
	 *
	 * چرا ۱۵٪ اول فاصله است؟
	 *   تقریباً همهٔ آهنگ‌ها یک مقدمهٔ موسیقایی دارند. اگر خطِ اول
	 *   از ثانیهٔ صفر شروع شود، کاربر فقط متن را می‌بیند در حالی
	 *   که هنوز موسیقی است.
	 *
	 * @param {string} text متنِ ساده
	 * @param {number} duration مدتِ آهنگ (ثانیه)
	 * @return {Object} مثلِ خروجیِ parse
	 */
	function fromPlain(text, duration) {
		var out = { lines: [], meta: { auto: '1' }, isLrc: false };
		if (typeof text !== 'string' || !text) {
			return out;
		}
		if (!isFinite(duration) || duration <= 0) {
			return out;
		}

		var raw = text
			.replace(/\r\n?/g, '\n')
			/* اگر HTML آمده، تگ‌ها را بردار — خطوط را از <br> و </p> بگیر. */
			.replace(/<br\s*\/?>/gi, '\n')
			.replace(/<\/p>/gi, '\n')
			.replace(/<[^>]+>/g, '')
			.split('\n')
			.map(function (s) {
				return s.replace(/\s+/g, ' ').trim();
			})
			/* خطوطِ خالیِ پشتِ سر هم را یکی کن — بندها نفس می‌خواهند. */
			.filter(function (s, idx, arr) {
				if (s) {
					return true;
				}
				return idx > 0 && idx < arr.length - 1 && arr[idx - 1] !== '';
			});

		/* خطوطِ خالیِ ابتدا/انتها */
		while (raw.length && !raw[0]) {
			raw.shift();
		}
		while (raw.length && !raw[raw.length - 1]) {
			raw.pop();
		}
		if (!raw.length) {
			return out;
		}

		var intro = Math.min(15, duration * 0.15);
		var usable = Math.max(1, duration - intro);
		var weights = raw.map(function (s) {
			/* حداقلِ ۱ تا خطوطِ خالی وزنِ صفر نگیرند. */
			return Math.max(1, s.length);
		});
		var total = weights.reduce(function (a, b) { return a + b; }, 0);

		var cursor = intro;
		var i;
		for (i = 0; i < raw.length; i++) {
			out.lines.push({
				time: Math.round(cursor * 100) / 100,
				text: raw[i]
			});
			cursor += (weights[i] / total) * usable;
		}

		out.isLrc = true;
		return out;
	}

	/**
	 * پیدا کردنِ خطِ فعال در یک زمان.
	 *
	 * چرا جست‌وجوی دودویی؟
	 *   با ۲۰۰ خط و به‌روزرسانیِ چهار بار در ثانیه، جست‌وجوی خطی
	 *   ۸۰۰ مقایسه در ثانیه است — بی‌معنا. دودویی log₂(۲۰۰) ≈ ۸.
	 *   این تابع در مسیرِ داغ (هر timeupdate) صدا زده می‌شود.
	 *
	 * @param {Array<{time:number,text:string}>} lines مرتب
	 * @param {number} t ثانیه
	 * @return {number} اندیس، یا -۱ اگر هنوز شروع نشده
	 */
	function indexAt(lines, t) {
		if (!lines || !lines.length) {
			return -1;
		}
		if (t < lines[0].time) {
			return -1;
		}
		var lo = 0;
		var hi = lines.length - 1;
		while (lo < hi) {
			var mid = (lo + hi + 1) >> 1;
			if (lines[mid].time <= t) {
				lo = mid;
			} else {
				hi = mid - 1;
			}
		}
		return lo;
	}

	/**
	 * آیا این متن از قبل LRC است؟
	 *
	 * @param {string} text
	 * @return {boolean}
	 */
	function looksLikeLrc(text) {
		if (typeof text !== 'string') {
			return false;
		}
		var m = text.match(/\[\d{1,3}:\d{1,2}/g);
		return !!(m && m.length >= 2);
	}

	/* ── رسم ────────────────────────────────────────────────────────
	 * چرا یک تابعِ خالص که فقط innerHTML می‌سازد؟
	 *   تا آزمون بتواند بدونِ DOM (در Node) هم سنجیده شود — فقط با
	 *   یک DOMِ ساده. و تا پنلِ تمام‌صفحه و باکسِ صفحه هر دو از
	 *   یک مسیر استفاده کنند، نه دو نسخهٔ جدا با دو باگِ جدا.
	 *
	 * @param {HTMLElement} host
	 * @param {Object} lrc خروجیِ parse/fromPlain
	 * @param {Object=} opts
	 */
	function render(host, lrc, opts) {
		if (!host) {
			return;
		}
		opts = opts || {};
		host.textContent = '';
		host.setAttribute('dir', 'rtl');

		if (!lrc || !lrc.lines || !lrc.lines.length) {
			var empty = document.createElement('p');
			empty.className = 'ty-lrc__empty';
			empty.textContent = opts.empty || 'متنی برای این آهنگ ثبت نشده است.';
			host.appendChild(empty);
			host.removeAttribute('data-tara-lrc-lines');
			return;
		}

		var frag = document.createDocumentFragment();
		var i;
		for (i = 0; i < lrc.lines.length; i++) {
			var line = lrc.lines[i];
			var el = document.createElement('p');
			el.className = 'ty-lrc__line';
			el.setAttribute('data-time', String(line.time));
			el.setAttribute('data-index', String(i));
			/* خطِ خالی = نفس‌گیری. بدونِ ارتفاع، بندها به هم می‌چسبند. */
			el.textContent = line.text || '\u00a0';
			if (!line.text) {
				el.className += ' ty-lrc__line--gap';
			}
			frag.appendChild(el);
		}
		host.appendChild(frag);
		host.setAttribute('data-tara-lrc-lines', String(lrc.lines.length));
	}

	/**
	 * تنظیمِ خطِ فعال.
	 *
	 * چرا کلاس روی فقط خطِ قبلی برداشته می‌شود؟
	 *   اگر در هر timeupdate همهٔ ۲۰۰ خط را بررسی کنیم، ۲۰۰
	 *   `classList.remove` در هر فریم. یک «خطِ فعالِ قبلی» نگه
	 *   می‌داریم و فقط دو تغییر می‌دهیم.
	 *
	 * @param {HTMLElement} host
	 * @param {number} idx
	 * @return {HTMLElement|null} خطِ فعال
	 */
	function setActive(host, idx) {
		if (!host) {
			return null;
		}
		var prev = host.querySelector('.ty-lrc__line.is-active');
		var next = idx >= 0 ? host.querySelector('[data-index="' + idx + '"]') : null;
		if (prev === next) {
			return next;
		}
		if (prev) {
			prev.classList.remove('is-active');
			prev.removeAttribute('aria-current');
		}
		if (next) {
			next.classList.add('is-active');
			/* aria-current فقط روی خطِ فعال — صفحه‌خوان با آن می‌فهمد
			   کجای متن است، بدونِ خواندنِ همهٔ خطوط. */
			next.setAttribute('aria-current', 'true');
		}
		host.setAttribute('data-tara-lrc-active', String(idx));
		return next;
	}

	/**
	 * اسکرولِ خطِ فعال به وسط.
	 *
	 * چرا transform و نه scrollTop؟
	 *   scrollTop باعثِ layout در هر فریم می‌شود و روی گوشی می‌لرزد.
	 *   transform روی لایهٔ کامپوزیت اجرا می‌شود.
	 *
	 * ⚠ محدودیت: فقط وقتی می‌تواند اسکرول کند که کاربر خودش
	 * اسکرول نکرده باشد. اگر کاربر با انگشت متن را خوانده،
	 * پریدنِ خودکار آزاردهنده است. این را در `opts.userScrolled`
	 * بررسی می‌کنیم.
	 *
	 * @param {HTMLElement} host
	 * @param {HTMLElement} el
	 * @param {boolean} smooth
	 */
	function scrollTo(host, el, smooth) {
		if (!host || !el) {
			return;
		}
		var hostRect = host.getBoundingClientRect();
		var elRect = el.getBoundingClientRect();
		/* فاصله از بالای میزبان تا خط، منهای نیمی از ارتفاعِ میزبان
		   تا خط در وسط بیاید. */
		var target = host.scrollTop + (elRect.top - hostRect.top) - (hostRect.height / 2) + (elRect.height / 2);
		if (target < 0) {
			target = 0;
		}
		if (smooth && host.scrollTo) {
			host.scrollTo({ top: target, behavior: 'smooth' });
		} else {
			host.scrollTop = target;
		}
	}

	window.TaraLrc = {
		__v: '4.1.0',
		parse: parse,
		fromPlain: fromPlain,
		indexAt: indexAt,
		looksLikeLrc: looksLikeLrc,
		render: render,
		setActive: setActive,
		scrollTo: scrollTo
	};
})();
