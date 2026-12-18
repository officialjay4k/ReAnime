/**
 * Mirrors the public Watch2Gether lobby (`/api/v1/watch2gether/rooms`).
 * The endpoint needs no session, so every tab is snapshotted page by page and
 * served when this deployment has no rooms of its own.
 */
import { writeFile } from 'node:fs/promises';

const BASE = 'https://reanime.cz/api/v1/watch2gether/rooms';
const tabs = ['all', 'live', 'waiting', 'ended'];
const out = {};

for (const tab of tabs) {
const rooms = [];
let page = 1;
let totalPages = 1;
do {
const res = await fetch(`${BASE}?tab=${tab}&page=${page}`, {
headers: { 'user-agent': 'Mozilla/5.0', accept: 'application/json' }
});
if (!res.ok) break;
const body = await res.json();
const data = body?.data ?? body;
rooms.push(...(data.rooms ?? []));
totalPages = data.total_pages ?? 1;
page += 1;
} while (page <= totalPages && page <= 10);
out[tab] = rooms;
console.log(`${tab}: ${rooms.length} rooms (${totalPages} pages)`);
}

await writeFile('data/rooms.json', JSON.stringify(out));
console.log('wrote data/rooms.json');
