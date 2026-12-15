-- =====================================================================
-- Hardening pass (2026-12-15). Idempotent: safe to run more than once.
-- Earlier migrations are left untouched; everything here replaces or adds.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) items: only content columns are client-writable.
--    Before: a lister could insert/update created_at (pinning a listing to the top of
--    search_items, which orders by created_at desc), or rewrite id / owner_id.
-- ---------------------------------------------------------------------
revoke insert, update on public.items from anon, authenticated;
grant insert (owner_id, category_id, title, description, price_per_day, deposit, area, status)
  on public.items to authenticated;
grant update (category_id, title, description, price_per_day, deposit, area, status)
  on public.items to authenticated;

-- item_photos.path must point into the owner's own folder for that item
-- ({user_id}/{item_id}/file). Before: any string, including http(s)/data: URLs that the
-- web app renders as-is (tracking pixels / off-site images) or other users' files.
drop policy if exists "owner adds photos" on public.item_photos;
create policy "owner adds photos" on public.item_photos for insert
  with check (
    exists (select 1 from public.items i where i.id = item_id and i.owner_id = auth.uid())
    and split_part(path, '/', 1) = auth.uid()::text
    and split_part(path, '/', 2) = item_id::text
  );

-- ---------------------------------------------------------------------
-- 2) profiles: the verified name can't be silently changed afterwards
--    (it's what the other party sees in booking_contact). Length caps on free text.
-- ---------------------------------------------------------------------
create or replace function public.profiles_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- only direct API writes are limited; SECURITY DEFINER RPCs (review_kyc) run as the owner
  if current_user in ('anon', 'authenticated')
     and old.kyc_status = 'verified'
     and new.full_name is distinct from old.full_name then
    raise exception 'Your name is locked after ID verification';
  end if;
  return new;
end $$;

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

alter table public.profiles drop constraint if exists profiles_text_lengths;
alter table public.profiles add constraint profiles_text_lengths
  check (char_length(full_name) <= 100 and char_length(area) <= 60) not valid;

-- ---------------------------------------------------------------------
-- 3) submit_kyc
--    - a verified user can't resubmit (it reset them to 'pending' and could swap the ID on file)
--    - CNICs registered before 20261204000000_id_types were hashed without the 'cnic:' prefix,
--      so the unique index didn't catch the same CNIC on a second account; check both forms
--    - length caps on name / area
-- ---------------------------------------------------------------------
create or replace function public.submit_kyc(
  p_full_name text, p_phone text, p_area text, p_id_type text, p_id_number text,
  p_front text, p_back text, p_selfie text
) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); num text := trim(p_id_number);
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if p_id_type = 'cnic' then
    if num !~ '^\d{5}-\d{7}-\d$' then raise exception 'CNIC format must be #####-#######-#'; end if;
  elsif p_id_type = 'nust' then
    if num !~ '^\d{5,8}$' then raise exception 'NUST registration / CMS number must be 5–8 digits'; end if;
  else
    raise exception 'Choose CNIC or NUST ID';
  end if;
  if char_length(trim(p_full_name)) not between 3 and 100 then raise exception 'Enter your full name'; end if;
  if char_length(trim(coalesce(p_area, ''))) > 60 then raise exception 'Area is too long'; end if;
  if p_phone is null or p_phone !~ '^03\d{2}-?\d{7}$' then raise exception 'Phone must look like 03xx-xxxxxxx'; end if;
  if split_part(p_front, '/', 1) <> uid::text or split_part(p_back, '/', 1) <> uid::text or split_part(p_selfie, '/', 1) <> uid::text
     or p_front like '%..%' or p_back like '%..%' or p_selfie like '%..%' then
    raise exception 'Invalid file paths';
  end if;
  if exists (select 1 from public.profiles where id = uid and kyc_status = 'verified') then
    raise exception 'Your ID is already verified';
  end if;
  if exists (select 1 from public.kyc_submissions where user_id = uid and status = 'pending') then
    raise exception 'You already have a submission under review';
  end if;
  if p_id_type = 'cnic' and exists (
       select 1 from public.kyc_submissions
        where cnic_hash = encode(extensions.digest(num, 'sha256'), 'hex') and status <> 'rejected') then
    raise exception 'This ID is already registered';
  end if;
  begin
    insert into public.kyc_submissions (user_id, full_name, phone, id_type, cnic_hash, cnic_last4, front_path, back_path, selfie_path)
    values (uid, trim(p_full_name), p_phone, p_id_type,
            encode(extensions.digest(p_id_type || ':' || num, 'sha256'), 'hex'), right(num, 4), p_front, p_back, p_selfie);
  exception when unique_violation then
    raise exception 'This ID is already registered';
  end;
  update public.profiles set full_name = trim(p_full_name), phone = p_phone, area = trim(coalesce(p_area, '')), kyc_status = 'pending'
   where id = uid;
end $$;

revoke execute on function public.submit_kyc(text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.submit_kyc(text, text, text, text, text, text, text, text) to authenticated;

-- review_kyc: on approval the profile name becomes the name the admin checked against the ID
create or replace function public.review_kyc(p_id uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.kyc_submissions;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update public.kyc_submissions
     set status = case when p_approve then 'approved' else 'rejected' end::public.kyc_review,
         review_note = left(p_note, 1000), reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_id and status = 'pending' returning * into s;
  if s.id is null then raise exception 'Submission not found or already reviewed'; end if;
  update public.profiles
     set kyc_status = case when p_approve then 'verified' else 'rejected' end::public.kyc_status,
         full_name  = case when p_approve then s.full_name else full_name end,
         cnic_last4 = case when p_approve then s.cnic_last4 else cnic_last4 end,
         id_type    = case when p_approve then s.id_type else id_type end
   where id = s.user_id;
end $$;

revoke execute on function public.review_kyc(uuid, boolean, text) from public, anon;
grant execute on function public.review_kyc(uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------------
-- 4) search_items: a negative p_limit made LIMIT error out. Same output as 20261213 otherwise.
-- ---------------------------------------------------------------------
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
  limit greatest(1, least(coalesce(p_limit, 60), 200))
$$;
grant execute on function public.search_items(smallint, text, int) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 5) create_booking: same pricing as web/src/lib/format.ts quote() (fee = round(10% of rent),
--    total = rent + fee + deposit, days inclusive); adds a 1-year cap on how far ahead a start can be.
--    "Today" is Pakistan time, matching web isoDate() (local date); before it was UTC current_date,
--    which let a start date of yesterday (PKT) through between midnight and 5am.
-- ---------------------------------------------------------------------
create or replace function public.create_booking(p_item uuid, p_start date, p_end date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare it public.items; d int; r int; f int; bid uuid; today date := (now() at time zone 'Asia/Karachi')::date;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not public.is_verified() then raise exception 'Verify your ID before renting'; end if;
  if p_start is null or p_end is null then raise exception 'Pick your dates'; end if;
  select * into it from public.items where id = p_item and status = 'active';
  if it.id is null then raise exception 'Item not available'; end if;
  if it.owner_id = auth.uid() then raise exception 'You can’t rent your own item'; end if;
  if p_start < today then raise exception 'Start date is in the past'; end if;
  if p_start > today + 365 then raise exception 'Start date is too far ahead'; end if;
  if p_end < p_start then raise exception 'End date must be after start date'; end if;
  d := (p_end - p_start) + 1;
  if d > 30 then raise exception 'Maximum rental is 30 days'; end if;
  if exists (select 1 from public.bookings b where b.item_id = p_item and b.stage in ('accepted','handed_over','returned')
             and daterange(b.start_date, b.end_date, '[]') && daterange(p_start, p_end, '[]')) then
    raise exception 'Those dates are already booked';
  end if;
  r := it.price_per_day * d;
  f := round(r * 0.10);
  insert into public.bookings (item_id, item_title, renter_id, owner_id, start_date, end_date, days, rent, deposit, fee, total)
  values (it.id, it.title, auth.uid(), it.owner_id, p_start, p_end, d, r, it.deposit, f, r + f + it.deposit)
  returning id into bid;
  insert into public.booking_events (booking_id, actor_id, to_stage) values (bid, auth.uid(), 'requested');
  return bid;
end $$;

revoke execute on function public.create_booking(uuid, date, date) from public, anon;
grant execute on function public.create_booking(uuid, date, date) to authenticated;

-- ---------------------------------------------------------------------
-- 6) transition_booking (same actor rules as before), plus:
--    - condition photos must actually exist in the booking-photos bucket (before: any
--      well-formed path string passed, so the photo requirement could be skipped)
--    - NULL p_photos no longer crashes; photo count and note length capped
--    - can't accept a request whose dates are already over
--    - accepting over an already-accepted overlap gives a clear message, not a raw 23P01
-- ---------------------------------------------------------------------
create or replace function public.transition_booking(p_booking uuid, p_to public.booking_stage, p_photos text[] default '{}', p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare b public.bookings; me uuid := auth.uid(); is_owner boolean; is_renter boolean; ok boolean := false;
        photos text[] := coalesce(p_photos, '{}'); missing int;
begin
  if me is null then raise exception 'Sign in first'; end if;
  select * into b from public.bookings where id = p_booking for update;
  if b.id is null then raise exception 'Booking not found'; end if;
  is_owner := b.owner_id = me; is_renter := b.renter_id = me;
  if not (is_owner or is_renter) then raise exception 'Not your booking'; end if;

  ok := case
    when b.stage = 'requested'   and p_to in ('accepted', 'declined') then is_owner
    when b.stage = 'requested'   and p_to = 'cancelled'               then is_renter
    when b.stage = 'accepted'    and p_to = 'cancelled'               then true
    when b.stage = 'accepted'    and p_to = 'handed_over'             then is_owner
    when b.stage = 'handed_over' and p_to = 'returned'                then is_renter
    when b.stage = 'returned'    and p_to = 'completed'               then is_owner
    when b.stage = 'returned'    and p_to = 'disputed'                then is_owner and now() - b.returned_at < interval '48 hours'
    else false end;
  if not coalesce(ok, false) then raise exception 'Can’t move from % to %', b.stage, p_to; end if;

  if p_to = 'accepted' and b.end_date < (now() at time zone 'Asia/Karachi')::date then
    raise exception 'This request has expired';
  end if;
  if char_length(coalesce(p_note, '')) > 1000 then raise exception 'Note is too long'; end if;
  if coalesce(array_length(photos, 1), 0) > 6 then raise exception 'Up to 6 photos'; end if;
  if p_to in ('handed_over', 'returned') and coalesce(array_length(photos, 1), 0) = 0 then
    raise exception 'A condition photo is required';
  end if;
  if exists (select 1 from unnest(photos) x where x is null or split_part(x, '/', 1) <> b.id::text or split_part(x, '/', 2) <> me::text or x like '%..%') then
    raise exception 'Invalid photo path';
  end if;
  begin
    select count(*) into missing from unnest(photos) x
     where not exists (select 1 from storage.objects o where o.bucket_id = 'booking-photos' and o.name = x);
    if missing > 0 then raise exception 'Upload the photo first' using errcode = 'P0001'; end if;
  exception when insufficient_privilege or undefined_table then
    null; -- storage schema not readable here: fall back to the path check above
  end;

  begin
    update public.bookings set stage = p_to, updated_at = now(),
           returned_at = case when p_to = 'returned' then now() else returned_at end
     where id = b.id;
  exception when exclusion_violation then
    raise exception 'Those dates are already booked by another accepted rental';
  end;
  insert into public.booking_events (booking_id, actor_id, from_stage, to_stage, photo_paths, note)
  values (b.id, me, b.stage, p_to, photos, p_note);
  if p_to = 'disputed' then
    insert into public.disputes (booking_id, opened_by, reason) values (b.id, me, coalesce(p_note, ''));
  end if;
end $$;

revoke execute on function public.transition_booking(uuid, public.booking_stage, text[], text) from public, anon;
grant execute on function public.transition_booking(uuid, public.booking_stage, text[], text) to authenticated;

notify pgrst, 'reload schema';
