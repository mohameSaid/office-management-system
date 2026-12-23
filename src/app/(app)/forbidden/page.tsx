import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Card, Button } from "@/components/ui";
import { ShieldOff } from "lucide-react";

export default async function ForbiddenPage() {
  const t = await getTranslations("common");
  return (
    <div className="flex items-center justify-center py-20">
      <Card className="max-w-md text-center">
        <div className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-full bg-red-50">
          <ShieldOff className="h-7 w-7 text-red-500" />
        </div>
        <h2 className="mb-2 text-lg font-semibold text-slate-900">{t("forbiddenTitle")}</h2>
        <p className="mb-5 text-sm text-slate-500">{t("forbiddenText")}</p>
        <Link href="/dashboard">
          <Button variant="secondary">{t("backToDashboard")}</Button>
        </Link>
      </Card>
    </div>
  );
}
