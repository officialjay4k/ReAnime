#!/usr/bin/env node
// `npm run deploy` fails with "In a non-interactive environment, it's necessary
// to set a CLOUDFLARE_API_TOKEN" even when a token is configured, because the
// credential is registered here under `Cloudflare_API_Token` (the name the
// environment exports) and wrangler only reads `CLOUDFLARE_API_TOKEN`.
import { spawnSync } from 'node:child_process';

const token = process.env.CLOUDFLARE_API_TOKEN || process.env.Cloudflare_API_Token;
if (!token) {
	console.error('No Cloudflare token: set CLOUDFLARE_API_TOKEN (Workers Scripts: Edit).');
	process.exit(1);
}

const env = {
	...process.env,
	CLOUDFLARE_API_TOKEN: token,
	CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID || '4ab0504b25174d8116bfb9d014b580d8'
};

for (const [cmd, args] of [
	['npm', ['run', 'build:cf']],
	['npx', ['wrangler', 'deploy']],
	['node', ['scripts/verify-deploy.mjs']]
]) {
	const r = spawnSync(cmd, args, { stdio: 'inherit', env });
	if (r.status !== 0) process.exit(r.status ?? 1);
}
