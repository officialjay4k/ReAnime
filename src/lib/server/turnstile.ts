/**
 * Cloudflare Turnstile, optional and additive.
 *
 * The site already has its own human check; Turnstile is the second lock, and it
 * is only enforced when a secret is configured. `turnstileGate` says whether the
 * check is required at all, so the caller does not have to know the environment.
 */
export type TurnstileVerdict = { ok: boolean; reason?: string };

export async function verifyTurnstile(
	token: string,
	secret: string,
	remoteIp?: string
): Promise<TurnstileVerdict> {
	if (!secret) return { ok: false, reason: 'not-configured' };
	if (!token) return { ok: false, reason: 'missing-token' };
	const form = new FormData();
	form.append('secret', secret);
	form.append('response', token);
	if (remoteIp) form.append('remoteip', remoteIp);
	const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
		method: 'POST',
		body: form
	}).catch(() => null);
	if (!response || !response.ok) return { ok: false, reason: 'unreachable' };
	const body = (await response.json().catch(() => null)) as { success?: boolean } | null;
	return body?.success ? { ok: true } : { ok: false, reason: 'rejected' };
}

export type TurnstileGate =
	| { required: false }
	| { required: true; ok: true }
	| { required: true; ok: false; reason: string };

/** Decide whether a request may pass: off, passed, or refused with a reason. */
export async function turnstileGate(
	body: { turnstile?: unknown } | null | undefined,
	secret: string,
	remoteIp?: string
): Promise<TurnstileGate> {
	if (!secret) return { required: false };
	const token = String(body?.turnstile ?? '');
	const verdict = await verifyTurnstile(token, secret, remoteIp);
	return verdict.ok
		? { required: true, ok: true }
		: { required: true, ok: false, reason: verdict.reason ?? 'rejected' };
}
