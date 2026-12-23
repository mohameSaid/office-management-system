import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui";
import { ReportViewer } from "./report-viewer";

export default async function ReportsPage() {
  await requirePermission("reports.view");
  const t = await getTranslations("reports");

  return (
    <>
      <PageHeader title={t("title")} />
      <ReportViewer />
    </>
  );
}
