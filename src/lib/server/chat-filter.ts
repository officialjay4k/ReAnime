/**
 * Global-chat language filter.
 *
 * The dock preview broadcasts the latest line to every page, and history is
 * replayed to anyone who opens chat, so a slur left in the log is effectively
 * published site-wide. Two jobs:
 *
 * - Sending: a message containing a banned term is refused outright
 *   (see chatSend in api.ts), matching the "No slurs or hate" chat rule.
 * - Reading: lines already in the log are masked token-by-token on the way
 *   out (see ChatHub.history), so old violations stop broadcasting the
 *   moment this deploys without rewriting stored history — moderators can
 *   still inspect the raw row in the store.
 *
 * Matching normalizes leetspeak (n1gger, nigg3r, $h1t) before testing word
 * boundaries, so the obvious evasions do not slip through.
 */

const BANNED = [
	'nigger',
	'nigga',
	'niggas',
	'niggers',
	'faggot',
	'fag',
	'fags',
	'kike',
	'kikes',
	'spic',
	'spics',
	'chink',
	'chinks',
	'gook',
	'gooks',
	'wetback',
	'wetbacks',
	'tranny',
	'trannies',
	'retard',
	'retarded',
	'retards',
	'fuck',
	'fucks',
	'fucking',
	'fucked',
	'motherfucker',
	'motherfuckers',
	'shit',
	'shits',
	'shitty',
	'bullshit',
	'bitch',
	'bitches',
	'cunt',
	'cunts',
	'whore',
	'whores',
	'slut',
	'sluts',
	'nazi',
	'nazis'
];

const LEET: Record<string, string> = {
	'0': 'o',
	'1': 'i',
	'3': 'e',
	'4': 'a',
	'5': 's',
	'7': 't',
	$: 's',
	'@': 'a',
	'!': 'i'
};

function normalize(text: string): string {
	return text
		.toLowerCase()
		.split('')
		.map((c) => LEET[c] ?? c)
		.join('')
		.replace(/[^a-z]+/g, ' ')
		.trim();
}

const BANNED_SET = new Set(BANNED);

export function containsBannedChatText(text: string): boolean {
	if (!text) return false;
	return normalize(text)
		.split(' ')
		.some((w) => BANNED_SET.has(w));
}

/** Replace each banned token with bullets, keeping the rest of the line readable. */
export function maskBannedChatText(text: string): string {
	if (!text || !containsBannedChatText(text)) return text;
	return text.replace(/[A-Za-z0-9@$!]+/g, (token) => {
		const key = token
			.toLowerCase()
			.split('')
			.map((c) => LEET[c] ?? c)
			.join('');
		return BANNED_SET.has(key) ? '••••••' : token;
	});
}
