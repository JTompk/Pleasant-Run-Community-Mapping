-- Pleasant Run Community Mapping: database setup
-- Paste this whole file into Supabase > SQL Editor > New query, then click Run (safe to run again).
-- Safe to run again: it only creates what is missing.

-- 1. Members: everyone invited gets a row (role 'contributor'); promote team leads to 'editor'.
create table if not exists public.members (
  user_id uuid primary key references auth.users on delete cascade,
  role text not null default 'contributor' check (role in ('contributor','editor')),
  display_name text check (char_length(display_name) <= 60),
  created_at timestamptz not null default now()
);

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.members where user_id = auth.uid()) $$;

create or replace function public.is_editor() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.members where user_id = auth.uid() and role = 'editor') $$;

-- every new (invited) user becomes a contributor automatically
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  insert into public.members (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
-- people invited before this script ran
insert into public.members (user_id) select id from auth.users on conflict do nothing;

-- safety net: a signed-in user with no member row gets one (only invited people can have accounts)
create or replace function public.ensure_member() returns void
language sql security definer set search_path = public as
$$ insert into public.members (user_id) select auth.uid() where auth.uid() is not null on conflict do nothing $$;
grant execute on function public.ensure_member() to authenticated;

-- only editors may change anyone's role
create or replace function public.guard_member_role() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  if new.role is distinct from old.role and not public.is_editor() and auth.uid() is not null then
    raise exception 'Only editors can change roles';
  end if;
  return new;
end $$;
drop trigger if exists guard_member_role on public.members;
create trigger guard_member_role before update on public.members
  for each row execute function public.guard_member_role();

alter table public.members enable row level security;
drop policy if exists "members read" on public.members;
create policy "members read" on public.members for select to authenticated using (public.is_member());
drop policy if exists "members update own or editor" on public.members;
create policy "members update own or editor" on public.members for update to authenticated
  using (user_id = auth.uid() or public.is_editor()) with check (user_id = auth.uid() or public.is_editor());

-- 2. Reports (the pins)
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  lat double precision not null check (lat between 39.6 and 39.9),
  lng double precision not null check (lng between -86.3 and -85.9),
  category text not null check (category in ('dumping','encampment','pavement','maintenance','asset','other')),
  severity smallint check (severity between 1 and 4),
  description text check (char_length(description) <= 1000),
  photo_path text,
  status text not null default 'new' check (status in ('new','verified','referred','scheduled','fixed')),
  reporter uuid default auth.uid() references auth.users on delete set null,
  reporter_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists reports_created_at on public.reports (created_at desc);

-- contributors can edit their own report text, but only editors set the status
create or replace function public.guard_report() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  if tg_op = 'INSERT' then
    new.reporter := auth.uid();
    if not public.is_editor() then new.status := 'new'; end if;
  elsif new.status is distinct from old.status and not public.is_editor() then
    raise exception 'Only editors can change status';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists guard_report on public.reports;
create trigger guard_report before insert or update on public.reports
  for each row execute function public.guard_report();

alter table public.reports enable row level security;
drop policy if exists "reports read" on public.reports;
create policy "reports read" on public.reports for select to authenticated using (public.is_member());
drop policy if exists "reports insert" on public.reports;
create policy "reports insert" on public.reports for insert to authenticated with check (public.is_member());
drop policy if exists "reports update" on public.reports;
create policy "reports update" on public.reports for update to authenticated
  using (public.is_editor() or reporter = auth.uid()) with check (public.is_editor() or reporter = auth.uid());
drop policy if exists "reports delete" on public.reports;
create policy "reports delete" on public.reports for delete to authenticated
  using (public.is_editor() or reporter = auth.uid());

-- live updates when someone else adds a pin
do $$ begin
  alter publication supabase_realtime add table public.reports;
exception when duplicate_object then null; end $$;

-- 3. Photos: a private bucket; members can view, each uploads into their own folder
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('report-photos', 'report-photos', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "photos read" on storage.objects;
create policy "photos read" on storage.objects for select to authenticated
  using (bucket_id = 'report-photos' and public.is_member());
drop policy if exists "photos upload" on storage.objects;
create policy "photos upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'report-photos' and public.is_member() and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "photos delete" on storage.objects;
create policy "photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'report-photos' and (public.is_editor() or (storage.foldername(name))[1] = auth.uid()::text));

-- 3b. Vacancy checks: team members confirm whether a parcel is still vacant
create table if not exists public.parcel_checks (
  id uuid primary key default gen_random_uuid(),
  parcel_id text not null,
  answer text not null check (answer in ('vacant','built','unsure')),
  note text check (char_length(note) <= 500),
  checked_by uuid default auth.uid() references auth.users on delete set null,
  checker_name text,
  created_at timestamptz not null default now()
);
create index if not exists parcel_checks_parcel on public.parcel_checks (parcel_id, created_at desc);
create or replace function public.guard_check() returns trigger
language plpgsql security definer set search_path = public as
$$ begin new.checked_by := auth.uid(); new.created_at := now(); return new; end $$;
drop trigger if exists guard_check on public.parcel_checks;
create trigger guard_check before insert on public.parcel_checks for each row execute function public.guard_check();
alter table public.parcel_checks enable row level security;
drop policy if exists "checks read" on public.parcel_checks;
create policy "checks read" on public.parcel_checks for select to authenticated using (public.is_member());
drop policy if exists "checks insert" on public.parcel_checks;
create policy "checks insert" on public.parcel_checks for insert to authenticated with check (public.is_member());
drop policy if exists "checks delete" on public.parcel_checks;
create policy "checks delete" on public.parcel_checks for delete to authenticated using (public.is_editor() or checked_by = auth.uid());
do $$ begin
  alter publication supabase_realtime add table public.parcel_checks;
exception when duplicate_object then null; end $$;

-- 4. Table access for signed-in users (newer Supabase projects don't grant this automatically).
-- Row-level security above still decides which rows each person can see or change.
grant usage on schema public to authenticated;
grant select, update on public.members to authenticated;
grant select, insert, update, delete on public.reports to authenticated;
grant select, insert, delete on public.parcel_checks to authenticated;
grant execute on function public.is_member(), public.is_editor(), public.ensure_member() to authenticated;

-- 5. Make yourself an editor (replace the email, then run just this line):
-- update public.members set role = 'editor' where user_id = (select id from auth.users where email = 'jeffery@proformus.com');

-- =====================================================================
-- 6. PUBLIC MODE (Dec 2026): anyone can view the map and submit, no sign-in.
--    New pins and vacancy checks from the public wait for an editor to approve.
--    Encampment pins are never shown to the public. Each device/IP is rate limited.
-- =====================================================================
-- existing rows count as approved; new rows default to pending
alter table public.reports add column if not exists approved boolean not null default true;
alter table public.reports alter column approved set default false;
alter table public.reports add column if not exists ip_hash text;
alter table public.parcel_checks add column if not exists approved boolean not null default true;
alter table public.parcel_checks alter column approved set default false;
alter table public.parcel_checks add column if not exists ip_hash text;

create or replace function public.client_ip_hash() returns text
language sql stable as
$$ select md5(coalesce(split_part(current_setting('request.headers', true)::json->>'x-forwarded-for', ',', 1), 'unknown')) $$;

create or replace function public.guard_report() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  if tg_op = 'INSERT' then
    new.reporter := (select id from auth.users where id = auth.uid());  -- null if the session's user no longer exists
    new.created_at := now();
    if public.is_editor() then
      new.approved := true;
    else
      new.status := 'new';
      new.approved := false;
      new.ip_hash := public.client_ip_hash();
      if (select count(*) from public.reports where ip_hash = new.ip_hash and created_at > now() - interval '1 hour') >= 10 then
        raise exception 'Too many reports from this device in the last hour. Please try again later.';
      end if;
    end if;
  elsif not public.is_editor() and (new.status is distinct from old.status or new.approved is distinct from old.approved) then
    raise exception 'Only editors can change status or approve';
  end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.guard_check() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  new.checked_by := (select id from auth.users where id = auth.uid());
  new.created_at := now();
  if public.is_editor() then
    new.approved := true;
  else
    new.approved := false;
    new.ip_hash := public.client_ip_hash();
    if (select count(*) from public.parcel_checks where ip_hash = new.ip_hash and created_at > now() - interval '1 hour') >= 30 then
      raise exception 'Too many checks from this device in the last hour. Please try again later.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_check_upd on public.parcel_checks;

-- reports: public sees approved, non-encampment pins; editors see everything
drop policy if exists "reports read" on public.reports;
create policy "reports read" on public.reports for select to anon, authenticated
  using (public.is_editor() or (approved and category <> 'encampment'));
drop policy if exists "reports insert" on public.reports;
create policy "reports insert" on public.reports for insert to anon, authenticated with check (true);
drop policy if exists "reports update" on public.reports;
create policy "reports update" on public.reports for update to authenticated using (public.is_editor()) with check (public.is_editor());
drop policy if exists "reports delete" on public.reports;
create policy "reports delete" on public.reports for delete to authenticated using (public.is_editor());

-- vacancy checks: public sees approved checks; editors see and approve all
drop policy if exists "checks read" on public.parcel_checks;
create policy "checks read" on public.parcel_checks for select to anon, authenticated using (public.is_editor() or approved);
drop policy if exists "checks insert" on public.parcel_checks;
create policy "checks insert" on public.parcel_checks for insert to anon, authenticated with check (true);
drop policy if exists "checks update" on public.parcel_checks;
create policy "checks update" on public.parcel_checks for update to authenticated using (public.is_editor()) with check (public.is_editor());
drop policy if exists "checks delete" on public.parcel_checks;
create policy "checks delete" on public.parcel_checks for delete to authenticated using (public.is_editor());

-- photos: anyone may upload into public/; viewable once their report is approved (editors see all)
drop policy if exists "photos read" on storage.objects;
create policy "photos read" on storage.objects for select to anon, authenticated
  using (bucket_id = 'report-photos' and (public.is_editor() or exists (
    select 1 from public.reports r where r.photo_path = storage.objects.name and r.approved and r.category <> 'encampment')));
drop policy if exists "photos upload" on storage.objects;
create policy "photos upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'report-photos' and (storage.foldername(name))[1] = 'public');
drop policy if exists "photos delete" on storage.objects;
create policy "photos delete" on storage.objects for delete to authenticated using (bucket_id = 'report-photos' and public.is_editor());

-- table access (row rules above still apply); the anon role never sees ip_hash
grant usage on schema public to anon, authenticated;
revoke select on public.reports from anon;
grant select (id, lat, lng, category, severity, description, photo_path, status, reporter, reporter_name, approved, created_at, updated_at) on public.reports to anon;
grant insert (id, lat, lng, category, severity, description, photo_path, reporter_name) on public.reports to anon;
revoke select on public.parcel_checks from anon;
grant select (id, parcel_id, answer, note, checker_name, approved, created_at) on public.parcel_checks to anon;
grant insert (id, parcel_id, answer, note, checker_name) on public.parcel_checks to anon;
grant select, insert, update, delete on public.reports, public.parcel_checks to authenticated;
grant execute on function public.is_editor(), public.is_member() to anon, authenticated;

notify pgrst, 'reload schema';
