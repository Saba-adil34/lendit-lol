-- Lender identity is private: browsing returns no owner name.
-- Names + phones are shared only between the two people in a booking, and only once it's accepted.

create or replace function public.search_items(p_category smallint default null, p_q text default null, p_limit int default 60)
returns table (
  id uuid, owner_id uuid, category_id smallint, title text, description text, price_per_day int, deposit int,
  area text, status public.item_status, photo_paths text[], owner_name text, owner_verified boolean, created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select i.id, i.owner_id, i.category_id, i.title, i.description, i.price_per_day, i.deposit, i.area, i.status,
         coalesce((select array_agg(ph.path order by ph.sort) from public.item_photos ph where ph.item_id = i.id), '{}'),
         ''::text, p.kyc_status = 'verified', i.created_at
  from public.items i join public.profiles p on p.id = i.owner_id
  where i.status = 'active'
    and (p_category is null or i.category_id = p_category)
    and (p_q is null or i.title ilike '%' || p_q || '%' or i.description ilike '%' || p_q || '%')
  order by i.created_at desc
  limit least(coalesce(p_limit, 60), 200)
$$;

create or replace function public.get_item(p_id uuid)
returns table (
  id uuid, owner_id uuid, category_id smallint, title text, description text, price_per_day int, deposit int,
  area text, status public.item_status, photo_paths text[], owner_name text, owner_verified boolean, created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select i.id, i.owner_id, i.category_id, i.title, i.description, i.price_per_day, i.deposit, i.area, i.status,
         coalesce((select array_agg(ph.path order by ph.sort) from public.item_photos ph where ph.item_id = i.id), '{}'),
         ''::text, p.kyc_status = 'verified', i.created_at
  from public.items i join public.profiles p on p.id = i.owner_id
  where i.id = p_id and (i.status = 'active' or i.owner_id = auth.uid())
$$;

-- The other party's name + phone, for a booking you're part of, once it's accepted and still active.
create or replace function public.booking_contact(p_booking uuid)
returns table (full_name text, phone text)
language sql stable security definer set search_path = '' as $$
  select p.full_name, p.phone
  from public.bookings b
  join public.profiles p on p.id = case when b.renter_id = auth.uid() then b.owner_id else b.renter_id end
  where b.id = p_booking
    and auth.uid() in (b.renter_id, b.owner_id)
    and b.stage in ('accepted', 'handed_over', 'returned', 'disputed')
$$;

revoke execute on function public.booking_contact(uuid) from public, anon;
grant execute on function public.booking_contact(uuid) to authenticated;
grant execute on function public.search_items(smallint, text, int), public.get_item(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
