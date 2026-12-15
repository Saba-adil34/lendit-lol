-- =====================================================================
-- Remove the live selfie from ID verification
-- Users now verify with their CNIC / NUST card (front + back) only.
--   - kyc_submissions.selfie_path becomes optional (old rows keep theirs)
--   - submit_kyc(): p_selfie defaults to null and is only checked when given,
--     so the web app can call it without a selfie
-- Run after 20261215000000_hardening.sql. Safe to re-run.
-- =====================================================================
alter table public.kyc_submissions alter column selfie_path drop not null;

create or replace function public.submit_kyc(
  p_full_name text, p_phone text, p_area text, p_id_type text, p_id_number text,
  p_front text, p_back text, p_selfie text default null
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
  if split_part(p_front, '/', 1) <> uid::text or split_part(p_back, '/', 1) <> uid::text
     or p_front like '%..%' or p_back like '%..%'
     or (p_selfie is not null and (split_part(p_selfie, '/', 1) <> uid::text or p_selfie like '%..%')) then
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

notify pgrst, 'reload schema';
