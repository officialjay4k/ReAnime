import { Client } from 'pg';
const url = process.env.DATABASE_URL;
if (!url) throw new Error('no DATABASE_URL');
const u = new URL(url);
u.searchParams.delete('sslmode');
if (u.hostname.endsWith('.pooler.supabase.com') && u.port === '5432') u.port = '6543';
const t0 = Date.now();
const c = new Client({ connectionString: u.toString(), ssl: { rejectUnauthorized: false } });
await c.connect();
console.log('connect', Date.now() - t0, 'ms', u.host, u.port);
let t = Date.now();
await c.query('select 1');
console.log('select 1', Date.now() - t, 'ms');
await c.query('create schema if not exists qa_bench; create table if not exists qa_bench.state (id text primary key, doc jsonb not null, version bigint not null default 1, updated_at timestamptz not null default now())');
const doc = { rows: Array.from({ length: 60 }, (_, i) => ({ id: 'r' + i, text: 'x'.repeat(200) })) };
console.log('doc bytes', JSON.stringify(doc).length);
t = Date.now();
await c.query('insert into qa_bench.state (id, doc) values ($1,$2) on conflict (id) do update set doc = $2', ['main', doc]);
console.log('insert/update 12KB doc', Date.now() - t, 'ms');
for (let i = 0; i < 5; i++) {
t = Date.now();
await c.query('select doc, version from qa_bench.state where id=$1', ['main']);
console.log('read doc', Date.now() - t, 'ms');
}
for (let i = 0; i < 5; i++) {
t = Date.now();
await c.query('update qa_bench.state set doc = jsonb_set(doc, array[$1], $2::jsonb), version = version + 1 where id = $3 and version = $4', ['rows', JSON.stringify(doc.rows), 'main', 1 + i]);
console.log('cas write', Date.now() - t, 'ms');
}
// concurrent writes on separate clients, like separate isolates
const clients = await Promise.all(Array.from({ length: 6 }, async () => {
const k = new Client({ connectionString: u.toString(), ssl: { rejectUnauthorized: false } });
const s = Date.now();
await k.connect();
return { k, ms: Date.now() - s };
}));
console.log('6 parallel connects', clients.map((x) => x.ms + 'ms').join(' '));
t = Date.now();
await Promise.all(clients.map(({ k }) => k.query('select 1')));
console.log('6 parallel selects', Date.now() - t, 'ms');
await Promise.all(clients.map(({ k }) => k.end().catch(() => {})));
await c.query('drop schema qa_bench cascade');
await c.end();
