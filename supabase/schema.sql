-- =========================================================
-- Budget Buddy - Supabase schema
-- Run this whole file once in: Supabase Dashboard -> SQL Editor -> New query -> Run
-- =========================================================

-- 1) Monthly budget (one row per user per month)
create table if not exists public.budgets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month       date not null,                    -- always the 1st day of the month, e.g. 2026-12-01
  amount      numeric(12, 2) not null check (amount >= 0),
  created_at  timestamptz not null default now(),
  unique (user_id, month)
);

-- 2) Categories (default ones are created for every new user, users can add their own)
create table if not exists public.categories (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name           text not null,
  icon           text not null default '📦',
  color          text not null default '#94A3B8',
  monthly_limit  numeric(12, 2) check (monthly_limit is null or monthly_limit >= 0),
  is_default     boolean not null default false,
  created_at     timestamptz not null default now(),
  unique (user_id, name)
);

-- 3) Transactions (every expense the user adds)
create table if not exists public.transactions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id  uuid references public.categories (id) on delete set null,
  amount       numeric(12, 2) not null check (amount > 0),
  note         text,
  spent_on     date not null default current_date,
  created_at   timestamptz not null default now()
);

create index if not exists transactions_user_date_idx on public.transactions (user_id, spent_on desc);

-- =========================================================
-- Data API access: let logged-in users reach these tables from the app
-- (needed when "Grant API access to new tables automatically" is OFF)
-- RLS below still makes sure each user only sees their own rows.
-- =========================================================
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.budgets      to authenticated;
grant select, insert, update, delete on public.categories   to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;

-- =========================================================
-- Row Level Security: every user only sees their own rows
-- =========================================================
alter table public.budgets      enable row level security;
alter table public.categories   enable row level security;
alter table public.transactions enable row level security;

drop policy if exists "own budgets" on public.budgets;
create policy "own budgets" on public.budgets
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "own categories" on public.categories;
create policy "own categories" on public.categories
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "own transactions" on public.transactions;
create policy "own transactions" on public.transactions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- =========================================================
-- Default categories for every new user (runs on sign up)
-- =========================================================
create or replace function public.create_default_categories()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.categories (user_id, name, icon, color, is_default) values
    (new.id, 'Food & Dining',     '🍔', '#F97316', true),
    (new.id, 'Groceries',         '🛒', '#22C55E', true),
    (new.id, 'Rent & Housing',    '🏠', '#3B82F6', true),
    (new.id, 'Transport',         '🚗', '#EAB308', true),
    (new.id, 'Bills & Utilities', '💡', '#06B6D4', true),
    (new.id, 'Shopping',          '🛍️', '#EC4899', true),
    (new.id, 'Entertainment',     '🎬', '#A855F7', true),
    (new.id, 'Health',            '💊', '#EF4444', true),
    (new.id, 'Education',         '📚', '#14B8A6', true),
    (new.id, 'Other',             '📦', '#94A3B8', true)
  on conflict (user_id, name) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_categories on auth.users;
create trigger on_auth_user_created_categories
  after insert on auth.users
  for each row execute function public.create_default_categories();
