-- Only run in SQL Editor. Replace the four values. Reusing a device name rotates its token.
with config as (
 select 'YOUR_PROJECT_REF' as ref, 'sb_publishable_REPLACE' as pub,
 'YOUR_AUTH_USER_UUID'::uuid as developer, 'stream01' as name,
 gen_random_uuid()::text || gen_random_uuid()::text as secret
), saved as (
 insert into pw_private.devices(device,owner_id,digest)
 select name,developer,sha256(convert_to(secret,'UTF8')) from config
 on conflict(device) do update set digest=excluded.digest
 where devices.owner_id=excluded.owner_id
 returning device
)
select ref||'|'||pub||'|'||secret as pairing_code from config join saved on device=name;
