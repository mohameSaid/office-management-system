/* Creates the first Admin user. Run: npm run seed:admin */
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const username = (process.env.INITIAL_ADMIN_USERNAME ?? "admin").toLowerCase();
const password = process.env.INITIAL_ADMIN_PASSWORD;
const domain = process.env.AUTH_EMAIL_DOMAIN ?? "users.internal";

if (!url || !key || !password) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY or INITIAL_ADMIN_PASSWORD in .env.local");
  process.exit(1);
}

const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

async function main() {
  const { data: existing } = await admin.from("profiles").select("id").eq("username", username).maybeSingle();
  if (existing) {
    console.log(`User "${username}" already exists. Nothing to do.`);
    return;
  }
  const { data: role, error: roleErr } = await admin.from("roles").select("id").eq("key", "admin").single();
  if (roleErr || !role) throw new Error("Admin role not found. Did you run the migrations?");

  const { data: created, error } = await admin.auth.admin.createUser({
    email: `${username}@${domain}`,
    password,
    email_confirm: true,
    user_metadata: { username },
  });
  if (error || !created.user) throw error ?? new Error("createUser failed");

  const { error: pErr } = await admin.from("profiles").insert({
    id: created.user.id,
    username,
    full_name_ar: "مدير النظام",
    full_name_en: "System Administrator",
    role_id: role.id,
    must_change_password: true,
  });
  if (pErr) {
    await admin.auth.admin.deleteUser(created.user.id);
    throw pErr;
  }
  console.log(`Admin "${username}" created. You will be asked to change the password on first login.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
