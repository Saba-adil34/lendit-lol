-- Phone is collected right after the first Google sign-in. Users can set it themselves
-- (column grant already allows full_name, phone, area), but only in a valid PK mobile format.
alter table public.profiles drop constraint if exists profiles_phone_format;
alter table public.profiles add constraint profiles_phone_format
  check (phone = '' or phone ~ '^03\d{2}-?\d{7}$');
