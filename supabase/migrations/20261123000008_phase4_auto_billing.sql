-- 0008 (Phase 4 Part A, SPEC section 15): automatic monthly rent and late fees.
-- Safe to run again. Needs migration 0007 for `settings`; creates it here if it is missing.
-- Only run_billing() creates automatic charges; the schedule, the Run now button and
-- pgAdmin all call that one function.

-- ---------------------------------------------------------------------------
-- Settings (billing switches live next to the receipt details)
-- ---------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.settings') is null then
    create table public.settings (
      id              boolean primary key default true check (id),
      business_name   text,
      phone           text,
      mailing_address text,
      created_at      timestamptz not null default now(),
      updated_at      timestamptz not null default now()
    );
    create trigger set_updated_at before update on public.settings
      for each row execute function public.set_updated_at();
    create trigger block_delete before delete on public.settings
      for each row execute function public.block_delete();
    alter table public.settings enable row level security;
    create policy rental_app_only on public.settings for all to rental_app
      using (true) with check (true);
    revoke all on public.settings from anon, authenticated;
    grant select, insert, update on public.settings to rental_app;
  end if;
end
$$;
insert into public.settings (id) values (true) on conflict (id) do nothing;

alter table public.settings
  add column if not exists auto_rent_enabled         boolean not null default true,
  add column if not exists auto_late_fees_enabled    boolean not null default false,
  add column if not exists prorate_partial_months    boolean not null default true,
  add column if not exists late_fee_min_unpaid_cents bigint  not null default 0
    check (late_fee_min_unpaid_cents >= 0);

-- ---------------------------------------------------------------------------
-- Leases: per-lease billing switches
-- ---------------------------------------------------------------------------
alter table public.leases
  add column if not exists auto_billing boolean not null default true;

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'leases' and column_name = 'bill_from_month'
  ) then
    -- Always the 1st of a month. Blank means the lease's start month.
    alter table public.leases
      add column bill_from_month date
        check (bill_from_month is null or extract(day from bill_from_month) = 1);
    -- Leases that already exist: bill from the current month so nothing is back-billed.
    update public.leases
      set bill_from_month = (now() at time zone 'America/New_York')::date
                            - (extract(day from (now() at time zone 'America/New_York')::date)::int - 1);
  end if;
end
$$;

-- First day of the month containing a date (plain date arithmetic, no time zones).
create or replace function public.month_start(d date)
returns date
language sql
immutable
as $$ select d - (extract(day from d)::int - 1) $$;

-- ---------------------------------------------------------------------------
-- Billing runs and late-fee reviews
-- ---------------------------------------------------------------------------
create table if not exists public.billing_runs (
  id             uuid primary key default gen_random_uuid(),
  run_date       date not null,
  trigger        text not null check (trigger in ('schedule', 'manual')),
  status         text not null default 'running' check (status in ('running', 'success', 'failed')),
  started_at     timestamptz not null default now(),
  finished_at    timestamptz,
  rent_count     integer not null default 0,
  late_fee_count integer not null default 0,
  total_cents    bigint  not null default 0,
  error          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists billing_runs_started_idx on public.billing_runs (started_at desc);

alter table public.charges
  add column if not exists source text not null default 'manual'
    check (source in ('manual', 'auto')),
  add column if not exists billing_run_id uuid
    references public.billing_runs(id) on delete restrict
    check (source = 'manual' or billing_run_id is not null);
create index if not exists charges_billing_run_idx on public.charges (billing_run_id);

-- A lease gets at most one automatic rent and one automatic late fee per month,
-- even if the first one was voided.
create unique index if not exists charges_one_auto_per_period
  on public.charges (lease_id, type, period)
  where source = 'auto' and type in ('rent', 'late_fee');

create table if not exists public.late_fee_reviews (
  id          uuid primary key default gen_random_uuid(),
  charge_id   uuid not null unique references public.charges(id) on delete restrict,
  payment_id  uuid not null references public.payments(id) on delete restrict,
  resolved_at timestamptz,
  resolution  text check (resolution in ('voided', 'dismissed')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check ((resolved_at is null) = (resolution is null))
);

do $$
declare t text;
begin
  foreach t in array array['billing_runs', 'late_fee_reviews'] loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t);
    execute format('drop trigger if exists block_delete on public.%I', t);
    execute format(
      'create trigger block_delete before delete on public.%I
         for each row execute function public.block_delete()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists rental_app_only on public.%I', t);
    execute format(
      'create policy rental_app_only on public.%I for all to rental_app
         using (true) with check (true)', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end
$$;
-- The app can read runs but only run_billing() writes them.
grant select on public.billing_runs to rental_app;
grant select, insert, update on public.late_fee_reviews to rental_app;

-- Automatic charges can only be inserted while a billing run is open.
create or replace function public.guard_auto_charges()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.source = 'auto' and not exists (
    select 1 from public.billing_runs r where r.id = new.billing_run_id and r.status = 'running'
  ) then
    raise exception 'automatic charges can only be created by run_billing'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists guard_auto_charges on public.charges;
create trigger guard_auto_charges before insert on public.charges
  for each row execute function public.guard_auto_charges();

-- The money fields on a charge now include where it came from.
create or replace function public.freeze_money_fields()
returns trigger
language plpgsql
as $$
begin
  if tg_table_name = 'charges' then
    if (new.lease_id, new.type, new.amount_cents, new.due_date, new.period, new.source, new.billing_run_id)
       is distinct from
       (old.lease_id, old.type, old.amount_cents, old.due_date, old.period, old.source, old.billing_run_id) then
      raise exception 'money fields on charges cannot be changed; void the entry and enter it again'
        using errcode = 'P0001';
    end if;
  else
    if (new.lease_id, new.charge_id, new.amount_cents, new.paid_on, new.method)
       is distinct from
       (old.lease_id, old.charge_id, old.amount_cents, old.paid_on, old.method) then
      raise exception 'money fields on payments cannot be changed; void the entry and enter it again'
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

-- Voiding a late fee closes its review.
create or replace function public.resolve_late_fee_review()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.late_fee_reviews
    set resolved_at = now(), resolution = 'voided'
    where charge_id = new.id and resolved_at is null;
  return new;
end;
$$;
drop trigger if exists resolve_late_fee_review on public.charges;
create trigger resolve_late_fee_review after update on public.charges
  for each row when (old.voided_at is null and new.voided_at is not null)
  execute function public.resolve_late_fee_review();

-- ---------------------------------------------------------------------------
-- The billing rules
-- ---------------------------------------------------------------------------
-- billing_apply creates the charges for one run date and returns what it created.
-- run_billing calls it for real; preview_billing calls it and rolls everything back,
-- so the preview can never disagree with a real run.
create or replace function public.billing_apply(p_run_id uuid, p_run_date date)
returns table (
  charge_id    uuid,
  lease_id     uuid,
  type         text,
  period       text,
  due_date     date,
  amount_cents bigint,
  description  text,
  reason       text
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  s           public.settings%rowtype;
  r           record;
  v_names     text[] := array['January', 'February', 'March', 'April', 'May', 'June', 'July',
                              'August', 'September', 'October', 'November', 'December'];
  v_dash      text := ' ' || chr(8211) || ' ';
  v_run_month date := public.month_start(p_run_date);
  v_days      integer;
  v_dim       integer;
  v_prorated  boolean;
  v_reasons   text[];
begin
  select * into s from public.settings limit 1;

  -- 1. Rent: every missing month from "bill from" up to the run month.
  if s.auto_rent_enabled then
    for r in
      select l.id as lid, l.monthly_rent_cents as rent, l.rent_due_day as due_day,
             l.start_date, l.end_date,
             g.m::date as month_start, (g.m + interval '1 month')::date as next_start
      from public.leases l
      cross join lateral generate_series(
        greatest(coalesce(l.bill_from_month, public.month_start(l.start_date)),
                 public.month_start(l.start_date))::timestamp,
        v_run_month::timestamp,
        interval '1 month') as g(m)
      where l.status = 'active'
        and l.auto_billing
        and l.start_date < (g.m + interval '1 month')::date
        and l.end_date >= g.m::date
        and not exists (
          select 1 from public.charges c
          where c.lease_id = l.id and c.type = 'rent' and c.period = to_char(g.m, 'YYYY-MM')
        )
      order by l.id, g.m
    loop
      v_days := least(r.end_date, r.next_start - 1) - greatest(r.start_date, r.month_start) + 1;
      v_dim := r.next_start - r.month_start;
      v_prorated := s.prorate_partial_months and v_days < v_dim;

      lease_id := r.lid;
      type := 'rent';
      period := to_char(r.month_start, 'YYYY-MM');
      due_date := greatest(r.month_start + (r.due_day - 1), r.start_date);
      amount_cents := case
        when v_prorated then greatest((2 * r.rent * v_days + v_dim) / (2 * v_dim), 1)
        else r.rent end;
      description := 'Rent' || v_dash || v_names[extract(month from r.month_start)::int]
                     || ' ' || extract(year from r.month_start)::int
                     || case when v_prorated then format(' (prorated %s/%s days)', v_days, v_dim) else '' end;
      v_reasons := array[]::text[];
      if v_prorated then v_reasons := v_reasons || format('Prorated %s/%s days', v_days, v_dim); end if;
      if r.month_start < v_run_month then v_reasons := v_reasons || 'Catch-up month'::text; end if;
      reason := coalesce(nullif(array_to_string(v_reasons, ', '), ''), 'Monthly rent');

      insert into public.charges (lease_id, type, amount_cents, due_date, period, description,
                                  source, billing_run_id)
      values (lease_id, type, amount_cents, due_date, period, description, 'auto', p_run_id)
      returning id into charge_id;
      return next;
    end loop;
  end if;

  -- 2. Late fees: rent still unpaid at the end of the grace period.
  -- Runs after the rent above, so a rent created in this run can be late in the same run.
  if s.auto_late_fees_enabled then
    for r in
      select c.lease_id as lid, c.period as per, c.due_date + l.grace_days + 1 as late_date,
             l.late_fee_cents as fee, o.owed
      from public.charges c
      join public.leases l on l.id = c.lease_id
      cross join lateral (
        select coalesce((select sum(x.amount_cents) from public.charges x
                         where x.lease_id = c.lease_id and x.voided_at is null
                           and x.due_date <= c.due_date), 0)
             - coalesce((select sum(p.amount_cents) from public.payments p
                         where p.lease_id = c.lease_id and p.voided_at is null
                           and p.paid_on <= c.due_date + l.grace_days), 0) as owed
      ) o
      where c.type = 'rent' and c.voided_at is null
        and l.status = 'active' and l.auto_billing and l.late_fee_cents is not null
        and to_date(c.period || '-01', 'YYYY-MM-DD')
              >= coalesce(l.bill_from_month, public.month_start(l.start_date))
        and p_run_date >= c.due_date + l.grace_days + 1
        and o.owed > greatest(s.late_fee_min_unpaid_cents, 0)
        and not exists (
          select 1 from public.charges f
          where f.lease_id = c.lease_id and f.type = 'late_fee' and f.period = c.period
        )
      order by c.lease_id, c.period
    loop
      lease_id := r.lid;
      type := 'late_fee';
      period := r.per;
      due_date := r.late_date;
      amount_cents := r.fee;
      description := 'Late fee' || v_dash || v_names[substr(r.per, 6, 2)::int] || ' ' || substr(r.per, 1, 4);
      reason := 'Unpaid $' || to_char(r.owed / 100.0, 'FM999,999,990.00') || ' at end of grace';

      insert into public.charges (lease_id, type, amount_cents, due_date, period, description,
                                  source, billing_run_id)
      values (lease_id, type, amount_cents, due_date, period, description, 'auto', p_run_id)
      returning id into charge_id;
      return next;
    end loop;
  end if;
end;
$$;

-- Creates the charges for a run date, in one transaction, one run at a time.
-- Returns the billing_runs row. A failure undoes the run's charges and is logged as 'failed'.
create or replace function public.run_billing(p_run_date date default null, p_trigger text default 'manual')
returns public.billing_runs
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'America/New_York')::date;
  v_id    uuid;
  v_rent  integer;
  v_late  integer;
  v_total bigint;
  v_err   text;
  v_run   public.billing_runs;
begin
  if p_trigger not in ('schedule', 'manual') then
    raise exception 'trigger must be schedule or manual' using errcode = 'P0001';
  end if;
  p_run_date := coalesce(p_run_date, v_today);
  if p_run_date > v_today then
    raise exception 'Billing can''t be run for a future date (%).', p_run_date using errcode = 'P0001';
  end if;

  -- A second run waits here, then finds nothing left to do.
  perform pg_advisory_xact_lock(hashtext('rental_manager.run_billing'));

  insert into public.billing_runs (run_date, trigger) values (p_run_date, p_trigger)
    returning id into v_id;

  begin
    select count(*) filter (where b.type = 'rent'),
           count(*) filter (where b.type = 'late_fee'),
           coalesce(sum(b.amount_cents), 0)
      into v_rent, v_late, v_total
      from public.billing_apply(v_id, p_run_date) b;
    update public.billing_runs
      set status = 'success', finished_at = now(),
          rent_count = v_rent, late_fee_count = v_late, total_cents = v_total
      where id = v_id;
  exception when others then
    get stacked diagnostics v_err = message_text;
    update public.billing_runs
      set status = 'failed', finished_at = now(), error = v_err
      where id = v_id;
  end;

  select * into v_run from public.billing_runs where id = v_id;
  return v_run;
end;
$$;

-- What a run for this date would create. Changes nothing (the work is rolled back).
create or replace function public.preview_billing(p_run_date date default null)
returns table (
  charge_id    uuid,
  lease_id     uuid,
  type         text,
  period       text,
  due_date     date,
  amount_cents bigint,
  description  text,
  reason       text
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_date date := coalesce(p_run_date, (now() at time zone 'America/New_York')::date);
  v_id   uuid;
  v_rows jsonb;
begin
  begin
    insert into public.billing_runs (run_date, trigger) values (v_date, 'manual')
      returning id into v_id;
    select coalesce(jsonb_agg(to_jsonb(b)), '[]'::jsonb) into v_rows
      from public.billing_apply(v_id, v_date) b;
    raise exception 'preview only' using errcode = 'BP001';
  exception when sqlstate 'BP001' then
    null;  -- everything done in the block above is undone; v_rows is kept
  end;
  return query
    select x.charge_id, x.lease_id, x.type, x.period, x.due_date, x.amount_cents,
           x.description, x.reason
    from jsonb_to_recordset(v_rows) as x(
      charge_id uuid, lease_id uuid, type text, period text, due_date date,
      amount_cents bigint, description text, reason text)
    order by x.lease_id, x.period, x.type;
end;
$$;

revoke all on function public.billing_apply(uuid, date) from public, anon, authenticated, rental_app;
revoke all on function public.run_billing(date, text) from public, anon, authenticated;
revoke all on function public.preview_billing(date) from public, anon, authenticated;
revoke all on function public.guard_auto_charges() from public, anon, authenticated;
revoke all on function public.resolve_late_fee_review() from public, anon, authenticated;
grant execute on function public.run_billing(date, text) to rental_app;
grant execute on function public.preview_billing(date) to rental_app;

-- ---------------------------------------------------------------------------
-- Checks (run these after the migration; expected results in comments)
-- ---------------------------------------------------------------------------
-- select count(*) from public.leases where bill_from_month is null;       -- 0 on a fresh run
-- select bool_and(source = 'manual') from public.charges;                  -- true before any run
-- select auto_rent_enabled, auto_late_fees_enabled from public.settings;   -- true, false
-- select * from public.preview_billing('2026-11-23');                      -- empty (late fees are off)
