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

const createForUserSchema = z.object({
  profile_id: z.string().uuid(),
  employee_code: z.string().trim().min(1).max(32),
  job_title: optional(100),
  hire_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal(""))
    .transform((v) => v || undefined),
});

/** Links an employee record to an existing user who has none (e.g. the seeded admin). */
export async function createEmployeeForUser(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("employees.create");
  const parsed = createForUserSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };
  const d = parsed.data;

  const admin = createAdminClient();
  const { data: existing } = await admin.from("employees").select("id").eq("profile_id", d.profile_id).maybeSingle();
  if (existing) redirect(`/employees/${existing.id}`);

  const { data: emp, error } = await admin
    .from("employees")
    .insert({ profile_id: d.profile_id, employee_code: d.employee_code, job_title: d.job_title ?? null, hire_date: d.hire_date ?? null })
    .select("id")
    .single();
  if (error || !emp) return { error: error?.code === "23505" ? "employee_code_taken" : "generic" };

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "employee_created",
    entityType: "employees",
    entityId: emp.id,
    newValues: { profile_id: d.profile_id, employee_code: d.employee_code },
  });
  revalidatePath("/employees");
  revalidatePath(`/users/${d.profile_id}`);
  redirect(`/employees/${emp.id}`);
}
