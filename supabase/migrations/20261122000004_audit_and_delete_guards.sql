-- 0004: audit log for money records + delete/edit guards

-- Writes one audit_log row per insert/update on money tables.
-- SECURITY DEFINER so it can write audit_log even though rental_app cannot.
create or replace function public.audit_money_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  act text;
begin
  if tg_op = 'INSERT' then
    act := 'insert';
  elsif (to_jsonb(old) ->> 'voided_at') is null
        and (to_jsonb(new) ->> 'voided_at') is not null then
    act := 'void';
  else
    act := 'update';
  end if;

  insert into public.audit_log (table_name, row_id, action, old_data, new_data)
  values (
    tg_table_name,
    new.id,
    act,
    case when tg_op = 'UPDATE' then to_jsonb(old) end,
    to_jsonb(new)
  );
  return new;
end;
$$;

revoke all on function public.audit_money_change() from public, anon, authenticated;

-- Once a charge or payment is voided it is frozen: no edits, no un-voiding.
create or replace function public.freeze_voided()
returns trigger
language plpgsql
as $$
begin
  if old.voided_at is not null then
    raise exception 'voided % rows cannot be changed', tg_table_name
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

do $$
declare t text;
begin
  -- audit trail
  foreach t in array array['charges', 'payments', 'leases', 'expenses'] loop
    execute format(
      'create trigger audit_money_change after insert or update on public.%I
         for each row execute function public.audit_money_change()', t);
  end loop;

  -- hard delete block (applies even to admin/service connections)
  foreach t in array array['charges', 'payments', 'leases', 'expenses', 'audit_log'] loop
    execute format(
      'create trigger block_delete before delete on public.%I
         for each row execute function public.block_delete()', t);
  end loop;

  foreach t in array array['charges', 'payments'] loop
    execute format(
      'create trigger freeze_voided before update on public.%I
         for each row execute function public.freeze_voided()', t);
  end loop;
end
$$;

-- audit_log is append-only.
create or replace function public.block_audit_update()
returns trigger
language plpgsql
as $$
begin
  raise exception 'audit_log is append-only' using errcode = 'P0001';
end;
$$;

create trigger block_update before update on public.audit_log
  for each row execute function public.block_audit_update();
