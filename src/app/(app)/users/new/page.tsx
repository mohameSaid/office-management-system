import { requirePermission } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { NewUserForm } from "./new-user-form";

export default async function NewUserPage() {
  await requirePermission("users.create");
  const supabase = await createClient();
  const { data: roles } = await supabase.from("roles").select("id, key, name_ar, name_en").order("created_at");
  return <NewUserForm roles={roles ?? []} />;
}
