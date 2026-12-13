-- Supify Supabase Postgres Schema (4 Tables + RLS + Server-Side Trust Triggers)
-- Matches docs/AGENTS.md invariants:
--   #2: Trust standing is computed/updated on the server (Postgres trigger), never on the client.
--   #6: Only verifiers can write verification decisions; suppliers cannot modify trust state.

create schema if not exists private;

-- 1. User profiles (buyers, suppliers, verifiers) linked 1:1 to Supabase Auth users
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  role text not null default 'buyer' check (role in ('buyer', 'supplier', 'verifier')),
  created_at timestamptz not null default now()
);

-- 2. Suppliers catalog (wire shape matches src/entities/supplier/model/adapter.js)
create table if not exists public.suppliers (
  id text primary key,
  owner_id uuid references public.profiles (id) on delete set null,
  legal_name text not null,
  trade_name text not null,
  location text not null,
  region text not null default 'Global',
  category text not null,
  description text not null default '',
  capacity text not null default '',
  moq text not null default '',
  lead_time text not null default '14 days',
  rating numeric(3,2) not null default 4.5,
  reviews_count integer not null default 0,
  theme_color text not null default 'brand-teal',
  listing_state text not null default 'listed',
  trust jsonb not null default '{"band":"unverified","method":"self_declared","verified_at":null,"valid_until":null,"last_checked":"Pending check","overall_score":0,"pillars":[],"gates_applied":[]}'::jsonb,
  claims jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Verifier review queue tasks
create table if not exists public.verification_tasks (
  id text primary key,
  supplier_id text not null references public.suppliers (id) on delete cascade,
  claim_key text not null,
  claim_label text not null,
  state text not null default 'queued' check (state in ('queued', 'in_review', 'awaiting_supplier', 'escalated', 'approved', 'rejected')),
  priority text not null default 'Normal' check (priority in ('Normal', 'High')),
  assigned_to text not null default 'Unassigned',
  sla text not null default 'Due today',
  evidence_count integer not null default 0,
  requires_dual boolean not null default false,
  created_at timestamptz not null default now()
);

-- 4. Append-only verifier decisions ledger
create table if not exists public.verification_decisions (
  id uuid primary key default gen_random_uuid(),
  task_id text references public.verification_tasks (id) on delete set null,
  supplier_id text not null references public.suppliers (id) on delete cascade,
  verifier_id uuid not null references public.profiles (id) on delete restrict,
  decision text not null check (decision in ('attested', 'rejected', 'needs_more_info', 'supplier_approved')),
  method text not null default 'human_audit',
  rationale text not null default '',
  created_at timestamptz not null default now()
);

-- Indexes on foreign keys
create index if not exists suppliers_owner_id_idx on public.suppliers (owner_id);
create index if not exists verification_tasks_supplier_id_idx on public.verification_tasks (supplier_id);
create index if not exists verification_decisions_task_id_idx on public.verification_decisions (task_id);
create index if not exists verification_decisions_supplier_id_idx on public.verification_decisions (supplier_id);
create index if not exists verification_decisions_verifier_id_idx on public.verification_decisions (verifier_id);

-- Trigger 1: Auto-create public.profiles row when a user signs up via Supabase Auth
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_role text;
begin
  requested_role := coalesce(new.raw_user_meta_data ->> 'role', 'buyer');
  if requested_role not in ('buyer', 'supplier', 'verifier') then
    requested_role := 'buyer';
  end if;

  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    requested_role
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke execute on function private.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Trigger 2: Prevent client paths from forging or editing supplier.trust directly
create or replace function private.guard_supplier_trust()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if (select auth.uid()) is not null then
      new.trust := '{"band":"unverified","method":"self_declared","verified_at":null,"valid_until":null,"last_checked":"Pending check","overall_score":0,"pillars":[],"gates_applied":[]}'::jsonb;
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if (select auth.uid()) is not null and pg_trigger_depth() = 1 and new.trust is distinct from old.trust then
      raise exception 'Trust standing can only be updated by server verification decisions';
    end if;
    new.updated_at := now();
    return new;
  end if;

  return new;
end;
$$;

revoke execute on function private.guard_supplier_trust() from public, anon, authenticated;

drop trigger if exists guard_supplier_trust_trigger on public.suppliers;
create trigger guard_supplier_trust_trigger
  before insert or update on public.suppliers
  for each row execute function private.guard_supplier_trust();

-- Trigger 3: Apply verifier decisions server-side to verification_tasks and suppliers.trust
create or replace function private.apply_verification_decision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_task_state text;
  now_ts timestamptz := now();
begin
  if not exists (
    select 1 from public.profiles
    where id = new.verifier_id and role = 'verifier'
  ) then
    raise exception 'Only verifier profiles may record verification decisions';
  end if;

  if new.task_id is not null then
    next_task_state := case new.decision
      when 'attested' then 'approved'
      when 'rejected' then 'rejected'
      when 'needs_more_info' then 'awaiting_supplier'
      else null
    end;

    if next_task_state is not null then
      update public.verification_tasks
      set state = next_task_state
      where id = new.task_id;
    end if;
  end if;

  if new.decision in ('attested', 'supplier_approved') then
    update public.suppliers
    set
      trust = jsonb_set(
        jsonb_set(
          jsonb_set(
            jsonb_set(
              jsonb_set(
                jsonb_set(
                  coalesce(trust, '{}'::jsonb),
                  '{band}', '"verified"'::jsonb, true
                ),
                '{method}', to_jsonb(new.method), true
              ),
              '{verified_at}', to_jsonb(now_ts), true
            ),
            '{valid_until}', to_jsonb(now_ts + interval '1 year'), true
          ),
          '{last_checked}', '"Just now"'::jsonb, true
        ),
        '{overall_score}', to_jsonb(greatest(coalesce((trust ->> 'overall_score')::int, 0), 85)), true
      ),
      updated_at = now_ts
    where id = new.supplier_id;
  end if;

  return new;
end;
$$;

revoke execute on function private.apply_verification_decision() from public, anon, authenticated;

drop trigger if exists on_verification_decision_inserted on public.verification_decisions;
create trigger on_verification_decision_inserted
  after insert on public.verification_decisions
  for each row execute function private.apply_verification_decision();

-- Explicit Data API grants (column-level UPDATE on profiles prevents self-promoting role)
grant usage on schema public to anon, authenticated;
grant select on public.suppliers, public.verification_tasks, public.verification_decisions to anon, authenticated;
grant select, update (full_name) on public.profiles to authenticated;
grant insert, update on public.suppliers to authenticated;
grant insert on public.verification_tasks to authenticated;
grant insert on public.verification_decisions to authenticated;

-- Enable Row Level Security on all public tables
alter table public.profiles enable row level security;
alter table public.suppliers enable row level security;
alter table public.verification_tasks enable row level security;
alter table public.verification_decisions enable row level security;

-- RLS policies: profiles
create policy "profiles_select_own" on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "profiles_update_own" on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- RLS policies: suppliers
create policy "suppliers_select_all" on public.suppliers
  for select
  to anon, authenticated
  using (true);

create policy "suppliers_insert_own_supplier_role" on public.suppliers
  for insert
  to authenticated
  with check (
    (select auth.uid()) = owner_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'supplier'
    )
  );

create policy "suppliers_update_own" on public.suppliers
  for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

-- RLS policies: verification_tasks
create policy "verification_tasks_select_all" on public.verification_tasks
  for select
  to anon, authenticated
  using (true);

create policy "verification_tasks_insert_for_own_supplier" on public.verification_tasks
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.suppliers s
      where s.id = supplier_id and s.owner_id = (select auth.uid())
    )
  );

-- RLS policies: verification_decisions (append-only, verifier-only)
create policy "verification_decisions_select_all" on public.verification_decisions
  for select
  to anon, authenticated
  using (true);

create policy "verification_decisions_insert_verifier_only" on public.verification_decisions
  for insert
  to authenticated
  with check (
    (select auth.uid()) = verifier_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'verifier'
    )
  );
