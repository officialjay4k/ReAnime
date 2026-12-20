import { describe, expect, it } from 'vitest';
import { cueAt, parseSpriteVtt } from '../src/lib/player-v1/seekPreview';

const cue = (from: number, to: number, x: number) =>
	`00:00:${String(from).padStart(2, '0')}.000 --> 00:00:${String(to).padStart(2, '0')}.000\n` +
	`/api/v1/stream/thumb?u=abc&s=def#xywh=${x},0,160,90`;

describe('parseSpriteVtt', () => {
	it('reads blank-line separated cues', () => {
		const vtt = ['WEBVTT', '', cue(0, 5, 0), '', cue(5, 10, 160), ''].join('\n');
		const cues = parseSpriteVtt(vtt);
		expect(cues).toHaveLength(2);
		expect(cues[1]).toMatchObject({ start: 5, end: 10, x: 160, y: 0, w: 160, h: 90 });
	});

	// The relay rewrites provider sheets without the separating blank line, and a
	// block-based parse then saw exactly one cue for the whole episode.
	it('reads cues written back to back', () => {
		const vtt = ['WEBVTT', cue(0, 5, 0), cue(5, 10, 160), cue(10, 15, 320)].join('\n');
		const cues = parseSpriteVtt(vtt);
		expect(cues.map((c) => c.start)).toEqual([0, 5, 10]);
		expect(cues.map((c) => c.x)).toEqual([0, 160, 320]);
	});

	it('keeps numeric cue identifiers out of the payload', () => {
		const vtt = ['WEBVTT', '', '1', '00:00:00.000 --> 00:00:05.000', '/thumb#xywh=0,0,160,90'].join('\n');
		expect(parseSpriteVtt(vtt)).toHaveLength(1);
	});

	it('drops cues whose payload has no xywh box', () => {
		const vtt = 'WEBVTT\n00:00:00.000 --> 00:00:05.000\n/thumb.webp\n';
		expect(parseSpriteVtt(vtt)).toEqual([]);
	});
});

describe('cueAt', () => {
	const cues = parseSpriteVtt(['WEBVTT', cue(0, 5, 0), cue(5, 10, 160), cue(10, 15, 320)].join('\n'));

	it('finds the cue covering a time', () => {
		expect(cueAt(cues, 0)).toMatchObject({ x: 0 });
		expect(cueAt(cues, 7)).toMatchObject({ x: 160 });
		expect(cueAt(cues, 14.9)).toMatchObject({ x: 320 });
	});

	it('clamps past the last cue instead of returning null', () => {
		expect(cueAt(cues, 900)).toMatchObject({ x: 320 });
	});
});
