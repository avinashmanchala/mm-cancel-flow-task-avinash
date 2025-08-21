// src/lib/supabase-admin.ts
// Server-only Supabase client (SERVICE ROLE). Never import in client components.

import "server-only";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY!;

export const supabaseAdmin = createClient(url, serviceRole, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// Extra safeguard: if ever bundled client-side, throw an error
if (typeof window !== "undefined") {
  throw new Error("supabaseAdmin must never be loaded in the browser.");
}
