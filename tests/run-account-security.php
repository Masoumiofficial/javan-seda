<?php
/** Regression checks for login-code disclosure and proxy-derived rate-limit identities. */
require __DIR__ . '/stubs-wp.php';
define( 'WP_ENVIRONMENT_TYPE', 'production' );
define( 'TARA_TRUSTED_PROXIES', array( '10.0.0.0/8', '2001:db8::/32' ) );
function wp_salt( $scheme = 'auth' ) { return 'account-test-salt-' . $scheme; }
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

$pass = 0;
$fail = 0;
function account_security_test( $name, $ok ) {
	global $pass, $fail;
	echo ( $ok ? 'PASS ' : 'FAIL ' ) . $name . "\n";
	if ( $ok ) { ++$pass; } else { ++$fail; }
}
function account_security_option( $key, $value ) {
	$GLOBALS['__options']['option_tree']['account_' . $key] = $value;
}

$GLOBALS['__trans'] = array();
$limit_ok = tara_acc_throttle( 'atomic-test', 2, 60 ) && tara_acc_throttle( 'atomic-test', 2, 60 ) && ! tara_acc_throttle( 'atomic-test', 2, 60 );
account_security_test( 'rate limiter enforces its cap and releases the database lock', $limit_ok && empty( $GLOBALS['wpdb']->locks ) );
$blocked_transient = 'tara_thr_' . md5( 'busy-test' );
$busy_lock = tara_acc_lock_name( 'throttle:' . $blocked_transient );
$GLOBALS['wpdb']->locks[ $busy_lock ] = true;
account_security_test( 'rate limiter fails closed while a concurrent request holds its lock', ! tara_acc_throttle( 'busy-test', 5, 60 ) );
unset( $GLOBALS['wpdb']->locks[ $busy_lock ] );

$_SERVER = array( 'REMOTE_ADDR' => '198.51.100.77' );
$GLOBALS['__trans'] = array();
$view_ip_allows = tara_acc_view_ip_allowed( 'all', 501 ) && ! tara_acc_view_ip_allowed( 'all', 501 );
$view_ip_allows = $view_ip_allows && tara_acc_view_ip_allowed( 'period', 501 ) && ! tara_acc_view_ip_allowed( 'period', 501 ) && tara_acc_view_ip_allowed( 'all', 502 );
$view_transient_keys = implode( '|', array_keys( $GLOBALS['__trans'] ) );
account_security_test( 'public views are deduplicated by trusted IP, scope and post without storing raw IP', $view_ip_allows && false === strpos( $view_transient_keys, '198.51.100.77' ) && empty( $GLOBALS['wpdb']->locks ) );

account_security_test( 'production environment rejects dev OTP disclosure', ! tara_acc_dev_otp_allowed() );
account_security_test( 'secure defaults select a real SMS provider', 'melipayamak' === tara_acc_opt( 'sms' ) );
account_security_test( 'dev OTP display defaults off', 'off' === tara_acc_opt( 'dev_show' ) );

account_security_option( 'sms', 'dev' );
account_security_option( 'dev_show', 'on' );
$GLOBALS['__trans'] = array();
$blocked = tara_acc_otp_send( '09121234567' );
account_security_test( 'dev OTP is refused on production even when the UI toggle is on', is_wp_error( $blocked ) && 'tara_dev_sms_disabled' === $blocked->get_error_code() );
account_security_test( 'refused dev OTP does not create a code transient', empty( $GLOBALS['__trans'] ) );
account_security_test( 'dev provider fails closed on production', ! tara_acc_sms_send( '09121234567', '123456' ) );
$GLOBALS['__caps']['manage_options'] = true;
ob_start();
tara_acc_admin_notice();
$admin_notice = ob_get_clean();
account_security_test( 'admin is warned when dev OTP is disabled on production', false !== strpos( $admin_notice, 'پنل پیامک تنظیم نشده است' ) );
unset( $GLOBALS['__caps']['manage_options'] );

account_security_option( 'sms', 'melipayamak' );
account_security_option( 'sms_user', 'test-user' );
account_security_option( 'sms_pass', 'test-pass' );
account_security_option( 'sms_from', '300068' );
$GLOBALS['__http_next'] = array( 'code' => 200, 'body' => '{"RetStatus":1,"Value":123}' );
$GLOBALS['__trans'] = array();
$sent = tara_acc_otp_send( '09121234567' );
account_security_test( 'configured SMS OTP can still be sent', is_array( $sent ) && ! empty( $sent['phone'] ) );
account_security_test( 'OTP response no longer reveals account existence', is_array( $sent ) && ! array_key_exists( 'has_account', $sent ) );
account_security_test( 'production OTP response contains no login code', is_array( $sent ) && empty( $sent['dev_code'] ) );

$_SERVER = array( 'REMOTE_ADDR' => '198.51.100.20', 'HTTP_X_FORWARDED_FOR' => '203.0.113.99' );
account_security_test( 'untrusted forwarded header cannot spoof the client IP', '198.51.100.20' === tara_acc_client_ip() );

$_SERVER = array( 'REMOTE_ADDR' => '10.1.2.3', 'HTTP_X_FORWARDED_FOR' => '198.51.100.20, 10.9.8.7' );
account_security_test( 'trusted proxy CIDR resolves the client from the rightmost untrusted hop', '198.51.100.20' === tara_acc_client_ip() );

$_SERVER['HTTP_X_FORWARDED_FOR'] = '203.0.113.77, 198.51.100.20, 10.9.8.7';
account_security_test( 'client-supplied XFF prefix is ignored behind trusted proxies', '198.51.100.20' === tara_acc_client_ip() );

$_SERVER['HTTP_CF_CONNECTING_IP'] = '192.0.2.55';
account_security_test( 'Cloudflare client IP is accepted only from a trusted peer', '192.0.2.55' === tara_acc_client_ip() );
$_SERVER['REMOTE_ADDR'] = '198.51.100.9';
account_security_test( 'untrusted peer cannot spoof the Cloudflare header', '198.51.100.9' === tara_acc_client_ip() );

account_security_test( 'IPv6 CIDR matching works', tara_acc_ip_in_range( '2001:db8:1::1', '2001:db8::/32' ) );
account_security_test( 'IPv4 CIDR matching rejects adjacent network', ! tara_acc_ip_in_range( '10.1.2.3', '10.2.0.0/16' ) );
account_security_test( 'wildcard proxy range is rejected', ! tara_acc_ip_in_range( '203.0.113.1', '0.0.0.0/0' ) );
$_SERVER['REMOTE_ADDR'] = 'not-an-ip';
account_security_test( 'missing or invalid REMOTE_ADDR uses safe fallback', '0.0.0.0' === tara_acc_client_ip() );

/* The `fresh` field is a timestamp comparison, not a boolean-cast comparison. */
$phone = '09120000007';
$code = '123456';
$GLOBALS['__trans'] = array();
set_transient( tara_acc_otp_key( $phone ), array( 'hash' => wp_hash( $code ), 'tries' => 0, 'sent' => time(), 'expire' => time() + 180 ), 180 );
$wrong_attempts = true;
for ( $i = 0; $i < 6; $i++ ) { $wrong_attempts = $wrong_attempts && ! tara_acc_otp_check( $phone, '000000' ); }
account_security_test( 'OTP attempt counter is serialized and locks the code after its configured maximum', $wrong_attempts && ! tara_acc_otp_check( $phone, $code ) );
set_transient( tara_acc_otp_key( $phone ), array( 'hash' => wp_hash( $code ), 'tries' => 0, 'sent' => time(), 'expire' => time() + 180 ), 180 );
$_REQUEST = array( 'nonce' => 'good', 'do' => 'verify' );
$_POST = array( 'phone' => $phone, 'code' => $code );
$GLOBALS['__json'] = null;
try { tara_acc_ajax(); } catch ( RuntimeException $e ) { /* JSON response captured by the test stub. */ }
$fresh = isset( $GLOBALS['__json']['data']['fresh'] ) ? $GLOBALS['__json']['data']['fresh'] : null;
account_security_test( 'fresh-account signal is true immediately after signup', true === $fresh );

echo "RESULT pass={$pass} fail={$fail}\n";
exit( $fail ? 1 : 0 );
