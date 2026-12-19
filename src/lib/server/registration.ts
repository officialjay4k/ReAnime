/**
 * Who may register.
 *
 * The store wins, the environment is the fallback. That ordering is what lets an
 * operator reopen signups from /admin while `SIGNUP_CODE` is still set on the
 * deployment — the combination that once left every registration refused while
 * the dialog had no field to type a code into.
 */
export type Registration = { mode: 'open' | 'invite'; code: string };

export function registrationGate(
	stored?: { mode?: string; code?: string } | null,
	env: string | undefined = process.env.SIGNUP_CODE
): Registration {
	if (stored?.mode === 'open') return { mode: 'open', code: '' };
	if (stored?.mode === 'invite') {
		const code = String(stored.code ?? '').trim();
		return code ? { mode: 'invite', code } : { mode: 'open', code: '' };
	}
	const fallback = String(env ?? '').trim();
	return fallback ? { mode: 'invite', code: fallback } : { mode: 'open', code: '' };
}
