import node from '@sveltejs/adapter-node';
import vercel from '@sveltejs/adapter-vercel';

/**
 * Vercel gives every request a throwaway /tmp, so the JSON store only survives
 * there by accident. The node build is the one to deploy for a real instance:
 * it keeps `data/runtime` on disk next to the process.
 */
const adapter =
process.env.ADAPTER === 'vercel' ? vercel({ runtime: 'nodejs22.x' }) : node({ out: 'build' });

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
