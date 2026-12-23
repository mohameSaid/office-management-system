import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error("Missing URL or KEY");
  process.exit(1);
}

console.log("URL:", url);
console.log("KEY starts with:", key.substring(0, 20) + "...");

const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

async function main() {
  // Check roles table
  const { data: roles, error: rolesErr } = await admin.from("roles").select("*");
  console.log("\n--- Roles ---");
  if (rolesErr) console.error("Error:", rolesErr.message, rolesErr.code, rolesErr.hint);
  else console.log("Found:", roles?.length ?? 0, "rows", JSON.stringify(roles, null, 2));

  // Check if tables exist
  const tables = ["roles", "permissions", "profiles", "employees", "settings"];
  for (const t of tables) {
    const { count, error } = await admin.from(t).select("*", { count: "exact", head: true });
    if (error) console.log(`Table ${t}: ERROR - ${error.message}`);
    else console.log(`Table ${t}: ${count} rows`);
  }
}

main().catch(console.error);
