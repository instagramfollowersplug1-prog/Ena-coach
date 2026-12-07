
-- Ena Coach database setup. Run in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  origin text not null,
  destination text not null,
  departure_time text not null,
  travel_days text not null default 'Daily',
  bus_name text,
  total_seats integer not null default 45 check (total_seats > 0),
  price numeric(10,2) not null check (price >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  booking_ref text not null unique default ('ENA-' || upper(substr(encode(gen_random_bytes(5),'hex'),1,8))),
  trip_id uuid not null references public.trips(id),
  travel_date date not null,
  departure_time text not null,
  passenger_name text not null,
  phone text not null,
  email text,
  seats integer not null check (seats between 1 and 10),
  mpesa_phone text not null,
  total_amount numeric(10,2) not null check (total_amount >= 0),
  status text not null default 'pending' check (status in ('pending','confirmed','cancelled')),
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
alter table public.trips enable row level security;
alter table public.bookings enable row level security;

create or replace function public.is_ena_admin()
returns boolean language sql stable security definer
set search_path = public
as $$ select exists(select 1 from public.admin_users where user_id = auth.uid()); $$;

drop policy if exists "Public can view active trips" on public.trips;
create policy "Public can view active trips" on public.trips for select using (is_active = true or public.is_ena_admin());

drop policy if exists "Admins manage trips" on public.trips;
create policy "Admins manage trips" on public.trips for all using (public.is_ena_admin()) with check (public.is_ena_admin());

drop policy if exists "Public can create bookings" on public.bookings;
create policy "Public can create bookings" on public.bookings for insert with check (
  status = 'pending' and seats between 1 and 10 and total_amount >= 0
);

drop policy if exists "Admins view and manage bookings" on public.bookings;
create policy "Admins view and manage bookings" on public.bookings for all using (public.is_ena_admin()) with check (public.is_ena_admin());

drop policy if exists "Admins can view own admin record" on public.admin_users;
create policy "Admins can view own admin record" on public.admin_users for select using (user_id = auth.uid());

-- After creating your admin account in Supabase Authentication > Users,
-- replace THE_AUTH_USER_UUID below and run this insert:
-- insert into public.admin_users(user_id) values ('THE_AUTH_USER_UUID');

-- Optional starter routes. Edit/delete these in the admin dashboard.
insert into public.trips(origin,destination,departure_time,travel_days,bus_name,total_seats,price)
select 'Nairobi','Mombasa','20:00','Daily','Ena Coach',45,1500
where not exists (select 1 from public.trips);
