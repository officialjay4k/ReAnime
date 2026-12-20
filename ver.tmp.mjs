import pg from 'pg';
const schema = process.env.PG_SCHEMA ?? 'reanime';
const c = new pg.Client({ connectionString: process.env.DATABASE_URL.replace('sslmode=require',''), ssl: { rejectUnauthorized: false } });
await c.connect();
const r = await c.query(`select version, pg_column_size(doc) as bytes, jsonb_array_length(coalesce(doc->'sessions','[]'::jsonb)) as sessions from ${schema}.state where id='main'`);
console.log(JSON.stringify(r.rows[0]));
await c.end();
