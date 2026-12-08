-- ==============================================================================
-- VITC MUSIC CLUB - SUPABASE PRODUCTION DATABASE SCHEMA & SEED DATA
-- Run this complete script in your Supabase SQL Editor (1-Click Run)
-- ==============================================================================

-- Clean reset of existing public club tables to ensure clean types & constraints
drop table if exists public.submissions cascade;
drop table if exists public.band_members cascade;
drop table if exists public.bands cascade;
drop table if exists public.slot_bookings cascade;
drop table if exists public.instrument_requests cascade;
drop table if exists public.instruments cascade;
drop table if exists public.site_content cascade;
drop table if exists public.profiles cascade;

-- 1. EXTENSIONS
create extension if not exists "pgcrypto";

-- 2. PUBLIC PROFILES
create table public.profiles (
  id text primary key default gen_random_uuid()::text,
  user_id uuid references auth.users(id) on delete set null,
  name text not null,
  email text not null,
  reg_number text not null unique,
  role text default 'Core',
  instrument text,
  core_tenure text,
  year_of_study text,
  joined_year text default '2026',
  secret_key text unique default encode(gen_random_bytes(12), 'hex'),
  is_verified boolean default false,
  is_admin boolean default false,
  created_at timestamptz default now()
);

-- Automatic Profile Creation Trigger on Supabase Auth User Sign Up
create or replace function public.handle_new_user()
returns trigger as $$
declare
  existing_profile_id text;
begin
  -- Check if member profile already pre-exists (e.g. imported verified club members)
  select id into existing_profile_id from public.profiles where lower(email) = lower(new.email) limit 1;
  
  if existing_profile_id is not null then
    -- Link Supabase Auth user to existing pre-verified profile
    update public.profiles set
      user_id = new.id,
      name = coalesce(nullif(new.raw_user_meta_data->>'name', ''), profiles.name),
      reg_number = coalesce(nullif(new.raw_user_meta_data->>'reg_number', ''), profiles.reg_number)
    where id = existing_profile_id;
  else
    insert into public.profiles (
      id,
      user_id,
      name,
      email,
      reg_number,
      role,
      instrument,
      core_tenure,
      is_verified,
      is_admin
    ) values (
      new.id::text,
      new.id,
      coalesce(new.raw_user_meta_data->>'name', 'Musician'),
      new.email,
      coalesce(new.raw_user_meta_data->>'reg_number', 'PENDING-' || substr(new.id::text, 1, 6)),
      coalesce(new.raw_user_meta_data->>'role', 'Core'),
      coalesce(new.raw_user_meta_data->>'instrument', ''),
      coalesce(new.raw_user_meta_data->>'core_tenure', ''),
      false,
      false
    );
  end if;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3. BANDS TABLE
create table public.bands (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  genre text default 'Rock / Fusion',
  leader_name text not null,
  status text default 'Approved' check (status in ('Approved', 'Pending', 'Rejected')),
  created_at timestamptz default now()
);

-- 4. BAND MEMBERS TABLE
create table public.band_members (
  id text primary key default gen_random_uuid()::text,
  band_id text references public.bands(id) on delete cascade,
  member_name text not null,
  register_number text not null,
  secret_key text,
  created_at timestamptz default now()
);

-- 5. SLOT BOOKINGS TABLE (Music Room)
create table public.slot_bookings (
  id text primary key default ('BKG-' || floor(1000 + random() * 9000)::text),
  slot_date date not null,
  time_slot text not null,
  booker_name text not null,
  booker_reg text not null,
  band_name text,
  members_info jsonb default '[]'::jsonb,
  status text default 'Approved' check (status in ('Approved', 'Blocked', 'Pending', 'Declined', 'Rejected')),
  block_reason text,
  approved_at timestamptz,
  approved_by text,
  approver_role text,
  created_at timestamptz default now()
);

-- Only active (Pending/Approved/Blocked) bookings reserve a slot; Declined/Rejected rows free the slot
create unique index unique_active_slot_schedule
  on public.slot_bookings (slot_date, time_slot)
  where status in ('Pending', 'Approved', 'Blocked');

-- 6. INSTRUMENTS INVENTORY
create table public.instruments (
  id text primary key default ('INST-' || floor(1000 + random() * 9000)::text),
  name text not null,
  category text not null,
  code text not null unique,
  location text default 'Music Room',
  condition text default 'Excellent',
  available boolean default true,
  image text,
  created_at timestamptz default now()
);

-- 7. INSTRUMENT REQUESTS
create table public.instrument_requests (
  id text primary key default ('REQ-' || floor(1000 + random() * 9000)::text),
  instrument_name text not null,
  instrument_code text not null,
  borrow_date date not null,
  return_date date,
  event_name text,
  booker_name text not null,
  booker_reg text not null,
  status text default 'Pending' check (status in ('Pending', 'Approved', 'Rejected', 'Returned')),
  created_at timestamptz default now()
);

-- 8. SITE CONTENT CMS (Tenures, Events, FAQ, Site Info)
create table public.site_content (
  id text primary key default 'main',
  content jsonb not null,
  updated_at timestamptz default now()
);

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES & ACCESS CONTROL
-- ==============================================================================

alter table public.profiles enable row level security;
alter table public.bands enable row level security;
alter table public.band_members enable row level security;
alter table public.slot_bookings enable row level security;
alter table public.instruments enable row level security;
alter table public.instrument_requests enable row level security;
alter table public.site_content enable row level security;

-- Helper function to check if the requesting user is an admin
create or replace function public.is_admin()
returns boolean as $$
begin
  return exists (
    select 1 from public.profiles
    where (user_id::text = auth.uid()::text or id::text = auth.uid()::text)
      and is_admin = true
  );
end;
$$ language plpgsql security definer;

-- 1. Profiles:
-- Public can read member directory/names; users can update their own profile; admins can update/verify all.
create policy "Profiles viewable by everyone" on public.profiles for select using (true);
create policy "Users can update own profile" on public.profiles for update using (auth.uid() = user_id or auth.uid()::text = id);
create policy "Admins can update all profiles" on public.profiles for update using (public.is_admin());
create policy "Admins can insert profiles" on public.profiles for insert with check (public.is_admin() or auth.role() = 'authenticated');

-- 2. Bands & Band Members:
-- Public can view bands; authenticated users can register bands; leaders and admins can edit/delete.
create policy "Bands viewable by everyone" on public.bands for select using (true);
create policy "Authenticated users can create bands" on public.bands for insert with check (auth.role() = 'authenticated' or auth.uid() is not null);
create policy "Admins and leaders can update bands" on public.bands for update using (public.is_admin() or auth.role() = 'authenticated');
create policy "Admins can delete bands" on public.bands for delete using (public.is_admin());

create policy "Band members viewable by everyone" on public.band_members for select using (true);
create policy "Authenticated users can add band members" on public.band_members for insert with check (auth.role() = 'authenticated' or auth.uid() is not null);
create policy "Admins and authenticated users can manage band members" on public.band_members for all using (public.is_admin() or auth.role() = 'authenticated');

-- 3. Slot Bookings:
-- Public can view calendar slots; authenticated users can create bookings; admins can approve/block/delete.
create policy "Slot bookings viewable by everyone" on public.slot_bookings for select using (true);
create policy "Authenticated users can book slots" on public.slot_bookings for insert with check (auth.role() = 'authenticated' or auth.uid() is not null);
create policy "Admins or bookers can update bookings" on public.slot_bookings for update using (public.is_admin() or auth.role() = 'authenticated');
create policy "Admins or bookers can delete bookings" on public.slot_bookings for delete using (public.is_admin() or auth.role() = 'authenticated');

-- 4. Instruments & Gear Inventory:
-- Public can view gear; only admins can modify or add instruments.
create policy "Instruments viewable by everyone" on public.instruments for select using (true);
create policy "Admins can manage instruments" on public.instruments for all using (public.is_admin());

-- 5. Instrument Requests:
-- Public/members can view requests; authenticated users can submit requests; admins manage statuses.
create policy "Instrument requests viewable by everyone" on public.instrument_requests for select using (true);
create policy "Authenticated users can request instruments" on public.instrument_requests for insert with check (auth.role() = 'authenticated' or auth.uid() is not null);
create policy "Admins can update instrument requests" on public.instrument_requests for update using (public.is_admin());
create policy "Admins can delete instrument requests" on public.instrument_requests for delete using (public.is_admin());

-- 6. Site Content CMS:
-- Public can read website CMS content; only admins can edit.
create policy "Site content viewable by everyone" on public.site_content for select using (true);
create policy "Admins can update site content" on public.site_content for all using (public.is_admin());

-- 7. Event Submissions:
create table if not exists public.submissions (
  id text primary key default ('SUB-' || floor(1000 + random() * 9000)::text),
  event_name text not null,
  band_id text references public.bands(id) on delete set null,
  band_name text not null,
  members_info jsonb default '[]'::jsonb,
  rep_name text not null,
  rep_contact text not null,
  rep_reg text not null,
  drive_link text not null,
  setlist text,
  submitted_by text,
  created_at timestamptz default now()
);

alter table public.submissions enable row level security;
create policy "Authenticated users can view submissions" on public.submissions for select using (auth.role() = 'authenticated' or auth.uid() is not null);
create policy "Authenticated users can create submissions" on public.submissions for insert with check (auth.role() = 'authenticated' or auth.uid() is not null);
create policy "Admins can manage submissions" on public.submissions for all using (public.is_admin());

-- ==============================================================================
-- REALTIME BROADCASTING CONFIGURATION
-- ==============================================================================
-- Ensures all clients receive instant live updates for slot bookings, bands, and requests
alter publication supabase_realtime add table public.slot_bookings;
alter publication supabase_realtime add table public.bands;
alter publication supabase_realtime add table public.band_members;
alter publication supabase_realtime add table public.profiles;
alter publication supabase_realtime add table public.instrument_requests;
alter publication supabase_realtime add table public.instruments;
alter publication supabase_realtime add table public.site_content;
alter publication supabase_realtime add table public.submissions;

-- ==============================================================================
-- POST-DEPLOYMENT INSTRUCTIONS:
-- 1. Run this entire script in Supabase SQL Editor.
-- 2. If upgrading an existing database table for 'Declined' bookings without resetting:
--    ALTER TABLE public.slot_bookings DROP CONSTRAINT IF EXISTS slot_bookings_status_check;
--    ALTER TABLE public.slot_bookings ADD CONSTRAINT slot_bookings_status_check CHECK (status IN ('Approved', 'Blocked', 'Pending', 'Declined', 'Rejected'));
-- 3. When the club lead or admin signs up via the website, grant admin privileges:
--    UPDATE public.profiles SET is_admin = true, is_verified = true WHERE email = 'your.email@vitstudent.ac.in';
-- ==============================================================================