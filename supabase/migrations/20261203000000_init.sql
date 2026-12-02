-- =====================================================================
-- Lendit · initial schema
-- Run once in Supabase → SQL Editor (or `supabase db push`).
-- Security model: every table has RLS on. Anything that changes money,
-- booking state or verification goes through SECURITY DEFINER functions
-- that check who the caller is, so the browser can never set those fields.
-- =====================================================================

create extension if not exists btree_gist;
create extension if not exists pgcrypto with schema extensions;

-- ---------- enums ----------
create type public.kyc_status    as enum ('none', 'pending', 'verified', 'rejected');
create type public.kyc_review    as enum ('pending', 'approved', 'rejected');
create type public.item_status   as enum ('active', 'paused');
create type public.booking_stage as enum ('requested', 'accepted', 'handed_over', 'returned', 'completed', 'declined', 'cancelled', 'disputed');

-- ---------- categories ----------
create table public.categories (
  id   smallint primary key,
  slug text unique not null,
  name text not null
);
insert into public.categories values
  (1, 'tools', 'Tools'),
  (2, 'outdoor', 'Outdoor & Camping'),
  (3, 'electronics', 'Electronics & Cameras'),
  (4, 'events', 'Home & Events');

-- ---------- profiles (1:1 with auth.users) ----------
create table public.profiles (
  id          uuid primary key references auth.users on delete cascade,
  full_name   text not null default '',
  phone       text not null default '',
  area        text not null default '',
  kyc_status  public.kyc_status not null default 'none',
  cnic_last4  text,
  is_admin    boolean not null default false,
  created_at  timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

create function public.is_verified() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select kyc_status = 'verified' from public.profiles where id = auth.uid()), false)
$$;

-- ---------- KYC submissions ----------
create table public.kyc_submissions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles on delete cascade,
  full_name   text not null,
  phone       text not null,
  cnic_hash   text not null,             -- sha256, never the raw number
  cnic_last4  text not null,
  front_path  text not null,
  back_path   text not null,
  selfie_path text not null,
  status      public.kyc_review not null default 'pending',
  review_note text,
  reviewed_by uuid references public.profiles,
  created_at  timestamptz not null default now(),
  reviewed_at timestamptz
);
-- one live CNIC per account (rejected ones can be resubmitted)
create unique index kyc_one_cnic on public.kyc_submissions (cnic_hash) where status <> 'rejected';

-- ---------- items ----------
create table public.items (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references public.profiles on delete cascade,
  category_id   smallint not null references public.categories,
  title         text not null check (char_length(title) between 3 and 80),
  description   text not null default '' check (char_length(description) <= 2000),
  price_per_day integer not null check (price_per_day between 50 and 500000),
  deposit       integer not null check (deposit between 0 and 5000000),
  area          text not null check (char_length(area) between 1 and 60),
  status        public.item_status not null default 'active',
  created_at    timestamptz not null default now()
);
create index items_cat on public.items (category_id) where status = 'active';

create table public.item_photos (
  id      uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items on delete cascade,
  path    text not null,
  sort    smallint not null default 0
);

-- ---------- bookings ----------
create table public.bookings (
  id          uuid primary key default gen_random_uuid(),
  item_id     uuid not null references public.items on delete restrict,
  item_title  text not null,
  renter_id   uuid not null references public.profiles,
  owner_id    uuid not null references public.profiles,
  start_date  date not null,
  end_date    date not null,
  days        integer not null,
  rent        integer not null,
  deposit     integer not null,
  fee         integer not null,
  total       integer not null,
  stage       public.booking_stage not null default 'requested',
  returned_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (end_date >= start_date),
  check (renter_id <> owner_id),
  -- no double booking once the owner has accepted
  exclude using gist (item_id with =, daterange(start_date, end_date, '[]') with &&)
    where (stage in ('accepted', 'handed_over', 'returned'))
);
create index bookings_renter on public.bookings (renter_id);
create index bookings_owner  on public.bookings (owner_id);

create table public.booking_events (
  id          bigint generated always as identity primary key,
  booking_id  uuid not null references public.bookings on delete cascade,
  actor_id    uuid not null references public.profiles,
  from_stage  public.booking_stage,
  to_stage    public.booking_stage not null,
  photo_paths text[] not null default '{}',
  note        text,
  created_at  timestamptz not null default now()
);

create table public.disputes (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null unique references public.bookings on delete cascade,
  opened_by   uuid not null references public.profiles,
  reason      text not null default '',
  ai_summary  text,                      -- written by the LangGraph dispute-triage graph
  status      text not null default 'open' check (status in ('open', 'resolved')),
  created_at  timestamptz not null default now()
);

-- ---------- waitlist ----------
create table public.waitlist (
  email      text primary key check (email ~* '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$'),
  source     text not null default 'landing',
  created_at timestamptz not null default now()
);

-- =====================================================================
-- RLS
-- =====================================================================
alter table public.categories      enable row level security;
alter table public.profiles        enable row level security;
alter table public.kyc_submissions enable row level security;
alter table public.items           enable row level security;
alter table public.item_photos     enable row level security;
alter table public.bookings        enable row level security;
alter table public.booking_events  enable row level security;
alter table public.disputes        enable row level security;
alter table public.waitlist        enable row level security;

create policy "categories readable" on public.categories for select using (true);

create policy "own profile" on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "edit own profile" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
-- only these columns are user-editable; kyc_status / is_admin can't be self-promoted
revoke update on public.profiles from anon, authenticated;
grant update (full_name, phone, area) on public.profiles to authenticated;

create policy "own kyc" on public.kyc_submissions for select using (user_id = auth.uid() or public.is_admin());
-- inserts happen only through submit_kyc()

create policy "browse active items" on public.items for select using (status = 'active' or owner_id = auth.uid() or public.is_admin());
create policy "verified users list" on public.items for insert with check (owner_id = auth.uid() and public.is_verified());
create policy "owner edits item" on public.items for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "owner deletes item" on public.items for delete using (owner_id = auth.uid());

create policy "photos readable" on public.item_photos for select using (true);
create policy "owner adds photos" on public.item_photos for insert
  with check (exists (select 1 from public.items i where i.id = item_id and i.owner_id = auth.uid()));
create policy "owner removes photos" on public.item_photos for delete
  using (exists (select 1 from public.items i where i.id = item_id and i.owner_id = auth.uid()));

create policy "parties see booking" on public.bookings for select
  using (renter_id = auth.uid() or owner_id = auth.uid() or public.is_admin());
-- inserts/updates only through create_booking() / transition_booking()

create policy "parties see events" on public.booking_events for select
  using (exists (select 1 from public.bookings b where b.id = booking_id and (b.renter_id = auth.uid() or b.owner_id = auth.uid())) or public.is_admin());

create policy "parties see dispute" on public.disputes for select
  using (exists (select 1 from public.bookings b where b.id = booking_id and (b.renter_id = auth.uid() or b.owner_id = auth.uid())) or public.is_admin());

create policy "anyone joins waitlist" on public.waitlist for insert to anon, authenticated with check (true);
-- no select policy → emails are not readable from the browser

-- =====================================================================
-- Read RPCs (expose only safe owner fields: first name + verified flag)
-- =====================================================================
create function public.search_items(p_category smallint default null, p_q text default null, p_limit int default 60)
returns table (
  id uuid, owner_id uuid, category_id smallint, title text, description text, price_per_day int, deposit int,
  area text, status public.item_status, photo_paths text[], owner_name text, owner_verified boolean, created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select i.id, i.owner_id, i.category_id, i.title, i.description, i.price_per_day, i.deposit, i.area, i.status,
         coalesce((select array_agg(ph.path order by ph.sort) from public.item_photos ph where ph.item_id = i.id), '{}'),
         split_part(p.full_name, ' ', 1), p.kyc_status = 'verified', i.created_at
  from public.items i join public.profiles p on p.id = i.owner_id
  where i.status = 'active'
    and (p_category is null or i.category_id = p_category)
    and (p_q is null or i.title ilike '%' || p_q || '%' or i.description ilike '%' || p_q || '%')
  order by i.created_at desc
  limit least(coalesce(p_limit, 60), 200)
$$;

create function public.get_item(p_id uuid)
returns table (
  id uuid, owner_id uuid, category_id smallint, title text, description text, price_per_day int, deposit int,
  area text, status public.item_status, photo_paths text[], owner_name text, owner_verified boolean, created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select i.id, i.owner_id, i.category_id, i.title, i.description, i.price_per_day, i.deposit, i.area, i.status,
         coalesce((select array_agg(ph.path order by ph.sort) from public.item_photos ph where ph.item_id = i.id), '{}'),
         split_part(p.full_name, ' ', 1), p.kyc_status = 'verified', i.created_at
  from public.items i join public.profiles p on p.id = i.owner_id
  where i.id = p_id and (i.status = 'active' or i.owner_id = auth.uid())
$$;

-- =====================================================================
-- Write RPCs
-- =====================================================================
create function public.submit_kyc(
  p_full_name text, p_phone text, p_area text, p_cnic text, p_front text, p_back text, p_selfie text
) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if p_cnic !~ '^\d{5}-\d{7}-\d$' then raise exception 'CNIC format must be #####-#######-#'; end if;
  if char_length(trim(p_full_name)) < 3 then raise exception 'Enter your full name'; end if;
  -- uploaded files must be in the caller's own folder
  if split_part(p_front, '/', 1) <> uid::text or split_part(p_back, '/', 1) <> uid::text or split_part(p_selfie, '/', 1) <> uid::text then
    raise exception 'Invalid file paths';
  end if;
  if exists (select 1 from public.kyc_submissions where user_id = uid and status = 'pending') then
    raise exception 'You already have a submission under review';
  end if;
  begin
    insert into public.kyc_submissions (user_id, full_name, phone, cnic_hash, cnic_last4, front_path, back_path, selfie_path)
    values (uid, trim(p_full_name), p_phone,
            encode(extensions.digest(p_cnic, 'sha256'), 'hex'), right(p_cnic, 4), p_front, p_back, p_selfie);
  exception when unique_violation then
    raise exception 'This CNIC is already registered';
  end;
  update public.profiles set full_name = trim(p_full_name), phone = p_phone, area = p_area, kyc_status = 'pending' where id = uid;
end $$;

create function public.review_kyc(p_id uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.kyc_submissions;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update public.kyc_submissions
     set status = case when p_approve then 'approved' else 'rejected' end::public.kyc_review,
         review_note = p_note, reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_id and status = 'pending' returning * into s;
  if s.id is null then raise exception 'Submission not found or already reviewed'; end if;
  update public.profiles
     set kyc_status = case when p_approve then 'verified' else 'rejected' end::public.kyc_status,
         cnic_last4 = case when p_approve then s.cnic_last4 else cnic_last4 end
   where id = s.user_id;
end $$;

-- price is computed here, never trusted from the client (keep in sync with web/src/lib/format.ts → quote)
create function public.create_booking(p_item uuid, p_start date, p_end date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare it public.items; d int; r int; f int; bid uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not public.is_verified() then raise exception 'Verify your ID before renting'; end if;
  select * into it from public.items where id = p_item and status = 'active';
  if it.id is null then raise exception 'Item not available'; end if;
  if it.owner_id = auth.uid() then raise exception 'You can’t rent your own item'; end if;
  if p_start < current_date then raise exception 'Start date is in the past'; end if;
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

-- the booking state machine; mirrors actions() in web/src/pages/Rentals.tsx
create function public.transition_booking(p_booking uuid, p_to public.booking_stage, p_photos text[] default '{}', p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare b public.bookings; me uuid := auth.uid(); is_owner boolean; is_renter boolean; ok boolean := false;
begin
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
  if not ok then raise exception 'Can’t move from % to %', b.stage, p_to; end if;

  if p_to in ('handed_over', 'returned') and coalesce(array_length(p_photos, 1), 0) = 0 then
    raise exception 'A condition photo is required';
  end if;
  if exists (select 1 from unnest(p_photos) x where split_part(x, '/', 1) <> b.id::text or split_part(x, '/', 2) <> me::text) then
    raise exception 'Invalid photo path';
  end if;

  update public.bookings set stage = p_to, updated_at = now(),
         returned_at = case when p_to = 'returned' then now() else returned_at end
   where id = b.id;
  insert into public.booking_events (booking_id, actor_id, from_stage, to_stage, photo_paths, note)
  values (b.id, me, b.stage, p_to, p_photos, p_note);
  if p_to = 'disputed' then
    insert into public.disputes (booking_id, opened_by, reason) values (b.id, me, coalesce(p_note, ''));
  end if;
end $$;

-- lock down function execution
revoke execute on function public.submit_kyc(text, text, text, text, text, text, text) from public, anon;
revoke execute on function public.review_kyc(uuid, boolean, text) from public, anon;
revoke execute on function public.create_booking(uuid, date, date) from public, anon;
revoke execute on function public.transition_booking(uuid, public.booking_stage, text[], text) from public, anon;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.submit_kyc(text, text, text, text, text, text, text) to authenticated;
grant execute on function public.review_kyc(uuid, boolean, text) to authenticated;
grant execute on function public.create_booking(uuid, date, date) to authenticated;
grant execute on function public.transition_booking(uuid, public.booking_stage, text[], text) to authenticated;

-- =====================================================================
-- Storage buckets + policies
--   item-photos   public read,  path: {user_id}/{item_id}/file
--   kyc           private,      path: {user_id}/file          (owner + admins)
--   booking-photos private,     path: {booking_id}/{user_id}/file (both parties + admins)
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('item-photos', 'item-photos', true, 8388608, array['image/jpeg','image/png','image/webp']),
  ('kyc', 'kyc', false, 8388608, array['image/jpeg','image/png','image/webp']),
  ('booking-photos', 'booking-photos', false, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "item photos: upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'item-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "item photos: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'item-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "kyc: upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'kyc' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "kyc: read own or admin" on storage.objects for select to authenticated
  using (bucket_id = 'kyc' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

create policy "booking photos: upload as party" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'booking-photos' and (storage.foldername(name))[2] = auth.uid()::text
    and exists (select 1 from public.bookings b where b.id::text = (storage.foldername(name))[1]
                and (b.renter_id = auth.uid() or b.owner_id = auth.uid())));
create policy "booking photos: read as party" on storage.objects for select to authenticated
  using (
    bucket_id = 'booking-photos' and (public.is_admin() or exists (
      select 1 from public.bookings b where b.id::text = (storage.foldername(name))[1]
      and (b.renter_id = auth.uid() or b.owner_id = auth.uid()))));
