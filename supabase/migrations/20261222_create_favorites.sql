-- EthioMarket favorites migration
-- REVIEW ONLY: do not execute until approved.
-- Preserves the existing public.favorites API fields used by the frontend.

begin;

-- Preflight: fail safely instead of creating incompatible foreign keys.
do $$
declare
    target record;
    target_type text;
begin
    for target in (
        select 'auth' as schema_name, 'users' as table_name
        union all select 'public', 'products'
        union all select 'public', 'worker_profiles'
        union all select 'public', 'worker_services'
        union all select 'public', 'jobs'
    ) loop
        select a.atttypid::regtype::text
        into target_type
        from pg_attribute a
        join pg_class c on c.oid = a.attrelid
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = target.schema_name
          and c.relname = target.table_name
          and a.attname = 'id'
          and a.attnum > 0
          and not a.attisdropped;

        if target_type is null then
            raise exception 'Required favorites target %.% or primary key id is missing.',
                target.schema_name, target.table_name;
        end;

        if target_type <> 'uuid' then
            raise exception 'Cannot create favorites foreign keys: %.% (id) is %, expected uuid.',
                target.schema_name, target.table_name, target_type;
        end;

        if not exists (
            select 1
            from pg_constraint con
            join pg_class c on c.oid = con.conrelid
            join pg_namespace n on n.oid = c.relnamespace
            join pg_attribute a
              on a.attrelid = c.oid
             and a.attname = 'id'
             and a.attnum = any(con.conkey)
            where n.nspname = target.schema_name
              and c.relname = target.table_name
              and con.contype = 'p'
        ) then
            raise exception 'Cannot create favorites foreign key: %.% (id) is not a primary key.',
                target.schema_name, target.table_name;
        end;
    end loop;

    if not exists (
        select 1
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'pg_catalog'
          and p.proname = 'gen_random_uuid'
    ) then
        raise exception 'Cannot create favorites table: pg_catalog.gen_random_uuid() is unavailable.';
    end;
end;
$$;

create table if not exists public.favorites (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    product_id uuid references public.products(id) on delete cascade,
    worker_profile_id uuid references public.worker_profiles(id) on delete cascade,
    service_id uuid references public.worker_services(id) on delete cascade,
    job_id uuid references public.jobs(id) on delete cascade,
    created_at timestamptz not null default now(),

    constraint favorites_one_target_check check (
        (
            (product_id is not null)::integer
            + (worker_profile_id is not null)::integer
            + (service_id is not null)::integer
            + (job_id is not null)::integer
        ) = 1
    )
);

comment on table public.favorites is
    'User bookmarks for products, worker profiles, worker services, and daily jobs.';

comment on column public.favorites.product_id is
    'Product bookmark target; mutually exclusive with the other favorite target columns.';

comment on column public.favorites.worker_profile_id is
    'Worker profile bookmark target.';

comment on column public.favorites.service_id is
    'Worker service bookmark target.';

comment on column public.favorites.job_id is
    'Daily job bookmark target. Organization job announcements are not included unless their table is intentionally mapped here in the future.';

create unique index if not exists favorites_user_product_unique
    on public.favorites (user_id, product_id)
    where product_id is not null;

create unique index if not exists favorites_user_worker_profile_unique
    on public.favorites (user_id, worker_profile_id)
    where worker_profile_id is not null;

create unique index if not exists favorites_user_service_unique
    on public.favorites (user_id, service_id)
    where service_id is not null;

create unique index if not exists favorites_user_job_unique
    on public.favorites (user_id, job_id)
    where job_id is not null;

create index if not exists favorites_user_created_at_idx
    on public.favorites (user_id, created_at desc);

create index if not exists favorites_product_id_idx
    on public.favorites (product_id)
    where product_id is not null;

create index if not exists favorites_worker_profile_id_idx
    on public.favorites (worker_profile_id)
    where worker_profile_id is not null;

create index if not exists favorites_service_id_idx
    on public.favorites (service_id)
    where service_id is not null;

create index if not exists favorites_job_id_idx
    on public.favorites (job_id)
    where job_id is not null;

alter table public.favorites enable row level security;

-- Keep privileges scoped to favorites; anon is granted nothing.
grant select, insert, delete on table public.favorites to authenticated;

-- Supabase/Postgres normally allow the table owner and service_role separately.
-- The explicit policies below never grant anonymous access.

drop policy if exists "Users can view their own favorites" on public.favorites;
create policy "Users can view their own favorites"
    on public.favorites
    for select
    to authenticated
    using ((select auth.uid()) = user_id);

drop policy if exists "Users can add their own favorites" on public.favorites;
create policy "Users can add their own favorites"
    on public.favorites
    for insert
    to authenticated
    with check ((select auth.uid()) = user_id);

drop policy if exists "Users can remove their own favorites" on public.favorites;
create policy "Users can remove their own favorites"
    on public.favorites
    for delete
    to authenticated
    using ((select auth.uid()) = user_id);

commit;
