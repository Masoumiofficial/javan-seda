<?php
/* v4.5.0 — بهترین‌های دوره‌ای بر پایه بازدید ثبت‌شده، نه تاریخ انتشار. */
if ( function_exists( 'tara_popular_home_render_at' ) ) {
	echo tara_popular_home_render_at( 'after_new' ); // phpcs:ignore WordPress.Security.EscapeOutput -- مارکاپ داخلی قالب
} elseif ( function_exists( 'tara_popular_home_section' ) ) {
	echo '<div id="popular-songs" class="ab-section-anchor"></div>' . tara_popular_home_section(); // phpcs:ignore WordPress.Security.EscapeOutput -- خروجی داخلی قالب
}
