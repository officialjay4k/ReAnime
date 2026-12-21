<!doctype html>

<!-- color-scheme is declared here, in the HTML, and nowhere else: the site is
     dark only, and setting it from script after load changes the root's default
     text colour mid-page (see the note in ui/sonner/sonner.app). -->
<html
	lang="en"
	dir="ltr"
	class="dark"
	style="background: #000; color-scheme: dark"
>
	<head>
		<meta charset="utf-8" />
		<script>
			// The Christmas look is a class on this element. The server sets it from
			// the cookie; this covers a browser that still has the setting stored
			// but no longer sends the cookie, before anything is painted.
			(function () {
				try {
					var m = document.cookie.match(/(?:^|;\s*)xmasTheme=([01])/);
					var on = m ? m[1] === '1' : localStorage.getItem('project_r_xmas_theme') === '1';
					document.documentElement.classList.toggle('xmas', on);
				} catch (e) {}
				// TRIAL, to be removed once one is chosen: the Christmas look's
				// detail styles are being tried one at a time. `?xmas_style=frost`
				// (or `none`) in the address picks one and it is remembered; the
				// styles themselves are src/lib/xmas/style-*.css.
				try {
					var asked = new URLSearchParams(location.search).get('xmas_style');
					if (asked) localStorage.setItem('project_r_xmas_style', asked);
					document.documentElement.setAttribute(
						'data-xmas-style',
						localStorage.getItem('project_r_xmas_style') || 'frost'
					);
				} catch (e) {}
			})();
		</script>

		<script>
			// Ladybird draws the whole view again for every change on the page, a
			// scroll included, and in that redraw each backdrop blur, blend mode
			// and drop-shadow filter is a pass of its own: the site scrolled at
			// half the frame rate there. `fx-lite` takes those off for it
			// (src/lib/fx-lite.css says what was measured and what is kept).
			// Decided here, from the browser's own name and before anything is
			// painted, so the server sends everyone the same page.
			(function () {
				try {
					if (/\bLadybird\//.test(navigator.userAgent)) {
						document.documentElement.classList.add('fx-lite');
					}
				} catch (e) {}
			})();
		</script>

		<meta
			name="viewport"
			content="width=device-width, initial-scale=1"
		/>
		<script>
			// The tag above allows zoom, which the accessibility audit asks for
			// (user-scalable=no / maximum-scale=1 fail meta-viewport). iOS is the
			// one platform that read maximum-scale=1 as "do not zoom into a focused
			// field under 16px", while ignoring it for pinch since iOS 10, so put it
			// back there only: iPhones behave exactly as before, everyone else can
			// zoom.
			(function () {
				var ios =
					/iPhone|iPad|iPod/.test(navigator.userAgent) ||
					(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
				if (!ios) return;
				var m = document.querySelector('meta[name="viewport"]');
				if (m) m.setAttribute('content', m.getAttribute('content') + ', maximum-scale=1');
			})();
		</script>

		<link rel="icon" href="/favicon.ico" sizes="any" />
		<link rel="icon" href="/favicon-32x32.png" type="image/png" sizes="32x32" />
		<link rel="icon" href="/favicon-16x16.png" type="image/png" sizes="16x16" />
		<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
		<link rel="manifest" href="/manifest.json" />
		<meta name="theme-color" content="#000000" />
		<!-- The site is dark already: tell Dark Reader not to repaint it (it
		     darkened the light gradient fills of nameplates into unreadable names). -->
		<meta name="darkreader-lock" />
		<link rel="preconnect" href="https://s4.anilist.co" crossorigin />
		<link rel="dns-prefetch" href="https://image.tmdb.org" />


		<script>
		// Polyfills for pre-2022 engines (Safari <15.4, old TV/embedded Chromium):
		// dependencies in the bundle call Array#at / findLast and crash without them.
		(function () {
			function at(n) {
				n = Math.trunc(n) || 0;
				if (n < 0) n += this.length;
				if (n < 0 || n >= this.length) return undefined;
				return this[n];
			}
			if (!Array.prototype.at)
				Object.defineProperty(Array.prototype, 'at', { value: at, writable: true, configurable: true });
			if (!String.prototype.at)
				Object.defineProperty(String.prototype, 'at', { value: at, writable: true, configurable: true });
			if (!Array.prototype.findLast)
				Object.defineProperty(Array.prototype, 'findLast', {
					value: function (fn, thisArg) {
						for (var i = this.length - 1; i >= 0; i--) {
							if (fn.call(thisArg, this[i], i, this)) return this[i];
						}
						return undefined;
					},
					writable: true,
					configurable: true
				});
			if (!Array.prototype.findLastIndex)
				Object.defineProperty(Array.prototype, 'findLastIndex', {
					value: function (fn, thisArg) {
						for (var i = this.length - 1; i >= 0; i--) {
							if (fn.call(thisArg, this[i], i, this)) return i;
						}
						return -1;
					},
					writable: true,
					configurable: true
				});
		})();
		</script>

		<!-- Analytics: self-hosted Plausible at stats.reanime.to. /pv.js is that
		     instance's generated tracker (/js/pa-xBFwgBTzxvmVMGhQMulnY.js) vendored
		     so it is served first-party; the init options below override whatever is
		     baked into it, so re-vendoring is only needed on a Plausible upgrade. -->
		<script async src="/pv.js"></script>
		<script>
		window.plausible=window.plausible||function(){(plausible.q=plausible.q||[]).push(arguments)},plausible.init=plausible.init||function(i){plausible.o=i||{}};
		plausible.init({
			endpoint: 'https://stats.reanime.to/api/event',
			// Outbound-link clicks are worth a goal; form submissions and file
			// downloads would only be noise on this site.
			formSubmissions: false,
			fileDownloads: false
		});

		// JS errors as a Plausible custom event ("JS Error" goal, props message/file).
		// Plausible has no error tracker of its own; this keeps the message-level
		// counting we had before. Noise filters, errors thrown by code we don't ship:
		// - '.data.split': Samsung Tizen TVs inject a message handler that
		//   throws on every object postMessage from the player bridge
		//   (~90% of raw error volume).
		// - cross-origin frame access: the ad tag's injected inline script
		//   poking its own ad iframes (our code only uses postMessage,
		//   which never throws this).
		// - the rest: browser-extension / in-app-browser injections.
		(function () {
			var noise = [
				'.data.split is not a function',
				'Blocked a frame with origin',
				'Permission denied to access property',
				'__firefox__',
				'window.ethereum',
				'redefine property: ethereum',
				'_AutofillCallbackHandler',
				'DarkReader',
				'window.VSC.',
				// Benign: fired when a ResizeObserver callback outlasts a frame.
				// No user impact, and unactionable from application code.
				'ResizeObserver loop'
			];
			var sent = 0;
			window.addEventListener('error', function (e) {
				var msg = (e && e.message) || '';
				for (var i = 0; i < noise.length; i++) {
					if (msg.indexOf(noise[i]) !== -1) return;
				}
				// Anything thrown from an extension's own script bundle.
				var file = (e && e.filename) || '';
				if (file.indexOf('-extension://') !== -1) return;
				// A page stuck in an error loop must not flood the ingest.
				if (++sent > 20) return;
				window.plausible('JS Error', {
					props: { message: msg.slice(0, 300), file: file.slice(0, 300) }
				});
			});
		})();
		</script>

		<!--12qhfyh--><!----><!--1j96wlh--><!----><title>404 — Error | Re:ANIME</title>
		<link href="./assets/immutable/assets/AvatarFrame.BkaCuedQ.css" rel="stylesheet">
		<link href="./assets/immutable/assets/OnlineStatsTip.DKiBbJ0m.css" rel="stylesheet">
		<link href="./assets/immutable/assets/RankTag.CniCcU_k.css" rel="stylesheet">
		<link href="./assets/immutable/assets/input.DXi4jqmH.css" rel="stylesheet">
		<link href="./assets/immutable/assets/sonner.D36gStct.css" rel="stylesheet">
		<link href="./assets/immutable/assets/RankedName.BGe71cyZ.css" rel="stylesheet">
		<link href="./assets/immutable/assets/UserBadges.f3dXazyx.css" rel="stylesheet">
		<link href="./assets/immutable/assets/FriendButton.C030xA7i.css" rel="stylesheet">
		<link href="./assets/immutable/assets/0.D4djxAG8.css" rel="stylesheet">
		<link href="./assets/immutable/assets/XmasSwitchOverlay.CQ8gEXe-.css" rel="stylesheet">
		<link href="./assets/immutable/assets/XmasSnow.CE40TLT0.css" rel="stylesheet">
		<link href="./assets/immutable/assets/TitleDecree.DkuUCenU.css" rel="stylesheet">
		<link href="./assets/immutable/assets/ModPanel.BRy2f8-x.css" rel="stylesheet">
	</head>

	<body style="background: #000" data-appkit-preload-data="hover">
		<div id="app" class="flex min-h-[calc(100dvh_/_var(--vz))] flex-col"><!--[--><!--[0--><!--[--><!--[-1--><!--]--> <div class="flex min-h-[calc(100dvh_/_var(--vz))] flex-col has-sb sb-open lg:pl-16 c-1fpe2v8"><!--[0--><!--[-1--><!--]--> <header class="hdr fixed top-0 right-0 left-0 z-[10000] border-b c-1xr3cp0 with-rail" style="--hdr-line: rgba(255, 255, 255, 0); --hdr-rail: 4rem;"><div class="absolute inset-0 z-[-1] bg-black/80 backdrop-blur-2xl c-1xr3cp0" style="opacity: 0;"></div> <div class="pointer-events-none absolute inset-y-0 left-0 z-[-2] w-64 bg-gradient-to-r from-black/80 to-transparent md:w-[400px] c-1xr3cp0" style="opacity: 1; -webkit-mask-image: linear-gradient(to bottom, black 50%, transparent 100%); mask-image: linear-gradient(to bottom, black 50%, transparent 100%);"></div> <div class="pointer-events-none absolute inset-y-0 right-0 z-[-2] w-48 bg-gradient-to-l from-black/80 to-transparent md:w-64 c-1xr3cp0" style="opacity: 1; -webkit-mask-image: linear-gradient(to bottom, black 50%, transparent 100%); mask-image: linear-gradient(to bottom, black 50%, transparent 100%);"></div> <div class="relative z-10 flex w-full items-center justify-between py-3 pr-4 pl-4 sm:pl-6 c-1xr3cp0"><div class="flex items-center gap-2 sm:gap-3 lg:gap-3 c-1xr3cp0"><div class="hdr-menu-slot relative shrink-0 c-1xr3cp0 is-away"><button class="hud-menu-btn c-1xr3cp0" aria-label="Navigation menu" aria-expanded="false"><span class="hud-glyph c-1xr3cp0"><span class="c-1xr3cp0"></span> <span class="c-1xr3cp0"></span> <span class="c-1xr3cp0"></span></span></button> <!--[-1--><!--]--></div> <a href="/home" class="group -mr-2 flex shrink-0 items-center lg:-ml-3 c-1xr3cp0"><picture class="c-1xr3cp0"><source srcset="/logo-480.webp" type="image/webp" class="c-1xr3cp0"/> <img src="/logo-480.png" alt="Re:ANIME" width="480" height="174" decoding="async" class="h-10 w-auto transition-transform duration-300 group-hover:scale-102 sm:h-12 lg:h-14 c-1xr3cp0"/></picture></a> <button class="hidden min-w-[260px] items-center gap-3 rounded-xl border border-white/20 bg-black/40 px-4 py-2.5 text-left text-gray-300 backdrop-blur-sm transition-[border-color,background-color,color] duration-300 hover:border-white/40 hover:bg-black/60 hover:text-white sm:flex xl:min-w-[320px] c-1xr3cp0"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-search size-5 text-gray-400 transition-colors group-hover:text-primary"><!--[--><!----><path d="m21 21-4.34-4.34"><!----></path><!----><!----><circle cx="11" cy="11" r="8"><!----></circle><!----><!--]--><!----></svg><!----> <span class="text-base font-medium c-1xr3cp0">Search anime...</span> <div class="ml-auto flex items-center gap-1 text-xs text-gray-500 c-1xr3cp0"><kbd class="rounded border border-white/20 bg-white/10 px-2 py-1 text-xs font-medium c-1xr3cp0">⌘</kbd> <kbd class="rounded border border-white/20 bg-white/10 px-2 py-1 text-xs font-medium c-1xr3cp0">S</kbd></div></button></div> <div class="flex items-center gap-1 c-1xr3cp0"><button class="group p-2 text-gray-400 transition-colors duration-300 hover:text-primary sm:hidden c-1xr3cp0" aria-label="Search"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-search size-5 transition-transform duration-300 group-hover:scale-110"><!--[--><!----><path d="m21 21-4.34-4.34"><!----></path><!----><!----><circle cx="11" cy="11" r="8"><!----></circle><!----><!--]--><!----></svg><!----></button> <button type="button" class="title-lang mr-1 c-1xr3cp0" aria-pressed="false" aria-label="EN JP: anime titles in English. Switch to Japanese (romaji)" title="Titles: English"><span class="title-lang-thumb c-1xr3cp0" aria-hidden="true"></span> <span class="title-lang-opt c-1xr3cp0 on">EN</span> <span class="title-lang-opt c-1xr3cp0">JP</span></button> <span class="xt-wrap c-hqtvcl"><button type="button" class="xt c-hqtvcl" aria-pressed="false" aria-label="Switch the Christmas look on" title="Christmas look: off"><span class="xt-halo c-hqtvcl" aria-hidden="true"></span> <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-snowflake xt-flake size-5"><!--[--><!----><path d="m10 20-1.25-2.5L6 18"><!----></path><!----><!----><path d="M10 4 8.75 6.5 6 6"><!----></path><!----><!----><path d="m14 20 1.25-2.5L18 18"><!----></path><!----><!----><path d="m14 4 1.25 2.5L18 6"><!----></path><!----><!----><path d="m17 21-3-6h-4"><!----></path><!----><!----><path d="m17 3-3 6 1.5 3"><!----></path><!----><!----><path d="M2 12h6.5L10 9"><!----></path><!----><!----><path d="m20 10-1.5 2 1.5 2"><!----></path><!----><!----><path d="M22 12h-6.5L14 15"><!----></path><!----><!----><path d="m4 10 1.5 2L4 14"><!----></path><!----><!----><path d="m7 21 3-6-1.5-3"><!----></path><!----><!----><path d="m7 3 3 6h4"><!----></path><!----><!--]--><!----></svg><!----></button> <!--[-1--><!--]--> <!--[-1--><!--]--></span><!----> <!--[-1--><button class="header-cta c-1xr3cp0">Sign In</button><!--]--></div></div></header> <!--[-1--><!--]--><!----> <!--[0--><aside class="sb c-1ivvt36" aria-label="Main navigation"><div class="sb-bg c-1ivvt36" aria-hidden="true" style="opacity: 0;"></div> <!--[-1--><!--]--> <span class="sb-marker c-1ivvt36 is-tracking" aria-hidden="true" style="transform: translateY(0px);"></span> <nav class="sb-list sb-nav c-1ivvt36"><!--[--><a href="/home" class="sb-item c-1ivvt36" aria-label="Home" data-tip="Home"><!--[--><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-house size-[19px]"><!--[--><!----><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"><!----></path><!----><!----><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"><!----></path><!----><!--]--><!----></svg><!--]--> <span class="sb-label c-1ivvt36">Home</span> <!--[-1--><!--]--></a><a href="/search" class="sb-item c-1ivvt36" aria-label="Search" data-tip="Search"><!--[--><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-search size-[19px]"><!--[--><!----><path d="m21 21-4.34-4.34"><!----></path><!----><!----><circle cx="11" cy="11" r="8"><!----></circle><!----><!--]--><!----></svg><!--]--> <span class="sb-label c-1ivvt36">Search</span> <!--[-1--><!--]--></a><a href="/random" class="sb-item c-1ivvt36" aria-label="Random" data-tip="Random"><!--[--><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-dices size-[19px]"><!--[--><!----><rect width="12" height="12" x="2" y="10" rx="2" ry="2"><!----></rect><!----><!----><path d="m17.92 14 3.5-3.5a2.24 2.24 0 0 0 0-3l-5-4.92a2.24 2.24 0 0 0-3 0L10 6"><!----></path><!----><!----><path d="M6 18h.01"><!----></path><!----><!----><path d="M10 14h.01"><!----></path><!----><!----><path d="M15 6h.01"><!----></path><!----><!----><path d="M18 9h.01"><!----></path><!----><!--]--><!----></svg><!--]--> <span class="sb-label c-1ivvt36">Random</span> <!--[-1--><!--]--></a><a href="/schedule" class="sb-item c-1ivvt36" aria-label="Schedule" data-tip="Schedule"><!--[--><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-calendar size-[19px]"><!--[--><!----><path d="M8 2v4"><!----></path><!----><!----><path d="M16 2v4"><!----></path><!----><!----><rect width="18" height="18" x="3" y="4" rx="2"><!----></rect><!----><!----><path d="M3 10h18"><!----></path><!----><!--]--><!----></svg><!--]--> <span class="sb-label c-1ivvt36">Schedule</span> <!--[-1--><!--]--></a><a href="/community" class="sb-item c-1ivvt36" aria-label="Community" data-tip="Community"><!--[--><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-users size-[19px]"><!--[--><!----><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"><!----></path><!----><!----><path d="M16 3.128a4 4 0 0 1 0 7.744"><!----></path><!----><!----><path d="M22 21v-2a4 4 0 0 0-3-3.87"><!----></path><!----><!----><circle cx="9" cy="7" r="4"><!----></circle><!----><!--]--><!----></svg><!--]--> <span class="sb-label c-1ivvt36">Community</span> <!--[-1--><!--]--></a><a href="/news" class="sb-item c-1ivvt36" aria-label="News" data-tip="News"><!--[--><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-newspaper size-[19px]"><!--[--><!----><path d="M15 18h-5"><!----></path><!----><!----><path d="M18 14h-8"><!----></path><!----><!----><path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-4 0v-9a2 2 0 0 1 2-2h2"><!----></path><!----><!----><rect width="8" height="4" x="10" y="6" rx="1"><!----></rect><!----><!--]--><!----></svg><!--]--> <span class="sb-label c-1ivvt36">News</span> <!--[-1--><!--]--></a><!--]--> <button type="button" class="sb-item sb-more-toggle c-1ivvt36" aria-expanded="false" aria-controls="sb-more" aria-label="Show more" data-tip="More"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-chevron-down size-[18px]"><!--[--><!----><path d="m6 9 6 6 6-6"><!----></path><!----><!--]--><!----></svg><!----> <span class="sb-label c-1ivvt36">More</span></button> <div id="sb-more" class="sb-more c-1ivvt36" inert=""><div class="sb-more-inner c-1ivvt36"><!--[--><a href="/watch2gether" class="sb-item c-1ivvt36" aria-label="Watch2gether" data-tip="Watch2gether" style="--i: 0;"><!--[--><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-radio size-[18px]"><!--[--><!----><path d="M16.247 7.761a6 6 0 0 1 0 8.478"><!----></path><!----><!----><path d="M19.075 4.933a10 10 0 0 1 0 14.134"><!----></path><!----><!----><path d="M4.925 19.067a10 10 0 0 1 0-14.134"><!----></path><!----><!----><path d="M7.753 16.239a6 6 0 0 1 0-8.478"><!----></path><!----><!----><circle cx="12" cy="12" r="2"><!----></circle><!----><!--]--><!----></svg><!--]--> <span class="sb-label c-1ivvt36">Watch2gether</span></a><a href="/leaderboard" class="sb-item c-1ivvt36" aria-label="Leaderboard" data-tip="Leaderboard" style="--i: 1;"><!--[--><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-trophy size-[18px]"><!--[--><!----><path d="M10 14.66v1.626a2 2 0 0 1-.976 1.696A5 5 0 0 0 7 21.978"><!----></path><!----><!----><path d="M14 14.66v1.626a2 2 0 0 0 .976 1.696A5 5 0 0 1 17 21.978"><!----></path><!----><!----><path d="M18 9h1.5a1 1 0 0 0 0-5H18"><!----></path><!----><!----><path d="M4 22h16"><!----></path><!----><!----><path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z"><!----></path><!----><!----><path d="M6 9H4.5a1 1 0 0 1 0-5H6"><!----></path><!----><!--]--><!----></svg><!--]--> <span class="sb-label c-1ivvt36">Leaderboard</span></a><a href="/requests" class="sb-item c-1ivvt36" aria-label="Requests" data-tip="Requests" style="--i: 2;"><!--[--><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-inbox size-[18px]"><!--[--><!----><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"><!----></polyline><!----><!----><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"><!----></path><!----><!--]--><!----></svg><!--]--> <span class="sb-label c-1ivvt36">Requests</span></a><a href="/guides" class="sb-item c-1ivvt36" aria-label="Guides" data-tip="Guides" style="--i: 3;"><!--[--><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-book-open size-[18px]"><!--[--><!----><path d="M12 7v14"><!----></path><!----><!----><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"><!----></path><!----><!--]--><!----></svg><!--]--> <span class="sb-label c-1ivvt36">Guides</span></a><a href="/support" class="sb-item c-1ivvt36" aria-label="Support" data-tip="Support" style="--i: 4;"><!--[--><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-life-buoy size-[18px]"><!--[--><!----><circle cx="12" cy="12" r="10"><!----></circle><!----><!----><path d="m4.93 4.93 4.24 4.24"><!----></path><!----><!----><path d="m14.83 9.17 4.24-4.24"><!----></path><!----><!----><path d="m14.83 14.83 4.24 4.24"><!----></path><!----><!----><path d="m9.17 14.83-4.24 4.24"><!----></path><!----><!----><circle cx="12" cy="12" r="4"><!----></circle><!----><!--]--><!----></svg><!--]--> <span class="sb-label c-1ivvt36">Support</span></a><!--]--></div></div> <span class="sb-rule c-1ivvt36" aria-hidden="true"></span> <button type="button" class="sb-item c-1ivvt36" aria-label="Hide sidebar" data-tip="Hide sidebar"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-chevron-left size-5"><!--[--><!----><path d="m15 18-6-6 6-6"><!----></path><!----><!--]--><!----></svg><!----> <span class="sb-label c-1ivvt36">Hide sidebar</span></button></nav> <!--[-1--><div class="sb-list sb-foot c-1ivvt36"><span class="sb-rule c-1ivvt36" aria-hidden="true"></span> <!--[-1--><!--]--> <a href="/profile/preferences" class="sb-item c-1ivvt36" aria-label="Settings" data-tip="Settings"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-settings size-[18px]"><!--[--><!----><path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"><!----></path><!----><!----><circle cx="12" cy="12" r="3"><!----></circle><!----><!--]--><!----></svg><!----> <span class="sb-label c-1ivvt36">Settings</span></a> <a href="https://restatus.me/" target="_blank" rel="noopener noreferrer" class="sb-item c-1ivvt36" aria-label="Status" data-tip="Status"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-activity size-[18px]"><!--[--><!----><path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"><!----></path><!----><!--]--><!----></svg><!----> <span class="sb-label c-1ivvt36">Status</span></a></div><!--]--></aside><!--]--> <!--[-1--><!--]--> <!--[-1--><!--]--><!--]--> <main class="flex-1 pt-16 pb-20 lg:pb-0 c-1fpe2v8"><!----><!--[-1--><!--[--><div class="fixed inset-0 z-[100] flex items-center justify-center bg-[#050505]"><div class="flex min-h-[calc(100dvh_/_var(--vz))] w-full flex-col items-center justify-center text-white" style="font-family: system-ui, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji'"><div class="text-center"><div class="flex items-center justify-center"><h1 class="m-0 mr-5 inline-block border-r border-white/30 pr-6 align-top text-2xl leading-[49px] font-medium tracking-tight">404</h1> <div class="inline-block h-[49px] text-left align-middle leading-[49px]"><h2 class="m-0 text-sm leading-[49px] font-semibold">We couldn't find the page you're looking for., please try again later.</h2></div></div></div></div><!----></div><!--]--><!--]--><!----><!----></main> <!--[-1--><!--]--></div> <!--[0--><!--[-1--><!--]--> <nav class="bn lg:hidden c-1hpruo1"><div class="bn-row c-1hpruo1"><!--[--><button class="bn-item c-1hpruo1"><span class="bn-icon c-1hpruo1"><!--[--><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-house size-5"><!--[--><!----><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"><!----></path><!----><!----><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"><!----></path><!----><!--]--><!----></svg><!--]--> <!--[-1--><!--]--></span> <span class="bn-label c-1hpruo1">Home</span></button><button class="bn-item c-1hpruo1"><span class="bn-icon c-1hpruo1"><!--[--><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-search size-5"><!--[--><!----><path d="m21 21-4.34-4.34"><!----></path><!----><!----><circle cx="11" cy="11" r="8"><!----></circle><!----><!--]--><!----></svg><!--]--> <!--[-1--><!--]--></span> <span class="bn-label c-1hpruo1">Search</span></button><button class="bn-item c-1hpruo1"><span class="bn-icon c-1hpruo1"><!--[--><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-calendar size-5"><!--[--><!----><path d="M8 2v4"><!----></path><!----><!----><path d="M16 2v4"><!----></path><!----><!----><rect width="18" height="18" x="3" y="4" rx="2"><!----></rect><!----><!----><path d="M3 10h18"><!----></path><!----><!--]--><!----></svg><!--]--> <!--[-1--><!--]--></span> <span class="bn-label c-1hpruo1">Schedule</span></button><button class="bn-item c-1hpruo1"><span class="bn-icon c-1hpruo1"><!--[--><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-users size-5"><!--[--><!----><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"><!----></path><!----><!----><path d="M16 3.128a4 4 0 0 1 0 7.744"><!----></path><!----><!----><path d="M22 21v-2a4 4 0 0 0-3-3.87"><!----></path><!----><!----><circle cx="9" cy="7" r="4"><!----></circle><!----><!--]--><!----></svg><!--]--> <!--[-1--><!--]--></span> <span class="bn-label c-1hpruo1">Community</span></button><button class="bn-item c-1hpruo1"><span class="bn-icon c-1hpruo1"><!--[--><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-settings size-5"><!--[--><!----><path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"><!----></path><!----><!----><circle cx="12" cy="12" r="3"><!----></circle><!----><!--]--><!----></svg><!--]--> <!--[-1--><!--]--></span> <span class="bn-label c-1hpruo1">Settings</span></button><!--]--></div></nav><!--]--> <!--[-1--><!--]--> <svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true" focusable="false"><symbol id="pr-icon-star" viewBox="0 0 24 24"><path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"></path></symbol><symbol id="pr-icon-play" viewBox="0 0 24 24"><path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"></path></symbol><symbol id="pr-icon-subtitles" viewBox="0 0 24 24"><rect width="18" height="14" x="3" y="5" rx="2" ry="2"></rect><path d="M7 15h4M15 15h2M7 11h2M13 11h4"></path></symbol><symbol id="pr-icon-mic" viewBox="0 0 24 24"><path d="M12 19v3"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><rect x="9" y="2" width="6" height="13" rx="3"></rect></symbol><symbol id="pr-icon-list-video" viewBox="0 0 24 24"><path d="M21 5H3"></path><path d="M10 12H3"></path><path d="M10 19H3"></path><path d="M15 12.003a1 1 0 0 1 1.517-.859l4.997 2.997a1 1 0 0 1 0 1.718l-4.997 2.997a1 1 0 0 1-1.517-.86z"></path></symbol><symbol id="pr-icon-plus" viewBox="0 0 24 24"><path d="M5 12h14"></path><path d="M12 5v14"></path></symbol><symbol id="pr-icon-pencil" viewBox="0 0 24 24"><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"></path><path d="m15 5 4 4"></path></symbol><symbol id="pr-icon-x" viewBox="0 0 24 24"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></symbol><symbol id="pr-icon-check" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"></path></symbol><symbol id="pr-icon-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></symbol><symbol id="pr-icon-pause" viewBox="0 0 24 24"><rect x="14" y="4" width="4" height="16" rx="1"></rect><rect x="6" y="4" width="4" height="16" rx="1"></rect></symbol><symbol id="pr-icon-repeat" viewBox="0 0 24 24"><path d="m17 2 4 4-4 4"></path><path d="M3 11v-1a4 4 0 0 1 4-4h14"></path><path d="m7 22-4-4 4-4"></path><path d="M21 13v1a4 4 0 0 1-4 4H3"></path></symbol><symbol id="pr-icon-loader" viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-6.219-8.56"></path></symbol></svg><!----> <!--[-1--><!--]--> <!----><!--[-1--><!--]--><!----> <!--[-1--><!--]--> <section aria-label="Notifications alt+T" tabindex="-1" aria-live="polite" aria-relevant="additions text" aria-atomic="false" class="c-tppj9g"><!--[-1--><!--]--></section><!----> <!--[-1--><!--]--> <!--[-1--><!--]--><!----> <!--[-1--><!--]--> <!----> <!--[-1--><!--]--><!----> <!--[-1--><!--]--> <!--[-1--><!--]--> <div style="display:none" class="c-1fpe2v8"><!--[--><a href="/service-worker.js" class="c-1fpe2v8">en</a><a href="/it/service-worker.js" class="c-1fpe2v8">it</a><a href="/si/service-worker.js" class="c-1fpe2v8">si</a><!--]--></div><!--]--><!--]--> <!--[-1--><!--]--><!--]-->
			
			<script>
				{
					__pr_hzb6tw = {
						base: new URL(".", location).pathname.slice(0, -1)
					};

					const element = document.currentScript.parentElement;

					Promise.all([
						import("./assets/immutable/entry_start.BwVS4DbJ.js"),
						import("./assets/immutable/entry_app.Kuql5rs4.js")
					]).then(([kit, app]) => {
						kit.start(app, element, {
							node_ids: [0, 1],
							data: [{type:"data",data:{globalChatOff:false,sidebarOff:false,sidebarHidden:false,dockPosition:null,romajiTitles:false,xmasTheme:false,isAuthed:false,sessionUser:null},uses:{}}],
							form: null,
							error: {message:"Not Found"},
							status: 404
						});
					});
				}
			</script>
		</div>
		<script>
			// Ad tag: injected only after the page has loaded and the main thread
			// is idle, so it never competes with hydration or the first images.
			// Falls back to a fixed delay where requestIdleCallback is missing
			// (Safari). Never on the landing page or the profile pages.
			// The disable_ads localStorage read also waits for idle: synchronous
			// localStorage access during parse is a small but real main-thread hit.
			//
			// window.__project_r_ads re-runs the check and is called by the root
			// layout after every in-app navigation. Without it a visitor who entered
			// through the landing page (where there are no ads) never got the tag at
			// all: links from there are client-side, and this script runs once per
			// full page load.
			(function () {
				// Which pop network a device gets: 'monetag', 'admaven', 'adcash', or
				// 'split'. 'monetag' again since 2026-11-16; the other two tags are kept
				// as fallbacks. 'split' assigns each device one of the networks once, at
				// random, and keeps it, so all of them see the same days and the same
				// mix of traffic. Every tag honours the ad-free areas: Monetag through
				// window.onClickExcludes plus the guard below, AdMaven through the
				// exclusion class and Adcash through the doskip attribute, both set in
				// $lib/utils/ad-free.ts.
				var AD_NETWORK = 'monetag';
				var TAGS = {
					monetag: function (s) {
						s.dataset.zone = '11123362';
						s.src = 'https://llvpn.com/tag.min.js';
					},
					admaven: function (s) {
						s.setAttribute('data-cfasync', 'false');
						// Zone 1500352. AdMaven hands out several domains for the same
						// zone; d3q5i0g1zfzd69.cloudfront.net/?zgiqd=1500352 serves the
						// identical tag but was already in EasyList on 2026-10-12, this
						// one was not. Swap the domain when this one gets listed too.
						s.src = 'https://d2f9q8zryik75d.cloudfront.net/?rzqfd=1500352';
					},
					adcash: function (s) {
						// Zone 12440702, pop-under. aclib.js is the library; runPop loads
						// the pop script (suv5.js) and starts the zone.
						//
						// Keep targetElementsCssSelector even though the ad-free areas are
						// really excluded by the doskip attribute (see ad-free.ts). Its
						// presence is what puts the pop script in its light mode: it only
						// covers iframes and videos. Without a selector it lays one
						// click-catching overlay over the whole page and watches every DOM
						// change to keep it on top. Measured 2026-11-12 with the selector:
						// no added idle cost, about 3 ms per tap on a slow phone.
						s.id = 'aclib';
						s.src = 'https://acscdn.com/script/aclib.js';
						s.onload = function () {
							try {
								window.aclib.runPop({
									zoneId: '12440702',
									targetElementsCssSelector: '[data-ad-free]',
									triggerOnTargetElementsClick: false
								});
							} catch (e) {}
						};
					}
				};
				function network() {
					if (AD_NETWORK !== 'split') return AD_NETWORK;
					try {
						var key = 'project_r_ad_net';
						var v = localStorage.getItem(key);
						if (!TAGS[v]) {
							var names = Object.keys(TAGS);
							v = names[Math.floor(Math.random() * names.length)];
							localStorage.setItem(key, v);
						}
						return v;
					} catch (e) {
						return 'monetag';
					}
				}
				var injected = false;
				var waiting = false;
				function eligible() {
					var p = window.location.pathname;
					// Not on the chess pages either: a pop-under takes the tab's
					// focus, and at a table that is logged as leaving it.
					return p !== '/' && !p.startsWith('/profile') && !p.startsWith('/chess');
				}
				function inject() {
					waiting = false;
					// Re-checked here: the visitor may have navigated while we waited.
					if (injected || !eligible()) return;
					injected = true;
					try {
						if (localStorage.getItem('disable_ads') === 'true') return;
					} catch (e) {}
					var s = document.createElement('script');
					TAGS[network()](s);
					(document.body || document.documentElement).appendChild(s);
				}
				function afterLoad() {
					if ('requestIdleCallback' in window) window.requestIdleCallback(inject, { timeout: 6000 });
					else setTimeout(inject, 3000);
				}
				function schedule() {
					if (injected || waiting || !eligible()) return;
					waiting = true;
					if (document.readyState === 'complete') afterLoad();
					else window.addEventListener('load', afterLoad, { once: true });
				}
				window.__project_r_ads = schedule;
				schedule();

				// Keeps taps on ad-free areas (window.onClickExcludes, filled by the
				// adFree action) from opening a popunder.
				//
				// The tag lays a click-catching overlay over the whole page: a div
				// appended to <html> whose pieces sit at the top z-index. It cuts holes
				// for excluded elements by their bounding box, and the global chat has
				// none: its root is a zero-size wrapper around position:fixed children.
				// So a tap on the chat lands on the overlay, the tag sees the overlay as
				// the target, and the exclusion never matches.
				//
				// Registered here so it runs before the tag's own listeners (same
				// target, same phase, earlier registration). When the element under the
				// overlay belongs to an excluded node, the overlay piece is excluded for
				// this one event and the click is handed down to the real element.
				function guard(e) {
					try {
						var ex = window.onClickExcludes;
						var t = e.target;
						if (!ex || !ex.length || !t || t.nodeType !== 1) return;
						// Anything inside <body> is a real target the tag can judge itself.
						if (t === document.documentElement || document.body.contains(t)) return;
						var p = (e.changedTouches && e.changedTouches[0]) || e;
						var stack = document.elementsFromPoint(p.clientX, p.clientY);
						var under = null;
						for (var i = 0; i < stack.length; i++) {
							if (document.body.contains(stack[i])) {
								under = stack[i];
								break;
							}
						}
						if (!under) return;
						for (var j = 0; j < ex.length; j++) {
							if (!ex[j].contains(under)) continue;
							ex.push(t);
							setTimeout(function () {
								var list = window.onClickExcludes || [];
								var k = list.indexOf(t);
								if (k !== -1) list.splice(k, 1);
							}, 0);
							if (e.type === 'click') {
								under.dispatchEvent(
									new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX: p.clientX, clientY: p.clientY })
								);
							}
							return;
						}
					} catch (err) {}
				}
				['mousedown', 'mouseup', 'click', 'touchstart', 'touchend'].forEach(function (type) {
					window.addEventListener(type, guard, true);
				});
			})();
		</script>
	</body>
</html>
