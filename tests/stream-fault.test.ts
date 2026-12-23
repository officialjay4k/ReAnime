import { describe, expect, it } from 'vitest';
import { noteStreamFault, streamRowDead } from '../src/lib/server/anivexa';

// Rows are condemned per host and top folder, so each case needs its own host.
const url = (host: string) => `https://${host}/anime/a/index.m3u8`;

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

	it('keeps faults apart per host', () => {
		const a = url('one.example');
		const b = url('two.example');
		noteStreamFault(a);
		noteStreamFault(b);
		expect(streamRowDead(a)).toBe(false);
		expect(streamRowDead(b)).toBe(false);
	});
});
