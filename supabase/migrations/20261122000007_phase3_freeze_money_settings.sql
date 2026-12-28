-- 0007 (Phase 3, SPEC section 14): freeze money fields on charges and payments,
-- and a one-row settings table for the landlord's details on receipts.

-- Amount, date, lease, type and period of a charge (and amount, date, lease, method
-- and charge link of a payment) can't change after saving. Fix a mistake by voiding
-- the entry and entering it again. Reference, note, description and voiding still work.
create or replace function public.freeze_money_fields()
returns trigger
language plpgsql
as $$
begin
  if tg_table_name = 'charges' then
    if (new.lease_id, new.type, new.amount_cents, new.due_date, new.period)
       is distinct from
       (old.lease_id, old.type, old.amount_cents, old.due_date, old.period) then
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

create trigger freeze_money_fields before update on public.charges
  for each row execute function public.freeze_money_fields();
create trigger freeze_money_fields before update on public.payments
  for each row execute function public.freeze_money_fields();

-- One row only: the landlord's name and contact details for receipts.
create table public.settings (
  id              boolean primary key default true check (id),
  business_name   text,
  phone           text,
  mailing_address text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
insert into public.settings (id) values (true);

create trigger set_updated_at before update on public.settings
  for each row execute function public.set_updated_at();
create trigger block_delete before delete on public.settings
  for each row execute function public.block_delete();

-- Same lockout as every other table (see 0003).
alter table public.settings enable row level security;
create policy rental_app_only on public.settings for all to rental_app
  using (true) with check (true);
revoke all on public.settings from anon, authenticated;
grant select, insert, update on public.settings to rental_app;
