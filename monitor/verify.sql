-- Run after install.sql and pair.sql. All test data is rolled back.
begin;
do $$
begin
 if not exists(select from pw_private.devices) then raise exception 'Pair a device first'; end if;
 if (select count(*) from pg_class where oid in ('pw_private.devices'::regclass,'public.pw_live'::regclass,'public.pw_events'::regclass) and relrowsecurity) <> 3
 or has_table_privilege('anon','pw_private.devices','select')
 or has_table_privilege('authenticated','pw_private.devices','select')
 or has_table_privilege('anon','public.pw_live','select')
 or has_table_privilege('anon','public.pw_events','select')
 or has_table_privilege('authenticated','public.pw_live','update')
 or has_table_privilege('authenticated','public.pw_events','insert')
 or has_function_privilege('authenticated','public.pw_upload(text,jsonb,jsonb)','execute')
 then raise exception 'Check permissions'; end if;
end $$;
select set_config('pw.test_owner',(select owner_id::text from pw_private.devices limit 1),true);
insert into pw_private.devices values ('_pw_test',current_setting('pw.test_owner')::uuid,sha256(convert_to('test','UTF8')));
set local role anon;
select public.pw_upload('test','{}','[{"id":"00000000-0000-4000-8000-000000000001"}]');
select public.pw_upload('test','{}','[{"id":"00000000-0000-4000-8000-000000000001"}]');
set local role authenticated;
select set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
do $$ begin
 if exists(select from public.pw_live where device='_pw_test')
 or exists(select from public.pw_events where device='_pw_test')
 then raise exception 'Cross account access'; end if;
end $$;
select set_config('request.jwt.claim.sub',current_setting('pw.test_owner'),true);
do $$ begin
 if (select count(*) from public.pw_events where device='_pw_test')<>1
 or not exists(select from public.pw_live where device='_pw_test')
 then raise exception 'Read or dedup failure'; end if;
end $$;
rollback;
