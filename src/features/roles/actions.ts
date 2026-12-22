"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";

export async function saveRolePermissions(formData: FormData) {
  await requirePermission("roles.manage");
  const supabase = await createClient();

  const { data: roles } = await supabase.from("roles").select("id, key");
  for (const role of roles ?? []) {
    if (role.key === "admin") continue; // immutable
    const ids = formData.getAll(`role_${role.id}`).map(String);
    const { error } = await supabase.rpc("set_role_permissions", { p_role_id: role.id, p_permission_ids: ids });
    if (error) redirect("/roles?error=1");
  }
  revalidatePath("/roles");
  redirect("/roles?saved=1");
}
