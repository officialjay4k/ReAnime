import { describe, expect, it } from 'vitest';
import { containsBannedChatText, maskBannedChatText } from '../src/lib/server/chat-filter';
import { chat } from '../src/lib/server/chat';

describe('chat language filter', () => {
	it('allows ordinary chat', () => {
		expect(containsBannedChatText('that episode was peak, watch it tonight')).toBe(false);
		expect(containsBannedChatText('')).toBe(false);
		expect(maskBannedChatText('hello everyone')).toBe('hello everyone');
	});

	it('catches slurs and hard profanity, including leetspeak evasions', () => {
		expect(containsBannedChatText('you n1gger')).toBe(true);
		expect(containsBannedChatText('NIGGA please')).toBe(true);
		expect(containsBannedChatText('that is fucking wild')).toBe(true);
	});

	it('masks banned tokens but keeps the rest of the line', () => {
		const masked = maskBannedChatText('hey n1gger how are you');
		expect(masked).not.toContain('n1gger');
		expect(masked).toContain('how are you');
	});

	it('masks banned lines already stored in chat history', () => {
		const history = chat.history();
		for (const m of history) expect(containsBannedChatText(m.text)).toBe(false);
	});
});
