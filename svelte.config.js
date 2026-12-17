import node from '@sveltejs/adapter-node';
import vercel from '@sveltejs/adapter-vercel';

// Vercel is the deployment target; `ADAPTER=node` builds the standalone
// server for a VPS (`node build`).
const adapter =
	process.env.ADAPTER === 'node' ? node({ out: 'build' }) : vercel({ runtime: 'nodejs22.x' });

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
