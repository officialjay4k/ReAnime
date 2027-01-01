const key = process.env.RESEND_API_KEY;
const from = process.env.MAIL_FROM ?? '';
const site = process.env.PUBLIC_SITE_URL ?? 'http://localhost:12000';

/** Mail needs both a key and an explicit sender: Resend rejects placeholder domains. */
export const mailEnabled = (): boolean => Boolean(key && from);

const wrap = (heading: string, body: string, cta: string, href: string) => `<!doctype html>
<html><body style="margin:0;background:#0b0b0f;font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#e8e8ee">
  <div style="max-width:520px;margin:0 auto;padding:40px 24px">
    <p style="font-size:20px;font-weight:800;letter-spacing:-.02em;margin:0 0 28px">CloudHub</p>
    <h1 style="font-size:24px;margin:0 0 12px">${heading}</h1>
    <p style="font-size:15px;line-height:1.6;color:#a8a8b8;margin:0 0 28px">${body}</p>
    <a href="${href}" style="display:inline-block;background:#e0457b;color:#fff;text-decoration:none;font-weight:600;padding:13px 24px;border-radius:10px">${cta}</a>
    <p style="font-size:12px;color:#6b6b7b;margin:32px 0 0">If the button doesn't work, open this link:<br>${href}</p>
  </div>
</body></html>`;

export function verificationEmail(username: string, token: string) {
	const href = `${site}/verify?token=${encodeURIComponent(token)}`;
	return {
		subject: 'Confirm your CloudHub email',
		html: wrap(
			`Welcome, ${username}`,
			'Confirm this address to activate your account. The link expires in 24 hours.',
			'Confirm email',
			href
		),
		text: `Welcome, ${username}. Confirm your email: ${href}`
	};
}

export function resetEmail(username: string, token: string) {
	const href = `${site}/reset?token=${encodeURIComponent(token)}`;
	return {
		subject: 'Reset your CloudHub password',
		html: wrap(
			`Password reset`,
			`Hi ${username}, use the button to choose a new password. The link expires in one hour. If you didn't ask for this, ignore the email.`,
			'Choose new password',
			href
		),
		text: `Reset your password: ${href}`
	};
}

export async function sendMail(
	to: string,
	subject: string,
	html: string,
	text: string
): Promise<boolean> {
	if (!mailEnabled()) {
		console.warn(
			'[mail] mailer not configured (RESEND_API_KEY + MAIL_FROM), skipped:',
			subject,
			'->',
			to
		);
		return false;
	}
	try {
		const res = await fetch('https://api.resend.com/emails', {
			method: 'POST',
			headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
			body: JSON.stringify({ from, to: [to], subject, html, text })
		});
		if (!res.ok) {
			console.error('[mail] send failed', res.status, (await res.text()).slice(0, 200));
			return false;
		}
		return true;
	} catch (err) {
		console.error('[mail] send error', (err as Error).message);
		return false;
	}
}
