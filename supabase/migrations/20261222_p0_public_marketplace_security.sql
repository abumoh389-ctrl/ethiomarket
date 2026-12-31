-- EthioMarket P0: public marketplace read access and status normalization
-- Reviewed migration only. Execute in Supabase SQL Editor after approval.
-- Preserves existing authenticated/admin policies and RLS.

begin;

-- Public-safe profile projection. The view exposes no phone, email, password,
-- authentication, role, suspension, or settings fields.
create or replace view public.public_profiles
with (security_invoker = false) as
select
    id,
    full_name,
    username,
    bio,
    region,
    city,
    is_verified,
    avatar_path,
    created_at
from public.profiles;

comment on view public.public_profiles is
    'Public-safe profile fields for marketplace listings and public profiles.';

revoke all on table public.public_profiles from anon, authenticated;
grant select on table public.public_profiles to anon, authenticated;

-- Existing view/feed dependencies can continue to read public-safe profile fields.
-- Column privileges prevent anonymous users from selecting private profile columns
-- even if a public listing RLS policy allows reading the profile row.
revoke select on table public.profiles from anon;
grant select (
    id,
    full_name,
    username,
    bio,
    region,
    city,
    is_verified,
    avatar_path,
    created_at
) on table public.profiles to anon;

drop policy if exists "Public can view public profiles" on public.profiles;
create policy "Public can view public profiles"
    on public.profiles
    for select
    to anon
    using (true);

-- Public product reads. Direct anon access is limited to public status and public columns.
revoke select on table public.products from anon;
grant select (
    id,
    seller_id,
    category_id,
    title,
    description,
    condition,
    price_etb,
    price_negotiable,
    region,
    zone,
    city,
    area,
    delivery_option,
    availability,
    moderation_status,
    created_at,
    updated_at
) on table public.products to anon;

alter table public.products enable row level security;
drop policy if exists "Public can view active approved products" on public.products;
create policy "Public can view active approved products"
    on public.products
    for select
    to anon
    using (
        availability = 'active'
        and moderation_status = 'approved'
    );

-- Public product images, linked only to approved active products.
revoke select on table public.product_images from anon;
grant select (id, product_id, image_url, display_order) on table public.product_images to anon;

alter table public.product_images enable row level security;
drop policy if exists "Public can view approved product images" on public.product_images;
create policy "Public can view approved product images"
    on public.product_images
    for select
    to anon
    using (
        exists (
            select 1
            from public.products p
            where p.id = product_images.product_id
              and p.availability = 'active'
              and p.moderation_status = 'approved'
        )
    );

-- Public worker service reads.
revoke select on table public.worker_services from anon;
grant select (
    id,
    user_id,
    display_name,
    category,
    description,
    skills,
    experience,
    location,
    price,
    price_unit,
    availability,
    phone_visibility,
    created_at,
    updated_at
) on table public.worker_services to anon;

alter table public.worker_services enable row level security;
drop policy if exists "Public can view approved worker services" on public.worker_services;
create policy "Public can view approved worker services"
    on public.worker_services
    for select
    to anon
    using (moderation_status = 'approved');

-- Public daily jobs are open and approved only.
revoke select on table public.jobs from anon;
grant select (
    id,
    poster_id,
    user_id,
    title,
    description,
    category_id,
    required_skills,
    region,
    zone,
    city,
    area,
    budget_etb,
    budget_unit,
    budget_negotiable,
    start_date,
    deadline,
    deadline_date,
    start_time,
    duration_text,
    workers_needed,
    contact_method,
    job_status,
    moderation_status,
    created_at,
    updated_at
) on table public.jobs to anon;

alter table public.jobs enable row level security;
drop policy if exists "Public can view approved open daily jobs" on public.jobs;
create policy "Public can view approved open daily jobs"
    on public.jobs
    for select
    to anon
    using (
        moderation_status = 'approved'
        and job_status = 'open'
    );

-- Organization announcements: public read excludes private contact fields.
revoke select on table public.job_posts from anon;
grant select (
    id,
    publisher_id,
    organization_name,
    title,
    description,
    qualifications,
    region,
    city,
    application_deadline,
    application_method,
    application_link,
    post_type,
    poster_url,
    status,
    created_at,
    updated_at
) on table public.job_posts to anon;

alter table public.job_posts enable row level security;
drop policy if exists "Public can view approved organization jobs" on public.job_posts;
create policy "Public can view approved organization jobs"
    on public.job_posts
    for select
    to anon
    using (status = 'approved');

-- Public worker portfolio images, linked only to approved worker services.
revoke select on table public.worker_portfolio_images from anon;
grant select (id, worker_profile_id, image_url, display_order) on table public.worker_portfolio_images to anon;

alter table public.worker_portfolio_images enable row level security;
drop policy if exists "Public can view approved worker portfolio images" on public.worker_portfolio_images;
create policy "Public can view approved worker portfolio images"
    on public.worker_portfolio_images
    for select
    to anon
    using (
        exists (
            select 1
            from public.worker_services ws
            where ws.user_id = worker_portfolio_images.worker_profile_id
              and ws.moderation_status = 'approved'
        )
    );

-- Normalize existing publishing status literals without changing ownership or lifecycle.
update public.products
set moderation_status = 'approved'
where moderation_status in ('approved ', 'Approved', 'Approved ');

update public.worker_services
set moderation_status = 'approved'
where moderation_status in ('approveds', 'approved ', 'Approved', 'Approved ');

update public.jobs
set moderation_status = 'approved'
where moderation_status in ('Approved ', 'approved ', 'Approved');

commit;
