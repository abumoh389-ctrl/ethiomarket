-- Read-only favorites dependency verification
-- Run in Supabase SQL Editor. It makes no database changes.

select
    table_schema,
    table_name,
    column_name,
    data_type,
    udt_name,
    is_nullable,
    column_default
from information_schema.columns
where (
        table_schema = 'auth' and table_name = 'users' and column_name = 'id'
    ) or (
        table_schema = 'public'
        and table_name in ('products', 'worker_profiles', 'worker_services', 'jobs')
        and column_name = 'id'
    )
order by table_schema, table_name;

select
    tc.table_schema,
    tc.table_name,
    tc.constraint_name,
    tc.constraint_type,
    kcu.column_name
from information_schema.table_constraints tc
join information_schema.key_column_usage kcu
    on tc.constraint_name = kcu.constraint_name
   and tc.table_schema = kcu.table_schema
where tc.table_schema = 'public'
  and tc.table_name in ('products', 'worker_profiles', 'worker_services', 'jobs')
  and tc.constraint_type = 'PRIMARY KEY'
order by tc.table_name;

select exists (
    select 1
    from pg_available_extensions
    where name = 'pgcrypto'
) as pgcrypto_available,
exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'pg_catalog'
      and p.proname = 'gen_random_uuid'
) as gen_random_uuid_available;

select
    n.nspname as schema_name,
    c.relname as table_name,
    c.relkind as relation_kind,
    c.relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname in ('auth', 'public')
  and c.relname in ('users', 'products', 'worker_profiles', 'worker_services', 'jobs')
order by c.relname;
