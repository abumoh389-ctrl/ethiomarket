-- EthioMarket P0 database verification
-- Read-only inspection queries. Run in Supabase SQL Editor if needed.
-- These queries do not modify tables, policies, views, privileges, or records.

-- 1. Relevant relations and RLS state
select
    n.nspname as schema_name,
    c.relname as relation_name,
    c.relkind as relation_kind,
    c.relrowsecurity as rls_enabled,
    c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
      'profiles',
      'products',
      'product_images',
      'worker_profiles',
      'worker_services',
      'worker_portfolio_images',
      'jobs',
      'job_posts',
      'user_roles',
      'categories',
      'conversations',
      'messages',
      'notifications',
      'favorites',
      'reports',
      'admin_logs'
  )
order by c.relname;

-- 2. Columns, types, nullability, and defaults
select
    table_name,
    ordinal_position,
    column_name,
    data_type,
    is_nullable,
    column_default
from information_schema.columns
where table_schema = 'public'
  and table_name in (
      'profiles',
      'products',
      'product_images',
      'worker_profiles',
      'worker_services',
      'worker_portfolio_images',
      'jobs',
      'job_posts'
  )
order by table_name, ordinal_position;

-- 3. Primary and foreign keys
select
    tc.table_name,
    tc.constraint_name,
    tc.constraint_type,
    kcu.column_name,
    ccu.table_name as foreign_table_name,
    ccu.column_name as foreign_column_name
from information_schema.table_constraints tc
left join information_schema.key_column_usage kcu
    on tc.constraint_name = kcu.constraint_name
   and tc.table_schema = kcu.table_schema
left join information_schema.constraint_column_usage ccu
    on tc.constraint_name = ccu.constraint_name
   and tc.table_schema = ccu.table_schema
where tc.table_schema = 'public'
  and tc.table_name in (
      'profiles',
      'products',
      'product_images',
      'worker_profiles',
      'worker_services',
      'worker_portfolio_images',
      'jobs',
      'job_posts'
  )
order by tc.table_name, tc.constraint_type, tc.constraint_name;

-- 4. Existing RLS policies
select
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
from pg_policies
where schemaname = 'public'
  and tablename in (
      'profiles',
      'products',
      'product_images',
      'worker_profiles',
      'worker_services',
      'worker_portfolio_images',
      'jobs',
      'job_posts'
  )
order by tablename, policyname;

-- 5. Table and column privileges for anon/authenticated
select
    grantee,
    table_name,
    privilege_type,
    is_grantable
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('anon', 'authenticated', 'service_role')
  and table_name in (
      'profiles',
      'products',
      'product_images',
      'worker_profiles',
      'worker_services',
      'worker_portfolio_images',
      'jobs',
      'job_posts'
  )
order by table_name, grantee, privilege_type;

select
    grantee,
    table_name,
    column_name,
    privilege_type,
    is_grantable
from information_schema.column_privileges
where table_schema = 'public'
  and grantee in ('anon', 'authenticated', 'service_role')
  and table_name in (
      'profiles',
      'products',
      'product_images',
      'worker_profiles',
      'worker_services',
      'worker_portfolio_images',
      'jobs',
      'job_posts'
  )
order by table_name, grantee, column_name, privilege_type;

-- 6. View definitions and security mode
select
    n.nspname as schema_name,
    c.relname as view_name,
    pg_get_viewdef(c.oid, true) as view_definition,
    c.reloptions as view_options
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind in ('v', 'm')
  and c.relname in (
      'products_feed',
      'daily_jobs_feed',
      'worker_services_feed',
      'public_profiles'
  )
order by c.relname;

-- 7. Storage buckets and public/private settings
select
    id,
    name,
    public,
    file_size_limit,
    allowed_mime_types
from storage.buckets
order by name;

-- 8. Storage policies
select
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
from pg_policies
where schemaname = 'storage'
  and tablename = 'objects'
order by policyname;

-- 9. Relevant functions and triggers
select
    n.nspname as schema_name,
    p.proname,
    pg_get_function_identity_arguments(p.oid) as arguments,
    p.prosecdef as security_definer
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('is_admin', 'is_active_member', 'expire_daily_jobs')
order by p.proname;

select
    event_object_table,
    trigger_name,
    action_timing,
    event_manipulation,
    action_statement
from information_schema.triggers
where trigger_schema = 'public'
  and event_object_table in ('profiles', 'products', 'worker_profiles', 'worker_services', 'jobs', 'job_posts')
order by event_object_table, trigger_name;
