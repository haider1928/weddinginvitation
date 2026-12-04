# Umar & Aqsa wedding invitation (Cloudflare Worker + Supabase)

Supabase project `umar-aqsa-wedding` is already created and its tables and dua counters are in place (schema is also in `supabase/schema.sql`).

## Deploy (about 5 minutes)
1. **GitHub**: create a new private repo and upload everything in this folder (Add file > Upload files).
2. **Cloudflare**: Workers & Pages > Create > Import a repository > pick that repo. Build command: leave empty. Deploy command: `npx wrangler deploy`. The Worker name is `umar-aqsa-wedding`, so the link will be `https://umar-aqsa-wedding.<your-subdomain>.workers.dev`.
3. **Secrets** (Worker > Settings > Variables and Secrets > add as *Secret*):
   - `SUPABASE_SERVICE_KEY`: from Supabase dashboard > Project Settings > API Keys > the `service_role` / secret key. Never put it in the HTML or the repo.
   - `IP_SALT`: any long random text.
   - `ADMIN_PASSWORD`: your choice.
4. Put your photos in `public/assets/` (names in `public/assets/README.txt`).
5. Share `/` with guests. Open `/admin.html` yourself.

## How guests are counted
One row per device (random ID kept in the browser). If someone clears their data, the same device fingerprint plus a salted hash of their IP merges them back into one row. Raw IPs are never stored. Two identical phones on one Wi-Fi could rarely be merged.
Location is requested only when a guest taps a map button or confirms they are coming, using the browser's own permission prompt.
