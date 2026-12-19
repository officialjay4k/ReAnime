#!/usr/bin/env bash
# Deploys the episode resolver to Cloudflare Workers as cloudhubv2-anivexa.
# Needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in the environment.
set -euo pipefail

cd "$(dirname "$0")/.."
node workers/resolver/prepare.mjs workers/resolver/.build
cd workers/resolver/.build
npx --yes wrangler@latest deploy
