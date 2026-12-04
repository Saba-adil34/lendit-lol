-- Let users verify with either a CNIC or a NUST student ID card.
alter table public.kyc_submissions add column if not exists id_type text not null default 'cnic'
  check (id_type in ('cnic', 'nust'));
alter table public.profiles add column if not exists id_type text
  check (id_type in ('cnic', 'nust'));

-- replace submit_kyc with a version that takes the ID type
drop function if exists public.submit_kyc(text, text, text, text, text, text, text);

create function public.submit_kyc(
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
  if char_length(trim(p_full_name)) < 3 then raise exception 'Enter your full name'; end if;
  if p_phone !~ '^03\d{2}-?\d{7}$' then raise exception 'Phone must look like 03xx-xxxxxxx'; end if;
  if split_part(p_front, '/', 1) <> uid::text or split_part(p_back, '/', 1) <> uid::text or split_part(p_selfie, '/', 1) <> uid::text then
    raise exception 'Invalid file paths';
  end if;
  if exists (select 1 from public.kyc_submissions where user_id = uid and status = 'pending') then
    raise exception 'You already have a submission under review';
  end if;
  begin
    insert into public.kyc_submissions (user_id, full_name, phone, id_type, cnic_hash, cnic_last4, front_path, back_path, selfie_path)
    values (uid, trim(p_full_name), p_phone, p_id_type,
            encode(extensions.digest(p_id_type || ':' || num, 'sha256'), 'hex'), right(num, 4), p_front, p_back, p_selfie);
  exception when unique_violation then
    raise exception 'This ID is already registered';
  end;
  update public.profiles set full_name = trim(p_full_name), phone = p_phone, area = p_area, kyc_status = 'pending' where id = uid;
end $$;

revoke execute on function public.submit_kyc(text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.submit_kyc(text, text, text, text, text, text, text, text) to authenticated;

-- copy the ID type onto the profile when approved
create or replace function public.review_kyc(p_id uuid, p_approve boolean, p_note text default null) returns void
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
         cnic_last4 = case when p_approve then s.cnic_last4 else cnic_last4 end,
         id_type    = case when p_approve then s.id_type else id_type end
   where id = s.user_id;
end $$;
