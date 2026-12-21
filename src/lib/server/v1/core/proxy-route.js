// @ts-nocheck
// Video relay routing shared by the Supabase edge function and the Worker.
//
// Video bytes must not leave Supabase: on the Supabase deployment every
// /proxy/hls request answers 307 to the video relay (the Cloudflare Worker or a
// future VPS). The Worker runs this same code with PROXY_BASE_PREFIX defined
// (even as ""), so it streams instead of redirecting.

export const DEFAULT_VIDEO_RELAY = "https://cloudhub-anivexa.itzjay4kyt.workers.dev";

export function videoRelayBase(env) {
  const raw =
    (env && (env.VIDEO_RELAY_URL || env.PROXY_RELAY_URL || env.PROXY_BASE_VIDEO_URL)) ||
    DEFAULT_VIDEO_RELAY;
  return String(raw).replace(/\/+$/, "");
}

/**
 * Returns the Location to redirect to, or null to stream locally.
 * - Worker: PROXY_BASE_PREFIX is defined -> null (stream).
 * - Supabase: PROXY_BASE_PREFIX undefined -> 307 to the relay.
 */
export function proxyHlsRedirect(env, url) {
  if (env && env.PROXY_BASE_PREFIX !== undefined) return null;
  const base = videoRelayBase(env);
  try {
    const relay = new URL(base);
    if (relay.host === url.host) return null; // never redirect to ourselves
    if (relay.pathname.includes("/functions/v1/anivexa")) return null;
    return `${base}/proxy/hls${url.search}`;
  } catch {
    return null;
  }
}
