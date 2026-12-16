/** Seeded station state for the global-chat radio panel. */
export interface Track {
title: string;
artist: string;
source: string;
requester: string | null;
art: string;
duration: number;
}

const QUEUE: Track[] = [
{ title: 'Cpr', artist: 'cupcakKe', source: 'reanime radio', requester: 'realpixlb', art: '#2b1d2a', duration: 146 },
{ title: 'YouSeeBIGGIRL/T:T', artist: 'Hiroyuki Sawano', source: 'attack on titan', requester: 'Thorfinn', art: '#1c2431', duration: 292 },
{ title: 'CODES', artist: 'OddKidOut', source: 'reanime radio', requester: null, art: '#241d2e', duration: 168 },
{ title: 'takt (From "Takt Op Destiny") [Piano Version]', artist: 'Anime Pro', source: 'takt op destiny', requester: null, art: '#2a2118', duration: 205 },
{ title: 'Still', artist: 'Geto Boys', source: 'reanime radio', requester: null, art: '#1e2320', duration: 244 },
{ title: 'Brave Shine', artist: 'Aimer', source: 'fate/stay night', requester: null, art: '#2b1a1f', duration: 233 }
];

const PLAYED: Track[] = [
{ title: 'Mono (feat. skaiwater)', artist: '(G)I-DLE', source: 'reanime radio', requester: null, art: '#20222b', duration: 189 },
{ title: 'Something Got Me Started (2008 Remaster)', artist: 'Simply Red', source: 'reanime radio', requester: 'cooIweeb42', art: '#2a1f1a', duration: 251 },
{ title: 'Your Reality', artist: 'Dan Salvato', source: 'ddlc', requester: null, art: '#26172a', duration: 190 }
];

const startedAt = Date.now() - 96_000;
let current: Track = {
title: 'NOGWAPNOLIFE',
artist: 'Bleood',
source: 'rascal 51',
requester: null,
art: '#2d1b22',
duration: 145
};
let queue = [...QUEUE];
let history = [...PLAYED];
let offset = 96;

function advance() {
history = [current, ...history].slice(0, 12);
current = queue.shift() ?? { ...QUEUE[0] };
queue = [...queue, QUEUE[queue.length % QUEUE.length]];
offset = 0;
}

export const radio = {
get state(): { now: Track & { elapsed: number; listeners: number }; queue: Track[]; played: Track[] } {
let elapsed = offset + Math.floor((Date.now() - startedAt) / 1000);
while (elapsed >= current.duration) {
elapsed -= current.duration;
advance();
}
offset = elapsed;
return {
now: { ...current, elapsed, listeners: 137_090 },
queue,
played: history
};
},
request(title: string, artist: string, requester: string) {
queue = [
...queue,
{ title, artist, source: 'requested', requester, art: '#202028', duration: 210 }
];
},
tune() {
return { live: true };
}
};
