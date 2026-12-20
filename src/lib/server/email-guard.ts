/**
 * Addresses that cannot belong to a member.
 *
 * A test that signs up leaves a row in the real user table, and the reserved
 * domains (RFC 2606) are exactly what probes reach for: `example.com`,
 * `something.test`, `invalid`, `localhost`. Blocking them at registration keeps
 * the member list honest even when a script points at production by mistake —
 * which is how the table grew to 193 accounts.
 *
 * Disposable inboxes are here for the same reason: nobody reads them, so the
 * account is a throwaway whatever created it.
 *
 * `ALLOW_TEST_EMAILS=1` turns the check off for a local server the test suite
 * starts itself.
 */
const RESERVED_DOMAINS = ['example.com', 'example.org', 'example.net'];
const RESERVED_SUFFIXES = ['.test', '.example', '.invalid', '.localhost', '.local'];
const DISPOSABLE_DOMAINS = [
	'mailinator.com',
	'guerrillamail.com',
	'sharklasers.com',
	'tempmail.com',
	'temp-mail.org',
	'10minutemail.com',
	'yopmail.com',
	'trashmail.com',
	'dispostable.com'
];

export const isThrowawayEmail = (email: string): boolean => {
	if (process.env.ALLOW_TEST_EMAILS === '1') return false;
	const domain = email.trim().toLowerCase().split('@')[1] ?? '';
	if (!domain) return false;
	if (RESERVED_DOMAINS.includes(domain)) return true;
	if (RESERVED_SUFFIXES.some((suffix) => domain.endsWith(suffix))) return true;
	return DISPOSABLE_DOMAINS.includes(domain);
};
