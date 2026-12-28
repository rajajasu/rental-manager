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
