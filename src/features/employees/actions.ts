"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePermission } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";

export type FormState = { error?: string } | undefined;

const optional = (max: number) =>
  z.string().trim().max(max).optional().transform((v) => (v ? v : undefined));

const updateSchema = z.object({
  id: z.string().uuid(),
  job_title: optional(100),
  department_id: z.string().uuid().optional().or(z.literal("")),
  manager_id: z.string().uuid().optional().or(z.literal("")),
  phone: optional(32),
  national_id: optional(32),
  address: optional(255),
  birth_date: optional(10),
  employment_type: z.enum(["full_time", "part_time", "contract", "intern"]),
  status: z.enum(["active", "on_leave", "terminated"]),
  notes: optional(1000),
});

export async function updateEmployee(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("employees.update");
  const parsed = updateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };
  const d = parsed.data;

  const admin = createAdminClient();

  const { data: before } = await admin.from("employees").select("*").eq("id", d.id).single();
  if (!before) return { error: "generic" };

  const { error: err } = await admin.from("employees").update({
    job_title: d.job_title ?? null,
    department_id: d.department_id || null,
    manager_id: d.manager_id || null,
    phone: d.phone ?? null,
    national_id: d.national_id ?? null,
    address: d.address ?? null,
    birth_date: d.birth_date ?? null,
    employment_type: d.employment_type,
    status: d.status,
    notes: d.notes ?? null,
  }).eq("id", d.id);
  if (err) return { error: "generic" };

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "employee_updated",
    entityType: "employees",
    entityId: d.id,
  });
  revalidatePath("/employees");
  redirect(`/employees/${d.id}?ok=1`);
}
