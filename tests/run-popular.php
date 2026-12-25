<?php
/** آزمونِ منطقِ محبوب‌ترین‌های آهنگ‌بان و نگهداریِ آمار دوره‌ای. */
require __DIR__ . '/stubs-wp.php';
require '/tmp/theme/inc/ab-controls.php';

$GLOBALS['__popular_now'] = gmmktime( 12, 0, 0, 10, 15, 2026 );
function wp_date( $format, $timestamp = null, $timezone = null ) {
	$timestamp = null === $timestamp ? $GLOBALS['__popular_now'] : (int) $timestamp;
	return gmdate( $format, $timestamp );
}
function wp_salt( $scheme = 'auth' ) {
	return 'popular-test-salt-' . $scheme;
}
function wp_reset_postdata() {
	$GLOBALS['__the_id'] = 0;
}
function checked( $checked, $current = true, $echo = true ) {
	$result = (string) $checked === (string) $current ? 'checked="checked"' : '';
	if ( $echo ) {
		echo $result;
	}
	return $result;
}
function selected( $selected, $current = true, $echo = true ) {
	$result = (string) $selected === (string) $current ? 'selected="selected"' : '';
	if ( $echo ) {
		echo $result;
	}
	return $result;
}
function get_template_part( $slug, $name = null, $args = array() ) {
	echo '<span class="test-template">' . esc_html( $slug ) . '</span>';
}

/* مدل کوچک WP_Query برای آزمونِ فیلتر، ترتیب و محدودیت، بدون دست‌کاریِ stubهای سراسری. */
class WP_Query {
	public $posts = array();
	public $post = null;
	public $query_vars = array();
	private $index = 0;

	public function __construct( $args = array() ) {
		$this->query_vars = $args;
		$rows = array_values( (array) $GLOBALS['__posts'] );
		$allowed_ids = isset( $args['post__in'] ) ? array_map( 'intval', (array) $args['post__in'] ) : array();
		$meta_key = isset( $args['meta_key'] ) ? (string) $args['meta_key'] : '';
		$meta_query = isset( $args['meta_query'] ) ? (array) $args['meta_query'] : array();
		$rows = array_values(
			array_filter(
				$rows,
				function ( $post ) use ( $args, $allowed_ids, $meta_key, $meta_query ) {
					if ( ! $post instanceof WP_Post ) {
						return false;
					}
				if ( isset( $args['post_type'] ) && $args['post_type'] !== $post->post_type ) {
					return false;
				}
				if ( isset( $args['post_status'] ) && $args['post_status'] !== $post->post_status ) {
					return false;
				}
				if ( ! empty( $allowed_ids ) && ! in_array( (int) $post->ID, $allowed_ids, true ) ) {
					return false;
				}
				if ( '' !== $meta_key && '' === get_post_meta( $post->ID, $meta_key, true ) ) {
					return false;
				}
				foreach ( $meta_query as $clause ) {
					if ( ! is_array( $clause ) || empty( $clause['key'] ) ) {
						continue;
					}
					$value = get_post_meta( $post->ID, $clause['key'], true );
					if ( isset( $clause['compare'] ) && '=' === $clause['compare'] && (string) $value !== (string) $clause['value'] ) {
						return false;
					}
				}
				return true;
				}
			)
		);

		if ( ! empty( $allowed_ids ) && isset( $args['orderby'] ) && 'post__in' === $args['orderby'] ) {
			$rank = array_flip( $allowed_ids );
			usort(
				$rows,
				function ( $a, $b ) use ( $rank ) {
					return ( isset( $rank[ $a->ID ] ) ? $rank[ $a->ID ] : PHP_INT_MAX ) <=> ( isset( $rank[ $b->ID ] ) ? $rank[ $b->ID ] : PHP_INT_MAX );
				}
			);
		} elseif ( '' !== $meta_key ) {
			usort(
				$rows,
				function ( $a, $b ) use ( $meta_key ) {
					$diff = (int) get_post_meta( $b->ID, $meta_key, true ) - (int) get_post_meta( $a->ID, $meta_key, true );
					return 0 !== $diff ? $diff : strcmp( (string) $b->post_date, (string) $a->post_date );
				}
			);
		}

		$limit = isset( $args['posts_per_page'] ) ? max( 1, (int) $args['posts_per_page'] ) : count( $rows );
		$this->posts = array_slice( $rows, 0, $limit );
	}

	public function have_posts() {
		return $this->index < count( $this->posts );
	}

	public function the_post() {
		$this->post = $this->posts[ $this->index++ ];
		$GLOBALS['__the_id'] = (int) $this->post->ID;
		return $this->post;
	}
}

$GLOBALS['wpdb'] = new class() {
	public $options = 'wp_options';
	public $locks = array();
	public function prepare( $query ) {
		$args = func_get_args();
		array_shift( $args );
		return preg_replace_callback( '/%([sd])/', function ( $match ) use ( &$args ) {
			$value = array_shift( $args );
			return 's' === $match[1] ? "'" . addslashes( (string) $value ) . "'" : (string) (int) $value;
		}, $query );
	}
	public function get_var( $query ) {
		if ( preg_match( "/GET_LOCK\\('([^']+)'/", $query, $match ) ) {
			if ( isset( $this->locks[ $match[1] ] ) ) { return 0; }
			$this->locks[ $match[1] ] = true;
			return 1;
		}
		if ( preg_match( "/RELEASE_LOCK\\('([^']+)'/", $query, $match ) ) {
			unset( $this->locks[ $match[1] ] );
			return 1;
		}
		return null;
	}
};
require '/tmp/theme/inc/tara-account.php';
require '/tmp/theme/inc/tara-popular.php';
require '/tmp/theme/inc/widgets.php';

$GLOBALS['__popular_results'] = array();
function t_popular( $name, $ok ) {
	$GLOBALS['__popular_results'][] = array( (string) $name, (bool) $ok );
}

/* Verify the real theme bootstrap loads the HMAC/IP helper before the popular layer. */
$bootstrap_source = file_get_contents( '/tmp/theme/functions.php' );
$myfunctions_source = file_get_contents( '/tmp/theme/myfunctions.php' );
$account_require = is_string( $bootstrap_source ) ? strpos( $bootstrap_source, 'require_once $taranehyar_account;' ) : false;
$myfunctions_require = is_string( $bootstrap_source ) ? strpos( $bootstrap_source, 'require_once $taranehyar_myfunctions;' ) : false;
$popular_require = is_string( $myfunctions_source ) ? strpos( $myfunctions_source, 'require_once $_tara_popular;' ) : false;
t_popular(
	'theme bootstrap loads IP deduplication helper before popular counters',
	false !== $account_require && false !== $myfunctions_require && $account_require < $myfunctions_require && false !== $popular_require
);

/* نوشته‌های نمونه: ماهیتِ محبوبیت از بازدیدِ دوره جدا از تاریخ انتشار سنجیده شود. */
$GLOBALS['__posts'][21] = new WP_Post( 21, 'روزانه دو بازدید', 'publish', 'post', '2020-01-01 00:00:00' );
$GLOBALS['__posts'][22] = new WP_Post( 22, 'روزانه هشت بازدید', 'publish', 'post', '2020-01-02 00:00:00' );
$GLOBALS['__posts'][23] = new WP_Post( 23, 'دوره قبلی', 'publish', 'post', '2026-10-14 00:00:00' );
$GLOBALS['__posts'][24] = new WP_Post( 24, 'بازدید کلی بالا', 'publish', 'post', '2019-01-01 00:00:00' );
$GLOBALS['__posts'][25] = new WP_Post( 25, 'نوشته پیش‌نویس', 'draft', 'post', '2026-10-15 00:00:00' );
$GLOBALS['__posts'][26] = new WP_Post( 26, 'دوره هفتگی', 'publish', 'post', '2021-01-01 00:00:00' );
$GLOBALS['__postmeta'][21] = array( 'views' => 100, '_tara_popular_day' => 2, '_tara_popular_day_bucket' => '2026-10-15', '_tara_popular_week' => 2, '_tara_popular_week_bucket' => '2026-42' );
$GLOBALS['__postmeta'][22] = array( 'views' => 10, '_tara_popular_day' => 8, '_tara_popular_day_bucket' => '2026-10-15', '_tara_popular_week' => 4, '_tara_popular_week_bucket' => '2026-42' );
$GLOBALS['__postmeta'][23] = array( 'views' => 500, '_tara_popular_day' => 900, '_tara_popular_day_bucket' => '2026-10-14', '_tara_popular_week' => 700, '_tara_popular_week_bucket' => '2026-41' );
$GLOBALS['__postmeta'][24] = array( 'views' => 10000 );
$GLOBALS['__postmeta'][25] = array( 'views' => 90000, '_tara_popular_day' => 90000, '_tara_popular_day_bucket' => '2026-10-15' );
$GLOBALS['__postmeta'][26] = array( 'views' => 1, '_tara_popular_week' => 9, '_tara_popular_week_bucket' => '2026-42' );

/* Counters and period boundaries. */
t_popular( 'five supported periods in expected order', array_keys( tara_popular_periods() ) === array( 'day', 'week', 'month', 'year', 'all' ) );
t_popular( 'period labels are Persian', tara_popular_periods()['day']['label'] === 'امروز' && tara_popular_periods()['all']['label'] === 'همه زمان‌ها' );
t_popular( 'period list is whitelisted, unique, and stable', tara_popular_normalize_periods( array( 'all', 'day', 'day', 'unexpected', array( 'week' ) ) ) === array( 'day', 'all' ) );
t_popular( 'limits have safe bounds', tara_popular_normalize_limit( 0, 7 ) === 7 && tara_popular_normalize_limit( 99 ) === 60 && tara_popular_normalize_limit( array() ) === 8 );
t_popular( 'local calendar bucket uses ISO week and year', tara_popular_period_bucket( 'day' ) === '2026-10-15' && tara_popular_period_bucket( 'week' ) === '2026-42' && tara_popular_period_bucket( 'year' ) === '2026' );

$GLOBALS['__postmeta'][90] = array( 'views' => 73 );
t_popular( 'first daily visit starts a real bucket', tara_popular_increment_period( 90, 'day', '2026-10-15' ) === 1 );
t_popular( 'same-bucket visits increment', tara_popular_increment_period( 90, 'day', '2026-10-15' ) === 2 );
t_popular( 'new bucket resets only the period count', tara_popular_increment_period( 90, 'day', '2026-10-16' ) === 1 && get_post_meta( 90, 'views', true ) === 73 );
t_popular( 'all-time period is never synthesized as a counter', tara_popular_increment_period( 90, 'all', 'all' ) === false && get_post_meta( 90, 'views', true ) === 73 );
t_popular( 'period tracking writes current daily weekly monthly yearly buckets', tara_popular_track_periods( 90 ) === array( 'day' => 1, 'week' => 1, 'month' => 1, 'year' => 1 ) && get_post_meta( 90, '_tara_popular_week_bucket', true ) === '2026-42' );
t_popular( 'view signature is stable and post-specific', tara_popular_view_signature( 21 ) === hash_hmac( 'sha256', 'tara-popular-view-v1|1|21', 'popular-test-salt-auth' ) && tara_popular_view_signature( 22 ) !== tara_popular_view_signature( 21 ) );

/* AJAX path for cached pages: updates legacy views without replacing it, and cookies prevent repeats. */
$GLOBALS['__posts'][88] = new WP_Post( 88, 'آهنگ آزمون AJAX', 'publish', 'post' );
$GLOBALS['__postmeta'][88] = array( 'views' => 9 );
$_SERVER['REQUEST_METHOD'] = 'POST';
$_SERVER['REMOTE_ADDR'] = '192.0.2.88';
$GLOBALS['__trans'] = array();
$_POST = array( 'post_id' => '88', 'signature' => 'invalid-signature' );
$GLOBALS['__json'] = null;
try {
	tara_popular_ajax_track_view();
} catch ( RuntimeException $e ) {
}
t_popular( 'AJAX beacon rejects an invalid post signature', isset( $GLOBALS['__json']['success'] ) && ! $GLOBALS['__json']['success'] && 403 === $GLOBALS['__json']['code'] && '' === get_post_meta( 88, '_tara_popular_day', true ) );
$_POST = array( 'post_id' => '88', 'signature' => tara_popular_view_signature( 88 ) );
$_COOKIE = array();
$GLOBALS['__json'] = null;
try {
	tara_popular_ajax_track_view();
} catch ( RuntimeException $e ) {
	/* wp_send_json_success terminates through the test stub. */
}
$first_ajax = isset( $GLOBALS['__json']['success'] ) && $GLOBALS['__json']['success'] && ! empty( $GLOBALS['__json']['data']['periods_counted'] );
t_popular( 'cached-page AJAX records periods without altering legacy views', $first_ajax && get_post_meta( 88, 'views', true ) === 9 && get_post_meta( 88, '_tara_popular_day', true ) === 1 );
$_COOKIE = array(); // Simulate a caller that deliberately omits/clears the public cookie.
$GLOBALS['__json'] = null;
try {
	tara_popular_ajax_track_view();
} catch ( RuntimeException $e ) {
}
$second_ajax = isset( $GLOBALS['__json']['success'] ) && $GLOBALS['__json']['success'] && empty( $GLOBALS['__json']['data']['periods_counted'] );
t_popular( 'server-side IP window blocks repeat period views when the cookie is omitted', $second_ajax && get_post_meta( 88, 'views', true ) === 9 && get_post_meta( 88, '_tara_popular_day', true ) === 1 );
$GLOBALS['__posts'][89] = new WP_Post( 89, 'آهنگ با شمارش خاموش', 'publish', 'post' );
$GLOBALS['__postmeta'][89] = array( 'views' => 12 );
$_COOKIE = array();
$_POST = array( 'post_id' => '89', 'signature' => tara_popular_view_signature( 89 ) );
add_filter( 'taranehyar_count_views', '__return_false' );
$GLOBALS['__json'] = null;
try {
	tara_popular_ajax_track_view();
} catch ( RuntimeException $e ) {
}
$disabled_ajax = isset( $GLOBALS['__json']['success'] ) && $GLOBALS['__json']['success'] && empty( $GLOBALS['__json']['data']['periods_counted'] );
t_popular( 'existing count-views kill switch disables period counter', $disabled_ajax && get_post_meta( 89, 'views', true ) === 12 && '' === get_post_meta( 89, '_tara_popular_day', true ) );
unset( $GLOBALS['__hooks']['taranehyar_count_views'] );

/* Query semantics: visits in this bucket, not publication dates or old bucket totals. */
$day_args = tara_popular_query_args( 'day', 2 );
$all_args = tara_popular_query_args( 'all', 2 );
t_popular( 'daily query filters the actual day bucket, without publish-date query', $day_args['meta_key'] === '_tara_popular_day' && $day_args['meta_query'][0]['value'] === '2026-10-15' && ! isset( $day_args['date_query'] ) );
t_popular( 'all-time query preserves legacy views and has no fake period bucket', $all_args['meta_key'] === 'views' && ! isset( $all_args['meta_query'] ) );
$day_query = tara_popular_query( 'day', 2 );
$day_ids = array_map( function ( $post ) { return (int) $post->ID; }, $day_query->posts );
t_popular( 'daily ranking excludes old buckets and drafts, orders by period views', $day_ids === array( 22, 21 ) );
$all_query = tara_popular_query( 'all', 2 );
$all_ids = array_map( function ( $post ) { return (int) $post->ID; }, $all_query->posts );
t_popular( 'all-time ranking uses existing views regardless of post age', $all_ids === array( 24, 23 ) );
$cached_day_query = tara_popular_query( 'day', 2 );
t_popular( 'cached ID result retains ranking order', array_map( function ( $post ) { return (int) $post->ID; }, $cached_day_query->posts ) === array( 22, 21 ) );
$week_query = tara_popular_query( 'week', 3 );
t_popular( 'weekly ranking excludes prior ISO week', array_map( function ( $post ) { return (int) $post->ID; }, $week_query->posts ) === array( 26, 22, 21 ) );

/* Admin controls and آهنگ‌بان sidebar markup. */
$GLOBALS['__ot']['index_pv'] = 'off';
t_popular( 'home popularity section has a real master toggle', ! tara_popular_home_enabled() );
$GLOBALS['__ot']['index_pv'] = 'on';
$GLOBALS['__ot']['index_pv_day'] = 'off';
$GLOBALS['__ot']['index_pv_week'] = 'on';
$GLOBALS['__ot']['index_pv_all'] = 'off';
t_popular( 'home settings selectively enable periods', tara_popular_home_periods() === array( 'week', 'month', 'year' ) );
$GLOBALS['__ot']['index_pv_day'] = 'on';
$GLOBALS['__ot']['index_pv_all'] = 'on';
$GLOBALS['__ot']['index_pv_default'] = 'week';
$GLOBALS['__ot']['index_pt'] = '<عنوان آهنگ‌بان>';
$GLOBALS['__ot']['index_nm'] = 5;
$GLOBALS['__is_front'] = true;
$home_html = tara_popular_home_section();
t_popular( 'home renders accessible period tabs and configured title/default', strpos( $home_html, '&lt;عنوان آهنگ‌بان&gt;' ) !== false && strpos( $home_html, 'data-active-period="week"' ) !== false && strpos( $home_html, 'role="tablist"' ) !== false );
t_popular( 'home puts its single card list inside the responsive song-list wrapper', substr_count( $home_html, 'class="song_boxs_posts tara-popular__home-posts"' ) === 1 && substr_count( $home_html, '<ul class="tara-popular__home-list"' ) === 1 );
t_popular( 'home renders one period list and hides all other period panels initially', substr_count( $home_html, 'data-tara-popular-panel' ) === 5 && substr_count( $home_html, ' hidden>' ) === 4 );

$position_choices = tara_popular_home_position_choices();
$position_values = array_map( function ( $choice ) { return $choice['value']; }, $position_choices );
$position_labels = implode( ' ', array_map( function ( $choice ) { return $choice['label']; }, $position_choices ) );
t_popular( 'home position options keep the current slot and add two safe alternatives', $position_values === array( 'before_new', 'after_new', 'bottom' ) );
t_popular( 'home position labels contain no hamza marks', 1 !== preg_match( '/[ءأؤإئٕٔ]/u', $position_labels ) );
unset( $GLOBALS['__ot']['index_pv_position'] );
t_popular( 'home position defaults to the existing after-latest slot', tara_popular_home_position() === 'after_new' );
$GLOBALS['__ot']['index_pv_position'] = 'bottom';
t_popular( 'home position accepts a supported placement', tara_popular_home_position() === 'bottom' );
$GLOBALS['__ot']['index_pv_position'] = array( 'invalid' );
t_popular( 'invalid home positions safely fall back to the existing slot', tara_popular_home_position() === 'after_new' );
$GLOBALS['__ot']['index_pv_position'] = 'before_new';
$placed_html = tara_popular_home_render_at( 'before_new' );
t_popular( 'selected home position renders one jump target and one section', strpos( $placed_html, 'id="popular-songs"' ) !== false && substr_count( $placed_html, 'class="song_boxs tara-popular-home"' ) === 1 );
t_popular( 'home position renderer blocks duplicate period sections', '' === tara_popular_home_render_at( 'after_new' ) && '' === tara_popular_home_render_at( 'bottom' ) );

$widget = new tarlanweb_ir_popular();
$settings = $widget->update(
	array(
		'title' => '<b>برگزیده</b>',
		'post_numbers' => 99,
		'periods' => array( 'all', 'week', 'bad' ),
		'default_period' => 'week',
		'targets' => 'on',
	),
	array()
);
t_popular( 'widget options sanitize title, count, ranges and target', $settings['title'] === 'برگزیده' && $settings['post_numbers'] === 60 && $settings['periods'] === array( 'week', 'all' ) && $settings['default_period'] === 'week' && $settings['targets'] === 'on' );
ob_start();
$widget->form( $settings );
$form_html = (string) ob_get_clean();
t_popular( 'widget admin form exposes range checkboxes and the initial-tab selector', strpos( $form_html, 'periods][]' ) !== false && strpos( $form_html, 'default_period' ) !== false && strpos( $form_html, 'post_numbers' ) !== false );
ob_start();
$widget->widget(
	array( 'before_widget' => '<aside>', 'after_widget' => '</aside>', 'before_title' => '<h3>', 'after_title' => '</h3>' ),
	$settings
);
$widget_html = (string) ob_get_clean();
t_popular( 'sidebar widget honors its selected default period and new-tab option', strpos( $widget_html, 'data-context="sidebar"' ) !== false && strpos( $widget_html, 'data-active-period="week"' ) !== false && strpos( $widget_html, 'target="_blank" rel="noopener noreferrer"' ) !== false );

$pass = 0;
$fail = 0;
foreach ( $GLOBALS['__popular_results'] as $result ) {
	echo ( $result[1] ? 'PASS ' : 'FAIL ' ) . $result[0] . "\n";
	$result[1] ? ++$pass : ++$fail;
}
echo 'RESULT pass=' . $pass . ' fail=' . $fail . "\n";
