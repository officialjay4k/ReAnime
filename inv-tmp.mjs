import pg from 'pg';
const url=process.env.DATABASE_URL; const c=new URL(url); c.searchParams.delete('sslmode');
const p=new pg.Pool({connectionString:c.toString(),ssl:url.includes('sslmode=disable')?false:{rejectUnauthorized:false}});
const {rows:[{doc:d}]}=await p.query("select doc from cloudhub.state where id='main'");
const users=d.users??[], posts=d.posts??[], comments=d.comments??[], sessions=d.sessions??[];
console.log('counts:', JSON.stringify({users:users.length,posts:posts.length,comments:comments.length,sessions:sessions.length,notifications:(d.notifications??[]).length}));
console.log('\nUSERS');
for (const u of users) console.log(` ${u.username} | ${u.role} | ${u.created_at?.slice(0,10)} | id=${u.id}`);
console.log('\nPOSTS');
for (const x of posts) { const a=users.find(u=>u.id===x.user_id)?.username??'?'; console.log(` ${a} | ${(x.body??x.content??'').replace(/\s+/g,' ').slice(0,70)} | ${x.created_at?.slice(0,16)}`); }
console.log('\nCOMMENTS');
for (const x of comments) { const a=users.find(u=>u.id===x.user_id)?.username??'?'; console.log(` ${a} | ${x.target_type}:${String(x.target_id).slice(0,24)} | ${(x.body??'').replace(/\s+/g,' ').slice(0,50)} | ${x.created_at?.slice(0,16)}`); }
console.log('\nSESSIONS by user:');
const by={}; for (const s of sessions) { const a=users.find(u=>u.id===s.user_id)?.username??s.user_id; by[a]=(by[a]??0)+1; }
console.log(' ', JSON.stringify(by));
await p.end();
