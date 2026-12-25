import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyPermissions, requirePermission } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui";
import { DocumentList } from "./document-list";

export default async function EmployeeDocumentsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("employees.view_all", "employees.view_team");
  const { id } = await params;
  const [t, perms] = await Promise.all([getTranslations(), getMyPermissions()]);

  const supabase = await createClient();
  const [{ data: employee }, { data: docs }] = await Promise.all([
    supabase.from("employees").select("id, employee_code").eq("id", id).maybeSingle(),
    supabase
      .from("employee_documents")
      .select("id, name, file_size, mime_type, created_at")
      .eq("employee_id", id)
      .order("created_at", { ascending: false }),
  ]);
  if (!employee) notFound();

  const canManage = perms.includes("employees.update");

  return (
    <>
      <PageHeader title={`${t("employees.documents")} — ${employee.employee_code}`} />
      <DocumentList
        employeeId={id}
        documents={docs ?? []}
        canManage={canManage}
      />
    </>
  );
}
