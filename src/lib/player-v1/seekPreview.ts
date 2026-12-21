/**
 * Seek preview from a WebVTT sprite sheet.
 *
 * Providers publish a cue list whose payload is `sheet.jpg#xywh=x,y,w,h`, one cue
 * per thumbnail interval. Reading the sheet directly makes the hover preview
 * instant: nothing is seeked, decoded or drawn per pointer move, and the whole
 * episode's frames are a couple of image requests. The previous approach seeked a
 * second <video> per hover, which took a second or more to show anything.
 */

export interface SpriteCue {
        start: number;
        end: number;
        url: string;
        x: number;
        y: number;
        w: number;
        h: number;
        /** Natural size of the sheet the cue lives on. */
        sheetWidth?: number;
        sheetHeight?: number;
}

const CUE_TIME = /(\d{1,2}):(\d{2}):(\d{2})[.,](\d{1,3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})[.,](\d{1,3})/;

const seconds = (h: string, m: string, s: string, ms: string) =>
        Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms.padEnd(3, '0')) / 1000;

function parseXYWH(payload: string): { url: string; x: number; y: number; w: number; h: number } | null {
        const hash = payload.indexOf('#');
        if (hash < 0) return null;
        const url = payload.slice(0, hash).trim();
        const params = new URLSearchParams(payload.slice(hash + 1));
        const xywh = params.get('xywh');
        if (!url || !xywh) return null;
        const [x, y, w, h] = xywh.split(',').map((value) => Number(value));
        if (![x, y, w, h].every((value) => Number.isFinite(value)) || !w || !h) return null;
        return { url, x, y, w, h };
}

export function parseSpriteVtt(text: string): SpriteCue[] {
        const cues: SpriteCue[] = [];
        const lines = text.replace(/\r/g, '').split('\n');
        // Cue blocks are separated by a blank line in most sheets, but some
        // providers (and our own relay's rewrite) emit them back to back, so the
        // payload is "the next non-empty line after the timing line", not the
        // rest of a blank-line-delimited block.
        for (let i = 0; i < lines.length; i++) {
                const match = CUE_TIME.exec(lines[i]);
                if (!match) continue;
                let j = i + 1;
                while (j < lines.length && !lines[j].trim()) j++;
                if (j >= lines.length) break;
                const box = parseXYWH(lines[j].trim());
                if (!box) continue;
                cues.push({
                        start: seconds(match[1], match[2], match[3], match[4]),
                        end: seconds(match[5], match[6], match[7], match[8]),
                        ...box
                });
        }
        return cues.sort((a, b) => a.start - b.start);
}

const sheets = new Map<string, Promise<SpriteCue[]>>();

/** Fetch and parse a sprite VTT once per URL; failures resolve to an empty list. */
export function loadSpriteSheet(url: string): Promise<SpriteCue[]> {
        const key = url.split('#')[0];
        const cached = sheets.get(key);
        if (cached) return cached;
        const pending = (async () => {
                try {
                        const res = await fetch(key, { credentials: 'same-origin' });
                        if (!res.ok) return [];
                        const cues = parseSpriteVtt(await res.text());
                        // Warm the sheet(s) and record their natural size: the preview
                        // scales tiles down to a fixed width, and positioning a scaled
                        // sprite needs the sheet's own dimensions.
                        const sizes = new Map<string, { w: number; h: number }>();
                        await Promise.all(
                                [...new Set(cues.map((cue) => cue.url))].map(
                                        (src) =>
                                                new Promise<void>((resolve) => {
                                                        const img = new Image();
                                                        img.decoding = 'async';
                                                        const done = () => {
                                                                if (img.naturalWidth) {
                                                                        sizes.set(src, { w: img.naturalWidth, h: img.naturalHeight });
                                                                }
                                                                resolve();
                                                        };
                                                        img.onload = done;
                                                        img.onerror = () => resolve();
                                                        img.src = src;
                                                        setTimeout(done, 4000);
                                                })
                                )
                        );
                        return cues.map((cue) => {
                                const size = sizes.get(cue.url);
                                return size ? { ...cue, sheetWidth: size.w, sheetHeight: size.h } : cue;
                        });
                } catch {
                        return [];
                }
        })();
        sheets.set(key, pending);
        return pending;
}

/** Binary search: the cue covering `time`, or null outside the sheet's range. */
export function cueAt(cues: SpriteCue[], time: number): SpriteCue | null {
        if (!cues.length || !Number.isFinite(time)) return null;
        let low = 0;
        let high = cues.length - 1;
        while (low <= high) {
                const mid = (low + high) >> 1;
                const cue = cues[mid];
                if (time < cue.start) high = mid - 1;
                else if (time >= cue.end) low = mid + 1;
                else return cue;
        }
        return cues[Math.min(cues.length - 1, Math.max(0, low))] ?? null;
}
