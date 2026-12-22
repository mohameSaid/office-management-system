import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Card } from "@/components/ui";

export default async function ForbiddenPage() {
  const t = await getTranslations("common");
  return (
    <Card title={t("forbiddenTitle")}>
      <p className="mb-3 text-sm">{t("forbiddenText")}</p>
      <Link href="/dashboard" className="text-sm text-indigo-600 underline">{t("backToDashboard")}</Link>
    </Card>
  );
}
