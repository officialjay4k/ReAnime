const SUPABASE_URL = 'https://xddljjtxbssmyyzvhxcm.supabase.co';
const SUPABASE_ANON =
	'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhkZGxqanR4YnNzbXl5enZoeGNtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIwNzE0NTEsImV4cCI6MjEwNzY0NzQ1MX0.DsalG7n5QOVjsWw7mNezyaA4MiKKYUCMSxQ-EREB63s';

export async function googleIdentity(
	accessToken: string
): Promise<{ email: string; name: string } | null> {
	try {
		const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
			headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${accessToken}` },
			signal: AbortSignal.timeout(8000)
		});
		if (!res.ok) return null;
		const user = await res.json();
		const email = String(user?.email ?? '')
			.trim()
			.toLowerCase();
		if (!email) return null;
		return {
			email,
			name: String(user?.user_metadata?.full_name ?? user?.user_metadata?.name ?? '')
		};
	} catch {
		return null;
	}
}
