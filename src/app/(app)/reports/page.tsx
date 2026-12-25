import { getLocale, getTranslations } from "next-intl/server";
import { getMyPermissions, requirePermission } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { localName } from "@/lib/utils";
import { PageHeader } from "@/components/ui";
import { ReportViewer } from "./report-viewer";

export default async function ReportsPage() {
  await requirePermission("reports.view");
  const [t, locale, permissions, supabase] = await Promise.all([getTranslations("reports"), getLocale(), getMyPermissions(), createClient()]);
  const canPayroll = permissions.includes("payroll.view") || permissions.includes("payroll.run");

  const [periodsRes, departmentsRes] = await Promise.all([
    canPayroll
      ? supabase.from("payroll_periods").select("id, month, year").order("year", { ascending: false }).order("month", { ascending: false }).limit(36)
      : Promise.resolve({ data: [] as { id: string; month: number; year: number }[] }),
    supabase.from("departments").select("id, name_ar, name_en").eq("is_active", true).order("name_en"),
  ]);
  const periods = periodsRes.data ?? [];
  const departments = (departmentsRes.data ?? []).map((d) => ({ id: d.id, name: localName(d, locale) }));

  return (
    <>
      <PageHeader title={t("title")} />
      <ReportViewer canExport={permissions.includes("reports.export")} canPayroll={canPayroll} periods={periods} departments={departments} />
    </>
  );
}
