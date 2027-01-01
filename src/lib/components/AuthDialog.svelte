<script lang="ts">
	import { portal } from '$lib/actions/portal';
	import '$lib/vendor/AuthDialog.css';
	import { post } from '$lib/api';
	import { toasts } from '$lib/stores/app.svelte';
	import { session } from '$lib/stores/session.svelte';

	let {
		open = $bindable(false),
		signedIn,
		tabRequest = null
	}: {
		open: boolean;
		signedIn: boolean;
		// The store also carries `forgot` for the reset flow; this panel only has the two
		// doorways, so anything else opens on the sign-in tab.
		tabRequest?: 'login' | 'register' | null;
	} = $props();

	type Tab = 'login' | 'register';
	let tab = $state<Tab>('login');
	let identifier = $state('');
	let password = $state('');
	let showPassword = $state(false);
	let email = $state('');
	let username = $state('');
	let confirm = $state('');
	let busy = $state(false);
	let message = $state('');
	let verify = $state<'idle' | 'working' | 'solved' | 'error'>('idle');
	let human = $state<{ challenge: string; token: string } | null>(null);
	let showRegPassword = $state(false);
	let inviteCode = $state('');
	// Turnstile is the second lock and only exists when the deployment configures it;
	// /api/edge/flags answers with the site key and clears the flag when it cannot.
	let turnstileSiteKey = $state('');
	let turnstileToken = $state('');
	let turnstileError = $state(false);
	let turnstileEl = $state<HTMLElement | null>(null);
	let needsInvite = $state(false);
	let showRegConfirm = $state(false);

	const sha256 = async (input: string) => {
		const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
		return Array.from(new Uint8Array(buf))
			.map((b) => b.toString(16).padStart(2, '0'))
			.join('');
	};

	async function checkTurnstile() {
		try {
			const res = await fetch('/api/edge/flags');
			const data = await res.json();
			turnstileSiteKey = data?.flags?.['signup.turnstile']
				? String(data?.turnstileSiteKey ?? '')
				: '';
		} catch {
			turnstileSiteKey = '';
		}
	}

	/**
	 * Turnstile exposes an explicit render mode: load the script once, then hand it the
	 * slot. The token is short lived, so it is cleared whenever the dialog closes.
	 */
	async function renderTurnstile() {
		if (!turnstileSiteKey || !turnstileEl) return;
		type TurnstileApi = {
			render(el: HTMLElement, opts: Record<string, unknown>): void;
		};
		const w = window as unknown as { turnstile?: TurnstileApi };
		if (!w.turnstile) {
			await new Promise<void>((resolve, reject) => {
				const script = document.createElement('script');
				script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
				script.async = true;
				script.onload = () => resolve();
				script.onerror = () => reject(new Error('turnstile script failed'));
				document.head.appendChild(script);
			});
		}
		try {
			w.turnstile?.render(turnstileEl, {
				sitekey: turnstileSiteKey,
				theme: 'dark',
				callback: (token: string) => {
					turnstileToken = token;
					turnstileError = false;
				},
				'error-callback': () => {
					turnstileError = true;
					turnstileToken = '';
				}
			});
		} catch {
			turnstileError = true;
		}
	}

	async function checkRegistration() {
		try {
			const res = await fetch('/api/v1/registration');
			const data = await res.json();
			needsInvite = Boolean(data?.requires_code);
		} catch {
			needsInvite = false;
		}
	}

	$effect(() => {
		if (open && tab === 'register') {
			void checkRegistration();
			void checkTurnstile();
		}
	});

	$effect(() => {
		if (open && tab === 'register' && turnstileSiteKey && turnstileEl) void renderTurnstile();
	});

	function googleSignIn() {
		const redirect = `${location.origin}/auth/google`;
		location.href = `https://xddljjtxbssmyyzvhxcm.supabase.co/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirect)}`;
	}

	async function solveHuman() {
		verify = 'working';
		human = null;
		try {
			const res = await fetch('/api/v1/auth/human');
			const { challenge, difficulty } = await res.json();
			const prefix = '0'.repeat(difficulty ?? 3);
			let nonce = 0;
			while (nonce < 2_000_000) {
				if ((await sha256(`${challenge}:${nonce}`)).startsWith(prefix)) break;
				nonce++;
			}
			const solved = await fetch('/api/v1/auth/human', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ challenge, nonce: String(nonce) })
			});
			if (!solved.ok) throw new Error('check failed');
			const data = await solved.json();
			human = { challenge: data.challenge ?? challenge, token: data.token };
			verify = 'solved';
		} catch {
			verify = 'error';
		}
	}

	$effect(() => {
		if (open && tab === 'register' && verify === 'idle') solveHuman();
		if (!open && verify !== 'idle') {
			verify = 'idle';
			human = null;
		}
		if (!open) {
			turnstileToken = '';
			turnstileError = false;
		}
	});

	$effect(() => {
		if (open && signedIn) open = false;
	});

	$effect(() => {
		if (open && tabRequest) tab = tabRequest;
	});

	const fail = (text: string) => {
		message = text;
		busy = false;
	};

	async function submitLogin(e: SubmitEvent) {
		e.preventDefault();
		message = '';
		busy = true;
		try {
			const answer = await post<{ user_id?: string }>('/api/v1/auth/login', {
				identifier,
				password
			});
			// The dialog only closes on a session the server can name back. A cookie the
			// next request does not accept is a failed sign-in, not a welcome back.
			const me = await session.verify();
			if (!me) return fail('Signed in, but this browser did not keep the session. Try again.');
			if (answer?.user_id && me.id && answer.user_id !== me.id)
				return fail('Signed in as a different account than the one requested. Try again.');
			open = false;
			toasts.push('Signed in', `Welcome back, ${me.display_name || me.username}.`, 'success');
		} catch (err: any) {
			fail(err?.message ?? 'Could not sign in');
		} finally {
			busy = false;
		}
	}

	async function submitRegister(e: SubmitEvent) {
		e.preventDefault();
		message = '';
		if (password !== confirm) return fail('Passwords do not match');
		if (turnstileSiteKey && !turnstileToken) return fail('Finish the bot check and try again');
		busy = true;
		try {
			const answer = await post<{ user_id?: string }>('/api/v1/auth/signup', {
				email,
				username,
				password,
				human,
				code: inviteCode.trim()
			});
			const me = await session.verify();
			if (!me)
				return fail(
					'Account created, but this browser did not keep the session. Sign in to continue.'
				);
			if (answer?.user_id && me.id && answer.user_id !== me.id)
				return fail('Account created, but the session names another account. Sign in to continue.');
			open = false;
			toasts.push(
				'Account created',
				`You are signed in as ${me.display_name || me.username}.`,
				'success'
			);
		} catch (err: any) {
			fail(err?.message ?? 'Could not create the account');
		} finally {
			busy = false;
		}
	}

	function close() {
		open = false;
		message = '';
	}
</script>

<svelte:window onkeydown={(e) => open && e.key === 'Escape' && close()} />

<div use:portal>
	{#if open}
		<div
			data-slot="dialog-overlay"
			class="fixed inset-0 bg-black/95 data-[state=open]:animate-in data-[state=open]:fade-in-0 z-[10110]"
			data-dialog-overlay=""
			data-state="open"
			onclick={close}
			role="presentation"
		></div>

		<div
			data-slot="dialog-content"
			class="fixed top-[50%] left-[50%] grid w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 rounded-lg bg-background duration-200 auth-panel z-[10111] overflow-hidden border border-white/[0.06] p-0 text-white shadow-2xl shadow-black/70 sm:max-w-[420px]"
			role="dialog"
			aria-modal="true"
			aria-labelledby="auth-title"
		>
			<div class="auth-edge c-1l8dgc0"></div>
			<div class="auth-hatch c-1l8dgc0"></div>
			<span class="auth-arc c-1l8dgc0"></span>
			<span class="auth-dots c-1l8dgc0"></span>

			<div class="relative overflow-hidden c-1l8dgc0">
				<div class="relative flex w-full items-start c-1l8dgc0">
					<div
						class="w-full px-7 pt-7 pb-7 c-1l8dgc0"
						class:hidden={tab !== 'login'}
						inert={tab !== 'login'}
					>
						<div class="mb-5 c-1l8dgc0">
							<div id="auth-title" class="text-2xl font-black tracking-tight text-white">
								Welcome back
							</div>
							<p class="mt-1 text-sm text-gray-500 c-1l8dgc0">Sign in to continue your journey.</p>
						</div>

						<div class="auth-tabs c-1l8dgc0">
							<button
								type="button"
								class="auth-tab c-1l8dgc0"
								class:is-active={tab === 'login'}
								onclick={() => (tab = 'login')}>Sign In</button
							>
							<button
								type="button"
								class="auth-tab c-1l8dgc0"
								class:is-active={tab === 'register'}
								onclick={() => (tab = 'register')}>Create Account</button
							>
						</div>

						<form class="flex flex-col gap-3.5 c-1l8dgc0" onsubmit={submitLogin}>
							<div class="flex flex-col gap-1.5 c-1l8dgc0">
								<label
									for="login-email"
									class="text-[11px] font-semibold tracking-widest text-gray-500 uppercase c-1l8dgc0"
									>Email or Username</label
								>
								<input
									data-slot="input"
									class="flex w-full min-w-0 rounded-md border px-3 py-1 text-base shadow-xs outline-none selection:bg-primary selection:text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30 h-11 border-white/[0.08] bg-[#0a0b10] text-white transition-colors placeholder:text-gray-500 focus:bg-[#0d0e15] focus:ring-0 c-18rf843"
									type="text"
									id="login-email"
									name="identifier"
									autocomplete="username"
									placeholder="you@example.com"
									required
									bind:value={identifier}
								/>
							</div>

							<div class="flex flex-col gap-1.5 c-1l8dgc0">
								<div class="flex items-center justify-between c-1l8dgc0">
									<label
										for="login-password"
										class="text-[11px] font-semibold tracking-widest text-gray-500 uppercase c-1l8dgc0"
										>Password</label
									>
									<button
										type="button"
										class="text-[11px] font-medium text-primary hover:underline c-1l8dgc0"
										>Forgot Password?</button
									>
								</div>
								<div class="relative c-1l8dgc0">
									<input
										data-slot="input"
										class="flex w-full min-w-0 rounded-md border px-3 py-1 text-base shadow-xs outline-none selection:bg-primary selection:text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30 h-11 border-white/[0.08] bg-[#0a0b10] pr-10 text-white transition-colors placeholder:text-gray-500 focus:bg-[#0d0e15] focus:ring-0 c-18rf843"
										type={showPassword ? 'text' : 'password'}
										id="login-password"
										name="password"
										autocomplete="current-password"
										placeholder="••••••••"
										required
										bind:value={password}
									/>
									<button
										type="button"
										class="absolute top-1/2 right-3 -translate-y-1/2 text-gray-600 transition-colors hover:text-gray-300 c-1l8dgc0"
										aria-label={showPassword ? 'Hide password' : 'Show password'}
										onclick={() => (showPassword = !showPassword)}
									>
										<svg
											xmlns="http://www.w3.org/2000/svg"
											width="24"
											height="24"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											stroke-linejoin="round"
											aria-hidden="true"
											class="lucide-icon lucide lucide-eye size-4"
											><path
												d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"
											></path><circle cx="12" cy="12" r="3"></circle></svg
										>
									</button>
								</div>
							</div>

							{#if message && tab === 'login'}
								<div
									class="mt-2 rounded-md border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400 c-1l8dgc0"
									role="alert"
								>
									{message}
								</div>
							{/if}

							<button type="submit" class="auth-submit c-1l8dgc0" disabled={busy}>
								{busy ? 'Signing in…' : 'Sign In'}
							</button>

							<div class="my-4 flex items-center gap-3 c-1l8dgc0">
								<div class="h-px flex-1 bg-white/10"></div>
								<span class="text-[10px] font-semibold uppercase tracking-widest text-white/35"
									>Or</span
								>
								<div class="h-px flex-1 bg-white/10"></div>
							</div>
							<button
								type="button"
								class="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/[0.08] c-1l8dgc0"
								onclick={googleSignIn}
								><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"
									><path
										fill="#EA4335"
										d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
									/><path
										fill="#4285F4"
										d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
									/><path
										fill="#FBBC05"
										d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
									/><path
										fill="#34A853"
										d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
									/></svg
								>Sign in with Google</button
							>

							<p class="mt-1 text-center text-xs text-gray-500 c-1l8dgc0">
								Don't have an account?
								<button
									type="button"
									class="ml-1 text-primary transition-colors hover:underline c-1l8dgc0"
									onclick={() => (tab = 'register')}>Sign up</button
								>
							</p>
						</form>
					</div>

					<div
						class="w-full px-7 pt-7 pb-7 c-1l8dgc0"
						class:hidden={tab !== 'register'}
						inert={tab !== 'register'}
					>
						<div class="mb-5 c-1l8dgc0">
							<div class="text-2xl font-black tracking-tight text-white">Join CloudHub</div>
							<p class="mt-1 text-sm text-gray-500 c-1l8dgc0">Start your anime journey today.</p>
						</div>

						<div class="auth-tabs c-1l8dgc0">
							<button
								type="button"
								class="auth-tab c-1l8dgc0"
								class:is-active={tab === 'login'}
								onclick={() => (tab = 'login')}>Sign In</button
							>
							<button
								type="button"
								class="auth-tab c-1l8dgc0"
								class:is-active={tab === 'register'}
								onclick={() => (tab = 'register')}>Create Account</button
							>
						</div>

						<form class="flex flex-col gap-3.5 c-1l8dgc0" onsubmit={submitRegister}>
							<div class="flex flex-col gap-1.5 c-1l8dgc0">
								<label
									for="reg-email"
									class="text-[11px] font-semibold tracking-widest text-gray-500 uppercase c-1l8dgc0"
									>Email</label
								>
								<input
									class="h-11 w-full rounded-md border border-white/[0.08] bg-[#0a0b10] px-3 pr-10 text-white placeholder:text-gray-500 focus:ring-0 c-18rf843"
									type="email"
									id="reg-email"
									name="email"
									placeholder="you@example.com"
									autocomplete="email"
									required
									bind:value={email}
								/>
							</div>
							<div class="flex flex-col gap-1.5 c-1l8dgc0">
								<label
									for="reg-username"
									class="text-[11px] font-semibold tracking-widest text-gray-500 uppercase c-1l8dgc0"
									>Username</label
								>
								<input
									class="h-11 w-full rounded-md border border-white/[0.08] bg-[#0a0b10] px-3 pr-10 text-white placeholder:text-gray-500 focus:ring-0 c-18rf843"
									type="text"
									id="reg-username"
									name="username"
									placeholder="coolweeb42"
									autocomplete="username"
									autocapitalize="none"
									autocorrect="off"
									spellcheck="false"
									maxlength="20"
									required
									bind:value={username}
								/>
							</div>
							<div class="flex flex-col gap-1.5 c-1l8dgc0">
								<label
									for="reg-password"
									class="text-[11px] font-semibold tracking-widest text-gray-500 uppercase c-1l8dgc0"
									>Password</label
								>
								<div class="relative c-1l8dgc0">
									<input
										class="h-11 w-full rounded-md border border-white/[0.08] bg-[#0a0b10] px-3 pr-10 text-white placeholder:text-gray-500 focus:ring-0 c-18rf843"
										type={showRegPassword ? 'text' : 'password'}
										id="reg-password"
										name="password"
										placeholder="••••••••"
										autocomplete="new-password"
										required
										bind:value={password}
									/>
									<button
										type="button"
										class="absolute top-1/2 right-3 -translate-y-1/2 text-gray-600 transition-colors hover:text-gray-300 c-1l8dgc0"
										aria-label={showRegPassword ? 'Hide password' : 'Show password'}
										onclick={() => (showRegPassword = !showRegPassword)}
									>
										<svg
											xmlns="http://www.w3.org/2000/svg"
											width="24"
											height="24"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											stroke-linejoin="round"
											aria-hidden="true"
											class="lucide-icon lucide lucide-eye size-4"
											><path
												d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"
											></path><circle cx="12" cy="12" r="3"></circle></svg
										>
									</button>
								</div>
							</div>
							<div class="flex flex-col gap-1.5 c-1l8dgc0">
								<label
									for="reg-confirm"
									class="text-[11px] font-semibold tracking-widest text-gray-500 uppercase c-1l8dgc0"
									>Confirm Password</label
								>
								<div class="relative c-1l8dgc0">
									<input
										class="h-11 w-full rounded-md border border-white/[0.08] bg-[#0a0b10] px-3 pr-10 text-white placeholder:text-gray-500 focus:ring-0 c-18rf843"
										type={showRegConfirm ? 'text' : 'password'}
										id="reg-confirm"
										name="confirm-password"
										placeholder="••••••••"
										autocomplete="new-password"
										required
										bind:value={confirm}
									/>
									<button
										type="button"
										class="absolute top-1/2 right-3 -translate-y-1/2 text-gray-600 transition-colors hover:text-gray-300 c-1l8dgc0"
										aria-label={showRegConfirm ? 'Hide password' : 'Show password'}
										onclick={() => (showRegConfirm = !showRegConfirm)}
									>
										<svg
											xmlns="http://www.w3.org/2000/svg"
											width="24"
											height="24"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											stroke-linejoin="round"
											aria-hidden="true"
											class="lucide-icon lucide lucide-eye size-4"
											><path
												d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"
											></path><circle cx="12" cy="12" r="3"></circle></svg
										>
									</button>
								</div>
							</div>

							{#if needsInvite}
								<div class="flex flex-col gap-1.5 c-1l8dgc0">
									<label
										for="reg-invite"
										class="text-[11px] font-semibold tracking-widest text-gray-500 uppercase c-1l8dgc0"
										>Invite code</label
									>
									<input
										class="h-11 w-full rounded-md border border-white/[0.08] bg-[#0a0b10] px-3 text-white placeholder:text-gray-500 focus:ring-0 c-18rf843"
										type="text"
										id="reg-invite"
										name="invite"
										placeholder="Ask the owner for the code"
										autocomplete="off"
										spellcheck="false"
										bind:value={inviteCode}
									/>
									<p class="form-hint c-vqvdfg">This site is invite-only right now.</p>
								</div>
							{/if}

							{#if turnstileSiteKey}
								<!-- Second lock: rendered only when the deployment has both keys. -->
								<div class="turnstile-slot" bind:this={turnstileEl}></div>
								{#if turnstileError}
									<p class="form-hint c-vqvdfg">
										Bot check failed — reload the dialog to try again.
									</p>
								{/if}
							{/if}

							<div
								class="verify-strip c-1l8dgc0"
								class:is-solved={verify === 'solved'}
								class:is-error={verify === 'error'}
								role="status"
								aria-live="polite"
							>
								{#if verify === 'solved'}
									<svg
										xmlns="http://www.w3.org/2000/svg"
										width="14"
										height="14"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2.5"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
										class="lucide-icon lucide lucide-check"><path d="M20 6 9 17l-5-5"></path></svg
									>
									<span>Verified — you're human</span>
								{:else if verify === 'error'}
									<svg
										xmlns="http://www.w3.org/2000/svg"
										width="14"
										height="14"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2.5"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
										class="lucide-icon lucide lucide-triangle-alert"
										><path
											d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"
										></path><path d="M12 9v4"></path><path d="M12 17h.01"></path></svg
									>
									<span
										>Check failed — <button type="button" class="underline" onclick={solveHuman}
											>retry</button
										></span
									>
								{:else}
									<svg
										xmlns="http://www.w3.org/2000/svg"
										width="14"
										height="14"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2.5"
										stroke-linecap="round"
										aria-hidden="true"
										class="animate-spin lucide-icon lucide lucide-loader-circle"
										><path d="M21 12a9 9 0 1 1-6.219-8.56"></path></svg
									>
									<span>Verifying you're human…</span>
								{/if}
								<span
									class="ml-auto text-[0.62rem] font-semibold tracking-widest uppercase opacity-80"
									>Cloudflare</span
								>
							</div>

							{#if message}
								<div
									class="rounded-md border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400 c-1l8dgc0"
									role="alert"
								>
									{message}
								</div>
							{/if}

							<button
								type="submit"
								class="auth-submit c-1l8dgc0"
								disabled={busy || verify !== 'solved'}
							>
								{busy ? 'Creating…' : 'Create Account'}
							</button>

							<div class="my-4 flex items-center gap-3 c-1l8dgc0">
								<div class="h-px flex-1 bg-white/10"></div>
								<span class="text-[10px] font-semibold uppercase tracking-widest text-white/35"
									>Or</span
								>
								<div class="h-px flex-1 bg-white/10"></div>
							</div>
							<button
								type="button"
								class="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/[0.08] c-1l8dgc0"
								onclick={googleSignIn}
								><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"
									><path
										fill="#EA4335"
										d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
									/><path
										fill="#4285F4"
										d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
									/><path
										fill="#FBBC05"
										d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
									/><path
										fill="#34A853"
										d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
									/></svg
								>Sign in with Google</button
							>
							<p class="mt-1 text-center text-xs text-gray-500 c-1l8dgc0">
								Already have an account?
								<button
									type="button"
									class="ml-1 text-primary transition-colors hover:underline c-1l8dgc0"
									onclick={() => (tab = 'login')}>Sign in</button
								>
							</p>
						</form>
					</div>
				</div>
			</div>

			<button
				type="button"
				class="absolute top-3 right-3 z-10 text-gray-500 transition-colors hover:text-white"
				aria-label="Close"
				onclick={close}
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					width="24"
					height="24"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
					class="size-4"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg
				>
			</button>
		</div>
	{/if}
</div>
