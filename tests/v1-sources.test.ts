import { afterEach, describe, expect, it, vi } from 'vitest';
import { v1Watch, v1WatchAll } from '../src/lib/server/v1/edge';
import { heroFromOrder, v1HeroOrder } from '../src/lib/server/v1/hero';
import { resolveStreams } from '../src/lib/server/anivexa';

const EDGE = 'https://xddljjtxbssmyyzvhxcm.supabase.co/functions/v1/anivexa';
const ANILIST = 'https://www.4kun.top/api/anilist?op=homeHero';

const watchAnswer = (provider: string, ep: string) => ({
        anime: 'Naruto',
        slug: 'naruto-bjfend',
        ep: Number(ep),
        audio: 'sub',
        server: 'HD-2',
        stream_url: 'https://fetch8.flixcloud.cc/_v8/abc/master.m3u8',
        streams: [
                {
                        server: 'HD-2',
                        audio: 'sub',
                        index: 0,
                        url: 'https://fetch8.flixcloud.cc/_v8/abc/master.m3u8',
                        type: 'hls',
                        key: 'XyU1jtKbuW7HkFcn9zCD5svgVl552azqPjzLEUw9YUg=',
                        subtitles: [
                                {
                                        url: 'https://fernbucket.cc/subtitles/x/x_eng_3.ass',
                                        language: 'English',
                                        format: 'ass',
                                        default: true
                                }
                        ]
                }
        ],
        provider
});

const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), {
                status,
                headers: { 'content-type': 'application/json' }
        });

afterEach(() => {
        vi.unstubAllGlobals();
});

describe('the v1 edge client', () => {
        it('asks the watch route in the shape 4kun.top publishes', async () => {
                const calls: string[] = [];
                vi.stubGlobal(
                        'fetch',
                        vi.fn(async (url: string) => {
                                calls.push(String(url));
                                return json(watchAnswer('reanime', '1'));
                        })
                );

                const answer = await v1Watch('reanime', 20, 'sub', 1);

                expect(calls).toEqual([`${EDGE}/watch/reanime/20/sub/reanime-1`]);
                expect(answer?.server).toBe('HD-2');
                expect(answer?.streams?.[0]?.key).toBeTruthy();
                expect(answer?.streams?.[0]?.subtitles?.[0]?.format).toBe('ass');
        });

        it('does not call out for an id that is not an AniList id', async () => {
                const fetchMock = vi.fn();
                vi.stubGlobal('fetch', fetchMock);

                expect(await v1Watch('reanime', 'naruto-bjfend', 'sub', 1)).toBeNull();
                expect(fetchMock).not.toHaveBeenCalled();
        });

        it('keeps the providers that answered and drops the ones that did not', async () => {
                vi.stubGlobal(
                        'fetch',
                        vi.fn(async (url: string) => {
                                const path = String(url);
                                if (path.includes('/watch/reanime/')) return json(watchAnswer('reanime', '3'));
                                return json({ error: 'Not found' }, 404);
                        })
                );

                const answers = await v1WatchAll(20, 'sub', 3, ['reanime', 'anizone']);

                expect(answers.map((row) => row.provider)).toEqual(['reanime']);
                expect(answers[0].answer.streams?.length).toBe(1);
        });

        it('answers a dead sibling with a missing answer, not an exception', async () => {
                vi.stubGlobal(
                        'fetch',
                        vi.fn(async () => {
                                throw new Error('network down');
                        })
                );

                await expect(v1Watch('reanime', 20, 'sub', 1)).resolves.toBeNull();
        });
});

describe('the carousel pull', () => {
        it('reads the ids in the order the pull lists them, and caches the answer', async () => {
                let calls = 0;
                vi.stubGlobal(
                        'fetch',
                        vi.fn(async () => {
                                calls += 1;
                                return json({ data: { Page: { media: [{ id: 21 }, { id: 213497 }, { id: 195448 }] } } });
                        })
                );

                expect(await v1HeroOrder()).toEqual([21, 213497, 195448]);
                expect(await v1HeroOrder()).toEqual([21, 213497, 195448]);
                expect(calls).toBe(1);
        });

        it('answers an empty order when the pull does not, so the page keeps its own rail', async () => {
                vi.resetModules();
                vi.stubGlobal(
                        'fetch',
                        vi.fn(async () => json({ error: 'nope' }, 500))
                );
                const cold = await import('../src/lib/server/v1/hero');

                expect(await cold.v1HeroOrder()).toEqual([]);
                expect(await cold.v1HeroSlides([{ anime_id: 'a', anilist_id: 1 }])).toEqual([]);
        });

        it('keeps the pull order, drops unknown ids, and pads from the rail', () => {
                const fill = [
                        { anime_id: 'a', anilist_id: 2 },
                        { anime_id: 'b', anilist_id: 1 },
                        { anime_id: 'c', anilist_id: 3 }
                ];

                expect(heroFromOrder([1, 2], fill, 3).map((row) => row.anime_id)).toEqual(['b', 'a', 'c']);
                // An id the catalogue does not hold is skipped rather than rendered as a dead card.
                expect(heroFromOrder([9, 2], fill, 3).map((row) => row.anime_id)).toEqual(['a', 'b', 'c']);
                expect(heroFromOrder([1], fill, 3)).toHaveLength(3);
        });
});

describe('the resolver', () => {
        it('serves the v1 servers first, through the signed relay', async () => {
                vi.stubGlobal(
                        'fetch',
                        vi.fn(async (url: string) => {
                                const path = String(url);
                                if (path.startsWith(EDGE)) {
                                        if (path.includes('/watch/reanime/999001/')) return json(watchAnswer('reanime', '1'));
                                        return json({ error: 'Not found' }, 404);
                                }
                                throw new Error(`unexpected call ${path}`);
                        })
                );

                const result = await resolveStreams('999001', '1', 'sub', { fast: true });

                if (!result.ok) throw new Error(result.reason);
                expect(result.sources.length).toBeGreaterThan(0);
                expect(result.sources[0].provider).toBe('reanime');
                expect(result.sources[0].server).toBe('HD-2');
                expect(result.sources[0].type).toBe('hls');
                expect(result.sources[0].url).toMatch(/^\/api\/v1\/stream\//);
        });
});
