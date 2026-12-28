-- 0006 (Phase 2, SPEC section 13): void expenses, "cancelled" lease status

-- Expenses are corrected by voiding with a reason, like charges and payments.
alter table public.expenses
  add column voided_at  timestamptz,
  add column void_reason text,
  add constraint expenses_void_reason_check
    check (voided_at is null or void_reason is not null);

-- A voided expense is frozen: no edits, no un-voiding.
create trigger freeze_voided before update on public.expenses
  for each row execute function public.freeze_voided();

-- Leases entered by mistake can be cancelled instead of ended.
alter table public.leases drop constraint leases_status_check;
alter table public.leases
  add constraint leases_status_check
    check (status in ('pending', 'active', 'ended', 'cancelled'));
