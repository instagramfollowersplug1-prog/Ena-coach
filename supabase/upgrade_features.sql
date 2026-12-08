
-- Ena Coach: Database performance upgrade
-- Safe to run alongside the existing schema.sql

create index if not exists idx_trips_active
on public.trips (is_active);

create index if not exists idx_trips_route
on public.trips (origin, destination);

create index if not exists idx_bookings_trip_date
on public.bookings (trip_id, travel_date);

create index if not exists idx_bookings_status
on public.bookings (status);

create index if not exists idx_bookings_created
on public.bookings (created_at desc);

-- Ensure database tables have Row Level Security enabled
alter table public.trips enable row level security;
alter table public.bookings enable row level security;
alter table public.admin_users enable row level security;
