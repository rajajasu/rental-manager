-- =====================================================================
-- RENTAL MANAGER – PHASE 1 DATABASE (final, section by section)
-- Version: 2026-11-22
--
-- CONTENTS
--   Section 01  properties                      (your rental homes)
--   Section 02  tenants
--   Section 03  leases                          (tenant + home + rent terms)
--   Section 04  charges                         (what a tenant owes)
--   Section 05  payments + lease_balances       (what they paid; automatic balance)
--   Section 06  vendors + maintenance_requests
--   Section 07  expenses
--   Section 08  documents + notifications
--   Section 09  audit log + money protection    (log changes; block deletes)
--   Section 10  app access                      (rental_app login; lock out public)
--   Section 11  app login password              (you fill in the password)
--   Section 12  sample data + checks            (DEVELOPMENT ONLY – run once)
--
-- HOW TO RUN (pgAdmin)
--   Whole file:     open it, click without highlighting anything, press F5.
--   One section:    highlight just that section (from its ===== header to
--                   the next one) and press F5. Run sections in order.
--
-- SAFE TO RE-RUN: Sections 01–10. Section 12 runs only once per database.
-- Works on Supabase or plain Postgres 13+ (Supabase-only parts are skipped
-- automatically on plain Postgres).
-- =====================================================================


-- =====================================================================
-- SECTION 01  (01_properties)
-- =====================================================================
-- STEP 1 of 10: properties (your rental homes)
-- Safe to run again. Money is stored in whole cents: $2,150.00 = 215000.

-- Helper: keeps updated_at current whenever a row changes. Used by every table.
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create table if not exists public.properties (
  id                   uuid primary key default gen_random_uuid(),
  name                 text not null,
  address              text not null,
  city                 text not null,
  state                text not null default 'GA' check (state ~ '^[A-Z]{2}$'),
  zip                  text not null check (zip ~ '^\d{5}(-\d{4})?$'),
  purchase_date        date,
  purchase_price_cents bigint check (purchase_price_cents >= 0),
  market_rent_cents    bigint check (market_rent_cents >= 0),
  tax_due_date         date,
  insurance_due_date   date,
  insurance_policy_no  text,
  notes                text,
  archived_at          timestamptz,   -- set this instead of deleting
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

drop trigger if exists set_updated_at on public.properties;
create trigger set_updated_at before update on public.properties
  for each row execute function public.set_updated_at();

-- CHECK: should return one row: properties | 0
select 'properties' as table_name, count(*) as rows from public.properties;

-- =====================================================================
-- SECTION 02  (02_tenants)
-- =====================================================================
-- STEP 2 of 10: tenants
-- Needs: step 1. Safe to run again.

create table if not exists public.tenants (
  id                uuid primary key default gen_random_uuid(),
  full_name         text not null,
  phone             text,
  email             text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  emergency_contact text,
  archived_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

drop trigger if exists set_updated_at on public.tenants;
create trigger set_updated_at before update on public.tenants
  for each row execute function public.set_updated_at();

-- CHECK
select 'tenants' as table_name, count(*) as rows from public.tenants;

-- =====================================================================
-- SECTION 03  (03_leases)
-- =====================================================================
-- STEP 3 of 10: leases (connects a tenant to a property)
-- Needs: steps 1-2. Safe to run again.

create table if not exists public.leases (
  id                     uuid primary key default gen_random_uuid(),
  property_id            uuid not null references public.properties(id) on delete restrict,
  tenant_id              uuid not null references public.tenants(id) on delete restrict,
  start_date             date not null,
  end_date               date not null,
  monthly_rent_cents     bigint not null check (monthly_rent_cents > 0),
  rent_due_day           smallint not null default 1 check (rent_due_day between 1 and 28),
  grace_days             smallint not null default 0 check (grace_days between 0 and 31),
  late_fee_cents         bigint check (late_fee_cents > 0),   -- empty = no late fee
  security_deposit_cents bigint not null default 0 check (security_deposit_cents >= 0),
  status                 text not null default 'pending'
                           check (status in ('pending', 'active', 'ended')),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  check (end_date > start_date)
);

-- Only one active lease per property.
create unique index if not exists leases_one_active_per_property
  on public.leases (property_id) where status = 'active';
create index if not exists leases_tenant_idx on public.leases (tenant_id);

drop trigger if exists set_updated_at on public.leases;
create trigger set_updated_at before update on public.leases
  for each row execute function public.set_updated_at();

-- CHECK
select 'leases' as table_name, count(*) as rows from public.leases;

-- =====================================================================
-- SECTION 04  (04_charges)
-- =====================================================================
-- STEP 4 of 10: charges (what a tenant owes: rent, late fees, deposits)
-- Needs: step 3. Safe to run again.

create table if not exists public.charges (
  id           uuid primary key default gen_random_uuid(),
  lease_id     uuid not null references public.leases(id) on delete restrict,
  type         text not null check (type in ('rent', 'late_fee', 'deposit', 'other')),
  amount_cents bigint not null check (amount_cents > 0),
  due_date     date not null,
  period       text check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),   -- e.g. 2026-11
  description  text,
  voided_at    timestamptz,   -- mistakes are voided, never deleted
  void_reason  text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (type not in ('rent', 'late_fee') or period is not null),
  check (voided_at is null or void_reason is not null),
  unique (id, lease_id)
);

-- Never charge rent (or a late fee) twice for the same lease and month.
create unique index if not exists charges_one_per_period
  on public.charges (lease_id, type, period)
  where type in ('rent', 'late_fee') and voided_at is null;
create index if not exists charges_lease_idx on public.charges (lease_id, due_date);

drop trigger if exists set_updated_at on public.charges;
create trigger set_updated_at before update on public.charges
  for each row execute function public.set_updated_at();

-- CHECK
select 'charges' as table_name, count(*) as rows from public.charges;

-- =====================================================================
-- SECTION 05  (05_payments_and_balances)
-- =====================================================================
-- STEP 5 of 10: payments + the balance calculation
-- Needs: step 4. Safe to run again.

create table if not exists public.payments (
  id           uuid primary key default gen_random_uuid(),
  lease_id     uuid not null references public.leases(id) on delete restrict,
  charge_id    uuid,
  amount_cents bigint not null check (amount_cents > 0),
  paid_on      date not null,
  method       text not null check (method in ('check', 'cash', 'bank_transfer', 'other')),
  reference    text,   -- check number, transfer confirmation, etc.
  note         text,
  voided_at    timestamptz,
  void_reason  text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (voided_at is null or void_reason is not null),
  -- if a charge is given, it must be on the same lease
  foreign key (charge_id, lease_id) references public.charges (id, lease_id) on delete restrict
);

create index if not exists payments_lease_idx  on public.payments (lease_id, paid_on);
create index if not exists payments_charge_idx on public.payments (charge_id);

drop trigger if exists set_updated_at on public.payments;
create trigger set_updated_at before update on public.payments
  for each row execute function public.set_updated_at();

-- Balance per lease = charges − payments (voided rows ignored). Always calculated, never stored.
create or replace view public.lease_balances as
select
  l.id                                                  as lease_id,
  coalesce(c.total, 0)::bigint                          as charged_cents,
  coalesce(p.total, 0)::bigint                          as paid_cents,
  (coalesce(c.total, 0) - coalesce(p.total, 0))::bigint as balance_cents
from public.leases l
left join (select lease_id, sum(amount_cents) as total
           from public.charges where voided_at is null group by lease_id) c on c.lease_id = l.id
left join (select lease_id, sum(amount_cents) as total
           from public.payments where voided_at is null group by lease_id) p on p.lease_id = l.id;

-- CHECK
select 'payments' as table_name, count(*) as rows from public.payments
union all
select 'lease_balances', count(*) from public.lease_balances;

-- =====================================================================
-- SECTION 06  (06_vendors_and_maintenance)
-- =====================================================================
-- STEP 6 of 10: vendors + maintenance requests
-- Needs: steps 1-2. Safe to run again.

create table if not exists public.vendors (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  trade       text,
  phone       text,
  email       text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  notes       text,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.maintenance_requests (
  id            uuid primary key default gen_random_uuid(),
  property_id   uuid not null references public.properties(id) on delete restrict,
  tenant_id     uuid references public.tenants(id) on delete restrict,
  title         text not null,
  description   text,
  priority      text not null default 'medium'
                  check (priority in ('low', 'medium', 'high', 'emergency')),
  status        text not null default 'open'
                  check (status in ('open', 'in_progress', 'done')),
  vendor_id     uuid references public.vendors(id) on delete restrict,
  cost_cents    bigint check (cost_cents >= 0),
  scheduled_for date,
  completed_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (completed_at is null or status = 'done')
);

create index if not exists maintenance_property_idx on public.maintenance_requests (property_id, status);
create index if not exists maintenance_vendor_idx   on public.maintenance_requests (vendor_id);

drop trigger if exists set_updated_at on public.vendors;
create trigger set_updated_at before update on public.vendors
  for each row execute function public.set_updated_at();
drop trigger if exists set_updated_at on public.maintenance_requests;
create trigger set_updated_at before update on public.maintenance_requests
  for each row execute function public.set_updated_at();

-- CHECK
select 'vendors' as table_name, count(*) as rows from public.vendors
union all
select 'maintenance_requests', count(*) from public.maintenance_requests;

-- =====================================================================
-- SECTION 07  (07_expenses)
-- =====================================================================
-- STEP 7 of 10: expenses
-- Needs: steps 1 and 6. Safe to run again.

create table if not exists public.expenses (
  id           uuid primary key default gen_random_uuid(),
  property_id  uuid not null references public.properties(id) on delete restrict,
  spent_on     date not null,
  category     text not null check (category in
                 ('repairs', 'taxes', 'insurance', 'utilities', 'mortgage', 'management', 'other')),
  amount_cents bigint not null check (amount_cents > 0),
  vendor_id    uuid references public.vendors(id) on delete restrict,
  note         text,
  receipt_file text,   -- path of the uploaded receipt
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists expenses_property_idx on public.expenses (property_id, spent_on);
create index if not exists expenses_vendor_idx   on public.expenses (vendor_id);

drop trigger if exists set_updated_at on public.expenses;
create trigger set_updated_at before update on public.expenses
  for each row execute function public.set_updated_at();

-- CHECK
select 'expenses' as table_name, count(*) as rows from public.expenses;

-- =====================================================================
-- SECTION 08  (08_documents_and_notifications)
-- =====================================================================
-- STEP 8 of 10: documents (uploaded files) + notifications (emails sent)
-- Needs: steps 1, 3, 6. Safe to run again.

create table if not exists public.documents (
  id                     uuid primary key default gen_random_uuid(),
  property_id            uuid references public.properties(id) on delete restrict,
  lease_id               uuid references public.leases(id) on delete restrict,
  maintenance_request_id uuid references public.maintenance_requests(id) on delete restrict,
  type                   text not null check (type in ('lease', 'inspection', 'receipt', 'photo', 'other')),
  file_path              text not null unique,
  file_name              text not null,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  check (num_nonnulls(property_id, lease_id, maintenance_request_id) >= 1)
);

create table if not exists public.notifications (
  id              uuid primary key default gen_random_uuid(),
  recipient_email text not null,
  type            text not null,
  payload         jsonb not null default '{}'::jsonb,
  sent_at         timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists documents_property_idx    on public.documents (property_id);
create index if not exists documents_lease_idx       on public.documents (lease_id);
create index if not exists documents_maintenance_idx on public.documents (maintenance_request_id);

drop trigger if exists set_updated_at on public.documents;
create trigger set_updated_at before update on public.documents
  for each row execute function public.set_updated_at();
drop trigger if exists set_updated_at on public.notifications;
create trigger set_updated_at before update on public.notifications
  for each row execute function public.set_updated_at();

-- CHECK
select 'documents' as table_name, count(*) as rows from public.documents
union all
select 'notifications', count(*) from public.notifications;

-- =====================================================================
-- SECTION 09  (09_audit_and_protection)
-- =====================================================================
-- STEP 9 of 10: audit log + rules that protect money records
-- Needs: steps 1-7. Safe to run again.
--   * every add/change/void of charges, payments, leases, expenses is logged
--   * charges, payments, leases, expenses can never be deleted (void instead)
--   * a voided charge or payment can't be edited or un-voided

create table if not exists public.audit_log (
  id         bigint generated always as identity primary key,
  table_name text not null,
  row_id     uuid not null,
  action     text not null check (action in ('insert', 'update', 'void')),
  old_data   jsonb,
  new_data   jsonb,
  changed_at timestamptz not null default now()
);
create index if not exists audit_log_row_idx on public.audit_log (table_name, row_id);

-- Writes one log row per add/change.
create or replace function public.audit_money_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare act text;
begin
  if tg_op = 'INSERT' then
    act := 'insert';
  elsif (to_jsonb(old) ->> 'voided_at') is null and (to_jsonb(new) ->> 'voided_at') is not null then
    act := 'void';
  else
    act := 'update';
  end if;
  insert into public.audit_log (table_name, row_id, action, old_data, new_data)
  values (tg_table_name, new.id, act,
          case when tg_op = 'UPDATE' then to_jsonb(old) end, to_jsonb(new));
  return new;
end;
$$;
revoke all on function public.audit_money_change() from public;

-- Stops deletes.
create or replace function public.block_delete()
returns trigger language plpgsql as $$
begin
  raise exception '% rows cannot be deleted; void or archive instead', tg_table_name
    using errcode = 'P0001';
end;
$$;

-- Freezes voided rows.
create or replace function public.freeze_voided()
returns trigger language plpgsql as $$
begin
  if old.voided_at is not null then
    raise exception 'voided % rows cannot be changed', tg_table_name using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- Makes the audit log append-only.
create or replace function public.block_audit_update()
returns trigger language plpgsql as $$
begin
  raise exception 'audit_log is append-only' using errcode = 'P0001';
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['charges', 'payments', 'leases', 'expenses'] loop
    execute format('drop trigger if exists audit_money_change on public.%I', t);
    execute format('create trigger audit_money_change after insert or update on public.%I
                      for each row execute function public.audit_money_change()', t);
  end loop;

  foreach t in array array['charges', 'payments', 'leases', 'expenses', 'audit_log'] loop
    execute format('drop trigger if exists block_delete on public.%I', t);
    execute format('create trigger block_delete before delete on public.%I
                      for each row execute function public.block_delete()', t);
  end loop;

  foreach t in array array['charges', 'payments'] loop
    execute format('drop trigger if exists freeze_voided on public.%I', t);
    execute format('create trigger freeze_voided before update on public.%I
                      for each row execute function public.freeze_voided()', t);
  end loop;
end
$$;

drop trigger if exists block_update on public.audit_log;
create trigger block_update before update on public.audit_log
  for each row execute function public.block_audit_update();

-- CHECK: should list 12 protection triggers
select event_object_table as table_name, trigger_name
from information_schema.triggers
where trigger_name in ('audit_money_change', 'block_delete', 'freeze_voided', 'block_update')
group by 1, 2 order by 1, 2;

-- =====================================================================
-- SECTION 10  (10_app_access)
-- =====================================================================
-- STEP 10 of 10: database login for the app + lock out everyone else
-- Needs: steps 1-9. Safe to run again.
-- Afterwards, give rental_app a password:  pnpm db:role
-- (or in pgAdmin:  alter role rental_app with login password 'your-16+-char-password';)

-- 1. The app's own login (least privilege).
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'rental_app') then
    create role rental_app nologin;
  end if;
end
$$;

-- 2. On Supabase, remove access for its public roles. Skipped on plain Postgres.
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke usage on schema public from %I', r);
      execute format('revoke all on all tables    in schema public from %I', r);
      execute format('revoke all on all sequences in schema public from %I', r);
      execute format('revoke all on all functions in schema public from %I', r);
      execute format('alter default privileges in schema public revoke all on tables    from %I', r);
      execute format('alter default privileges in schema public revoke all on sequences from %I', r);
      execute format('alter default privileges in schema public revoke all on functions from %I', r);
    end if;
  end loop;
end
$$;

-- 3. Row-level security on every table; only rental_app gets in.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists rental_app_only on public.%I', t);
    execute format('create policy rental_app_only on public.%I for all to rental_app
                      using (true) with check (true)', t);
  end loop;
  if current_setting('server_version_num')::int >= 150000 then
    execute 'alter view public.lease_balances set (security_invoker = true)';
  end if;
end
$$;

-- 4. What rental_app may do.
grant usage on schema public to rental_app;
grant select on all tables in schema public to rental_app;
grant insert, update on
  public.properties, public.tenants, public.vendors, public.leases,
  public.charges, public.payments, public.maintenance_requests,
  public.expenses, public.documents, public.notifications
to rental_app;
grant delete on   -- only tables without money history; FKs still block deleting anything in use
  public.properties, public.tenants, public.vendors,
  public.maintenance_requests, public.documents, public.notifications
to rental_app;

-- 5. Supabase only: private file bucket. Skipped on plain Postgres.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('files', 'files', false, 10485760,
            array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
    on conflict (id) do update set public = false;
  end if;
end
$$;

-- CHECK: every table should show rls_on = true
select tablename, rowsecurity as rls_on
from pg_tables where schemaname = 'public' order by tablename;

-- =====================================================================
-- SECTION 11  app login password
-- =====================================================================
-- Remove the two dashes at the start of the next line, replace the
-- password with your own (16+ characters), then run it. Keep it private:
-- it goes in the app's .env.local file, never in code or in this file.
--
-- alter role rental_app with login password 'replace-with-your-own-long-password';


-- =====================================================================
-- SECTION 12  sample data + checks  (DEVELOPMENT ONLY – run once; never on your real database)
-- =====================================================================
-- Rental Manager – Phase 1 sample data (fake people, development only).
-- Run ONCE, after steps 01–10. Running it twice fails (the sample rows already exist).
-- Usage: psql "$ADMIN_DATABASE_URL" -v ON_ERROR_STOP=1 -f db/phase1_seed.sql

begin;
-- Sample data for local development (SPEC §9). Fake names, emails and addresses only.
-- Dates are relative to today so "lease ending within 60 days" and
-- "rent this month" stay true whenever you reset the database.

-- Properties: 1 in Cumming, 2 in Alpharetta
insert into public.properties
  (id, name, address, city, state, zip, purchase_date, purchase_price_cents,
   market_rent_cents, tax_due_date, insurance_due_date, insurance_policy_no, notes)
values
  ('11111111-0000-4000-8000-000000000001', 'Maple Ridge House', '101 Example Maple Ct',
   'Cumming', 'GA', '30040', '2019-06-14', 31500000, 215000,
   (date_trunc('year', current_date) + interval '11 months 14 days')::date,
   (current_date + 40), 'TEST-POL-1001', 'Fenced yard; HOA dues paid annually'),
  ('11111111-0000-4000-8000-000000000002', 'Windward Cottage', '202 Sample Birch Ln',
   'Alpharetta', 'GA', '30005', '2021-03-02', 42000000, 250000,
   (date_trunc('year', current_date) + interval '11 months 14 days')::date,
   (current_date + 120), 'TEST-POL-1002', null),
  ('11111111-0000-4000-8000-000000000003', 'Haynes Bridge Ranch', '303 Demo Oak Dr',
   'Alpharetta', 'GA', '30009', '2016-09-20', 27500000, 200000,
   (date_trunc('year', current_date) + interval '11 months 14 days')::date,
   (current_date + 200), 'TEST-POL-1003', 'Septic pumped 2024');

-- Tenants
insert into public.tenants (id, full_name, phone, email, emergency_contact) values
  ('22222222-0000-4000-8000-000000000001', 'Jordan Avery',  '555-0101', 'jordan.avery@example.com',  'Sam Avery 555-0191'),
  ('22222222-0000-4000-8000-000000000002', 'Riley Chen',    '555-0102', 'riley.chen@example.com',    'Pat Chen 555-0192'),
  ('22222222-0000-4000-8000-000000000003', 'Morgan Patel',  '555-0103', 'morgan.patel@example.com',  'Dev Patel 555-0193');

-- Vendors
insert into public.vendors (id, name, trade, phone, email) values
  ('33333333-0000-4000-8000-000000000001', 'Example Plumbing Co',  'plumbing', '555-0201', 'office@plumbing.example.com'),
  ('33333333-0000-4000-8000-000000000002', 'Sample HVAC Services', 'hvac',     '555-0202', 'service@hvac.example.com');

-- Leases (all active)
--   Lease 1 ends in 45 days (the "ending within 60 days" case)
--   Lease 3 has no late fee
insert into public.leases
  (id, property_id, tenant_id, start_date, end_date, monthly_rent_cents,
   rent_due_day, grace_days, late_fee_cents, security_deposit_cents, status)
values
  ('44444444-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000001',
   '22222222-0000-4000-8000-000000000001', current_date - 320, current_date + 45,
   210000, 1, 5, 7500, 210000, 'active'),
  ('44444444-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000002',
   '22222222-0000-4000-8000-000000000002',
   (date_trunc('month', current_date) - interval '4 months')::date,
   (date_trunc('month', current_date) + interval '8 months' - interval '1 day')::date,
   245000, 1, 5, 10000, 245000, 'active'),
  ('44444444-0000-4000-8000-000000000003', '11111111-0000-4000-8000-000000000003',
   '22222222-0000-4000-8000-000000000003',
   (date_trunc('month', current_date) - interval '2 months')::date,
   (date_trunc('month', current_date) + interval '10 months' - interval '1 day')::date,
   195000, 1, 3, null, 195000, 'active');

-- This month's rent charges
insert into public.charges (id, lease_id, type, amount_cents, due_date, period, description)
select
  c.id, c.lease_id, 'rent', l.monthly_rent_cents,
  (date_trunc('month', current_date) + (l.rent_due_day - 1) * interval '1 day')::date,
  to_char(current_date, 'YYYY-MM'),
  'Rent ' || to_char(current_date, 'FMMonth YYYY')
from (values
  ('55555555-0000-4000-8000-000000000001'::uuid, '44444444-0000-4000-8000-000000000001'::uuid),
  ('55555555-0000-4000-8000-000000000002'::uuid, '44444444-0000-4000-8000-000000000002'::uuid),
  ('55555555-0000-4000-8000-000000000003'::uuid, '44444444-0000-4000-8000-000000000003'::uuid)
) as c(id, lease_id)
join public.leases l on l.id = c.lease_id;

-- Payments: lease 1 paid in full, lease 2 partial, lease 3 nothing yet
insert into public.payments
  (id, lease_id, charge_id, amount_cents, paid_on, method, reference)
values
  ('66666666-0000-4000-8000-000000000001', '44444444-0000-4000-8000-000000000001',
   '55555555-0000-4000-8000-000000000001', 210000,
   date_trunc('month', current_date)::date, 'check', 'Check #1042'),
  ('66666666-0000-4000-8000-000000000002', '44444444-0000-4000-8000-000000000002',
   '55555555-0000-4000-8000-000000000002', 100000,
   date_trunc('month', current_date)::date, 'bank_transfer', 'Zelle conf TEST123');

-- One open high-priority maintenance request
insert into public.maintenance_requests
  (id, property_id, tenant_id, title, description, priority, status, vendor_id, scheduled_for)
values
  ('77777777-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000003',
   '22222222-0000-4000-8000-000000000003', 'AC not cooling',
   'Upstairs unit blowing warm air; thermostat set to 70.', 'high', 'open',
   '33333333-0000-4000-8000-000000000002', current_date + 2);

-- A few expenses this year
insert into public.expenses (property_id, spent_on, category, amount_cents, vendor_id, note) values
  ('11111111-0000-4000-8000-000000000001', date_trunc('year', current_date)::date + 40,
   'repairs', 32500, '33333333-0000-4000-8000-000000000001', 'Kitchen sink leak'),
  ('11111111-0000-4000-8000-000000000002', date_trunc('year', current_date)::date + 75,
   'insurance', 168000, null, 'Annual landlord policy'),
  ('11111111-0000-4000-8000-000000000003', date_trunc('year', current_date)::date + 120,
   'utilities', 8400, null, 'Water bill during vacancy'),
  ('11111111-0000-4000-8000-000000000001', date_trunc('year', current_date)::date + 150,
   'management', 15000, null, 'Lease renewal paperwork');

-- Expected balances after seeding (handy for Phase 2 dashboard checks):
--   Lease 1: 2,100.00 − 2,100.00 = 0.00
--   Lease 2: 2,450.00 − 1,000.00 = 1,450.00
--   Lease 3: 1,950.00 − 0.00     = 1,950.00
--   Rent expected this month 6,500.00 · collected 3,100.00 · outstanding 3,400.00
--   YTD expenses 2,239.00

commit;

-- CHECK 1: balance per lease. Expected:
--   Jordan Avery  | Maple Ridge House   | 2100.00 | 2100.00 |    0.00
--   Riley Chen    | Windward Cottage    | 2450.00 | 1000.00 | 1450.00
--   Morgan Patel  | Haynes Bridge Ranch | 1950.00 |    0.00 | 1950.00
select t.full_name as tenant, p.name as property,
       b.charged_cents / 100.0 as charged,
       b.paid_cents    / 100.0 as paid,
       b.balance_cents / 100.0 as balance
from public.lease_balances b
join public.leases l     on l.id = b.lease_id
join public.tenants t    on t.id = l.tenant_id
join public.properties p on p.id = l.property_id
order by t.full_name;

-- CHECK 2: this month's totals. Expected: 6500.00 | 3100.00 | 3400.00
select
  (select sum(amount_cents) from public.charges
    where type = 'rent' and period = to_char(current_date, 'YYYY-MM') and voided_at is null) / 100.0 as rent_expected,
  (select sum(amount_cents) from public.payments
    where voided_at is null and date_trunc('month', paid_on) = date_trunc('month', current_date)) / 100.0 as collected,
  (select sum(balance_cents) from public.lease_balances) / 100.0 as outstanding;
