#!/usr/bin/env node
/**
 * Builds the placeholder HLS ladder served by the watch page when no operator
 * stream is configured. Everything is synthesised with ffmpeg (test pattern,
 * tone and a timecode), so the output carries no third-party footage.
 *
 *   node scripts/make-stream.mjs [--seconds 30] [--out static/streams/placeholder]
 *
 * ffmpeg is taken from $FFMPEG, the PATH, or the imageio-ffmpeg wheel
 * (`python3 -m pip install imageio-ffmpeg`).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const arg = (name, fallback) => {
const i = process.argv.indexOf(`--${name}`);
return i > -1 ? process.argv[i + 1] : fallback;
};

const seconds = Number(arg('seconds', '30'));
const out = resolve(arg('out', 'static/streams/placeholder'));
const font = arg('font', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf');

function findFfmpeg() {
if (process.env.FFMPEG) return process.env.FFMPEG;
try {
return execFileSync('which', ['ffmpeg'], { encoding: 'utf8' }).trim();
} catch {}
try {
return execFileSync('python3', ['-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())'], {
encoding: 'utf8'
}).trim();
} catch {}
throw new Error('ffmpeg not found: install it, or pip install imageio-ffmpeg, or set $FFMPEG');
}

const ffmpeg = findFfmpeg();
if (existsSync(out)) rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const label = [
`drawtext=fontfile=${font}:text='RE\\:ANIME':fontcolor=0xC8F53C:fontsize=96:x=(w-text_w)/2:y=(h-text_h)/2-90`,
`drawtext=fontfile=${font}:text='placeholder stream':fontcolor=white@0.75:fontsize=38:x=(w-text_w)/2:y=(h-text_h)/2+30`,
`drawtext=fontfile=${font}:text='%{pts\\:hms}':fontcolor=white@0.55:fontsize=30:x=(w-text_w)/2:y=h-140`,
`drawtext=fontfile=${font}:text='synthesised locally — no third-party footage':fontcolor=white@0.4:fontsize=22:x=(w-text_w)/2:y=h-90`
].join(',');

const renditions = [
{ name: '720p', size: '1280x720', vb: '900k', ab: '96k', bw: 1000000 },
{ name: '360p', size: '640x360', vb: '350k', ab: '64k', bw: 420000 }
];

for (const r of renditions) {
const dir = join(out, r.name);
mkdirSync(dir, { recursive: true });
execFileSync(
ffmpeg,
[
'-hide_banner', '-loglevel', 'error', '-y',
'-f', 'lavfi', '-i', `testsrc2=size=${r.size}:rate=24:duration=${seconds}`,
'-f', 'lavfi', '-i', `sine=frequency=220:sample_rate=48000:duration=${seconds}`,
'-vf', `${label},format=yuv420p`,
'-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', 'main', '-level', '3.1',
'-b:v', r.vb, '-maxrate', r.vb, '-bufsize', `${parseInt(r.vb) * 2}k`,
'-g', '48', '-keyint_min', '48', '-sc_threshold', '0',
'-c:a', 'aac', '-b:a', r.ab, '-ac', '2',
'-f', 'hls', '-hls_time', '4', '-hls_playlist_type', 'vod',
'-hls_flags', 'independent_segments',
'-hls_segment_filename', join(dir, 'seg%03d.ts'),
join(dir, 'index.m3u8')
],
{ stdio: 'inherit' }
);
}

const master = [
'#EXTM3U',
'#EXT-X-VERSION:3',
...renditions.flatMap((r) => [
`#EXT-X-STREAM-INF:BANDWIDTH=${r.bw},RESOLUTION=${r.size.replace('x', 'x')}`,
`${r.name}/index.m3u8`
])
];
const { writeFileSync } = await import('node:fs');
writeFileSync(join(out, 'master.m3u8'), master.join('\n') + '\n');

execFileSync(
ffmpeg,
[
'-hide_banner', '-loglevel', 'error', '-y',
'-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=24:duration=1',
'-vf', `${label},format=yuv420p`, '-frames:v', '1', '-q:v', '4',
join(out, 'poster.jpg')
],
{ stdio: 'inherit' }
);

console.log(`wrote ${seconds}s HLS ladder to ${out}`);
