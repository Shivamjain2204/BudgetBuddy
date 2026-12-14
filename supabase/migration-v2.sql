-- =========================================================
-- Budget Buddy - update v2
-- Run this ONCE in: Supabase Dashboard -> SQL Editor -> New query -> Run
-- (after schema.sql, which you already ran). Safe to run again.
-- Adds: income, recurring payments, shared budgets, live updates.
-- =========================================================

-- ---------- 1) Income + "who added it" on transactions ----------
alter table public.transactions
  add column if not exists kind text not null default 'expense'
    check (kind in ('expense', 'income'));

alter table public.transactions
  add column if not exists added_by uuid default auth.uid() references auth.users (id) on delete set null;

-- ---------- 2) Recurring payments (rent, Netflix, gym...) ----------
create table if not exists public.recurring_payments (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id       uuid references public.categories (id) on delete set null,
  amount            numeric(12, 2) not null check (amount > 0),
  note              text not null,
  day_of_month      int not null check (day_of_month between 1 and 28),
  active            boolean not null default true,
  last_added_month  date,
  created_at        timestamptz not null default now()
);

-- ---------- 3) Shared budgets ----------
-- owner_id shares their budget with member_id
create table if not exists public.budget_members (
  owner_id    uuid not null references auth.users (id) on delete cascade,
  member_id   uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (owner_id, member_id),
  check (owner_id <> member_id)
);

-- Can the logged-in user see/change data that belongs to "owner"?
-- Yes if it's their own data, or if the owner shared their budget with them.
create or replace function public.can_access(owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select owner = (select auth.uid())
      or exists (
        select 1 from public.budget_members m
        where m.owner_id = owner and m.member_id = (select auth.uid())
      );
$$;

-- ---------- 4) Access rights (Data API) ----------
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.recurring_payments to authenticated;
grant select, delete on public.budget_members to authenticated;
grant execute on function public.can_access(uuid) to authenticated;

-- ---------- 5) Row Level Security (now includes shared budgets) ----------
alter table public.recurring_payments enable row level security;
alter table public.budget_members     enable row level security;

drop policy if exists "own budgets" on public.budgets;
drop policy if exists "budgets access" on public.budgets;
create policy "budgets access" on public.budgets
  for all to authenticated
  using (public.can_access(user_id))
  with check (public.can_access(user_id));

drop policy if exists "own categories" on public.categories;
drop policy if exists "categories access" on public.categories;
create policy "categories access" on public.categories
  for all to authenticated
  using (public.can_access(user_id))
  with check (public.can_access(user_id));

drop policy if exists "own transactions" on public.transactions;
drop policy if exists "transactions access" on public.transactions;
create policy "transactions access" on public.transactions
  for all to authenticated
  using (public.can_access(user_id))
  with check (public.can_access(user_id));

drop policy if exists "recurring access" on public.recurring_payments;
create policy "recurring access" on public.recurring_payments
  for all to authenticated
  using (public.can_access(user_id))
  with check (public.can_access(user_id));

-- Members table: you can see/remove rows where you are the owner or the member
drop policy if exists "members read" on public.budget_members;
create policy "members read" on public.budget_members
  for select to authenticated
  using ((select auth.uid()) in (owner_id, member_id));

drop policy if exists "members delete" on public.budget_members;
create policy "members delete" on public.budget_members
  for delete to authenticated
  using ((select auth.uid()) in (owner_id, member_id));

-- ---------- 6) Share my budget with someone, by their email ----------
create or replace function public.share_budget(member_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m uuid;
begin
  select id into m from auth.users where lower(email) = lower(trim(member_email));
  if m is null then
    raise exception 'No account found with that email. Ask them to sign up in the app first.';
  end if;
  if m = auth.uid() then
    raise exception 'You cannot share the budget with yourself.';
  end if;
  insert into public.budget_members (owner_id, member_id)
  values (auth.uid(), m)
  on conflict do nothing;
end;
$$;

-- People connected to me: who I share with, and whose budgets I can see (with emails)
create or replace function public.budget_people()
returns table (owner_id uuid, owner_email text, member_id uuid, member_email text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.owner_id, o.email::text, m.member_id, u.email::text
  from public.budget_members m
  join auth.users o on o.id = m.owner_id
  join auth.users u on u.id = m.member_id
  where (select auth.uid()) in (m.owner_id, m.member_id);
$$;

grant execute on function public.share_budget(text) to authenticated;
grant execute on function public.budget_people() to authenticated;

-- ---------- 7) Add this month's recurring payments (called when the app opens) ----------
create or replace function public.apply_recurring(p_owner uuid)
returns int
language plpgsql
security invoker            -- runs with the user's own rights, so RLS still applies
set search_path = ''
as $$
declare
  r record;
  added int := 0;
  this_month date := date_trunc('month', current_date)::date;
begin
  if not public.can_access(p_owner) then
    raise exception 'Not allowed';
  end if;

  for r in
    select * from public.recurring_payments
    where user_id = p_owner
      and active
      and (last_added_month is null or last_added_month < this_month)
      and day_of_month <= extract(day from current_date)
    for update
  loop
    insert into public.transactions (user_id, category_id, amount, note, spent_on, kind)
    values (p_owner, r.category_id, r.amount, r.note, this_month + (r.day_of_month - 1), 'expense');

    update public.recurring_payments set last_added_month = this_month where id = r.id;
    added := added + 1;
  end loop;

  return added;
end;
$$;

grant execute on function public.apply_recurring(uuid) to authenticated;

-- ---------- 8) Live updates for shared budgets (Supabase Realtime) ----------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'transactions'
  ) then
    alter publication supabase_realtime add table public.transactions;
  end if;
end;
$$;
