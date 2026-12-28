-- 0010: a tenant can be on only one ACTIVE lease at a time (as primary tenant or co-tenant).
-- Checked when a lease becomes active, when an active lease's primary tenant changes, and when
-- a co-tenant is added to an active lease. Existing rows are not touched. Safe to run again.

-- Name of the property where the tenant is on another active lease, or null.
-- Leases at archived properties don't count (an archived property is out of use).
create or replace function public.tenant_other_active_property(p_tenant uuid, p_lease uuid)
returns text
language sql
stable
as $$
  select p.name
  from public.leases l
  join public.properties p on p.id = l.property_id
  where l.status = 'active'
    and p.archived_at is null
    and l.id is distinct from p_lease
    and (l.tenant_id = p_tenant
         or exists (select 1 from public.lease_tenants lt where lt.lease_id = l.id and lt.tenant_id = p_tenant))
  limit 1
$$;

create or replace function public.guard_one_active_lease_per_tenant()
returns trigger
language plpgsql
as $$
declare
  v_property text;
  v_name     text;
  v_tenant   uuid;
begin
  if tg_table_name = 'leases' then
    if new.status <> 'active' then return new; end if;
    -- Nothing relevant changed on an already-active lease.
    if tg_op = 'UPDATE' and old.status = 'active' and old.tenant_id = new.tenant_id then
      return new;
    end if;
    -- The primary tenant, and (when activating) every co-tenant.
    for v_tenant in
      select new.tenant_id
      union
      select lt.tenant_id from public.lease_tenants lt where lt.lease_id = new.id
    loop
      v_property := public.tenant_other_active_property(v_tenant, new.id);
      if v_property is not null then
        select full_name into v_name from public.tenants where id = v_tenant;
        raise exception '% is already on an active lease at %.', v_name, v_property
          using errcode = 'P0001';
      end if;
    end loop;
  else
    -- lease_tenants: only matters when the lease is active.
    if exists (select 1 from public.leases l where l.id = new.lease_id and l.status = 'active') then
      v_property := public.tenant_other_active_property(new.tenant_id, new.lease_id);
      if v_property is not null then
        select full_name into v_name from public.tenants where id = new.tenant_id;
        raise exception '% is already on an active lease at %.', v_name, v_property
          using errcode = 'P0001';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_one_active_lease_per_tenant on public.leases;
create trigger guard_one_active_lease_per_tenant before insert or update of status, tenant_id on public.leases
  for each row execute function public.guard_one_active_lease_per_tenant();

drop trigger if exists guard_one_active_lease_per_tenant on public.lease_tenants;
create trigger guard_one_active_lease_per_tenant before insert on public.lease_tenants
  for each row execute function public.guard_one_active_lease_per_tenant();

revoke all on function public.tenant_other_active_property(uuid, uuid) from public, anon, authenticated;
revoke all on function public.guard_one_active_lease_per_tenant() from public, anon, authenticated;
grant execute on function public.tenant_other_active_property(uuid, uuid) to rental_app;

-- Check (should return no rows once every tenant is on at most one active lease):
-- select t.full_name, count(*) from public.tenants t join public.leases l on l.status = 'active'
--   and (l.tenant_id = t.id or exists (select 1 from public.lease_tenants lt where lt.lease_id = l.id and lt.tenant_id = t.id))
--   group by t.full_name having count(*) > 1;
