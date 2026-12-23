<?php 
function rkianosh_load_widget(){ register_widget( 'tarlanweb_ir_newp' ); }
add_action( 'widgets_init', 'rkianosh_load_widget' ); 
class tarlanweb_ir_newp extends WP_Widget {
function __construct() {
parent::__construct(
'tarlanweb_ir_newp', '(اختصاصی) جدیدترین مطالب', 
array('description' => 'ابزارک نمایش جدیدترین مطالب با تصویر شاخص') 
);
}
// Creating widget front-end
public function widget( $args, $instance ) {
$title = apply_filters( 'widget_title', isset( $instance['title'] ) ? $instance['title'] : '' );
$post_numbers = apply_filters( 'widget_numbers', isset( $instance['post_numbers'] ) ? $instance['post_numbers'] : 7 );
$targets = ! empty( $instance['targets'] ) ? 'true' : 'false';
// before and after widget arguments are defined by themes
echo $args['before_widget'];
if ( ! empty( $title ) )
echo $args['before_title'] . esc_html( $title ) . $args['after_title']; // v4.0.0 — عنوانِ ویجت escape می‌شود
?>
<?php global $post;
$tara_widget_current = is_singular() ? (int) get_queried_object_id() : 0;
$arms = array(
'post_type' => 'post',
'posts_per_page' => $post_numbers,'ignore_sticky_posts' => 1,
'orderby' => 'date',
'order' => 'DESC',
'post_status' => 'publish',
'no_found_rows' => true,
);
if ( function_exists( 'tara_release_date_order_args' ) ) {
$arms = tara_release_date_order_args( $arms, 'DESC' );
}
$tara_wq = new WP_Query($arms); if($tara_wq->have_posts()) : ?>
<ul>
<?php while ($tara_wq->have_posts()) : $tara_wq->the_post(); $post_id = $tara_wq->post->ID; ?>
<li><a href="<?php the_permalink(); ?>">
<div class="tara-thumb-box"><?php if($tara_widget_current && isset($post->ID) && $tara_widget_current === (int) $post->ID){ ?><i class="inactive_box_cir"></i><?php } ?>
<?php if(has_post_thumbnail()){
the_post_thumbnail('thumb3',array('alt'=>''.get_the_title(),'title'=>''.get_the_title().'')); } else { ?>
<img src="<?php bloginfo('template_url');?>/images/nomusics.jpg" width="60" height="60" alt="تصویر پیدا نشد" title="تصویر پیدا نشد"><?php } ?></div>
<?php $artist=get_post_meta(get_the_ID(),'artist',true); $track=get_post_meta(get_the_ID(),'song',true);
if(isset($artist) && !empty($artist)){?> <span class="song_artists"> <?php echo esc_html($artist); ?> </span> <span> <?php echo esc_html($track); ?> </span> <?php } else{ the_title(''); } ?>	
</a></li>
<?php endwhile; ?>
</ul>
<?php endif; wp_reset_postdata(); ?>
<?php
echo $args['after_widget'];
}
public function form( $instance ) {
if ( isset( $instance[ 'title' ] ) ) {
$title = $instance[ 'title' ];
}
else {
$title = __( 'جدیدترین موسیقی ها', 'tarlanweb_ir_newp_domain' );
}
if ( isset( $instance[ 'post_numbers' ] ) ) {
$post_numbers = $instance[ 'post_numbers' ];
}
else {
$post_numbers = __( '7', 'tarlanweb_ir_newp_domain' );
}
?>
<p>
<label for="<?php echo $this->get_field_id( 'title' ); ?>">عنوان: </label> 
<input class="widefat" id="<?php echo $this->get_field_id( 'title' ); ?>" name="<?php echo $this->get_field_name( 'title' ); ?>" type="text" value="<?php echo esc_attr( $title ); ?>" />
</p>
<p>
<label for="<?php echo $this->get_field_id( 'post_numbers' ); ?>">تعداد مطالب قابل نمایش:</label> 
<input class="widefat" id="<?php echo $this->get_field_id( 'post_numbers' ); ?>" name="<?php echo $this->get_field_name( 'post_numbers' ); ?>" type="text" value="<?php echo esc_attr( $post_numbers ); ?>" />
</p>
<p>
<input class="checkbox" type="checkbox" <?php checked( $instance[ 'targets' ], 'on' ); ?> id="<?php echo $this->get_field_id( 'targets' ); ?>" name="<?php echo $this->get_field_name( 'targets' ); ?>"/> 
<label for="<?php echo $this->get_field_id( 'targets' ); ?>">باز شدن لینک در تب جدید</label>
</p>
<?php 
}
public function update($new_instance,$old_instance){
$instance = array();
$instance['title'] = ( ! empty( $new_instance['title'] ) ) ? strip_tags( $new_instance['title'] ) : '';
$instance['post_numbers'] = ( ! empty( $new_instance['post_numbers'] ) ) ? strip_tags( $new_instance['post_numbers'] ) : '';
$instance[ 'targets' ] = $new_instance[ 'targets' ];
return $instance;
}
}
// end ne post by thumbnail
function tarlanweb_load_widget(){register_widget('tarlanweb_ir_popular');}
add_action( 'widgets_init', 'tarlanweb_load_widget'); 
class tarlanweb_ir_popular extends WP_Widget {
	public function __construct() {
		parent::__construct(
			'tarlanweb_ir_popular',
			'(اختصاصی) بهترین‌های دوره‌ای (بازدید)',
			array( 'description' => 'آهنگ‌های محبوب روز، هفته، ماه، سال و همهٔ زمان‌ها بر اساس بازدید' )
		);
	}

	/** نمایش تب‌های محبوبیت در سایدبار انتخاب‌شده. */
	public function widget( $args, $instance ) {
		if ( ! function_exists( 'tara_popular_render_switcher' ) ) {
			return;
		}
		$title = apply_filters( 'widget_title', isset( $instance['title'] ) && is_scalar( $instance['title'] ) ? $instance['title'] : 'محبوب‌ترین آهنگ‌ها' );
		$periods = array_key_exists( 'periods', $instance )
			? tara_popular_normalize_periods( $instance['periods'] )
			: array_keys( tara_popular_periods() );
		$post_numbers = apply_filters( 'widget_numbers', isset( $instance['post_numbers'] ) ? $instance['post_numbers'] : 7 );
		$limit = tara_popular_normalize_limit( $post_numbers, 7 );
		$active = isset( $instance['default_period'] ) && is_scalar( $instance['default_period'] ) ? sanitize_key( $instance['default_period'] ) : 'day';
		if ( ! in_array( $active, $periods, true ) ) {
			$active = isset( $periods[0] ) ? $periods[0] : 'day';
		}
		$before_widget = isset( $args['before_widget'] ) ? $args['before_widget'] : '';
		$after_widget  = isset( $args['after_widget'] ) ? $args['after_widget'] : '';
		echo $before_widget; // phpcs:ignore WordPress.Security.EscapeOutput -- wrapper از تنظیمات وردپرس است.
		if ( '' !== trim( (string) $title ) ) {
			$before_title = isset( $args['before_title'] ) ? $args['before_title'] : '';
			$after_title  = isset( $args['after_title'] ) ? $args['after_title'] : '';
			echo $before_title . esc_html( $title ) . $after_title; // phpcs:ignore WordPress.Security.EscapeOutput -- wrapper از تنظیمات وردپرس است.
		}
		if ( ! empty( $periods ) ) {
			echo tara_popular_render_switcher(
				array(
					'periods'  => $periods,
					'active'   => $active,
					'limit'    => $limit,
					'context'  => 'sidebar',
					'new_tab'  => ! empty( $instance['targets'] ),
				)
			); // phpcs:ignore WordPress.Security.EscapeOutput -- خروجی HTML داخلیِ قالب.
		} else {
			echo '<p class="tara-popular__empty">برای نمایش ابزارک، دست‌کم یک بازه را انتخاب کنید.</p>';
		}
		echo $after_widget; // phpcs:ignore WordPress.Security.EscapeOutput -- wrapper از تنظیمات وردپرس است.
	}

	/** کنترل عنوان، تعداد، دوره‌ها و تب آغازین در ابزارک‌های وردپرس. */
	public function form( $instance ) {
		$title = isset( $instance['title'] ) && is_scalar( $instance['title'] ) ? (string) $instance['title'] : 'محبوب‌ترین آهنگ‌ها';
		$limit = tara_popular_normalize_limit( isset( $instance['post_numbers'] ) ? $instance['post_numbers'] : 7, 7 );
		$periods = array_key_exists( 'periods', $instance )
			? tara_popular_normalize_periods( $instance['periods'] )
			: array_keys( tara_popular_periods() );
		$active = isset( $instance['default_period'] ) && is_scalar( $instance['default_period'] ) ? sanitize_key( $instance['default_period'] ) : 'day';
		if ( ! in_array( $active, $periods, true ) ) {
			$active = isset( $periods[0] ) ? $periods[0] : 'day';
		}
		$all_periods = tara_popular_periods();
		?>
		<p>
			<label for="<?php echo esc_attr( $this->get_field_id( 'title' ) ); ?>">عنوان:</label>
			<input class="widefat" id="<?php echo esc_attr( $this->get_field_id( 'title' ) ); ?>" name="<?php echo esc_attr( $this->get_field_name( 'title' ) ); ?>" type="text" value="<?php echo esc_attr( $title ); ?>">
		</p>
		<p>
			<label for="<?php echo esc_attr( $this->get_field_id( 'post_numbers' ) ); ?>">تعداد آهنگ در هر بازه (۱ تا ۶۰):</label>
			<input class="tiny-text" id="<?php echo esc_attr( $this->get_field_id( 'post_numbers' ) ); ?>" name="<?php echo esc_attr( $this->get_field_name( 'post_numbers' ) ); ?>" type="number" min="1" max="60" step="1" value="<?php echo esc_attr( $limit ); ?>">
		</p>
		<fieldset>
			<legend>بازه‌های قابل نمایش:</legend>
			<?php foreach ( $all_periods as $period => $config ) { $field_id = $this->get_field_id( 'periods_' . $period ); ?>
				<label for="<?php echo esc_attr( $field_id ); ?>" style="display:block;margin:4px 0">
					<input type="checkbox" id="<?php echo esc_attr( $field_id ); ?>" name="<?php echo esc_attr( $this->get_field_name( 'periods' ) ); ?>[]" value="<?php echo esc_attr( $period ); ?>" <?php checked( in_array( $period, $periods, true ) ); ?>>
					<?php echo esc_html( $config['label'] ); ?>
				</label>
			<?php } ?>
		</fieldset>
		<p>
			<label for="<?php echo esc_attr( $this->get_field_id( 'default_period' ) ); ?>">تب آغازین:</label>
			<select class="widefat" id="<?php echo esc_attr( $this->get_field_id( 'default_period' ) ); ?>" name="<?php echo esc_attr( $this->get_field_name( 'default_period' ) ); ?>">
				<?php foreach ( $all_periods as $period => $config ) { ?>
					<option value="<?php echo esc_attr( $period ); ?>" <?php selected( $active, $period ); ?>><?php echo esc_html( $config['label'] ); ?></option>
				<?php } ?>
			</select>
			<span class="description">ترتیب تب‌ها ثابت است؛ این گزینه تعیین می‌کند کدام بازه ابتدا باز شود.</span>
		</p>
		<p>
			<label for="<?php echo esc_attr( $this->get_field_id( 'targets' ) ); ?>">
				<input class="checkbox" type="checkbox" id="<?php echo esc_attr( $this->get_field_id( 'targets' ) ); ?>" name="<?php echo esc_attr( $this->get_field_name( 'targets' ) ); ?>" <?php checked( ! empty( $instance['targets'] ) ); ?>>
				باز شدن آهنگ در تب جدید
			</label>
		</p>
		<?php
	}

	/** ذخیرهٔ فقط مقادیرِ مجاز ابزارک. */
	public function update( $new_instance, $old_instance ) {
		$instance = array();
		$instance['title'] = isset( $new_instance['title'] ) && is_scalar( $new_instance['title'] ) ? sanitize_text_field( $new_instance['title'] ) : '';
		$instance['post_numbers'] = tara_popular_normalize_limit( isset( $new_instance['post_numbers'] ) ? $new_instance['post_numbers'] : 7, 7 );
		$instance['periods'] = tara_popular_normalize_periods( isset( $new_instance['periods'] ) ? $new_instance['periods'] : array() );
		$instance['default_period'] = isset( $new_instance['default_period'] ) && is_scalar( $new_instance['default_period'] )
			? sanitize_key( $new_instance['default_period'] )
			: 'day';
		if ( ! in_array( $instance['default_period'], array_keys( tara_popular_periods() ), true ) ) {
			$instance['default_period'] = 'day';
		}
		$instance['targets'] = ! empty( $new_instance['targets'] ) ? 'on' : '';
		return $instance;
	}
}
// end tabs1
function rknos_lod_wigt(){ register_widget( 'tarlanweb_ir_rand' ); }
add_action( 'widgets_init', 'rknos_lod_wigt' ); 
class tarlanweb_ir_rand extends WP_Widget {
function __construct() {
parent::__construct(
'tarlanweb_ir_rand', '(اختصاصی) مطالب تصادفی', 
array('description' => 'ابزارک نمایش مطالب تصادفی با تصویر شاخص') 
);
}
// Creating widget front-end
public function widget( $args, $instance ) {
$title = apply_filters( 'widget_title', isset( $instance['title'] ) ? $instance['title'] : '' );
$post_numbers = apply_filters( 'widget_numbers', isset( $instance['post_numbers'] ) ? $instance['post_numbers'] : 7 );
$targets = ! empty( $instance['targets'] ) ? 'true' : 'false';
// before and after widget arguments are defined by themes
echo $args['before_widget'];
if ( ! empty( $title ) )
echo $args['before_title'] . esc_html( $title ) . $args['after_title']; // v4.0.0 — عنوانِ ویجت escape می‌شود
?>
<?php global $post;
$tara_widget_current = is_singular() ? (int) get_queried_object_id() : 0;
$arms = array(
'post_type' => 'post',
'posts_per_page' => $post_numbers,'ignore_sticky_posts' => 1,
'orderby' => 'rand',
'order' => 'DESC',
'post_status' => 'publish',
);
$tara_wq = new WP_Query($arms); if($tara_wq->have_posts()) : ?>
<ul>
<?php while ($tara_wq->have_posts()) : $tara_wq->the_post(); $post_id = $tara_wq->post->ID; ?>
<li><a href="<?php the_permalink(); ?>">
<div class="tara-thumb-box"><?php if($tara_widget_current && isset($post->ID) && $tara_widget_current === (int) $post->ID){ ?><i class="inactive_box_cir"></i><?php } ?>
<?php if(has_post_thumbnail()){
the_post_thumbnail('thumb3',array('alt'=>''.get_the_title(),'title'=>''.get_the_title().'')); } else { ?>
<img src="<?php bloginfo('template_url');?>/images/nomusics.jpg" width="60" height="60" alt="تصویر پیدا نشد" title="تصویر پیدا نشد"><?php } ?></div>
<?php $artist=get_post_meta(get_the_ID(),'artist',true); $track=get_post_meta(get_the_ID(),'song',true);
if(isset($artist) && !empty($artist)){?> <span class="song_artists"> <?php echo esc_html($artist); ?> </span> <span> <?php echo esc_html($track); ?> </span> <?php } else{ the_title(''); } ?>	
</a></li>
<?php endwhile; ?>
</ul>
<?php endif; wp_reset_postdata(); ?>
<?php
echo $args['after_widget'];
}
public function form( $instance ) {
if ( isset( $instance[ 'title' ] ) ) {
$title = $instance[ 'title' ];
}
else {
$title = __( 'مطالب تصادفی', 'tarlanweb_ir_rand_domain' );
}
if ( isset( $instance[ 'post_numbers' ] ) ) {
$post_numbers = $instance[ 'post_numbers' ];
}
else {
$post_numbers = __( '7', 'tarlanweb_ir_rand_domain' );
}
?>
<p>
<label for="<?php echo $this->get_field_id( 'title' ); ?>">عنوان: </label> 
<input class="widefat" id="<?php echo $this->get_field_id( 'title' ); ?>" name="<?php echo $this->get_field_name( 'title' ); ?>" type="text" value="<?php echo esc_attr( $title ); ?>" />
</p>
<p>
<label for="<?php echo $this->get_field_id( 'post_numbers' ); ?>">تعداد مطالب قابل نمایش:</label> 
<input class="widefat" id="<?php echo $this->get_field_id( 'post_numbers' ); ?>" name="<?php echo $this->get_field_name( 'post_numbers' ); ?>" type="text" value="<?php echo esc_attr( $post_numbers ); ?>" />
</p>
<p>
<input class="checkbox" type="checkbox" <?php checked( $instance[ 'targets' ], 'on' ); ?> id="<?php echo $this->get_field_id( 'targets' ); ?>" name="<?php echo $this->get_field_name( 'targets' ); ?>"/> 
<label for="<?php echo $this->get_field_id( 'targets' ); ?>">باز شدن لینک در تب جدید</label>
</p>
<?php 
}
public function update($new_instance,$old_instance){
$instance = array();
$instance['title'] = ( ! empty( $new_instance['title'] ) ) ? strip_tags( $new_instance['title'] ) : '';
$instance['post_numbers'] = ( ! empty( $new_instance['post_numbers'] ) ) ? strip_tags( $new_instance['post_numbers'] ) : '';
$instance[ 'targets' ] = $new_instance[ 'targets' ];
return $instance;
}
}
// end random post by thumbnail