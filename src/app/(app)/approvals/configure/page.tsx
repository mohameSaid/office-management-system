import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { PageHeader, Card, Badge } from "@/components/ui";

export default async function ApprovalConfigurePage() {
  await requirePermission("approvals.configure");
  const [t, locale] = await Promise.all([getTranslations("approvals"), getLocale()]);
  const supabase = await createClient();

  const { data: workflows } = await supabase
    .from("approval_workflows")
    .select("*")
    .order("entity_type");

  return (
    <>
      <PageHeader title={t("configure")} />
      <div className="max-w-3xl space-y-4">
        {(workflows ?? []).map((wf) => {
          const steps = (wf.steps as { step: number; type: string; role_key?: string }[]) ?? [];
          return (
            <Card key={wf.id}>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-semibold text-slate-900">
                  {locale === "ar" ? wf.name_ar : wf.name_en}
                </h3>
                <Badge tone={wf.is_active ? "green" : "slate"}>
                  {wf.is_active ? (locale === "ar" ? "نشط" : "Active") : (locale === "ar" ? "معطل" : "Inactive")}
                </Badge>
              </div>
              <p className="mb-2 text-xs text-slate-500">{wf.entity_type}</p>
              <div className="space-y-2">
                {steps.map((s) => (
                  <div key={s.step} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                    <Badge tone="blue">{t("stepN", { n: s.step })}</Badge>
                    <span className="text-slate-700">
                      {s.type === "manager" ? t("manager") : s.type === "role" ? `${t("role")}: ${s.role_key}` : t("specificUser")}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
