# Migrate Mate – Cancel Flow (Take‑Home)

**Tech**: Next.js (App Router) + TypeScript + Tailwind, Supabase (Postgres + RLS)

## What this implements
- Pixel‑accurate progressive cancellation journey for mobile & desktop.
- Deterministic A/B downsell: first entry uses crypto RNG (50/50) and persists to `cancellations.downsell_variant`; repeat visits reuse assigned variant (no re‑randomize).
- Data writes:
  - `subscriptions.status`: `pending_cancellation` → (accept) `active` or (confirm) `cancelled`
  - `cancellations`: `user_id`, `subscription_id`, `downsell_variant`, `accepted_downsell`, `reason`, `created_at`
- Security: RLS policies, server actions for writes (CSRF‑safe), input sanitization for `reason`, no service key in client.

## Architecture
- **UI**: `src/app/page.tsx` – drives the flow with `step: 'idle'|'offer'|'reason'|'done'|'profile'`. Variant **B** shows $10 off ($25→$15, $29→$19).
- **Server actions**: `src/app/actions.ts`
  - `initializeFlow()` → find latest sub, reuse existing cancellation or create one; mark sub `pending_cancellation`; return `{ variant, priceCents }`.
  - `acceptDownsell()` → set `accepted_downsell`, drop price by 1000 cents, set sub `active`.
  - `submitReason()` → sanitize reason, set on cancellation, set sub `cancelled`.
- **Supabase clients**:
  - `src/lib/supabase.ts` (anon, browser‑safe)
  - `src/lib/supabase-admin.ts` (service role, `server-only`)
- **DB**: `seed.sql` creates `users`, `subscriptions`, `cancellations`, enables RLS, and policies.

## Reproducible Setup
```bash
npm install
# ensure .env.local is filled from .env.example
npm run dev

