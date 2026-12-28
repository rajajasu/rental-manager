-- 0009: more than one tenant on a lease.
-- leases.tenant_id stays the PRIMARY tenant (the one billed and shown first).
-- lease_tenants lists the additional tenants (co-tenants) on the same lease.
-- Safe to run again.

create table if not exists public.lease_tenants (
  id         uuid primary key default gen_random_uuid(),
  lease_id   uuid not null references public.leases(id)  on delete restrict,
  tenant_id  uuid not null references public.tenants(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (lease_id, tenant_id)
);
create index if not exists lease_tenants_tenant_idx on public.lease_tenants (tenant_id);

-- The primary tenant can't also be listed as a co-tenant on the same lease.
create or replace function public.guard_co_tenant()
returns trigger
language plpgsql
as $$
begin
  if exists (select 1 from public.leases l where l.id = new.lease_id and l.tenant_id = new.tenant_id) then
    raise exception 'the primary tenant is already on this lease' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- And a co-tenant can't be made the primary tenant of the same lease.
create or replace function public.guard_primary_tenant()
returns trigger
language plpgsql
as $$
begin
  if new.tenant_id is distinct from old.tenant_id
     and exists (select 1 from public.lease_tenants lt where lt.lease_id = new.id and lt.tenant_id = new.tenant_id) then
    raise exception 'that tenant is already a co-tenant on this lease' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_co_tenant on public.lease_tenants;
create trigger guard_co_tenant before insert or update on public.lease_tenants
  for each row execute function public.guard_co_tenant();
drop trigger if exists guard_primary_tenant on public.leases;
create trigger guard_primary_tenant before update on public.leases
  for each row execute function public.guard_primary_tenant();

drop trigger if exists set_updated_at on public.lease_tenants;
create trigger set_updated_at before update on public.lease_tenants
  for each row execute function public.set_updated_at();

alter table public.lease_tenants enable row level security;
drop policy if exists rental_app_only on public.lease_tenants;
create policy rental_app_only on public.lease_tenants for all to rental_app
  using (true) with check (true);
revoke all on public.lease_tenants from anon, authenticated;
-- Removing a co-tenant by mistake is harmless (no money is tied to it), so DELETE is allowed.
grant select, insert, update, delete on public.lease_tenants to rental_app;
revoke all on function public.guard_co_tenant() from public, anon, authenticated;
revoke all on function public.guard_primary_tenant() from public, anon, authenticated;

-- Check: select count(*) from public.lease_tenants;  -- 0 right after the migration
