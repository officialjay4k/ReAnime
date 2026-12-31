/**
 * Global chat. Event names (`chat_batch`, `chat_presence`, `online_count`,
 * `stats_update`) are kept so the client contract is unchanged, but the log
 * lives in our store so it survives restarts and works across serverless
 * instances: SSE where the runtime allows it, polling otherwise.
 */
import { avatarOf } from '$lib/avatar';
import { db, save, plateClass, plateDelay, ownsCosmetic } from '$lib/server/db';
import { maskBannedChatText } from '$lib/server/chat-filter';

export interface ChatMessage {
	id: string;
	seq: number;
	name: string;
	username: string;
	color: string;
	text: string;
	at: number;
	/** Resolved on read so a member who changes picture updates old lines. */
	avatar?: string;
	frame?: string;
	rn_class?: string;
	rn_delay?: string;
	effect?: string;
}

type Sink = (event: string, data: unknown) => void;

export const CHAT_LIMIT = 30;

const makeId = () => `${Date.now().toString(16)}${Math.floor(Math.random() * 0xffff).toString(16)}`;
const EPOCH = Number('1790668861552576074');

class ChatHub {
	private clients = new Set<Sink>();

	/** Last CHAT_LIMIT messages, oldest first, each stamped with its author's current picture. */
	history(): ChatMessage[] {
		const log = db().chat ?? [];
		const users = db().users;
		return (log.slice(-CHAT_LIMIT) as ChatMessage[]).map((m) => {
			// Lines stored before the send-side filter existed are masked on
			// the way out, so a violation already in the log stops being
			// replayed to every visitor (and into the persistent dock preview).
			m = { ...m, text: maskBannedChatText(m.text) };
			const author = users.find((u) => u.username.toLowerCase() === m.username);
			return {
				...m,
				avatar: avatarOf(author),
				frame: author?.avatarFrame ?? '',
				rn_class: plateClass(
					ownsCosmetic(author?.id ?? '', author?.nameplate) ? author?.nameplate : ''
				),
				rn_delay: plateDelay(author?.username),
				effect: author?.profileEffect ?? ''
			};
		});
	}

	/** Signed-in sessions, nothing else: presence must be real before launch. */
	get onlineCount(): number {
		return new Set(db().sessions.map((s) => s.user_id)).size;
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

	send(user: { username: string; role: string; pfp?: string | null }, text: string): ChatMessage {
		const message: ChatMessage = {
			id: makeId(),
			seq: this.nextSeq(),
			name: user.username,
			username: user.username.toLowerCase(),
			color: user.role === 'Admin' ? '#ff7a45' : '#63d886',
			text: text.slice(0, 400),
			at: Date.now(),
			avatar: avatarOf(user),
			rn_class: plateClass((user as any).nameplate),
			rn_delay: plateDelay(user.username),
			effect: (user as any).profileEffect ?? ''
		};
		const log = [...(db().chat ?? []), message].slice(-CHAT_LIMIT);
		db().chat = log as never;
		save();
		this.broadcast('batch', { epoch: EPOCH, messages: [message], online: this.onlineCount });
		return message;
	}
}

export const chat = new ChatHub();
