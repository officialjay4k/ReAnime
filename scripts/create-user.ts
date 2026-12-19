/**
 * Create or list accounts without the signup form.
 *
 *   node --experimental-strip-types scripts/create-user.ts --list
 *   node --experimental-strip-types scripts/create-user.ts ana ana@example.com 'correct horse'
 *
 * Honours REANIME_DATA_DIR, so it can be pointed at a mounted volume.
 */
import {
	db,
	save,
	flush,
	initStore,
	hashPassword,
	uid,
	defaultSettings,
	type User
} from '../src/lib/server/db.ts';

const args = process.argv.slice(2);

// The store has to be loaded first: `db()` on an unloaded store hands back the
// seed document, and saving that would replace the live site's data with fixture
// rows. Writes are scheduled, so the process must also wait for them to land.
await initStore();

if (args.length === 0 || args[0] === '--help') {
	console.log('usage: create-user.ts [--list | <username> <email> <password> [--admin]]');
	process.exit(args.length === 0 ? 1 : 0);
}

if (args[0] === '--list') {
	for (const u of db().users) {
		console.log(
			`${u.id}  ${u.role.padEnd(5)}  ${u.username.padEnd(16)}  ${u.email}  lvl ${u.level}`
		);
	}
	process.exit(0);
}

const [username, email, password] = args;
if (!username || !email || !password) {
	console.error('need username, email and password');
	process.exit(1);
}
if (!email.includes('@') || username.length < 3 || password.length < 6) {
	console.error('email must contain @, username >= 3 chars, password >= 6 chars');
	process.exit(1);
}
if (db().users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
	console.error(`email already registered: ${email}`);
	process.exit(1);
}
if (db().users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
	console.error(`username already taken: ${username}`);
	process.exit(1);
}

const user: User = {
	id: uid(10),
	username,
	email,
	password: hashPassword(password),
	role: args.includes('--admin') ? 'Admin' : 'User',
	created_at: new Date().toISOString(),
	xp: 0,
	level: 1,
	selenite: 250,
	pfp: '',
	banner: '',
	bio: '',
	avatarFrame: '',
	nameplate: '',
	profileEffect: '',
	title: '',
	isPrivate: false,
	showOnlineStatus: false,
	settings: defaultSettings(),
	badges: ['newcomer'],
	streak: 0,
	last_claim: null,
	claimed_quests: []
};

db().users.push(user);
save();
await flush();
console.log(`created ${user.username} <${user.email}> (${user.role}) id=${user.id}`);
