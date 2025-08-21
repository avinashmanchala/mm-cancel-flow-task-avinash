"use server";

import { supabaseAdmin } from "../lib/supabase-admin";
import { randomBytes } from "crypto";

type Variant = "A" | "B";

// Mock user from seed.sql
const MOCK_USER_ID = "550e8400-e29b-41d4-a716-446655440001";

export async function initializeFlow() {
  // 1) Get latest subscription for this user
  const { data: sub, error: subErr } = await supabaseAdmin
    .from("subscriptions")
    .select("*")
    .eq("user_id", MOCK_USER_ID)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (subErr) throw new Error(subErr.message);
  if (!sub) throw new Error("No subscription found for user.");

  // 2) Reuse existing cancellation (never re-randomize)
  const { data: existing, error: exErr } = await supabaseAdmin
    .from("cancellations")
    .select("*")
    .eq("subscription_id", sub.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (exErr) throw new Error(exErr.message);

  let variant: Variant;
  if (existing) {
    variant = existing.downsell_variant as Variant;
  } else {
    // 3) First entry → secure 50/50 split
    const b = randomBytes(1)[0];
    variant = b % 2 === 0 ? "A" : "B";

    // Mark subscription pending & insert cancellation row
    const up = await supabaseAdmin
      .from("subscriptions")
      .update({ status: "pending_cancellation", updated_at: new Date().toISOString() })
      .eq("id", sub.id);
    if (up.error) throw new Error(up.error.message);

    const ins = await supabaseAdmin
      .from("cancellations")
      .insert({
        user_id: MOCK_USER_ID,
        subscription_id: sub.id,
        downsell_variant: variant,
      })
      .select()
      .single();
    if (ins.error) throw new Error(ins.error.message);
  }

  return { variant, priceCents: sub.monthly_price as number };
}

export async function acceptDownsell() {
  // Load user sub
  const { data: sub } = await supabaseAdmin
    .from("subscriptions")
    .select("*")
    .eq("user_id", MOCK_USER_ID)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!sub) return { ok: false, message: "No subscription." };

  // Mark cancellation accepted
  const { data: c } = await supabaseAdmin
    .from("cancellations")
    .select("*")
    .eq("subscription_id", sub.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (c) {
    await supabaseAdmin.from("cancellations").update({ accepted_downsell: true }).eq("id", c.id);
  }

  // Apply $10 off & set status active
  const discounted = Math.max(0, (sub.monthly_price ?? 0) - 1000);
  await supabaseAdmin
    .from("subscriptions")
    .update({ monthly_price: discounted, status: "active", updated_at: new Date().toISOString() })
    .eq("id", sub.id);

  return { ok: true };
}

export async function submitReason(fd: FormData) {
  const raw = (fd.get("reason") ?? "").toString().trim();
  if (!raw) return { ok: false, message: "Please pick a reason." };
  const reason = raw.replace(/[<>]/g, "").slice(0, 280); // sanitize

  const { data: sub } = await supabaseAdmin
    .from("subscriptions")
    .select("*")
    .eq("user_id", MOCK_USER_ID)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!sub) return { ok: false, message: "No subscription." };

  const { data: c } = await supabaseAdmin
    .from("cancellations")
    .select("*")
    .eq("subscription_id", sub.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!c) return { ok: false, message: "No open cancellation." };

  await supabaseAdmin.from("cancellations").update({ reason }).eq("id", c.id);
  await supabaseAdmin
    .from("subscriptions")
    .update({ status: "cancelled", updated_at: new Date().toISOString() })
    .eq("id", sub.id);

  return { ok: true };
}
