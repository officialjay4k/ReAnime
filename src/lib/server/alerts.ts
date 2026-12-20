/**
 * A one-line alert to the team's Discord channel, for the things a person should
 * look at rather than a log line nobody reads.
 *
 * Deliberately quiet: no webhook configured means no request, a slow or broken
 * webhook never fails the request that triggered it, and nothing from a user's
 * account beyond an id and a count is sent. `allowed_mentions` is emptied so a
 * username can never ping the whole server.
 */
const TIMEOUT_MS = 4_000;

export type AlertFields = Record<string, string | number | boolean | null | undefined>;

export async function discordAlert(title: string, fields: AlertFields = {}): Promise<boolean> {
	const url = process.env.DISCORD_WEBHOOK_URL;
	if (!url) return false;

	const lines = Object.entries(fields)
		.filter(([, value]) => value !== null && value !== undefined && value !== '')
		.map(([key, value]) => `**${key}:** ${String(value).slice(0, 200)}`);

	try {
		const response = await fetch(url, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				content: `**${title}**${lines.length ? `\n${lines.join('\n')}` : ''}`,
				allowed_mentions: { parse: [] }
			}),
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
		return response.ok;
	} catch {
		// The alert is a courtesy; the freeze it accompanies already happened.
		return false;
	}
}
