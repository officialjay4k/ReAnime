import cloudflare from '@sveltejs/adapter-cloudflare';
import node from '@sveltejs/adapter-node';
import vercel from '@sveltejs/adapter-vercel';

// Cloudflare Workers is the live target (ch.4kun.top); `ADAPTER=node` builds the standalone server for a
// VPS (`node build`), `ADAPTER=cloudflare` builds the Worker bundle.
const adapter =
	process.env.ADAPTER === 'cloudflare'
		? cloudflare({
				platformProxy: { configPath: 'wrangler.toml', persist: { path: '.wrangler/state' } }
			})
		: process.env.ADAPTER === 'node'
			? node({ out: 'build' })
			: vercel({
					runtime: 'nodejs22.x',
					// The catalog snapshots are read at runtime, so they have to ship
					// inside the function bundle as well.
					includeFiles: ['data/**']
				});

/** @type {import('@sveltejs/kit').Config} */
const config = {
	kit: {
		adapter,
		alias: {
			$lib: './src/lib'
		}
	}
};

export default config;
