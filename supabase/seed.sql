-- LOCAL DEVELOPMENT ONLY. Loaded by `supabase db reset`; never pushed to a
-- hosted project. Creates two clearly labelled demo churches so the dashboard
-- and tenant isolation can be exercised. Dates are relative to today.
--
--   admin@demo.church-events.local    / DemoPass123!  Church Admin, "Demo – Grace Community Church"
--   finance@demo.church-events.local  / DemoPass123!  Finance Officer, same church
--   hope@demo.church-events.local     / DemoPass123!  Church Admin, "Demo – Hope Chapel"

create or replace function pg_temp.seed_user(p_email text, p_name text)
returns uuid
language plpgsql
as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', p_email,
    extensions.crypt('DemoPass123!', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', p_name), now(), now(),
    '', '', '', ''
  );
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text,
          jsonb_build_object('sub', v_id::text, 'email', p_email, 'email_verified', true),
          'email', now(), now(), now());
  return v_id;
end;
$$;

create or replace function pg_temp.act_as(p_user uuid)
returns void
language sql
as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

do $$
declare
  v_admin uuid := pg_temp.seed_user('admin@demo.church-events.local', 'Grace Mwakyusa');
  v_finance uuid := pg_temp.seed_user('finance@demo.church-events.local', 'Joseph Kimaro');
  v_hope uuid := pg_temp.seed_user('hope@demo.church-events.local', 'Neema Hassan');
  v_church uuid;
  v_hope_church uuid;
  v_youth uuid; v_prayer uuid; v_retreat uuid; v_thanks uuid; v_outreach uuid; v_baptism uuid;
  v_approval uuid;
  d date := current_date;
begin
  perform pg_temp.act_as(v_admin);
  v_church := public.create_church('Demo – Grace Community Church', 'Dar es Salaam (sample data)', 'TZS',
                                   'office@demo.church-events.local', '+255 700 000 000');

  insert into public.church_members (church_id, user_id, role_id, status, invited_by, joined_at)
  select v_church, v_finance, r.id, 'active', v_admin, now()
  from public.roles r where r.church_id = v_church and r.key = 'finance_officer';
  update public.profiles set active_church_id = v_church where id = v_finance;

  insert into public.events (church_id, name, event_type, description, theme, location, start_date, end_date,
                             start_time, end_time, expected_attendees, invited_guests, children_count, vip_count,
                             speakers_count, priority, status, organizer_id, department_id, created_by)
  values
    (v_church, 'Youth Conference', 'youth_event', 'Three-day regional youth conference.', 'Rooted & Rising',
     'Main Sanctuary', d + 18, d + 20, '09:00', '17:00', 350, 40, 20, 8, 4, 'high', 'planning', v_admin,
     (select id from public.departments where church_id = v_church and name = 'Hospitality'), v_admin)
    returning id into v_youth;

  insert into public.events (church_id, name, event_type, location, start_date, end_date, start_time, end_time,
                             expected_attendees, priority, status, organizer_id, created_by)
  values (v_church, 'Overnight Prayer', 'overnight_prayer', 'Main Sanctuary', d + 6, d + 7, '21:00', '05:00',
          150, 'medium', 'approved', v_admin, v_admin)
  returning id into v_prayer;

  insert into public.events (church_id, name, event_type, location, start_date, end_date, expected_attendees,
                             priority, status, organizer_id, created_by)
  values (v_church, 'Choir Retreat', 'retreat', 'Bagamoyo Retreat Centre', d - 12, d - 10, 45, 'medium',
          'in_progress', v_admin, v_admin)
  returning id into v_retreat;

  insert into public.events (church_id, name, event_type, location, start_date, end_date, expected_attendees,
                             invited_guests, priority, status, organizer_id, created_by)
  values (v_church, 'Annual Thanksgiving Service', 'anniversary', 'Main Sanctuary', d + 40, d + 40, 600, 60,
          'high', 'draft', v_admin, v_admin)
  returning id into v_thanks;

  insert into public.events (church_id, name, event_type, location, start_date, end_date, expected_attendees,
                             priority, status, organizer_id, created_by)
  values (v_church, 'Community Outreach – Mwananyamala', 'outreach', 'Mwananyamala Grounds', d + 75, d + 75,
          250, 'medium', 'planning', v_admin, v_admin)
  returning id into v_outreach;

  insert into public.events (church_id, name, event_type, location, start_date, end_date, expected_attendees,
                             priority, status, organizer_id, created_by)
  values (v_church, 'Baptism Sunday', 'baptism', 'Kunduchi Beach', d + 27, d + 27, 120, 'low', 'approved',
          v_admin, v_admin)
  returning id into v_baptism;

  -- Budget items (sample prices, entered by the demo user)
  insert into public.budget_items (church_id, event_id, category_id, name, quantity, unit, unit_price,
                                   price_source, assumption_note, status, created_by)
  select v_church, i.event_id, (select id from public.budget_categories where church_id = v_church and key = i.cat),
         i.name, i.qty, i.unit, i.price, 'user_entered', i.note, 'proposed', v_admin
  from (values
    (v_youth, 'food_catering', 'Lunch', 1050::numeric, 'plates', 6000::numeric, '350 attendees × 1 meal × 3 days'),
    (v_youth, 'water_beverages', 'Drinking water (500 ml)', 2100, 'bottles', 500, '350 attendees × 2 bottles × 3 days'),
    (v_youth, 'equipment_sound', 'Sound system hire', 3, 'days', 400000, 'One full PA rig per day'),
    (v_youth, 'venue', 'Chairs hire', 370, 'chairs', 1500, '350 attendees + 20 reserve'),
    (v_youth, 'guest_minister', 'Speaker honorarium', 4, 'speakers', 300000, NULL),
    (v_youth, 'printing', 'Programme booklets', 400, 'copies', 1200, NULL),
    (v_prayer, 'water_beverages', 'Tea and snacks', 150, 'servings', 2500, '150 attendees × 1 serving'),
    (v_prayer, 'equipment_sound', 'Sound technician', 1, 'night', 200000, NULL),
    (v_retreat, 'accommodation', 'Retreat rooms', 46, 'room-nights', 45000, '23 rooms × 2 nights'),
    (v_retreat, 'transport', 'Coaster bus hire', 2, 'trips', 350000, 'One bus, there and back'),
    (v_retreat, 'food_catering', 'Meals', 270, 'plates', 7000, '45 people × 3 meals × 2 days'),
    (v_baptism, 'transport', 'Bus to the beach', 2, 'trips', 250000, NULL)
  ) as i(event_id, cat, name, qty, unit, price, note);

  -- Suppliers and price catalog (sample prices entered by the demo user). The
  -- sound hire price is deliberately old so the stale-price alert shows.
  insert into public.suppliers (church_id, name, contact_person, phone)
  values
    (v_church, 'Mama Upendo Catering (sample)', 'Upendo Mrema', '+255 700 000 101'),
    (v_church, 'Kilimanjaro Water Depot (sample)', NULL, '+255 700 000 102'),
    (v_church, 'Sauti Sound Hire (sample)', 'Baraka Said', '+255 700 000 103'),
    (v_church, 'Mwenge Coaches (sample)', NULL, '+255 700 000 104');

  insert into public.price_catalog (church_id, item_name, category_id, unit, unit_price, currency, supplier_id, notes, price_updated_at)
  select v_church, p.item, (select id from public.budget_categories where church_id = v_church and key = p.cat),
         p.unit, p.price, 'TZS', (select id from public.suppliers where church_id = v_church and name = p.supplier),
         p.notes, now() - make_interval(days => p.age)
  from (values
    ('Lunch (rice, stew, vegetables)', 'food_catering', 'plates', 6000::numeric, 'Mama Upendo Catering (sample)', 'Includes serving staff', 20),
    ('Drinking water 500 ml', 'water_beverages', 'bottles', 500, 'Kilimanjaro Water Depot (sample)', NULL, 10),
    ('Soft drink 350 ml', 'water_beverages', 'bottles', 800, 'Kilimanjaro Water Depot (sample)', NULL, 35),
    ('Plastic chair hire', 'venue', 'chairs', 1500, NULL, 'Per chair per day', 45),
    ('PA sound system hire', 'equipment_sound', 'days', 400000, 'Sauti Sound Hire (sample)', 'Quote from last year', 200),
    ('Coaster bus hire (30 seats)', 'transport', 'vehicle-days', 350000, 'Mwenge Coaches (sample)', 'Driver included', 60),
    ('Diesel', 'fuel_logistics', 'litres', 3200, NULL, 'Pump price', 5)
  ) as p(item, cat, unit, price, supplier, notes, age);

  -- Budget approvals: request as admin, decide as finance officer
  insert into public.budget_approvals (church_id, event_id, amount, requested_by)
  values (v_church, v_prayer, 650000, v_admin) returning id into v_approval;
  perform pg_temp.act_as(v_finance);
  update public.budget_approvals set status = 'approved', decision_notes = 'Approved as submitted.' where id = v_approval;

  perform pg_temp.act_as(v_admin);
  insert into public.budget_approvals (church_id, event_id, amount, requested_by)
  values (v_church, v_retreat, 5000000, v_admin) returning id into v_approval;
  perform pg_temp.act_as(v_finance);
  update public.budget_approvals set status = 'approved' where id = v_approval;

  perform pg_temp.act_as(v_admin);
  insert into public.budget_approvals (church_id, event_id, amount, requested_by)
  values (v_church, v_baptism, 550000, v_admin) returning id into v_approval;
  perform pg_temp.act_as(v_finance);
  update public.budget_approvals set status = 'approved' where id = v_approval;

  -- Youth Conference: items priced from the catalog (the sound hire price is
  -- stale), then submitted for approval.
  perform pg_temp.act_as(v_admin);
  update public.budget_items bi
  set catalog_item_id = pc.id,
      price_source = case when pc.unit_price = bi.unit_price then 'catalog'::public.price_source else 'user_entered'::public.price_source end,
      supplier_id = pc.supplier_id
  from public.price_catalog pc
  where bi.event_id = v_youth and pc.church_id = v_church
    and (bi.name, pc.item_name) in (('Lunch', 'Lunch (rice, stew, vegetables)'), ('Drinking water (500 ml)', 'Drinking water 500 ml'),
                                    ('Chairs hire', 'Plastic chair hire'), ('Sound system hire', 'PA sound system hire'));
  perform public.request_budget_approval(v_youth, 'Includes honoraria for four speakers.');

  -- Thanksgiving: a draft budget with an unpriced calculated item and an estimate
  insert into public.budget_items (church_id, event_id, category_id, name, quantity, unit, unit_price, price_source,
                                   quantity_source, calculator, assumption_note, sort_order, created_by)
  select v_church, v_thanks, (select id from public.budget_categories where church_id = v_church and key = i.cat),
         i.name, i.qty, i.unit, i.price, i.source::public.price_source, i.qsource, i.calc, i.note, i.ord, v_admin
  from (values
    ('food_catering', 'Thanksgiving lunch', 693::numeric, 'plates', NULL::numeric, 'user_entered', 'calculated', 'food',
     '660 people (600 expected + 60 invited guests) × 1 meal × 1 day, plus 5% food reserve', 1),
    ('venue', 'Tent hire (100 seats)', 6, 'tents', 150000, 'estimate', 'manual', NULL, NULL, 2),
    ('decorations', 'Sanctuary decorations', 1, 'set', 800000, 'user_entered', 'manual', NULL, NULL, 3)
  ) as i(cat, name, qty, unit, price, source, qsource, calc, note, ord);

  -- Tasks
  insert into public.tasks (church_id, event_id, title, status, priority, due_date, owner_id, department_id, created_by)
  select v_church, t.event_id, t.title, t.status::public.task_status, t.priority::public.priority_level,
         t.due, t.owner, (select id from public.departments where church_id = v_church and name = t.dept), v_admin
  from (values
    (v_youth, 'Form planning committee', 'completed', 'high', d - 20, v_admin, 'Hospitality'),
    (v_youth, 'Draft and submit budget', 'completed', 'high', d - 5, v_finance, 'Finance'),
    (v_youth, 'Send invitations to partner churches', 'in_progress', 'high', d - 2, v_admin, 'Protocol'),
    (v_youth, 'Confirm caterer and menu', 'not_started', 'high', d + 3, v_finance, 'Catering'),
    (v_youth, 'Book sound system', 'waiting', 'medium', d + 4, v_admin, 'Media'),
    (v_youth, 'Print programme booklets', 'not_started', 'medium', d + 11, v_admin, 'Media'),
    (v_youth, 'Final purchases', 'not_started', 'medium', d + 15, v_finance, 'Logistics'),
    (v_prayer, 'Confirm prayer leaders', 'completed', 'medium', d - 1, v_admin, 'Prayer'),
    (v_prayer, 'Arrange tea and snacks', 'in_progress', 'medium', d + 4, v_finance, 'Hospitality'),
    (v_prayer, 'Test sound and lighting', 'not_started', 'medium', d + 5, v_admin, 'Media'),
    (v_retreat, 'Book retreat centre', 'completed', 'high', d - 40, v_admin, 'Logistics'),
    (v_retreat, 'Arrange transport', 'completed', 'high', d - 15, v_finance, 'Transport'),
    (v_retreat, 'Reconcile retreat expenses', 'not_started', 'medium', d - 1, v_finance, 'Finance'),
    (v_baptism, 'Baptism class for candidates', 'in_progress', 'high', d + 13, v_admin, 'Prayer'),
    (v_baptism, 'Hire beach transport', 'not_started', 'medium', d + 20, v_finance, 'Transport'),
    (v_thanks, 'Form thanksgiving committee', 'not_started', 'medium', d - 3, v_admin, 'Protocol'),
    (v_outreach, 'Get local government permit', 'not_started', 'high', d + 30, v_admin, 'Protocol')
  ) as t(event_id, title, status, priority, due, owner, dept);

  -- Expenses (recorded by finance)
  perform pg_temp.act_as(v_finance);
  insert into public.expenses (church_id, event_id, category_id, item, amount, expense_date, payment_method,
                               paid_by, receipt_number, recorded_by)
  select v_church, x.event_id, (select id from public.budget_categories where church_id = v_church and key = x.cat),
         x.item, x.amount, x.dt, x.method, 'Joseph Kimaro', x.receipt, v_finance
  from (values
    (v_retreat, 'accommodation', 'Retreat centre rooms', 2070000::numeric, d - 30, 'bank_transfer', 'RC-1042'),
    (v_retreat, 'transport', 'Coaster bus hire', 700000, d - 13, 'mobile_money', 'MP-88213'),
    (v_retreat, 'food_catering', 'Retreat meals', 1960000, d - 10, 'cash', 'CT-301'),
    (v_prayer, 'water_beverages', 'Tea, sugar and snacks', 210000, d - 1, 'cash', 'SH-554'),
    (v_youth, 'printing', 'Conference banners (deposit)', 350000, d - 4, 'mobile_money', 'PR-0991'),
    (v_youth, 'venue', 'Chair hire deposit', 280000, d - 1, 'cash', NULL)
  ) as x(event_id, cat, item, amount, dt, method, receipt);

  update public.expenses set approval_status = 'approved'
  where church_id = v_church and item in ('Retreat centre rooms', 'Coaster bus hire', 'Retreat meals',
                                          'Tea, sugar and snacks', 'Conference banners (deposit)');

  -- A few notifications for the admin
  insert into public.notifications (church_id, user_id, type, title, body, link)
  values
    (v_church, v_admin, 'budget_approval', 'Budget approval requested',
     'Youth Conference requests an approved budget of TZS 12,500,000.', '/dashboard'),
    (v_church, v_admin, 'task_overdue', 'Task overdue',
     '"Send invitations to partner churches" was due 2 days ago.', '/dashboard'),
    (v_church, v_admin, 'expense_recorded', 'Expense awaiting approval',
     'Chair hire deposit (TZS 280,000) was recorded for Youth Conference.', '/dashboard');

  -- Requirements and assumptions captured by the event wizard
  perform pg_temp.act_as(v_admin);
  update public.events
  set assumptions = '{"mealsPerPerson": 1, "waterBottlesPerPerson": 2, "softDrinksPerPerson": 1, "teaServingsPerPerson": 0,
                      "extraAttendancePct": 5, "foodReservePct": 5, "contingencyPct": 10, "staffVolunteers": 30,
                      "staffMealsPerDay": 1, "vipExtraMealsPerDay": 0, "giftsPerSpecialGuest": 1,
                      "transportPeople": 0, "vehicleCapacity": 30}',
      contingency_pct = 10
  where id = v_youth;

  insert into public.event_requirements (church_id, event_id, key, label, quantity, unit, quantity_source, calculation, sort_order)
  values
    (v_church, v_youth, 'food', 'Food / meals', 1380, 'plates', 'calculated',
     '408 people (350 expected +5% extra + 40 invited guests) × 1 meals × 3 days + 30 volunteers × 1 meals × 3 days, plus 5% food reserve', 1),
    (v_church, v_youth, 'water', 'Drinking water', 2628, 'bottles', 'calculated',
     '408 people (350 expected +5% extra + 40 invited guests) + 30 volunteers × 2 bottles × 3 days', 2),
    (v_church, v_youth, 'chairs', 'Chairs', 408, 'chairs', 'calculated',
     'One chair per attendee: 408 people (350 expected +5% extra + 40 invited guests)', 3),
    (v_church, v_youth, 'sound', 'Sound system', 1, 'sets', 'manual', null, 4),
    (v_church, v_youth, 'projectors', 'Projectors & screens', 2, 'units', 'manual', null, 5),
    (v_church, v_youth, 'security', 'Security', 6, 'guards', 'manual', null, 6),
    (v_church, v_prayer, 'tea', 'Tea & snacks', 150, 'servings', 'manual', null, 1),
    (v_church, v_prayer, 'sound', 'Sound system', 1, 'sets', 'manual', null, 2);

  -- A choir weekend booked in the same sanctuary, with the same sound system, during the youth conference
  perform public.save_event(v_church,
    jsonb_build_object('name', 'Choir Rehearsal Weekend', 'event_type', 'choir_event', 'location', 'Main Sanctuary',
                       'start_date', d + 19, 'end_date', d + 19, 'start_time', '14:00', 'end_time', '18:00',
                       'expected_attendees', 40, 'priority', 'medium', 'status', 'planning', 'organizer_id', v_admin),
    '[{"key": "sound", "label": "Sound system", "quantity": 1, "unit": "sets"}]'::jsonb);

  -- A user-defined event type
  perform public.save_event(v_church,
    jsonb_build_object('name', 'Men''s Fellowship Breakfast', 'event_type', 'custom',
                       'custom_type_label', 'Fellowship breakfast', 'location', 'Fellowship Hall',
                       'start_date', d + 33, 'end_date', d + 33, 'start_time', '07:00', 'end_time', '09:30',
                       'expected_attendees', 60, 'priority', 'low', 'status', 'draft'),
    '[{"key": "food", "label": "Food / meals", "quantity": 63, "unit": "plates"}, {"key": "tea", "label": "Tea & snacks", "quantity": 60, "unit": "servings"}]'::jsonb);

  -- Second, isolated church
  perform pg_temp.act_as(v_hope);
  v_hope_church := public.create_church('Demo – Hope Chapel', 'Arusha (sample data)', 'TZS');
  insert into public.events (church_id, name, event_type, start_date, end_date, expected_attendees, status, created_by)
  values (v_hope_church, 'Hope Chapel Revival Week', 'crusade', d + 9, d + 13, 800, 'planning', v_hope);

  perform set_config('request.jwt.claims', '', true);
end;
$$;
