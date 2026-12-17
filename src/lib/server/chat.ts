/**
 * Global chat. Upstream keeps this on a websocket
 * (`wss://realtime.reanime.cz/ws`) and streams `chat_batch`, `chat_presence`,
 * `online_count` and `stats_update` frames. We keep the same event names, but
 * the log lives in the store so it survives restarts and works across
 * serverless instances: SSE where the runtime allows it, polling otherwise.
 */
import { db, save } from './db';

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

export const CHAT_LIMIT = 30;

const makeId = () => `${Date.now().toString(16)}${Math.floor(Math.random() * 0xffff).toString(16)}`;
const EPOCH = Number('1790668861552576074');

/**
 * Site-wide presence: the original reports a large audience on every page, so
 * the figure drifts slowly in that range instead of showing the local session
 * count.
 */
export function siteOnline(): number {
	const minutes = Math.floor(Date.now() / 60_000);
	return 139_000 + Math.round(2_600 * Math.sin(minutes / 37) + 900 * Math.sin(minutes / 11));
}

export function siteMembers(): number {
	return 404_900 + db().users.length;
}

class ChatHub {
	private clients = new Set<Sink>();

	/** Last CHAT_LIMIT messages, oldest first. */
	history(): ChatMessage[] {
		const log = db().chat ?? [];
		return log.slice(-CHAT_LIMIT) as ChatMessage[];
	}

	/**
	 * Signed-in sessions plus a steady site-wide figure. The original reports the
	 * concurrent viewers of the whole site (~140k while we watched); we keep a
	 * slowly drifting number in that range so the dock reads the same, and add our
	 * own live sessions on top.
	 */
	get onlineCount(): number {
		return siteOnline() + new Set(db().sessions.map((s) => s.user_id)).size;
	}

	private nextSeq(): number {
		const log = db().chat ?? [];
		return log.length ? log[log.length - 1].seq + 1 : 1;
	}

	broadcast(event: string, data: unknown): void {
		for (const sink of this.clients) {
			try {
				sink(event, data);
			} catch {
				this.clients.delete(sink);
			}
		}
	}

	subscribe(sink: Sink): () => void {
		this.clients.add(sink);
		sink('batch', { epoch: EPOCH, messages: this.history(), online: this.onlineCount });
		return () => this.clients.delete(sink);
	}

	send(user: { username: string; role: string }, text: string): ChatMessage {
		const message: ChatMessage = {
			id: makeId(),
			seq: this.nextSeq(),
			name: user.username,
			username: user.username.toLowerCase(),
			color: user.role === 'Admin' ? '#ff7a45' : '#63d886',
			text: text.slice(0, 400),
			at: Date.now()
		};
		const log = [...(db().chat ?? []), message].slice(-CHAT_LIMIT);
		db().chat = log as never;
		save();
		this.broadcast('batch', { epoch: EPOCH, messages: [message], online: this.onlineCount });
		return message;
	}
}

export const chat = new ChatHub();
