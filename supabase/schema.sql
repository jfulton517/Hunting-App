-- HuntCoach database schema.
-- Paste this whole file into Supabase → SQL Editor → New query, then click Run.
-- It is safe to run more than once.
--
-- Every table has row-level security: a signed-in user can only see and change
-- their own rows, and only their own trail-cam photos.

create table if not exists public.profiles (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.places (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  lat double precision not null,
  lon double precision not null,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.stands (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  place_id uuid references public.places on delete set null,
  name text not null,
  lat double precision,
  lon double precision,
  winds text[] not null default '{}',
  kind text not null default 'stand',
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.cameras (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  place_id uuid references public.places on delete set null,
  name text not null,
  lat double precision,
  lon double precision,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.deer (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  sex text not null default 'buck',
  description text not null default '',
  points integer,
  age_class text not null default 'unknown',
  is_target boolean not null default false,
  status text not null default 'active',
  reference_sighting_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.sightings (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  camera_id uuid references public.cameras on delete set null,
  deer_id uuid references public.deer on delete set null,
  taken_at timestamptz not null,
  time_source text not null default 'manual',
  photo_path text,
  photo_hash text,
  photo_phash text,
  kind text not null default 'unknown',
  status text not null default 'pending',
  ai jsonb,
  weather jsonb,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.hunts (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  species text not null default 'deer',
  stand_id uuid references public.stands on delete set null,
  target_deer_id uuid references public.deer on delete set null,
  started_at timestamptz not null,
  ended_at timestamptz,
  events jsonb not null default '[]'::jsonb,
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- Added after the first release; safe if the column already exists.
alter table public.sightings add column if not exists photo_hash text;
alter table public.sightings add column if not exists photo_phash text;
alter table public.cameras add column if not exists stand_id uuid references public.stands on delete set null;
-- Trail camera brand and the date format it prints, so photos are read correctly
alter table public.cameras add column if not exists brand text;
alter table public.cameras add column if not exists date_order text;
alter table public.stands add column if not exists facing text;
alter table public.places add column if not exists land text;
alter table public.places add column if not exists area jsonb;
-- Owners and lease holders who manage a property: role, size and habitat for the land coach
alter table public.places add column if not exists manager text;
alter table public.places add column if not exists acres numeric;
alter table public.places add column if not exists habitat jsonb;
-- Named gobblers (turkey mode): beard and spur length, inches
alter table public.deer add column if not exists beard_in numeric;
alter table public.deer add column if not exists spur_in numeric;
alter table public.stands add column if not exists food text;
alter table public.stands add column if not exists terrain text;
alter table public.stands add column if not exists bedding text;
alter table public.stands add column if not exists access text;
alter table public.stands add column if not exists structure text;
alter table public.stands add column if not exists all_around boolean;
alter table public.hunts add column if not exists hunter text not null default '';
alter table public.hunts add column if not exists tally jsonb not null default '{}'::jsonb;
alter table public.hunts add column if not exists outcome text not null default 'none';
-- Pictures attached to a hunt log entry (storage paths in the trailcam bucket)
alter table public.hunts add column if not exists photos jsonb not null default '[]'::jsonb;

create index if not exists sightings_user_deer on public.sightings (user_id, deer_id);
create index if not exists sightings_user_hash on public.sightings (user_id, photo_hash);
create index if not exists sightings_user_taken on public.sightings (user_id, taken_at);

-- Row-level security: each user only sees their own rows.
do $$
declare t text;
begin
  foreach t in array array['profiles', 'places', 'stands', 'cameras', 'deer', 'sightings', 'hunts'] loop
    execute format('alter table public.%I enable row level security', t);
    -- Newer Supabase projects don't expose new tables to the API automatically: signed-in
    -- users need explicit access (the policy below still limits them to their own rows).
    -- Anonymous visitors get none.
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- Key map locations (scrapes, rubs, beds...) and shot-recovery marks (shot spot, hit, arrow, blood).
create table if not exists public.tracks (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  place_id uuid references public.places on delete set null,
  name text not null default '',
  species text not null default 'deer',
  weapon text,
  shot_at timestamptz not null default now(),
  evidence text,
  status text not null default 'open',
  note text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.marks (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  place_id uuid references public.places on delete set null,
  track_id uuid,
  kind text not null,
  lat double precision not null,
  lon double precision not null,
  bearing double precision,
  detail text,
  note text not null default '',
  t timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists marks_user_track on public.marks (user_id, track_id);

do $$
declare t text;
begin
  foreach t in array array['tracks', 'marks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- Push alerts: each phone that turned on notifications, and alerts waiting to be sent.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  device text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.scheduled_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  kind text not null,
  dedupe_key text not null,
  send_at timestamptz not null,
  title text not null,
  body text not null,
  url text not null default './',
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index if not exists scheduled_alerts_due on public.scheduled_alerts (send_at) where sent_at is null;

do $$
declare t text;
begin
  foreach t in array array['push_subscriptions', 'scheduled_alerts'] loop
    execute format('alter table public.%I enable row level security', t);
    -- The send-alerts function reads every user's due alerts with the service role.
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- Automatic hunt invites
-- The app writes the current good days here (one row per day) while it's open. The invite-feed
-- edge function serves them as a subscribable calendar; send-invite-weekly emails them. Lookups
-- by the per-user share token happen with the service role, so no public policy is needed.
create table if not exists public.hunt_invites (
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  day_key text not null,
  place_name text not null,
  species text not null,
  title text not null,
  location text not null default '',
  start_ms bigint not null,
  end_ms bigint not null,
  score int not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, day_key)
);

-- A partner tapped "I'm in" on an invite. Inserted by the rsvp edge function (service role).
create table if not exists public.invite_rsvps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  day_key text not null,
  responder text,
  label text,
  created_at timestamptz not null default now()
);
create index if not exists invite_rsvps_user on public.invite_rsvps (user_id, created_at desc);

-- One row per user per ISO week the weekly email went out, so it's sent at most once a week.
create table if not exists public.invite_email_log (
  user_id uuid not null references auth.users on delete cascade,
  iso_week text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, iso_week)
);

-- The invite edge functions look up the owner by their share token with the service role.
grant select on public.profiles to service_role;

do $$
declare t text;
begin
  foreach t in array array['hunt_invites', 'invite_rsvps', 'invite_email_log'] loop
    execute format('alter table public.%I enable row level security', t);
    -- Edge functions (feed, rsvp, weekly email) read/write across users with the service role.
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- Private bucket for trail-cam photos, stored as <user id>/<photo id>.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trailcam', 'trailcam', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "own trailcam photos read" on storage.objects;
drop policy if exists "own trailcam photos insert" on storage.objects;
drop policy if exists "own trailcam photos update" on storage.objects;
drop policy if exists "own trailcam photos delete" on storage.objects;

create policy "own trailcam photos read" on storage.objects for select to authenticated
  using (bucket_id = 'trailcam' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own trailcam photos insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'trailcam' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own trailcam photos update" on storage.objects for update to authenticated
  using (bucket_id = 'trailcam' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own trailcam photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'trailcam' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- Hunting partners can view photos on hunts they can already see (the hunts policy decides which).
drop policy if exists "shared hunt photos read" on storage.objects;
create policy "shared hunt photos read" on storage.objects for select to authenticated
  using (bucket_id = 'trailcam' and exists (select 1 from public.hunts h where h.photos ? storage.objects.name));
-- ---------------------------------------------------------------- partner sharing
-- An owner shares a hunting place with partners (by invite code). Partners can see the place,
-- its stands, map marks and shot tracks, and the hunts on its stands (who is sitting where);
-- they can add and edit stands and marks there. Trail-cam photos, bucks and settings stay private.
create table if not exists public.place_members (
  place_id uuid not null references public.places on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  email text,
  created_at timestamptz not null default now(),
  primary key (place_id, user_id)
);

create table if not exists public.place_invites (
  code text primary key,
  place_id uuid not null references public.places on delete cascade,
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  expires_at timestamptz not null default now() + interval '14 days',
  created_at timestamptz not null default now()
);

-- True when the signed-in user owns the place or has been invited to it.
-- SECURITY DEFINER so the check itself isn't blocked by the policies that use it.
create or replace function public.can_access_place(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select pid is not null and (
    exists (select 1 from public.places p where p.id = pid and p.user_id = auth.uid())
    or exists (select 1 from public.place_members m where m.place_id = pid and m.user_id = auth.uid())
  );
$$;

create or replace function public.owns_place(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.places p where p.id = pid and p.user_id = auth.uid());
$$;

-- Hunts don't carry a place; they're shared through the stand they were on.
create or replace function public.can_access_stand(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select sid is not null and exists (select 1 from public.stands s where s.id = sid and public.can_access_place(s.place_id));
$$;

-- Join a place with an invite code. Returns the place name.
create or replace function public.accept_place_invite(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare inv public.place_invites; pname text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into inv from public.place_invites where code = upper(trim(p_code));
  if inv is null or inv.expires_at < now() then raise exception 'That invite code is not valid or has expired'; end if;
  select name into pname from public.places where id = inv.place_id;
  if exists (select 1 from public.places where id = inv.place_id and user_id = auth.uid()) then return pname; end if;
  insert into public.place_members (place_id, user_id, email)
  values (inv.place_id, auth.uid(), auth.jwt() ->> 'email')
  on conflict (place_id, user_id) do nothing;
  return pname;
end $$;

revoke all on function public.accept_place_invite(text) from anon;
grant execute on function public.accept_place_invite(text) to authenticated;
grant execute on function public.can_access_place(uuid), public.owns_place(uuid), public.can_access_stand(uuid) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['place_members', 'place_invites'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

drop policy if exists "members read" on public.place_members;
drop policy if exists "owner or self remove" on public.place_members;
create policy "members read" on public.place_members for select to authenticated
  using (user_id = (select auth.uid()) or public.can_access_place(place_id));
create policy "owner or self remove" on public.place_members for delete to authenticated
  using (user_id = (select auth.uid()) or public.owns_place(place_id));

drop policy if exists "owner invites" on public.place_invites;
create policy "owner invites" on public.place_invites for all to authenticated
  using (public.owns_place(place_id)) with check (public.owns_place(place_id) and created_by = (select auth.uid()));

-- Places: partners can see a shared place; only the owner changes or deletes it.
drop policy if exists "own rows" on public.places;
drop policy if exists "shared read" on public.places;
drop policy if exists "own write" on public.places;
create policy "shared read" on public.places for select to authenticated
  using ((select auth.uid()) = user_id or public.can_access_place(id));
create policy "own write" on public.places for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Stands, marks and shot tracks on a shared place: partners can see, add, edit and remove them.
do $$
declare t text;
begin
  foreach t in array array['stands', 'marks', 'tracks'] loop
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('drop policy if exists "own or shared place" on public.%I', t);
    execute format(
      'create policy "own or shared place" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id or public.can_access_place(place_id))
         with check (
           (place_id is null and (select auth.uid()) = user_id)
           or public.can_access_place(place_id)
         )', t);
  end loop;
end $$;

-- Hunts: partners can see hunts on a shared place's stands (who's sitting where); only you write yours.
drop policy if exists "own rows" on public.hunts;
drop policy if exists "shared read" on public.hunts;
drop policy if exists "own write" on public.hunts;
create policy "shared read" on public.hunts for select to authenticated
  using ((select auth.uid()) = user_id or public.can_access_stand(stand_id));
-- A hunt can only be logged on a stand you can see (your own, or one on a place shared with you).
create policy "own write" on public.hunts for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and (stand_id is null or exists (select 1 from public.stands s where s.id = stand_id)));
