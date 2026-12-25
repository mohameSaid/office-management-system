"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requirePermission, requireUser } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";

export type DocFormState = { error?: string } | undefined;

export async function uploadDocument(_prev: DocFormState, formData: FormData): Promise<DocFormState> {
  const actor = await requirePermission("employees.update");
  const employeeId = z.string().uuid().safeParse(formData.get("employee_id"));
  const file = formData.get("file");
  const name = z.string().trim().min(1).max(200).safeParse(formData.get("name"));

  if (!employeeId.success || !name.success) return { error: "invalid_input" };
  if (!(file instanceof File) || file.size === 0) return { error: "invalid_input" };
  if (file.size > 10 * 1024 * 1024) return { error: "file_too_large" };

  const admin = createAdminClient();
  const ext = file.name.split(".").pop() ?? "bin";
  const storagePath = `${employeeId.data}/${crypto.randomUUID()}.${ext}`;

  const { error: uploadErr } = await admin.storage
    .from("employee-documents")
    .upload(storagePath, file, { upsert: false });
  if (uploadErr) {
    console.error("Storage upload error:", uploadErr);
    return { error: "generic" };
  }

  const { error: dbErr } = await admin.from("employee_documents").insert({
    employee_id: employeeId.data,
    name: name.data,
    file_path: storagePath,
    file_size: file.size,
    mime_type: file.type || null,
    uploaded_by: actor.id,
  });
  if (dbErr) {
    await admin.storage.from("employee-documents").remove([storagePath]);
    console.error("Document insert error:", dbErr);
    return { error: "generic" };
  }

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "document_uploaded",
    entityType: "employee_documents",
    entityId: employeeId.data,
    newValues: { name: name.data, file_path: storagePath },
  });
  revalidatePath(`/employees/${employeeId.data}`);
  return undefined;
}

export async function getDocumentDownloadUrl(docId: string): Promise<{ url?: string; error?: string }> {
  await requireUser();
  const id = z.string().uuid().safeParse(docId);
  if (!id.success) return { error: "invalid_input" };

  // Read the row through RLS first: it decides whether this user may see the
  // document (HR, the employee's manager, or the employee). Only then sign the
  // URL with the service role (the bucket is private).
  const supabase = await createClient();
  const { data: doc } = await supabase
    .from("employee_documents")
    .select("file_path")
    .eq("id", id.data)
    .maybeSingle();
  if (!doc) return { error: "forbidden" };

  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from("employee-documents")
    .createSignedUrl(doc.file_path, 300);
  if (error || !data) return { error: "generic" };
  return { url: data.signedUrl };
}

export async function deleteDocument(formData: FormData) {
  const actor = await requirePermission("employees.update");
  const docId = z.string().uuid().parse(formData.get("doc_id"));
  const employeeId = z.string().uuid().parse(formData.get("employee_id"));

  const admin = createAdminClient();
  const { data: doc } = await admin
    .from("employee_documents")
    .select("file_path, name")
    .eq("id", docId)
    .single();
  if (!doc) return;

  await admin.storage.from("employee-documents").remove([doc.file_path]);
  await admin.from("employee_documents").delete().eq("id", docId);

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "document_deleted",
    entityType: "employee_documents",
    entityId: employeeId,
    oldValues: { name: doc.name, file_path: doc.file_path },
  });
  revalidatePath(`/employees/${employeeId}`);
}
