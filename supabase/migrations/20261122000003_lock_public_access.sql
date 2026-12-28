-- 0003: lock out the public. Only the server-side role "rental_app" can touch data.
--
-- Supabase exposes tables to browsers through its Data API using the "anon" and
-- "authenticated" roles. We revoke everything from them and turn on RLS with
-- no policies for those roles, so the public key reaches nothing even if a grant
-- is added by mistake later.

revoke usage on schema public from anon, authenticated;
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated;

alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

-- RLS on every table, with one policy that admits only rental_app.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy rental_app_only on public.%I for all to rental_app
         using (true) with check (true)', t);
  end loop;
end
$$;

-- Least-privilege grants for the app role.
grant usage on schema public to rental_app;
grant select on all tables in schema public to rental_app;  -- includes lease_balances view

grant insert, update on
  public.properties, public.tenants, public.vendors, public.leases,
  public.charges, public.payments, public.maintenance_requests,
  public.expenses, public.documents, public.notifications
to rental_app;

-- DELETE only where there is no financial history by design. Properties,
-- tenants and vendors with history are still protected by ON DELETE RESTRICT
-- foreign keys, so the app must archive them instead.
grant delete on
  public.properties, public.tenants, public.vendors,
  public.maintenance_requests, public.documents, public.notifications
to rental_app;

-- No grants on audit_log beyond SELECT: it is written only by triggers.
