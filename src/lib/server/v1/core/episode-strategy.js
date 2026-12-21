// @ts-nocheck
// Edge build: only providers that are portable to Deno/Supabase Edge *and*
// return real HLS. Excluded on purpose:
//   anipm, animenosub      -> depend on wreq-js (native Rust addon)
//   animedunya, anihq      -> the sites answer 403 to every hosted egress
//   animegg                -> MP4 first; the relay has no Range support and the
//                            player is hls.js (an MP4 path would seek badly)
//   aniwaves               -> resolves only to third-party iframe embeds
//   animeonsen             -> DASH; the player is hls.js only
// anikoto is ported: its megaplay extractor now evaluates the signing-key
// script in a Function body instead of node:vm.
import {
  getAsync, setAsync, isFresh, needsRefresh,
  episodeTTL,
} from "./smartcache.js";
import { getEpisodes as reanimeEpisodes } from "../providers/reanime.js";
import { getEpisodes as anizoneEpisodes } from "../providers/anizone.js";
import { getEpisodes as kaaEpisodes    } from "../providers/kickassanime.js";
import { getEpisodes as pahenimeEpisodes } from "../providers/pahenime.js";
import { getEpisodes as anikotoEpisodes } from "../providers/anikoto.js";
const PAHENIME_DEADLINE_MS = 2200;
const ANIKOTO_DEADLINE_MS = 7000;
const inflight  = new Map();
const bgRunning = new Set();
const errorLoggedAt = new Map();

// Provider misses are normal. Log the first one per key per minute so a burst
// cannot turn the Edge log into the biggest Supabase egress line item.
function logProviderError(key, error) {
  const now = Date.now();
  const last = errorLoggedAt.get(key) ?? 0;
  if (now - last < 60_000) return;
  errorLoggedAt.set(key, now);
  console.error(key, error?.message ?? error);
}

function dedupe(key, fn) {
  if (inflight.has(key)) return inflight.get(key);
  const p = Promise.resolve().then(fn).finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

function bg(key, fn) {
  if (bgRunning.has(key)) return;
  bgRunning.add(key);
  Promise.resolve()
    .then(fn)
    .catch(e => logProviderError(`[bg:${key}]`, e))
    .finally(() => bgRunning.delete(key));
}

async function withCache(key, status, fetchFn) {
  const [ttl, refreshAfter] = episodeTTL(status);
  const entry = await getAsync(key);

  if (isFresh(entry)) {
    if (needsRefresh(entry)) {
      bg(key, async () => {
        const data = await fetchFn();
        await setAsync(key, data, ttl, refreshAfter);
      });
    }
    return entry.data;
  }

  const data = await fetchFn();
  await setAsync(key, data, ttl, refreshAfter);
  return data;
}

function orderEpisodeFields(data) {
  if (!data?.episodes || typeof data.episodes !== "object") return data;
  const episodes = Object.fromEntries(Object.entries(data.episodes).map(([audio, list]) => [
    audio,
    Array.isArray(list)
      ? list.map(({ id, audio: itemAudio, sourceNumber, ...episode }) => ({
        ...(id === undefined ? {} : { id }),
        ...(sourceNumber === undefined ? {} : { sourceNumber }),
        ...(itemAudio === undefined ? {} : { audio: itemAudio }),
        ...episode,
      }))
      : list,
  ]));
  return { ...data, episodes };
}

// Pahenime resolves titles through its own search API and can take several
// seconds on a miss. The client only needs one provider's list to render, and
// every other provider has already answered, so a slow provider is cut off
// rather than allowed to hold the whole response.
function withDeadline(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    }),
  ]);
}

async function safe(label, fn) {
  try   { return { ok: true,  data: orderEpisodeFields(await fn()) }; }
  catch (e) { logProviderError(`[ep:${label}]`, e); return { ok: false, error: e.message }; }
}

export const PROVIDER_NAMES = ["reanime", "anizone", "kaa", "pahenime", "anikoto"];

const PROVIDER_ALIASES = {
  reanime: "reanime",
  anizone: "anizone",
  kaa: "kaa",
  kickassanime: "kaa",
  pahenime: "pahenime",
  pahe: "pahenime",
  anikoto: "anikoto",
  anikototv: "anikoto",
};

export function resolveProviders(rawNames) {
  const resolved = new Set();
  const unknown  = [];
  for (const raw of rawNames) {
    const name = PROVIDER_ALIASES[raw.toLowerCase()];
    if (name) resolved.add(name);
    else unknown.push(raw);
  }
  return { resolved, unknown };
}

function providerFns(anilistId, status, ctx) {
  return {
    reanime: () => withCache(`epv:match3:reanime:${anilistId}`, status, () => reanimeEpisodes(anilistId, ctx)),
    anizone: () => withCache(`epv:match2:anizone:${anilistId}`, status, () => anizoneEpisodes(anilistId, ctx)),
    kaa:     () => withCache(`epv:match2:kaa:${anilistId}`,     status, () => kaaEpisodes(anilistId, ctx)),
    pahenime: () => withDeadline(
      withCache(`epv:match4:pahenime:${anilistId}`, status, () => pahenimeEpisodes(anilistId, ctx)),
      PAHENIME_DEADLINE_MS,
      "pahenime",
    ),
    anikoto: () => withDeadline(
      withCache(`epv:match4:anikoto:${anilistId}`, status, () => anikotoEpisodes(anilistId, ctx)),
      ANIKOTO_DEADLINE_MS,
      "anikoto",
    ),
  };
}

export async function buildFilteredEpisodesWithCache(anilistId, providers, media, anizip) {
  const status = media?.status ?? "RELEASING";
  const ctx  = { media, anizip, maxPages: undefined };
  const fns  = providerFns(anilistId, status, ctx);

  const pairs = await Promise.all(
    [...providers].map(async (name) => {
      const result = await safe(name, fns[name]);
      return [name, result.ok ? result.data : { error: result.error }];
    })
  );

  return Object.fromEntries(pairs);
}

export async function buildEpisodesWithCache(anilistId, media, anizip) {
  const status = media?.status ?? "RELEASING";
  const ctx = { media, anizip, maxPages: undefined };

  const [reanime, anizone, kaa, pahenime, anikoto] = await Promise.all([
    safe("reanime", () => withCache(`epv:match3:reanime:${anilistId}`, status, () => reanimeEpisodes(anilistId, ctx))),
    safe("anizone", () => withCache(`epv:match2:anizone:${anilistId}`, status, () => anizoneEpisodes(anilistId, ctx))),
    safe("kaa",     () => withCache(`epv:match2:kaa:${anilistId}`,     status, () => kaaEpisodes(anilistId, ctx))),
    safe("pahenime", () => withDeadline(
      withCache(`epv:match4:pahenime:${anilistId}`, status, () => pahenimeEpisodes(anilistId, ctx)),
      PAHENIME_DEADLINE_MS,
      "pahenime",
    )),
    safe("anikoto", () => withDeadline(
      withCache(`epv:match4:anikoto:${anilistId}`, status, () => anikotoEpisodes(anilistId, ctx)),
      ANIKOTO_DEADLINE_MS,
      "anikoto",
    )),
  ]);

  return {
    reanime: reanime.ok ? reanime.data : { error: reanime.error },
    anizone: anizone.ok ? anizone.data : { error: anizone.error },
    kaa:     kaa.ok     ? kaa.data     : { error: kaa.error },
    pahenime: pahenime.ok ? pahenime.data : { error: pahenime.error },
    anikoto: anikoto.ok ? anikoto.data : { error: anikoto.error },
  };
}
