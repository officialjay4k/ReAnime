"""Fresh-install cleanup: no CloudHub residue, no seeded accounts or content."""
import re
import sys

edits = []


def patch(path, pairs):
    src = open(path, encoding='utf-8').read()
    for old, new in pairs:
        if old not in src:
            sys.exit(f'missing in {path}:\n{old[:200]}')
        src = src.replace(old, new, 1)
    open(path, 'w', encoding='utf-8').write(src)
    edits.append(path)


# --- db.ts: env var name, and no seeded admin with a baked-in password -------
patch(
    'src/lib/server/db.ts',
    [
        (
            "const DATA_DIR =\n\tprocess.env.CloudHub_DATA_DIR ?? join(process.env.VERCEL ? '/tmp' : process.cwd(), process.env.VERCEL ? 'reanime' : 'data/runtime');",
            "const DATA_DIR =\n\tprocess.env.REANIME_DATA_DIR ??\n\tjoin(process.env.VERCEL ? '/tmp' : process.cwd(), process.env.VERCEL ? 'reanime' : 'data/runtime');",
        ),
        (
            """function seed(): DB {
	const created_at = new Date('2026-07-28T21:27:03.710Z').toISOString();
	const admin: User = {
		id: 'admin',
		username: 'admin',
		display_name: 'Admin',
		email: 'admin@ch.4kun.top',
		password: hashPassword(process.env.ADMIN_PASSWORD ?? 'kRBx2bk-Pyh2R0N9Jgk-'),
		role: 'Admin',
		created_at,
		xp: 0,
		level: 1,
		selenite: 0,
		pfp: '',
		banner: '',
		bio: '',
		avatarFrame: '',
		nameplate: '',
		profileEffect: '',
		title: '',
		isPrivate: false,
		showOnlineStatus: true,
		settings: defaultSettings(),
		badges: [],
		streak: 0,
		last_claim: null,
		claimed_quests: [],
		email_verified: true
	};
	return {
		users: [admin],""",
            """function seed(): DB {
	return {
		users: [],""",
        ),
    ],
)

# --- mail.ts / pg.ts: neutral defaults -------------------------------------
patch(
    'src/lib/server/mail.ts',
    [
        ("const from = process.env.MAIL_FROM ?? 'ReAnime <noreply@ch.4kun.top>';", "const from = process.env.MAIL_FROM ?? 'ReAnime <no-reply@reanime.local>';"),
        ("const site = process.env.PUBLIC_SITE_URL ?? 'https://ch.4kun.top';", "const site = process.env.PUBLIC_SITE_URL ?? 'http://localhost:12000';"),
    ],
)
patch('src/lib/server/pg.ts', [("const SCHEMA = process.env.PG_SCHEMA ?? 'cloudhub';", "const SCHEMA = process.env.PG_SCHEMA ?? 'reanime';")])

# --- comments that cite the old host --------------------------------------
patch(
    'src/lib/server/w2g.ts',
    [(" * Watch2Gether lobby, mirrored from `GET https://ch.4kun.top/api/v1/watch2gether/rooms`", " * Watch2Gether lobby, mirroring the upstream `GET /api/v1/watch2gether/rooms` payload.")],
)
patch(
    'src/lib/server/chat.ts',
    [(" * (`wss://realtime.ch.4kun.top/ws`) and streams `chat_batch`, `chat_presence`,", " * (`wss://realtime.reanime.cz/ws`) and streams `chat_batch`, `chat_presence`,")],
)
patch(
    'src/lib/server/shop.ts',
    [(" * Shop catalogue, captured verbatim from `GET https://ch.4kun.top/api/v1/shop`", " * Shop catalogue, captured verbatim from the upstream `GET /api/v1/shop`.")],
)

# --- share/canonical/contact links ---------------------------------------
patch(
    'src/routes/+page.svelte',
    [('\t<link rel="canonical" href="https://ch.4kun.top/" />\n', '')],
)
patch(
    'src/routes/leaderboard/+page.svelte',
    [
        ("await navigator.clipboard.writeText('https://ch.4kun.top');", "await navigator.clipboard.writeText(location.origin);"),
        ("window.open('https://ch.4kun.top', '_blank');", "window.open(location.origin, '_blank');"),
    ],
)
patch(
    'src/routes/contact/+page.svelte',
    [
        (
            "{[['Business', 'partners@ch.4kun.top'], ['Legal', 'legal@ch.4kun.top'], ['Press', 'press@ch.4kun.top']] as [label, mail]}",
            "{[['Business', 'partners@reanime.cz'], ['Legal', 'legal@reanime.cz'], ['Press', 'press@reanime.cz']] as [label, mail]}",
        )
    ],
)

print('patched:', ', '.join(edits))
