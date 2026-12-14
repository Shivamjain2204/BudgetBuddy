-- =========================================================
-- Budget Buddy - update v3
-- Run this ONCE in: Supabase Dashboard -> SQL Editor -> New query -> Run
-- Shows people's NAMES (from sign up) for shared budgets, instead of emails.
-- =========================================================

-- The list of returned columns changes, so the old function must be dropped first
drop function if exists public.budget_people();

create function public.budget_people()
returns table (
  owner_id uuid,
  owner_name text,
  owner_email text,
  member_id uuid,
  member_name text,
  member_email text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    m.owner_id,
    coalesce(nullif(trim(o.raw_user_meta_data ->> 'full_name'), ''), split_part(o.email, '@', 1)),
    o.email::text,
    m.member_id,
    coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), split_part(u.email, '@', 1)),
    u.email::text
  from public.budget_members m
  join auth.users o on o.id = m.owner_id
  join auth.users u on u.id = m.member_id
  where (select auth.uid()) in (m.owner_id, m.member_id);
$$;

grant execute on function public.budget_people() to authenticated;
