import { createClient } from '@supabase/supabase-js';

// Service-role client for scripts that run outside a logged-in browser
// session (this weekly scrape job). Bypasses RLS entirely, so this must
// never be imported from src/ or shipped to the client bundle - it only
// exists under scripts/, run by Node (locally or in GitHub Actions), never
// by Vite.
const url = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceRoleKey) {
  throw new Error(
    'Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY env vars. ' +
      'Set them locally before running a scrape script, or as GitHub Actions secrets in CI.'
  );
}

export const supabaseAdmin = createClient(url, serviceRoleKey, {
  auth: { persistSession: false },
});
