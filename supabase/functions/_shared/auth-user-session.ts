import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

/**
 * A real session for an auth user whose identity the caller has already
 * proven another way (a signed Telegram payload, a texted code).
 *
 * Spends a one-time link for the user's own address, so neither the address
 * nor any password is rewritten. Nothing is mailed. Null on any failure.
 */
export async function sessionForUser(admin: SupabaseClient, userId: string) {
  const { data: found } = await admin.auth.admin.getUserById(userId);
  const email = found?.user?.id === userId ? found.user.email : null;
  if (!email) return null;
  const { data: link, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  const tokenHash = link?.properties?.hashed_token;
  if (error || !tokenHash) {
    console.error("sessionForUser: generateLink failed", error);
    return null;
  }
  const anon = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    auth: { persistSession: false },
  });
  const { data, error: verifyError } = await anon.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
  if (verifyError || data?.session?.user?.id !== userId) {
    console.error("sessionForUser: sign-in failed", verifyError);
    return null;
  }
  return data.session;
}
