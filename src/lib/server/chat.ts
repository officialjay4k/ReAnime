/**
 * Global chat. Upstream keeps this on a websocket
 * (`wss://realtime.reanime.cz/ws`) and streams `chat_batch`, `chat_presence`,
 * `online_count` and `stats_update` frames. The rebuild serves the same events
 * over Server-Sent Events because the Node adapter has no websocket upgrade
 * hook; the client sees the same batch/presence payloads.
 */

export interface ChatMessage {
	id: string;
	seq: number;
	name: string;
	username: string;
	color: string;
	text: string;
	at: number;
}

type Sink = (event: string, data: unknown) => void;

const COLORS = ['#d86375', '#6963d8', '#90d863', '#a163d8', '#63d886', '#d89263', '#d8c463', '#d88463'];

const hex = (n: number) => n.toString(16).padStart(2, '0');

const makeId = () => `${Date.now().toString(16)}${Math.floor(Math.random() * 0xffff).toString(16)}`;

const NAMES = [
	'rainpaw',
	'ketsushi',
	'blissett',
	'otakuyami',
	'tsoul',
	'healer',
	'otakkun',
	'sumithnub',
	'kage2644',
	'moonshine',
	'vpx',
	'coolhand'
];

const LINES = [
	'new op is actually good',
	"anyone else's player stuck on HD-2?",
	'||that reveal was wild||',
	'dub or sub, no wrong answer',
	'weekly rankings when',
	'just finished episode 4, no spoilers',
	'schedule says 22:30 but the show is already up',
	'chat is moving fast tonight',
	'the ED is better than the OP, fight me',
	'watch party later?',
	'first time here, this layout rules',
	'who is hosting the room for the finale'
];

interface Client {
	sink: Sink;
}

class ChatHub {
	private clients = new Set<Client>();
	private log: ChatMessage[] = [];
	private seq = 1;
	private online = 116180 + Math.floor(Math.random() * 200);

	constructor() {
		for (const line of LINES.slice(0, 6)) this.log.push(this.fake(line, 0));
		setInterval(() => this.tick(), 9000);
		setInterval(() => {
			this.online += Math.floor(Math.random() * 40) - 18;
			this.broadcast('online', this.online);
		}, 7000);
	}

	private fake(text: string, offset: number): ChatMessage {
		const name = NAMES[Math.floor(Math.random() * NAMES.length)];
		return {
			id: makeId(),
			seq: this.seq++,
			name,
			username: name,
			color: COLORS[Number.parseInt(hex(Math.floor(Math.random() * 255)), 16) % COLORS.length],
			text,
			at: Date.now() + offset
		};
	}

	private tick() {
		const message = this.fake(LINES[Math.floor(Math.random() * LINES.length)], 0);
		this.log = [...this.log, message].slice(-200);
		this.broadcast('batch', { epoch: 1790668861552576074, messages: [message], online: this.online });
	}

	broadcast(event: string, data: unknown) {
		for (const client of this.clients) {
			try {
				client.sink(event, data);
			} catch {
				this.clients.delete(client);
			}
		}
	}

	subscribe(sink: Sink): () => void {
		const client: Client = { sink };
		this.clients.add(client);
		sink('batch', { epoch: 1790668861552576074, messages: this.log.slice(-40), online: this.online });
		return () => this.clients.delete(client);
	}

	send(user: { username: string; role: string }, text: string): ChatMessage {
		const clean = text.slice(0, 400);
		const message: ChatMessage = {
			id: makeId(),
			seq: this.seq++,
			name: user.username,
			username: user.username.toLowerCase(),
			color: user.role === 'Admin' ? '#ff7a45' : '#63d886',
			text: clean,
			at: Date.now()
		};
		this.log = [...this.log, message].slice(-200);
		this.broadcast('batch', { epoch: 1790668861552576074, messages: [message], online: this.online });
		return message;
	}

	get onlineCount() {
		return this.online;
	}
}

export const chat = new ChatHub();
