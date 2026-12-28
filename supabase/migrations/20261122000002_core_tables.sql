-- 0002: core tables (SPEC rev 2, section 5)
-- Money is stored as whole cents in bigint columns ending in _cents.

create table public.properties (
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
  archived_at          timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create table public.tenants (
  id                uuid primary key default gen_random_uuid(),
  full_name         text not null,
  phone             text,
  email             text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  emergency_contact text,
  archived_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table public.vendors (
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

create table public.leases (
  id                     uuid primary key default gen_random_uuid(),
  property_id            uuid not null references public.properties(id) on delete restrict,
  tenant_id              uuid not null references public.tenants(id) on delete restrict,
  start_date             date not null,
  end_date               date not null,
  monthly_rent_cents     bigint not null check (monthly_rent_cents > 0),
  rent_due_day           smallint not null default 1 check (rent_due_day between 1 and 28),
  grace_days             smallint not null default 0 check (grace_days between 0 and 31),
  late_fee_cents         bigint check (late_fee_cents > 0),  -- null = no late fee
  security_deposit_cents bigint not null default 0 check (security_deposit_cents >= 0),
  status                 text not null default 'pending'
                           check (status in ('pending', 'active', 'ended')),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  check (end_date > start_date)
);
-- A property can have only one active lease at a time.
create unique index leases_one_active_per_property
  on public.leases (property_id) where status = 'active';

create table public.charges (
  id           uuid primary key default gen_random_uuid(),
  lease_id     uuid not null references public.leases(id) on delete restrict,
  type         text not null check (type in ('rent', 'late_fee', 'deposit', 'other')),
  amount_cents bigint not null check (amount_cents > 0),
  due_date     date not null,
  period       text check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),  -- YYYY-MM
  description  text,
  voided_at    timestamptz,
  void_reason  text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (type not in ('rent', 'late_fee') or period is not null),
  check (voided_at is null or void_reason is not null),
  unique (id, lease_id)  -- lets payments prove their charge is on the same lease
);
-- Never two live rent (or late-fee) charges for the same lease and month.
create unique index charges_one_per_period
  on public.charges (lease_id, type, period)
  where type in ('rent', 'late_fee') and voided_at is null;

create table public.payments (
  id           uuid primary key default gen_random_uuid(),
  lease_id     uuid not null references public.leases(id) on delete restrict,
  charge_id    uuid,
  amount_cents bigint not null check (amount_cents > 0),
  paid_on      date not null,
  method       text not null check (method in ('check', 'cash', 'bank_transfer', 'other')),
  reference    text,  -- check number, transfer confirmation, etc.
  note         text,
  voided_at    timestamptz,
  void_reason  text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (voided_at is null or void_reason is not null),
  foreign key (charge_id, lease_id) references public.charges (id, lease_id) on delete restrict
);

create table public.maintenance_requests (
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

create table public.expenses (
  id           uuid primary key default gen_random_uuid(),
  property_id  uuid not null references public.properties(id) on delete restrict,
  spent_on     date not null,
  category     text not null check (category in
                 ('repairs', 'taxes', 'insurance', 'utilities', 'mortgage', 'management', 'other')),
  amount_cents bigint not null check (amount_cents > 0),
  vendor_id    uuid references public.vendors(id) on delete restrict,
  note         text,
  receipt_file text,  -- storage path in the private "files" bucket
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.documents (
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

create table public.notifications (
  id              uuid primary key default gen_random_uuid(),
  recipient_email text not null,
  type            text not null,
  payload         jsonb not null default '{}'::jsonb,
  sent_at         timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table public.audit_log (
  id         bigint generated always as identity primary key,
  table_name text not null,
  row_id     uuid not null,
  action     text not null check (action in ('insert', 'update', 'void')),
  old_data   jsonb,
  new_data   jsonb,
  changed_at timestamptz not null default now()
);

-- Indexes on foreign keys and common filters
create index on public.leases (tenant_id);
create index on public.charges (lease_id, due_date);
create index on public.payments (lease_id, paid_on);
create index on public.payments (charge_id);
create index on public.maintenance_requests (property_id, status);
create index on public.maintenance_requests (vendor_id);
create index on public.expenses (property_id, spent_on);
create index on public.expenses (vendor_id);
create index on public.documents (property_id);
create index on public.documents (lease_id);
create index on public.documents (maintenance_request_id);
create index on public.audit_log (table_name, row_id);

-- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array[
    'properties', 'tenants', 'vendors', 'leases', 'charges', 'payments',
    'maintenance_requests', 'expenses', 'documents', 'notifications'
  ] loop
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t);
  end loop;
end
$$;

-- Balance per lease = live charges − live payments. Calculated, never stored.
create view public.lease_balances
with (security_invoker = true) as
select
  l.id                                                  as lease_id,
  coalesce(c.total, 0)::bigint                          as charged_cents,
  coalesce(p.total, 0)::bigint                          as paid_cents,
  (coalesce(c.total, 0) - coalesce(p.total, 0))::bigint as balance_cents
from public.leases l
left join (
  select lease_id, sum(amount_cents) as total
  from public.charges where voided_at is null group by lease_id
) c on c.lease_id = l.id
left join (
  select lease_id, sum(amount_cents) as total
  from public.payments where voided_at is null group by lease_id
) p on p.lease_id = l.id;
