-- =====================================================================
-- Optional helpers. Run in the SQL Editor AFTER you've signed up once.
-- =====================================================================

-- 1) Make yourself admin + verified (replace the email):
update public.profiles p set is_admin = true, kyc_status = 'verified', full_name = coalesce(nullif(full_name, ''), 'Lendit Admin')
from auth.users u where u.id = p.id and u.email = 'you@example.com';

-- 2) Load her 40 sample items under one owner account (replace the email).
--    Rent them from a SECOND account to test the full booking flow.
insert into public.items (owner_id, category_id, title, description, price_per_day, deposit, area)
select u.id, c.cat, n.title,
       'Well-kept ' || lower(n.title) || ', clean and tested. Pickup in ' || a.area || '.',
       300 + (((n.i * 7 + (c.cat - 1) * 3) % 9) * 120),
       1500 + (((n.i * 5 + (c.cat - 1)) % 6) * 800),
       a.area
from auth.users u
cross join (values
  (1, array['Cordless drill','Extension ladder','Tile cutter','Pressure washer','Angle grinder','Power generator','Circular saw','Wet vacuum','Paint sprayer','Jigsaw']),
  (2, array['Four-person tent','Sleeping bag','Camp stove','Cooler box','Hiking pack','Gazebo','Hammock','Lantern set','Kayak paddle','Fire pit']),
  (3, array['DSLR kit','Projector','Bluetooth speaker','Drone','Tripod','Ring light','Action cam','Mixer deck','Gimbal','Mic set']),
  (4, array['Folding table set','Chair pack','Steam cleaner','Party tent','Popcorn machine','String lights','Karaoke set','Carpet cleaner','Fog machine','Buffet warmers'])
) as c(cat, names)
cross join lateral (select x.title, (x.ord - 1)::int as i from unnest(c.names) with ordinality as x(title, ord)) n
cross join lateral (select (array['F-7','G-11','DHA','Bahria'])[((n.i + c.cat - 1) % 4) + 1] as area) a
where u.email = 'you@example.com';
