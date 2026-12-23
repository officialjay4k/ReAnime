import { describe, expect, it } from 'vitest';
import {
	markStreamDead,
	noteStreamFault,
	streamFingerprint,
	streamRowDead
} from '../src/lib/server/anivexa';

const url = (host: string, file = 'a') => `https://${host}/anime/${file}/index.m3u8`;

describe('streamFingerprint', () => {
	it('names the host and the file folder', () => {
		expect(streamFingerprint('https://cdn.example/_v7/abc123/index.m3u8')).toBe(
			'cdn.example/_v7/abc123'
		);
	});

	it('keeps two files of one bucket apart', () => {
		const one = 'https://cdn.example/_v7/abc123/index.m3u8';
		const two = 'https://cdn.example/_v7/def456/index.m3u8';
		expect(streamFingerprint(one)).not.toBe(streamFingerprint(two));
	});

	it('groups a file with the segments under it', () => {
		const master = 'https://cdn.example/_v7/abc123/index.m3u8?token=one';
		const segment = 'https://cdn.example/_v7/abc123/seg-1.ts';
		expect(streamFingerprint(master)).toBe(streamFingerprint(segment));
	});
});

describe('noteStreamFault', () => {
	it('keeps a row after a single upstream fault', () => {
		const one = url('single.example');
		noteStreamFault(one);
		expect(streamRowDead(one)).toBe(false);
	});

	it('condemns a row once the fault repeats', () => {
		const twice = url('twice.example');
		noteStreamFault(twice);
		noteStreamFault(twice);
		expect(streamRowDead(twice)).toBe(true);
	});

	it('keeps faults apart per file in one bucket', () => {
		const a = url('bucket.example', 'one');
		const b = url('bucket.example', 'two');
		markStreamDead(a);
		expect(streamRowDead(a)).toBe(true);
		expect(streamRowDead(b)).toBe(false);
	});
});
