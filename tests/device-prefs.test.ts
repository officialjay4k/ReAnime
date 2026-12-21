import { beforeEach, describe, expect, it } from 'vitest';
import {
        PLAYBACK_DEFAULTS,
        readPlaybackPrefs,
        writePlaybackPref
} from '../src/lib/settings/device-prefs';

class MemoryStorage {
        private map = new Map<string, string>();
        getItem(key: string) {
                return this.map.get(key) ?? null;
        }
        setItem(key: string, value: string) {
                this.map.set(key, value);
        }
        removeItem(key: string) {
                this.map.delete(key);
        }
        clear() {
                this.map.clear();
        }
}

beforeEach(() => {
        (globalThis as any).localStorage = new MemoryStorage();
});

describe('playback preferences', () => {
        it('starts with auto play and auto next on, like a visitor who has never answered', () => {
                expect(readPlaybackPrefs()).toEqual(PLAYBACK_DEFAULTS);
                expect(readPlaybackPrefs().autoPlay).toBe(true);
                expect(readPlaybackPrefs().autoNext).toBe(true);
                expect(readPlaybackPrefs().defaultLang).toBe('japanese');
        });

        it('writes one key at a time under project_r_prefs', () => {
                writePlaybackPref('autoPlay', true);
                expect(JSON.parse(localStorage.getItem('project_r_prefs')!)).toEqual({ autoPlay: true });

                writePlaybackPref('autoNext', true);
                expect(JSON.parse(localStorage.getItem('project_r_prefs')!)).toEqual({
                        autoPlay: true,
                        autoNext: true
                });
                expect(readPlaybackPrefs().autoPlay).toBe(true);
        });

        it('stores the dub answer as a language, not a boolean', () => {
                writePlaybackPref('defaultLang', 'japanese');
                expect(JSON.parse(localStorage.getItem('project_r_prefs')!)).toEqual({ defaultLang: 'japanese' });
                expect(readPlaybackPrefs().defaultLang).toBe('japanese');
        });

        it('reads the old single blob when no per-key answer exists yet', () => {
                localStorage.setItem(
                        'project_r_settings',
                        JSON.stringify({ autoPlay: true, skipIntro: true, preferDub: true })
                );
                expect(readPlaybackPrefs()).toEqual({
                        autoPlay: true,
                        autoNext: true,
                        skipIntro: true,
                        skipOutro: false,
                        defaultLang: 'english',
                        syncPercentage: 80
                });
        });

        it('keeps the old blob in step so nothing that still reads it goes stale', () => {
                writePlaybackPref('autoPlay', true);
                expect(JSON.parse(localStorage.getItem('project_r_settings')!)).toEqual({ autoPlay: true });
        });

        it('keeps the picked audio and server for a signed-out visitor', () => {
                writePlaybackPref('defaultLang', 'english');
                writePlaybackPref('servers', { dub: 'HD-6' });
                writePlaybackPref('audioTrack', 'dub');

                const prefs = readPlaybackPrefs();
                expect(prefs.defaultLang).toBe('english');
                expect(prefs.servers).toEqual({ dub: 'HD-6' });
                expect(prefs.audioTrack).toBe('dub');
        });

        it('merges a second row instead of replacing the map', () => {
                writePlaybackPref('servers', { dub: 'HD-6' });
                writePlaybackPref('servers', { ...readPlaybackPrefs().servers, sub: 'HD-4' });
                expect(readPlaybackPrefs().servers).toEqual({ dub: 'HD-6', sub: 'HD-4' });
        });

        it('leaves the old blob alone for answers it never held', () => {
                writePlaybackPref('servers', { sub: 'HD-6' });
                expect(localStorage.getItem('project_r_settings')).toBeNull();
        });

        it('survives a corrupt store instead of throwing', () => {
                localStorage.setItem('project_r_prefs', '{not json');
                expect(readPlaybackPrefs()).toEqual(PLAYBACK_DEFAULTS);
        });
});
