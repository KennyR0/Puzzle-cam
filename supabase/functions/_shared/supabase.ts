import { createClient } from "npm:@supabase/supabase-js@2.95.3";

export function createAdminClient() {
  const secretKeysRaw = Deno.env.get("SUPABASE_SECRET_KEYS");
  const secretKeys = secretKeysRaw ? JSON.parse(secretKeysRaw) : {};
  const secretKey = secretKeys.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const projectUrl = Deno.env.get("SUPABASE_URL");

  if (!projectUrl || !secretKey) {
    throw new Error("Faltan SUPABASE_URL o la clave secreta de Supabase.");
  }

  return createClient(projectUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
