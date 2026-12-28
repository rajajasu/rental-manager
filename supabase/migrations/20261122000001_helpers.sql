-- 0001: shared helpers

-- Keeps updated_at current on every UPDATE.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Blocks DELETE on tables that hold financial history.
create or replace function public.block_delete()
returns trigger
language plpgsql
as $$
begin
  raise exception '% rows cannot be deleted; void or archive instead', tg_table_name
    using errcode = 'P0001';
end;
$$;

-- The role the Next.js server connects as. Created without a password here;
-- the password is set outside of migrations (scripts/set-app-role-password.mjs)
-- so no secret is ever committed.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'rental_app') then
    create role rental_app nologin;
  end if;
end
$$;
