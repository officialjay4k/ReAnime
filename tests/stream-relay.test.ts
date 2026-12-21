import { describe, expect, it } from 'vitest';
import { b64, signQuery, unb64, verifyQuery } from '../src/lib/server/stream-token';
import { decodeManifest, subtitleFormat, toVtt, unwrapSegment } from '../src/lib/server/anivexa';

const params = (query: string) => new URLSearchParams(query);

describe('stream relay tokens', () => {
	it('accepts a query it signed and recovers the url', () => {
		const url = 'https://cdn.example/hls/index.m3u8?sig=1';
		const query = signQuery(b64(url), b64('key-material'), b64('https://play.example/'));
		expect(verifyQuery(params(query))).toBe(true);
		expect(unb64(params(query).get('u')!)).toBe(url);
		expect(unb64(params(query).get('k')!)).toBe('key-material');
		expect(unb64(params(query).get('r')!)).toBe('https://play.example/');
	});

	it('rejects an unsigned or tampered url', () => {
		const signed = signQuery(b64('https://cdn.example/a.m3u8'));
		const tampered = signed.replace(/^u=[^&]+/, `u=${b64('https://evil.example/a.m3u8')}`);
		expect(verifyQuery(params(signed))).toBe(true);
		expect(verifyQuery(params(tampered))).toBe(false);
		expect(verifyQuery(params(`u=${b64('https://evil.example/a.m3u8')}`))).toBe(false);
		expect(verifyQuery(params('u=' + b64('https://x.example') + '&s=deadbeef'))).toBe(false);
	});
});

describe('provider payload decoding', () => {
	it('passes a plain playlist through and decodes a XOR payload', () => {
		const plain = '#EXTM3U\n#EXTINF:6,\nseg.ts\n';
		expect(decodeManifest(Buffer.from(plain))).toBe(plain.trim());

		const key = Buffer.from('0123456789abcdef');
		const payload = Buffer.from(plain);
		const masked = Buffer.alloc(payload.length);
		for (let i = 0; i < payload.length; i++) masked[i] = payload[i] ^ key[i % key.length];
		const encoded = Buffer.from(masked.toString('binary'), 'binary').toString('base64');
		expect(decodeManifest(Buffer.from(encoded), key.toString('base64'))).toBe(plain.trim());
	});

	it('strips the image wrapper and restores TS sync bytes', () => {
		const ts = Buffer.from([0x47, 0x40, 0x11, 0x10]);
		const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ts]);
		expect(unwrapSegment(png).subarray(0, 4)).toEqual(ts);
		expect(unwrapSegment(ts)).toEqual(ts);
	});

	it('rebuilds the webp container for a headerless sprite payload', () => {
		const key = [157, 42, 241, 71, 179, 142, 92, 112, 166, 25, 228, 59, 216, 98, 15, 197];
		const vp8 = Buffer.concat([Buffer.from('VP8 ', 'latin1'), Buffer.alloc(20, 7)]);
		const masked = Buffer.from(vp8.map((byte, i) => byte ^ key[i % key.length]));
		const out = unwrapSegment(masked);
		expect(out.subarray(0, 4).toString('latin1')).toBe('RIFF');
		expect(out.subarray(8, 12).toString('latin1')).toBe('WEBP');
		expect(out.readUInt32LE(4)).toBe(out.length - 8);
		expect(out.subarray(12)).toEqual(vp8);
	});

	it('leaves an already valid webp alone', () => {
		const body = Buffer.concat([
			Buffer.from('RIFF', 'latin1'),
			Buffer.from([16, 0, 0, 0]),
			Buffer.from('WEBPVP8 ', 'latin1'),
			Buffer.alloc(8, 3)
		]);
		expect(unwrapSegment(body).equals(body)).toBe(true);
	});

	it('decodes a sprite that arrives without any container', () => {
		const key = [157, 42, 241, 71, 179, 142, 92, 112, 166, 25, 228, 59, 216, 98, 15, 197];
		const vp8 = Buffer.concat([Buffer.from('VP8L', 'latin1'), Buffer.alloc(12, 9)]);
		const masked = Buffer.from(vp8.map((byte, i) => byte ^ key[i % key.length]));
		expect(unwrapSegment(masked).subarray(12)).toEqual(vp8);
	});

	it('converts SRT to WebVTT', () => {
		const vtt = toVtt('1\n00:00:01,500 --> 00:00:03,000\nHello\n', 'srt');
		expect(vtt.startsWith('WEBVTT')).toBe(true);
		expect(vtt).toContain('00:00:01.500 --> 00:00:03.000');
		expect(vtt).not.toMatch(/^\d+$/m);
	});
});

describe('subtitle track shapes', () => {
        it('keeps the format a provider declares', () => {
                expect(subtitleFormat({ format: 'vtt', url: 'https://x/sub.vtt' })).toBe('vtt');
                expect(subtitleFormat({ format: 'SRT', url: 'https://x/sub' })).toBe('srt');
                expect(subtitleFormat({ format: 'ssa', url: 'https://x/sub' })).toBe('ass');
        });

        it('reads the format from the url when the provider omits it', () => {
                expect(subtitleFormat({ url: 'https://qra5z.example/subtitles/eng-2.vtt' })).toBe('vtt');
                expect(subtitleFormat({ url: 'https://x/a.srt?token=1' })).toBe('srt');
        });

        it('defaults to webvtt for tracks with no hint at all', () => {
                expect(subtitleFormat({ url: 'https://x/track', srclang: 'en' })).toBe('vtt');
        });
});
