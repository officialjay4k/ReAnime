import { describe, it, expect } from 'vitest';
import { rewrite } from '../src/lib/server/anivexa';

const BASE = 'https://cdn.example/anime/1/master.m3u8';
const proxied = (text: string) => [...text.matchAll(/(?:URI="|\n)([^\s"]+)/g)].map((m) => m[1]);
const kinds = (text: string) =>
        [...text.matchAll(/(\/api\/v1\/stream\/(manifest|segment|key))\?/g)].map((m) => m[2]);

describe('playlist rewriting', () => {
        it('routes every tag that carries a URI through the proxy', () => {
                const source = [
                        '#EXTM3U',
                        '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="English",URI="audio/en.m3u8"',
                        '#EXT-X-I-FRAME-STREAM-INF:BANDWIDTH=1000,URI="iframe.m3u8"',
                        '#EXT-X-SESSION-KEY:METHOD=AES-128,URI="https://keys.example/a.key"',
                        '#EXT-X-STREAM-INF:BANDWIDTH=800000,AUDIO="a"',
                        'v0/index.m3u8'
                ].join('\n');
                const out = rewrite(source, BASE);
                expect(out).not.toContain('cdn.example');
                expect(out).not.toContain('keys.example');
                expect(kinds(out)).toEqual(['manifest', 'manifest', 'key', 'manifest']);
                // Relative URIs resolve against the playlist that carried them, not our root.
                const media = /URI="([^"]+)"/.exec(out)![1];
                expect(Buffer.from(new URL(media, 'https://ch.4kun.top').searchParams.get('u')!, 'base64').toString())
                        .toBe('https://cdn.example/anime/1/audio/en.m3u8');
        });

        it('rewrites map, part and hint tags to media while keeping their attributes', () => {
                const source = [
                        '#EXTM3U',
                        '#EXT-X-MAP:URI="init.mp4",BYTERANGE="720@0"',
                        '#EXT-X-PART:DURATION=1.0,URI="part0.m4s",INDEPENDENT=YES',
                        '#EXT-X-PRELOAD-HINT:TYPE=PART,URI="part1.m4s"',
                        '#EXTINF:4.0,',
                        'seg0.m4s'
                ].join('\n');
                const out = rewrite(source, BASE);
                expect(out).toContain('BYTERANGE="720@0"');
                expect(out).toContain('INDEPENDENT=YES');
                expect(kinds(out)).toEqual(['segment', 'segment', 'segment', 'segment']);
        });

        it('rewrites every URI on a tag that carries more than one', () => {
                const out = rewrite('#EXT-X-KEY:METHOD=AES-128,URI="k1.key",KEYFORMAT="identity",URI="k2.key"', BASE);
                expect(out.match(/\/api\/v1\/stream\/key\?/g)).toHaveLength(2);
        });

        it('keeps query strings on the upstream URL', () => {
                const out = rewrite('#EXTM3U\nseg.ts?token=abc&exp=99', BASE);
                const signed = /\/api\/v1\/stream\/segment\?u=([^&]+)/.exec(out)![1];
                expect(Buffer.from(decodeURIComponent(signed), 'base64').toString()).toBe(
                        'https://cdn.example/anime/1/seg.ts?token=abc&exp=99'
                );
        });

        it('leaves a playlist with no URIs untouched', () => {
                const source = '#EXTM3U\n#EXT-X-ENDLIST';
                expect(rewrite(source, BASE)).toBe(source);
        });
});
