<?php
/**
 * Regression tests for OptionTree deserialization and admin write guards.
 * Run with: node tools/php-test.mjs tests/run-option-tree-security.php
 */
require __DIR__ . '/stubs-wp.php';

define( 'OT_VERSION', '2.6.0' );
define( 'OT_ALLOW_UNFILTERED_HTML', false );
function wp_die( $message = '', $title = '', $args = array() ) {
	throw new RuntimeException( 'wp_die' );
}
if ( ! function_exists( '__' ) ) {
	function __( $text, $domain = null ) { return $text; }
}
if ( ! function_exists( 'get_template' ) ) {
	function get_template() { return 'taranehyar'; }
}
if ( ! function_exists( 'ot_layouts_id' ) ) {
	function ot_layouts_id() { return 'option_tree_layouts'; }
}
if ( ! function_exists( 'get_posts' ) ) {
	function get_posts( $args = array() ) { return isset( $GLOBALS['__option_type_posts'] ) ? $GLOBALS['__option_type_posts'] : array(); }
}
if ( ! function_exists( 'selected' ) ) {
	function selected( $selected, $current = true, $echo = true ) {
		$result = is_scalar( $selected ) && is_scalar( $current ) && (string) $selected === (string) $current ? ' selected="selected"' : '';
		if ( $echo ) { echo $result; }
		return $result;
	}
}
if ( ! function_exists( 'wp_get_attachment_image_src' ) ) {
	function wp_get_attachment_image_src( $id, $size = 'thumbnail' ) {
		return isset( $GLOBALS['__option_type_image_src'] ) ? array( $GLOBALS['__option_type_image_src'] ) : false;
	}
}
require '/tmp/theme/inc/option-tree/includes/ot-functions-admin.php';
require '/tmp/theme/inc/option-tree/includes/ot-settings-api.php';
require '/tmp/theme/inc/option-tree/includes/ot-meta-box-api.php';
require '/tmp/theme/inc/option-tree/includes/ot-functions-option-types.php';
require '/tmp/theme/inc/option-tree/ot-loader.php';

$PASS = 0;
$FAIL = 0;
function ot_security_test( $name, $condition ) {
	global $PASS, $FAIL;
	if ( $condition ) {
		$PASS++;
		echo "PASS $name\n";
	} else {
		$FAIL++;
		echo "FAIL $name\n";
	}
}

class OT_Security_Unserialize_Probe {
	public static $wakeup_count = 0;
	public function __wakeup() {
		self::$wakeup_count++;
	}
}

$plain = array( 'color' => '#123456', 'nested' => array( 'enabled' => true, 'count' => 3, 'empty' => null ) );
$decoded_plain = ot_safe_unserialize( base64_encode( serialize( $plain ) ) );
ot_security_test( 'bounded decoder accepts normal nested theme-option arrays', $plain === $decoded_plain );
ot_security_test( 'decoder rejects malformed base64 and serialized payloads', false === ot_safe_unserialize( '%%%not-base64%%%' ) && false === ot_safe_unserialize( base64_encode( 'not serialized' ) ) );

$object_payload = base64_encode( serialize( array( 'payload' => new OT_Security_Unserialize_Probe() ) ) );
$object_result = ot_safe_unserialize( $object_payload );
ot_security_test( 'object payloads are rejected without invoking wakeup hooks', false === $object_result && 0 === OT_Security_Unserialize_Probe::$wakeup_count );

$serialized_default = serialize( $plain );
ot_security_test( 'legacy serialized array defaults remain supported', $plain === ot_safe_maybe_unserialize( $serialized_default ) );
ot_security_test( 'serialized array defaults still populate missing values', $plain === ot_filter_std_value( '', $serialized_default ) );
$unsafe_default = serialize( array( 'payload' => new OT_Security_Unserialize_Probe() ) );
$unsafe_default_result = ot_safe_maybe_unserialize( $unsafe_default );
ot_security_test( 'serialized defaults reject objects without invoking wakeup hooks', false === $unsafe_default_result && 0 === OT_Security_Unserialize_Probe::$wakeup_count );
ot_security_test( 'plain default strings retain their original value', 'ordinary text' === ot_safe_maybe_unserialize( 'ordinary text' ) );
ot_security_test( 'malformed serialized-looking defaults remain harmless text', 'a:invalid' === ot_safe_maybe_unserialize( 'a:invalid' ) );

$layout_markup = ot_layout_view( 'layout-safe', 'snapshot" onfocus="alert(1)', '' );
ot_security_test(
	'layout snapshot data is escaped before entering the hidden input attribute',
	false !== strpos( $layout_markup, 'value="snapshot&quot; onfocus=&quot;alert(1)"' ) && false === strpos( $layout_markup, 'value="snapshot" onfocus=' )
);
$GLOBALS['__options']['option_tree_layouts'] = array(
	'active_layout' => '"><script>alert(2)</script>',
	'"> <script>alert(2)</script>' => 'payload" onfocus="alert(2)',
);
ob_start();
ot_theme_options_layouts_form();
$layout_form_markup = ob_get_clean();
ot_security_test(
	'layout form escapes imported layout keys and snapshot values',
	false !== strpos( $layout_form_markup, 'name="option_tree_layouts[&quot;&gt; &lt;script&gt;alert(2)&lt;/script&gt;]"' )
		&& false !== strpos( $layout_form_markup, 'value="payload&quot; onfocus=&quot;alert(2)"' )
		&& false === strpos( $layout_form_markup, 'value="payload" onfocus=' )
);

$GLOBALS['__option_type_posts'] = array( new WP_Post( 901, '<script>alert(1)</script>' ) );
$type_args = array(
	'field_id'       => 'test-field',
	'field_name'     => 'test_option',
	'field_value'    => array(),
	'field_desc'     => '',
	'field_std'      => '',
	'field_class'    => 'field" onmouseover="alert(1)',
	'field_post_type'=> 'post',
);
$post_title_markup = '';
foreach ( array( 'ot_type_custom_post_type_checkbox', 'ot_type_custom_post_type_select', 'ot_type_page_checkbox', 'ot_type_page_select', 'ot_type_post_checkbox', 'ot_type_post_select' ) as $option_type ) {
	ob_start();
	call_user_func( $option_type, $type_args );
	$post_title_markup .= ob_get_clean();
}
ot_security_test(
	'OptionTree post and page selectors escape untrusted titles and CSS classes',
	6 === substr_count( $post_title_markup, '&lt;script&gt;alert(1)&lt;/script&gt;' )
		&& false !== strpos( $post_title_markup, 'field&quot; onmouseover=&quot;alert(1)' )
		&& false === strpos( $post_title_markup, '<script>' )
		&& false === strpos( $post_title_markup, 'class="option-tree-ui-select field" onmouseover=' )
);
$GLOBALS['__option_type_image_src'] = 'https://example.test/photo.jpg" onerror="alert(1)';
$type_args['field_value'] = '901';
ob_start();
ot_type_gallery( $type_args );
$gallery_markup = ob_get_clean();
ot_security_test(
	'OptionTree gallery escapes attachment URLs and skips invalid thumbnail results',
	false !== strpos( $gallery_markup, 'src="https://example.test/photo.jpg%22 onerror=%22alert(1)"' )
		&& false === strpos( $gallery_markup, 'src="https://example.test/photo.jpg" onerror=' )
);

$too_deep = 'leaf';
for ( $i = 0; $i < 70; $i++ ) {
	$too_deep = array( $too_deep );
}
ot_security_test( 'decoder rejects deeply nested serialized input', false === ot_safe_unserialize( base64_encode( serialize( $too_deep ) ) ) );
ot_security_test( 'decoder rejects oversized encoded input before parsing', false === ot_safe_unserialize( str_repeat( 'A', 4194305 ) ) );

$_POST = array( 'option_tree_settings_nonce' => 'good' );
$GLOBALS['__caps']['edit_theme_options'] = false;
ot_security_test( 'OptionTree settings writes fail without the page capability', ! ot_admin_request_valid( 'option_tree_settings_nonce', 'option_tree_settings_form' ) );
$GLOBALS['__caps']['edit_theme_options'] = true;
ot_security_test( 'OptionTree settings writes require and accept a valid form nonce', ot_admin_request_valid( 'option_tree_settings_nonce', 'option_tree_settings_form' ) );
$_POST['option_tree_settings_nonce'] = 'invalid';
ot_security_test( 'OptionTree settings writes reject an invalid form nonce', ! ot_admin_request_valid( 'option_tree_settings_nonce', 'option_tree_settings_form' ) );

$authorize_ajax = new ReflectionMethod( $GLOBALS['ot_loader'], 'ajax_authorize' );
$authorize_ajax->setAccessible( true );
$_POST['nonce'] = 'good';
$GLOBALS['__caps']['edit_theme_options'] = false;
$ajax_denied = false;
try {
	$authorize_ajax->invoke( $GLOBALS['ot_loader'], 0 );
} catch ( RuntimeException $e ) {
	$ajax_denied = 'wp_die' === $e->getMessage();
}
ot_security_test( 'OptionTree settings AJAX rejects users without theme-options capability', $ajax_denied );
$GLOBALS['__caps']['edit_theme_options'] = true;
$ajax_allowed = true;
try {
	$authorize_ajax->invoke( $GLOBALS['ot_loader'], 0 );
} catch ( RuntimeException $e ) {
	$ajax_allowed = false;
}
ot_security_test( 'OptionTree settings AJAX accepts an authorized settings editor', $ajax_allowed );
$GLOBALS['__caps']['edit_theme_options'] = false;
$GLOBALS['__caps']['edit_post'] = true;
$meta_box_allowed = true;
try {
	$authorize_ajax->invoke( $GLOBALS['ot_loader'], 52 );
} catch ( RuntimeException $e ) {
	$meta_box_allowed = false;
}
ot_security_test( 'OptionTree list AJAX uses edit-post capability for its target post', $meta_box_allowed );
unset( $GLOBALS['__caps']['edit_post'] );

$GLOBALS['__is_admin'] = true;
$meta_box = new OT_Meta_Box( array(
	'id'       => 'ot_security_box',
	'title'    => 'Security test',
	'pages'    => array( 'post' ),
	'context'  => 'normal',
	'priority' => 'default',
	'fields'   => array( array( 'id' => 'security_field', 'type' => 'text' ) ),
) );
$GLOBALS['__caps']['edit_post'] = true;
$meta_post = new stdClass();
$meta_post->post_type = 'post';
$_POST = array( 'post_type' => 'post', 'security_field' => 'forged-without-nonce' );
$meta_box->save_meta_box( 88, $meta_post );
ot_security_test( 'OptionTree metabox refuses values when its form nonce is missing', '' === get_post_meta( 88, 'security_field', true ) );
$_POST['ot_security_box_nonce'] = 'good';
$_POST['security_field'] = 'saved-with-valid-nonce';
$meta_box->save_meta_box( 88, $meta_post );
ot_security_test( 'OptionTree metabox still saves values with a valid nonce and edit capability', 'saved-with-valid-nonce' === get_post_meta( 88, 'security_field', true ) );
unset( $GLOBALS['__caps']['edit_post'] );

$settings = new OT_Settings( array(
	array(
		'id'    => 'ot_security_fixture',
		'pages' => array(
			array( 'menu_slug' => 'ot-security-fixture', 'capability' => 'edit_theme_options' ),
		),
	),
) );
$wp_settings_fields = array(
	'ot-security-fixture' => array(
		'security' => array(
			array(
				'id'       => 'field" autofocus="autofocus',
				'title'    => '<script>alert(1)</script>',
				'callback' => function ( $args ) {},
				'args'     => array(
					'type'      => 'text',
					'class'     => 'field" onclick="alert(1)',
					'condition' => 'visible" onfocus="alert(1)',
					'operator'  => 'and',
				),
			),
		),
	),
);
ob_start();
$settings->do_settings_fields( 'ot-security-fixture', 'security' );
$settings_markup = ob_get_clean();
ot_security_test(
	'OptionTree settings fields escape stored IDs, classes, conditions, and titles',
	false !== strpos( $settings_markup, 'data-condition="visible&quot; onfocus=&quot;alert(1)"' )
		&& false !== strpos( $settings_markup, 'field&quot;-wrap onclick=&quot;alert(1)-wrap' )
		&& false !== strpos( $settings_markup, '&lt;script&gt;alert(1)&lt;/script&gt;' )
		&& false === strpos( $settings_markup, '<script>' )
);
$_POST = array( 'option_tree_reset_nonce' => 'good' );
$_GET = array( 'page' => 'ot-security-fixture' );
$GLOBALS['__options']['ot_security_fixture'] = array( 'keep' => true );
$GLOBALS['__caps']['edit_theme_options'] = false;
$settings->reset_options();
ot_security_test( 'reset handler does not delete options without page capability', isset( $GLOBALS['__options']['ot_security_fixture'] ) );
$GLOBALS['__caps']['edit_theme_options'] = true;
$settings->reset_options();
ot_security_test( 'reset handler still resets options for an authorized page user', ! isset( $GLOBALS['__options']['ot_security_fixture'] ) );

printf( "RESULT pass=%d fail=%d\n", $PASS, $FAIL );
exit( $FAIL ? 1 : 0 );
