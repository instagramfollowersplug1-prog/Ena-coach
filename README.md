# Ena Coach website

Mobile-first React + Vite booking website connected to Supabase.

## Features in this starter
- Public route and departure listing
- Guest booking form (no customer account)
- Optional ticket email address captured with booking
- M-Pesa phone field (does **not** initiate STK push)
- Admin login through Supabase Auth
- Admin trip creation and price editing
- Admin booking list and booking status updates
- WhatsApp contact link to the configured number without displaying it

## 1. Configure Supabase
1. Open your Supabase project: `https://dqpipvblcompzfdjvmcw.supabase.co`
2. Open SQL Editor and run all of `supabase/schema.sql`.
3. In Authentication > Users, create an admin user with an email and strong password.
4. Copy that user's UUID and run this SQL, replacing the placeholder:
   `insert into public.admin_users(user_id) values ('YOUR-USER-UUID');`
5. Copy your Project URL and the full Publishable key from Project Settings > API Keys.

## 2. Add environment variables in Vercel
Add these variables for Production, Preview and Development:
- `VITE_SUPABASE_URL` = your Supabase Project URL
- `VITE_SUPABASE_ANON_KEY` = your full Supabase Publishable key

Do not add a service_role or secret key to Vercel frontend variables.

## 3. Upload to GitHub
Extract this ZIP. In your GitHub repository choose **Add file > Upload files**, upload the files and folders from inside this extracted folder (not the outer folder), then commit to the `main` branch.

Repository: https://github.com/instagramfollowersplug1-prog/Ena-coach

## 4. Deploy on Vercel
1. Open https://vercel.com/new and import `instagramfollowersplug1-prog/Ena-coach`.
2. Framework preset: Vite. Build command: `npm run build`. Output directory: `dist`.
3. Add the two environment variables above before deploying.
4. Deploy. Future commits to `main` will trigger redeployments.

## Important production work still required
This is a deployable first version, not a complete production ticketing/payment platform. It records booking requests but does not yet reserve/decrement seats atomically, send ticket emails, integrate M-Pesa STK Push, issue QR tickets, or provide seat-map selection. Those need secure server-side functions and provider credentials. Do not accept real payments based on the simulated booking flow until these are implemented and tested.
