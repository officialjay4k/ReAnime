import type { RequestHandler } from './$types';
import { etClock, etDate, etDateTime, etStamp, etTime, etZone } from '$lib/format/time';

const reply = (payload: string) =>
new Response(payload, {
headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
});

/** Current Eastern wall clock, always 12-hour with AM/PM and the EST/EDT label. */
export const GET: RequestHandler = async () => {
const now = new Date();
return reply(
JSON.stringify({
timezone: 'America/New_York',
zone: etZone(now),
time: etTime(now),
clock: etClock(now),
date: etDate(now),
datetime: etDateTime(now),
stamp: etStamp(now),
iso: now.toISOString()
})
);
};
