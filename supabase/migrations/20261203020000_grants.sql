-- Newer Supabase projects don't auto-grant table access to the API roles.
-- RLS policies still decide WHICH rows each user sees; these grants only allow the API to touch the tables at all.

grant usage on schema public to anon, authenticated;

-- public read (RLS: only active items / everyone's categories & photos)
grant select on public.categories, public.items, public.item_photos to anon, authenticated;

-- signed-in users (RLS limits every row to the user's own data, admins see more)
grant select on public.profiles, public.kyc_submissions, public.bookings,
                public.booking_events, public.disputes to authenticated;
grant update (full_name, phone, area) on public.profiles to authenticated;
grant insert, update, delete on public.items to authenticated;
grant insert, delete on public.item_photos to authenticated;

-- waitlist: insert only, never readable from the browser
grant insert on public.waitlist to anon, authenticated;

-- functions used by the site and inside RLS policies
grant execute on function public.is_admin(), public.is_verified() to anon, authenticated;
grant execute on function public.search_items(smallint, text, int), public.get_item(uuid) to anon, authenticated;
grant execute on function public.submit_kyc(text, text, text, text, text, text, text),
                          public.review_kyc(uuid, boolean, text),
                          public.create_booking(uuid, date, date),
                          public.transition_booking(uuid, public.booking_stage, text[], text) to authenticated;
