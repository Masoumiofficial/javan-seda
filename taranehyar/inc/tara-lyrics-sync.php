<?php
/**
 * inc/tara-lyrics-sync.php — «ست کردن آهنگ با متن ترانه» (ویرایشگرِ LRC)
 * ============================================================================
 * صورتِ مسئله
 *
 *   از ۴.۱.۰ پلیر LRC را می‌فهمد و `tara-lrc.js` آن را هم‌گام می‌کند.
 *   ولی **راهی برای نوشتنش نبود**: کاربر باید `[00:12.34]` را دستی
 *   تایپ می‌کرد. یعنی قابلیت وجود داشت و مسیرش نداشت — همان الگوی
 *   ۴.۱.۱، این‌بار در شعر.
 *
 * چه می‌سازد
 *
 *   یک جعبهٔ «ست کردنِ ترانه با آهنگ» در ویرایشگرِ نوشته، با:
 *     • پخش‌کنندهٔ خودِ آهنگ (همان فایلِ music320/music128)
 *     • متن به خط تقسیم‌شده — هر خط یک دکمه
 *     • کلیک روی خط ⇒ زمانِ فعلیِ پخش‌کننده روی آن خط می‌نشیند
 *     • «زمان‌گذاریِ خودکار»: توزیعِ خطوط روی مدتِ آهنگ
 *     • پیش‌نمایش و ذخیره در همان `music_text` (بدونِ فیلدِ دوم)
 *
 * چهار تصمیمِ مهم
 *
 *   ۱) **بدونِ فیلدِ داده‌ایِ دوم.** LRC داخلِ همان `music_text` ذخیره
 *      می‌شود — همان جایی که `tara-lrc.js` می‌خواند و همان جایی که
 *      ویرایشگرِ کلاسیکِ وردپرس نشان می‌دهد. دو منبعِ حقیقت نمی‌سازیم.
 *   ۲) **نوشتن فقط با دکمه.** باز کردنِ جعبه هیچ چیزی را عوض نمی‌کند.
 *   ۳) **قابلِ برگشت.** دکمهٔ «متنِ اصلی» متنِ بدونِ زمان را برمی‌گرداند.
 *   ۴) **بدونِ Ajax.** همه‌چیز در همان صفحه با DOM انجام می‌شود؛ درخواستِ
 *      شبکه‌ای نیست، پس کندیِ سرور یا خطای ۵۰۰ تجربه را نمی‌شکند.
 *
 * @package Taranehyar
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! function_exists( 'tara_lyrics_sync_enabled' ) ) {
	/** آیا جعبه نمایش داده شود؟ (فیلترپذیر) */
	function tara_lyrics_sync_enabled() {
		return (bool) apply_filters( 'tara_lyrics_sync_enabled', true );
	}
}

/* ─────────────── ۱) توابعِ خالص (قابلِ آزمون) ─────────────── */

if ( ! function_exists( 'tara_lyrics_strip_time' ) ) {
	/**
	 * حذفِ تگ‌های زمان از متن — برای «برگشت به متنِ ساده».
	 *
	 * @param string $text متن.
	 * @return string
	 */
	function tara_lyrics_strip_time( $text ) {
		$lines = preg_split( '/\r\n|\r|\n/', (string) $text );
		$out   = array();
		foreach ( (array) $lines as $line ) {
			/* تمام تگ‌های ابتدای خط: [00:12.34] یا [00:12] */
			$clean = preg_replace( '/^(?:\s*\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\])+/', '', $line );
			$clean = trim( (string) $clean );
			if ( '' !== $clean ) {
				$out[] = $clean;
			}
		}
		return implode( "\n", $out );
	}
}

if ( ! function_exists( 'tara_lyrics_has_time' ) ) {
	/**
	 * آیا متن از قبل زمان‌دار است؟
	 *
	 * @param string $text متن.
	 * @return bool
	 */
	function tara_lyrics_has_time( $text ) {
		return (bool) preg_match( '/\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/', (string) $text );
	}
}

if ( ! function_exists( 'tara_lyrics_format_ms' ) ) {
	/**
	 * میلی‌ثانیه → `[mm:ss.cc]`. دو رقمِ صدم، همان چیزی که `tara-lrc.js` می‌خواند.
	 *
	 * @param int $ms میلی‌ثانیه.
	 * @return string
	 */
	function tara_lyrics_format_ms( $ms ) {
		$ms = max( 0, (int) $ms );
		$m  = (int) floor( $ms / 60000 );
		$s  = (int) floor( ( $ms % 60000 ) / 1000 );
		$c  = (int) floor( ( $ms % 1000 ) / 10 );
		return sprintf( '[%02d:%02d.%02d]', $m, $s, $c );
	}
}

if ( ! function_exists( 'tara_lyrics_distribute' ) ) {
	/**
	 * توزیعِ خطوط روی مدتِ آهنگ — «زمان‌گذاریِ خودکار».
	 *
	 * چرا بر اساسِ طولِ خط و نه فاصلهٔ مساوی؟ یک مصرعِ کوتاه و یک
	 * مصرعِ بلند زمانِ خواندنِ یکسان نمی‌خواهند. طولِ متن تخمینِ
	 * بهتری است. این **حدس** است و در UI هم همین‌طور گفته می‌شود.
	 *
	 * @param string $text  متنِ ساده.
	 * @param int    $total_ms مدتِ کل.
	 * @param int    $start_ms زمانِ شروعِ اولین خط.
	 * @return string متنِ LRC.
	 */
	function tara_lyrics_distribute( $text, $total_ms, $start_ms = 0 ) {
		$lines = array_values(
			array_filter(
				array_map( 'trim', preg_split( '/\r\n|\r|\n/', (string) $text ) ),
				function ( $l ) {
					return '' !== $l;
				}
			)
		);
		if ( empty( $lines ) ) {
			return '';
		}

		$total_ms = max( 1000, (int) $total_ms );
		$start_ms = max( 0, min( (int) $start_ms, $total_ms - 1000 ) );
		$span     = $total_ms - $start_ms;

		$weights = array();
		$sum     = 0;
		foreach ( $lines as $line ) {
			/* حداقل ۱ تا خطِ خیلی کوتاه صفر نشود؛ طولِ فارسی با mb_strlen. */
			$w = function_exists( 'mb_strlen' ) ? mb_strlen( $line, 'UTF-8' ) : strlen( $line );
			$w = max( 1, (int) $w );
			$weights[] = $w;
			$sum      += $w;
		}

		$out = array();
		$acc = $start_ms;
		foreach ( $lines as $i => $line ) {
			$out[] = tara_lyrics_format_ms( (int) round( $acc ) ) . ' ' . $line;
			$acc  += ( $span * $weights[ $i ] ) / max( 1, $sum );
		}

		return implode( "\n", $out );
	}
}

/* ─────────────── ۲) متاباکس ─────────────── */

if ( ! function_exists( 'tara_lyrics_sync_metabox' ) ) {
	/** ثبتِ جعبه. */
	function tara_lyrics_sync_metabox() {
		if ( ! tara_lyrics_sync_enabled() ) {
			return;
		}
		$types = (array) apply_filters( 'tara_lyrics_sync_post_types', array( 'post' ) );
		foreach ( $types as $type ) {
			add_meta_box(
				'tara_lyrics_sync',
				'ست کردن آهنگ با متن ترانه',
				'tara_lyrics_sync_html',
				$type,
				'normal',
				'high'
			);
		}
	}
	add_action( 'add_meta_boxes', 'tara_lyrics_sync_metabox' );
}

if ( ! function_exists( 'tara_lyrics_audio_url' ) ) {
	/**
	 * آدرسِ فایلِ صوتیِ نوشته — همان چیزی که پلیر استفاده می‌کند.
	 *
	 * @param int $post_id شناسه.
	 * @return string
	 */
	function tara_lyrics_audio_url( $post_id ) {
		foreach ( array( 'music320', 'music128' ) as $key ) {
			$val = get_post_meta( $post_id, $key, true );
			if ( is_numeric( $val ) ) {
				$url = wp_get_attachment_url( (int) $val );
				if ( $url ) {
					return (string) $url;
				}
			} elseif ( is_string( $val ) && preg_match( '#^https?://#i', $val ) ) {
				return $val;
			}
		}
		/* ACF ممکن است آرایه بدهد */
		foreach ( array( 'music320', 'music128' ) as $key ) {
			$val = get_post_meta( $post_id, $key, true );
			if ( is_array( $val ) && isset( $val['url'] ) ) {
				return (string) $val['url'];
			}
		}
		return '';
	}
}

if ( ! function_exists( 'tara_lyrics_sync_html' ) ) {
	/** مارک‌آپِ جعبه. */
	function tara_lyrics_sync_html( $post ) {
		$post_id = (int) $post->ID;
		$text    = (string) get_post_meta( $post_id, 'music_text', true );
		$audio   = tara_lyrics_audio_url( $post_id );
		$timed   = tara_lyrics_has_time( $text );
		$plain   = $timed ? tara_lyrics_strip_time( $text ) : $text;
		$lines   = array_values(
			array_filter(
				array_map( 'trim', preg_split( '/\r\n|\r|\n/', (string) $plain ) ),
				function ( $l ) {
					return '' !== $l;
				}
			)
		);

		wp_nonce_field( 'tara_lyrics_sync_save', 'tara_lyrics_sync_nonce' );
		?>
		<div class="tara-lsync" id="tara-lsync" data-post="<?php echo esc_attr( (string) $post_id ); ?>">
			<p class="tara-lsync__intro">
				روی هر خط بزن تا <strong>زمانِ لحظهٔ پخش</strong> روی آن بنشیند.
				بعد «ذخیره» کن؛ متن در همان فیلدِ ترانه می‌رود.
				<?php if ( '' === $audio ) : ?>
					<br><span style="color:#b32d2e">فایلِ صوتی برای این نوشته پیدا نشد — زمان‌گذاریِ دستی ممکن نیست، ولی «توزیعِ خودکار» کار می‌کند.</span>
				<?php endif; ?>
			</p>

			<?php if ( '' !== $audio ) : ?>
				<audio id="tara-lsync-audio" controls preload="metadata" src="<?php echo esc_url( $audio ); ?>" style="width:100%;margin:0 0 10px"></audio>
			<?php endif; ?>

			<div class="tara-lsync__bar">
				<button type="button" class="button" data-lsync="auto">زمان‌گذاریِ خودکار</button>
				<?php if ( $timed ) : ?>
					<button type="button" class="button" data-lsync="strip">حذفِ زمان‌ها (متنِ ساده)</button>
				<?php endif; ?>
				<span class="tara-lsync__hint" data-lsync-hint></span>
			</div>

			<p class="tara-lsync__status" data-lsync-status>
				<?php
				echo $timed
					? esc_html( 'این ترانه از قبل زمان‌دار است (' . number_format_i18n( count( $lines ) ) . ' خط).' )
					: esc_html( 'ترانهٔ ساده — هنوز زمان‌دار نیست.' );
				?>
			</p>

			<ol class="tara-lsync__lines" data-lsync-lines>
				<?php foreach ( $lines as $i => $line ) : ?>
					<?php
					/* اگر از قبل زمان‌دار بود، زمانِ همان خط را نگه دار. */
					$existing = '';
					if ( $timed ) {
						$orig = preg_split( '/\r\n|\r|\n/', (string) $text );
						$clean = array();
						foreach ( $orig as $o ) {
							$c = trim( (string) preg_replace( '/^(?:\s*\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\])+/', '', $o ) );
							if ( '' !== $c ) {
								$clean[] = array( 't' => trim( $o ), 'c' => $c );
							}
						}
						$existing = isset( $clean[ $i ] ) ? $clean[ $i ]['t'] : '';
					}
					?>
					<li class="tara-lsync__line" data-lsync-line>
						<button type="button" class="tara-lsync__stamp" data-lsync-stamp title="زمانِ پخش را روی این خط بگذار">
							<span data-lsync-time><?php echo esc_html( '' !== $existing && preg_match( '/^(\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\])/', $existing, $mm ) ? $mm[1] : '—' ); ?></span>
						</button>
						<span class="tara-lsync__text" data-lsync-text><?php echo esc_html( $line ); ?></span>
						<button type="button" class="tara-lsync__clear" data-lsync-clear title="حذفِ زمانِ این خط" aria-label="حذفِ زمانِ این خط">×</button>
					</li>
				<?php endforeach; ?>
			</ol>

			<input type="hidden" name="tara_lyrics_sync_value" id="tara-lsync-value" value="">
			<p class="tara-lsync__foot">
				<span data-lsync-count></span>
			</p>
		</div>

		<style>
		.tara-lsync{border:1px solid #dcdcde;border-radius:6px;padding:12px;background:#fff}
		.tara-lsync__intro{margin:0 0 10px;color:#50575e}
		.tara-lsync__bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 8px}
		.tara-lsync__hint{color:#646970;font-size:12px}
		.tara-lsync__status{margin:0 0 10px;font-weight:600}
		.tara-lsync__lines{list-style:none;margin:0;padding:0;max-height:420px;overflow-y:auto;border:1px solid #f0f0f1;border-radius:4px}
		.tara-lsync__line{display:flex;align-items:center;gap:8px;padding:5px 8px;border-bottom:1px solid #f0f0f1}
		.tara-lsync__line:last-child{border-bottom:0}
		.tara-lsync__line.is-now{background:#f0f6fc;box-shadow:inset 3px 0 0 #2271b1}
		.tara-lsync__stamp{flex:0 0 auto;min-width:88px;font-family:ui-monospace,Menlo,monospace;font-size:12px;padding:3px 6px;border:1px solid #c3c4c7;border-radius:4px;background:#f6f7f7;cursor:pointer}
		.tara-lsync__stamp:hover{background:#2271b1;color:#fff;border-color:#2271b1}
		.tara-lsync__line.is-now .tara-lsync__stamp{background:#2271b1;color:#fff;border-color:#2271b1}
		.tara-lsync__text{flex:1 1 auto}
		.tara-lsync__clear{flex:0 0 auto;border:0;background:transparent;color:#b32d2e;cursor:pointer;font-size:16px;line-height:1;padding:0 4px}
		</style>

		<script>
		( function () {
			var root = document.getElementById( 'tara-lsync' );
			if ( ! root ) { return; }
			var audio  = document.getElementById( 'tara-lsync-audio' );
			var lines  = [].slice.call( root.querySelectorAll( '[data-lsync-line]' ) );
			var status = root.querySelector( '[data-lsync-status]' );
			var hint   = root.querySelector( '[data-lsync-hint]' );
			var count  = root.querySelector( '[data-lsync-count]' );
			var box    = root.querySelector( '[data-lsync-lines]' );

			function fmt( ms ) {
				ms = Math.max( 0, ms | 0 );
				var m = Math.floor( ms / 60000 );
				var s = Math.floor( ( ms % 60000 ) / 1000 );
				var c = Math.floor( ( ms % 1000 ) / 10 );
				return '[' + ( '0' + m ).slice( -2 ) + ':' + ( '0' + s ).slice( -2 ) + '.' + ( '0' + c ).slice( -2 ) + ']';
			}
			function stampOf( li ) { return li.querySelector( '[data-lsync-time]' ); }
			function setStamp( li, txt ) {
				var el = stampOf( li );
				if ( el ) { el.textContent = txt; }
				li.setAttribute( 'data-ms', txt === '—' ? '' : String( msOf( txt ) ) );
			}
			function msOf( txt ) {
				var m = /\[(\d+):(\d+)(?:[.:](\d+))?\]/.exec( txt || '' );
				if ( ! m ) { return -1; }
				return ( +m[1] * 60 + +m[2] ) * 1000 + ( m[3] ? +( m[3] + '00' ).slice( 0, 3 ) : 0 );
			}
			function textOf( li ) {
				var el = li.querySelector( '[data-lsync-text]' );
				return el ? el.textContent : '';
			}
			function refreshCount() {
				var n = lines.filter( function ( li ) { return stampOf( li ).textContent !== '—'; } ).length;
				if ( count ) {
					count.textContent = n + ' از ' + lines.length + ' خط زمان‌دار است.';
				}
				return n;
			}

			/* ── کلیک روی زمان: زمانِ لحظهٔ پخش ── */
			root.addEventListener( 'click', function ( ev ) {
				var t = ev.target;

				var stamp = t.closest ? t.closest( '[data-lsync-stamp]' ) : null;
				if ( stamp ) {
					if ( ! audio ) { return; }
					var li = stamp.closest( '[data-lsync-line]' );
					setStamp( li, fmt( Math.round( audio.currentTime * 1000 ) ) );
					refreshCount();
					/* برو خطِ بعدی، تا کاربر پشتِ‌سرهم بزند */
					var idx = lines.indexOf( li );
					if ( idx >= 0 && lines[ idx + 1 ] ) {
						lines[ idx + 1 ].scrollIntoView( { block: 'nearest' } );
					}
					return;
				}

				var clear = t.closest ? t.closest( '[data-lsync-clear]' ) : null;
				if ( clear ) {
					var row = clear.closest( '[data-lsync-line]' );
					setStamp( row, '—' );
					refreshCount();
					return;
				}
			} );

			/* ── زمان‌گذاریِ خودکار ── */
			root.addEventListener( 'click', function ( ev ) {
				var btn = ev.target.closest ? ev.target.closest( '[data-lsync="auto"]' ) : null;
				if ( ! btn ) {
					var strip = ev.target.closest ? ev.target.closest( '[data-lsync="strip"]' ) : null;
					if ( strip ) {
						lines.forEach( function ( li ) { setStamp( li, '—' ); } );
						refreshCount();
						if ( hint ) { hint.textContent = 'همهٔ زمان‌ها پاک شد. ذخیره کن تا متنِ ساده ثبت شود.'; }
					}
					return;
				}
				var dur = audio && isFinite( audio.duration ) && audio.duration > 0 ? audio.duration * 1000 : 0;
				if ( ! dur ) {
					if ( hint ) {
						hint.textContent = 'مدتِ آهنگ معلوم نیست. یک‌بار پخش کن و صبر کن تا لود شود.';
					}
					return;
				}
				/* توزیع بر اساسِ طولِ هر خط — همان فرمولِ PHP، این‌جا ساده‌تر. */
				var w = lines.map( function ( li ) { return Math.max( 1, textOf( li ).length ); } );
				var sum = w.reduce( function ( a, b ) { return a + b; }, 0 );
				var acc = 0;
				lines.forEach( function ( li, i ) {
					setStamp( li, fmt( Math.round( acc ) ) );
					acc += ( dur * w[ i ] ) / sum;
				} );
				refreshCount();
				if ( hint ) { hint.textContent = 'توزیعِ تقریبی روی ' + Math.round( dur / 1000 ) + ' ثانیه. با کلیک روی هر خط دقیقش کن.'; }
			} );

			/* ── پیش‌نمایشِ زنده: خطِ فعلی هایلایت شود ── */
			if ( audio ) {
				var raf = null;
				function tick() {
					var now = audio.currentTime * 1000;
					var best = -1;
					lines.forEach( function ( li, i ) {
						var ms = msOf( stampOf( li ).textContent );
						if ( ms >= 0 && ms <= now ) { best = i; }
						li.classList.toggle( 'is-now', i === best );
					} );
					raf = audio.paused ? null : requestAnimationFrame( tick );
				}
				audio.addEventListener( 'play', function () { if ( ! raf ) { tick(); } } );
				audio.addEventListener( 'pause', function () { if ( raf ) { cancelAnimationFrame( raf ); raf = null; } } );
			}

			/* ── قبل از ارسالِ فرم، متنِ نهایی را در فیلدِ مخفی بریز ── */
			var form = root.closest( 'form' );
			if ( form ) {
				form.addEventListener( 'submit', function () {
					var out = lines.filter( function ( li ) {
						return stampOf( li ).textContent !== '—';
					} ).map( function ( li ) {
						return stampOf( li ).textContent + ' ' + textOf( li );
					} );
					var hidden = document.getElementById( 'tara-lsync-value' );
					/* اگر هیچ خطی زمان نداشت، فیلد خالی می‌ماند ⇒
					   سرور دست نمی‌زند (نه اینکه متن را پاک کند). */
					if ( hidden ) { hidden.value = out.join( '\n' ); }
				} );
			}

			refreshCount();
		} )();
		</script>
		<?php
	}
}

/* ─────────────── ۳) ذخیره ─────────────── */

if ( ! function_exists( 'tara_lyrics_sync_save' ) ) {
	/**
	 * نوشتن در `music_text` — فقط با nonce، مجوز و مقدارِ ناتهی.
	 *
	 * @param int $post_id شناسه.
	 * @return void
	 */
	function tara_lyrics_sync_save( $post_id ) {
		if ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) {
			return;
		}
		if ( ! isset( $_POST['tara_lyrics_sync_nonce'] ) ) {
			return;
		}
		if ( ! wp_verify_nonce( sanitize_text_field( wp_unslash( (string) $_POST['tara_lyrics_sync_nonce'] ) ), 'tara_lyrics_sync_save' ) ) {
			return;
		}
		if ( ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}
		if ( ! isset( $_POST['tara_lyrics_sync_value'] ) ) {
			return;
		}
		$value = (string) wp_unslash( $_POST['tara_lyrics_sync_value'] );
		$value = trim( $value );

		/* خالی ⇒ هیچ. اگر متن را پاک کنیم، کاربری که فقط جعبه را باز
		   کرده ترانه‌اش را از دست می‌دهد. */
		if ( '' === $value ) {
			return;
		}

		/* فقط خطوطی که با تگِ زمان شروع می‌شوند — جلوی نوشتنِ هر چیزِ
		   دلخواه در متا گرفته می‌شود. */
		$keep = array();
		foreach ( preg_split( '/\r\n|\r|\n/', $value ) as $line ) {
			$line = trim( (string) $line );
			if ( preg_match( '/^\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/', $line ) ) {
				$keep[] = $line;
			}
		}
		if ( empty( $keep ) ) {
			return;
		}

		update_post_meta( $post_id, 'music_text', implode( "\n", $keep ) );
	}
	add_action( 'save_post', 'tara_lyrics_sync_save', 20, 1 );
}
