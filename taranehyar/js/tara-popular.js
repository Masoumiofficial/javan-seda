/* آهنگ‌بان — بازه‌های محبوبیت و شمارش بازدیدِ سازگار با کش صفحه */
(function () {
	'use strict';

	var config = window.TaraPopularConfig || {};

	function postForm(data) {
		var body = new URLSearchParams();
		Object.keys(data).forEach(function (key) {
			body.append(key, String(data[key]));
		});
		return fetch(config.ajaxUrl, {
			method: 'POST',
			credentials: 'same-origin',
			cache: 'no-store',
			keepalive: true,
			headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
			body: body.toString()
		});
	}

	function loadPanel(root, button, panel) {
		if (!panel || panel.dataset.loaded === '1' || panel.dataset.loading === '1') {
			return;
		}
		var fallback = panel.innerHTML;
		panel.dataset.loading = '1';
		panel.setAttribute('aria-busy', 'true');
		panel.textContent = '';
		var loading = document.createElement('p');
		loading.className = 'tara-popular__loading';
		loading.textContent = 'در حال بارگذاری…';
		panel.appendChild(loading);

		postForm({
			action: config.periodAction || 'tara_popular_period',
			period: button.dataset.period || '',
			limit: root.dataset.limit || '8',
			context: root.dataset.context || 'home',
			new_tab: root.dataset.newTab === '1' ? '1' : '0'
		}).then(function (response) {
			if (!response.ok) {
				throw new Error('request');
			}
			return response.json();
		}).then(function (result) {
			if (!result || !result.success || !result.data || typeof result.data.html !== 'string') {
				throw new Error('response');
			}
			panel.innerHTML = result.data.html;
			panel.dataset.loaded = '1';
		}).catch(function () {
			panel.innerHTML = fallback;
			if (!fallback) {
				var error = document.createElement('p');
				error.className = 'tara-popular__empty';
				error.textContent = 'بارگذاری انجام نشد؛ دوباره انتخاب کنید.';
				panel.appendChild(error);
			}
		}).finally(function () {
			delete panel.dataset.loading;
			panel.removeAttribute('aria-busy');
		});
	}

	function activate(root, button, focus) {
		var buttons = Array.prototype.slice.call(root.querySelectorAll('[data-tara-popular-tab]'));
		buttons.forEach(function (item) {
			var selected = item === button;
			item.setAttribute('aria-selected', selected ? 'true' : 'false');
			item.tabIndex = selected ? 0 : -1;
			var panel = document.getElementById(item.getAttribute('aria-controls'));
			if (panel) {
				panel.hidden = !selected;
				if (selected) {
					loadPanel(root, item, panel);
				}
			}
		});
		root.dataset.activePeriod = button.dataset.period || '';
		if (focus) {
			button.focus();
		}
	}

	function bindSwitcher(root) {
		var buttons = Array.prototype.slice.call(root.querySelectorAll('[data-tara-popular-tab]'));
		if (!buttons.length) {
			return;
		}
		buttons.forEach(function (button) {
			button.addEventListener('click', function () {
				activate(root, button, false);
			});
			button.addEventListener('keydown', function (event) {
				var index = buttons.indexOf(button);
				var next = index;
				var rtl = window.getComputedStyle && window.getComputedStyle(root).direction === 'rtl';
				if (event.key === 'ArrowRight') {
					next = (index + (rtl ? -1 : 1) + buttons.length) % buttons.length;
				} else if (event.key === 'ArrowLeft') {
					next = (index + (rtl ? 1 : -1) + buttons.length) % buttons.length;
				} else if (event.key === 'ArrowDown') {
					next = (index + 1) % buttons.length;
				} else if (event.key === 'ArrowUp') {
					next = (index - 1 + buttons.length) % buttons.length;
				} else if (event.key === 'Home') {
					next = 0;
				} else if (event.key === 'End') {
					next = buttons.length - 1;
				} else {
					return;
				}
				event.preventDefault();
				activate(root, buttons[next], true);
			});
		});
	}

	function trackCurrentPost() {
		var tracker = window.TaraPopularTracker;
		if (!tracker || !tracker.postId || !tracker.signature || !config.ajaxUrl) {
			return;
		}
		var data = new URLSearchParams();
		data.append('action', config.trackAction || 'tara_popular_track_view');
		data.append('post_id', String(tracker.postId));
		data.append('signature', String(tracker.signature));

		if (navigator.sendBeacon && navigator.sendBeacon(config.ajaxUrl, data)) {
			return;
		}
		postForm({
			action: config.trackAction || 'tara_popular_track_view',
			post_id: tracker.postId,
			signature: tracker.signature
		}).catch(function () {});
	}

	function init() {
		Array.prototype.forEach.call(document.querySelectorAll('[data-tara-popular]'), function (root) {
			bindSwitcher(root);
			var active = root.querySelector('[data-tara-popular-tab][aria-selected="true"]');
			var panel = active ? document.getElementById(active.getAttribute('aria-controls')) : null;
			if (active && panel) {
				loadPanel(root, active, panel);
			}
		});
		trackCurrentPost();
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init, { once: true });
	} else {
		init();
	}
}());
