-- Production hygiene: drop throwaway accounts and the rows that reference them.
--
-- Accounts are only deleted when they are provably throwaways: a reserved test
-- domain (example.*, mailinator, test.local) or a username that starts with one of
-- the harness prefixes. The two real accounts are pinned so a pattern can never
-- take them out. Runs every 10 minutes from pg_cron:
--
--   select cron.schedule('reanime-purge-test-users', '*/10 * * * *',
--                        'select public.reanime_purge_test_users()');
create or replace function public.reanime_purge_test_users() returns integer
language plpgsql as $$
declare
  doomed text[];
  k text;
begin
  select coalesce(array_agg(u->>'id'), '{}') into doomed
    from reanime.state s, jsonb_array_elements(s.doc->'users') u
   where s.id = 'main'
     and lower(coalesce(u->>'email','')) not in ('itzjay4kyt@gmail.com','owner@ch.4kun.top')
     and (
       lower(u->>'email') ~ '@(example\.(com|net|org|test)|mailinator\.com|test\.local)$'
       or (u->>'username') ~ '^(probe|qa|e2e|smoke|audit|soc|perf|peer|curl|verify|vfm|fresh)[a-z0-9]{2,}$'
     );
  if doomed is null or array_length(doomed, 1) is null then return 0; end if;

  for k in select jsonb_object_keys(doc) from reanime.state where id = 'main' loop
    if k = 'users' then continue; end if;
    update reanime.state s
       set doc = jsonb_set(s.doc, array[k],
             coalesce((select jsonb_agg(r) from jsonb_array_elements(s.doc -> k) r
                        where not (r->>'user_id' = any(doomed) or r->>'id' = any(doomed))), '[]'::jsonb)),
           version = version + 1,
           updated_at = now()
     where s.id = 'main' and jsonb_typeof(s.doc -> k) = 'array';
  end loop;

  update reanime.state s
     set doc = jsonb_set(s.doc, '{users}',
           coalesce((select jsonb_agg(u) from jsonb_array_elements(s.doc->'users') u
                      where not (u->>'id' = any(doomed))), '[]'::jsonb)),
         version = version + 1,
         updated_at = now()
   where s.id = 'main';

  return array_length(doomed, 1);
end $$;
