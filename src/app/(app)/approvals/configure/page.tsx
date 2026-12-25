import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { must } from "@/lib/supabase/query";
import { displayName, one } from "@/lib/utils";
import { PageHeader, Card, Badge } from "@/components/ui";
import { WorkflowEditor } from "./workflow-editor";

export default async function ApprovalConfigurePage() {
  await requirePermission("approvals.configure");
  const [t, tc, locale, supabase] = await Promise.all([getTranslations("approvals"), getTranslations("common"), getLocale(), createClient()]);

  const [workflows, roles, people] = await Promise.all([
    supabase.from("approval_workflows").select("*").order("entity_type").then((r) => must(r, "workflows") ?? []),
    supabase.from("roles").select("key, name_ar, name_en").order("name_en").then((r) => r.data ?? []),
    supabase
      .from("employees")
      .select("id, employee_code, profile:profiles(full_name_ar, full_name_en)")
      .neq("status", "terminated")
      .order("employee_code")
      .then((r) => r.data ?? []),
  ]);
  const roleOptions = roles.map((r) => ({ value: r.key, label: locale === "ar" ? r.name_ar : r.name_en }));
  const peopleOptions = people.map((p) => ({
    value: p.id,
    label: `${displayName(one(p.profile as unknown as { full_name_ar: string; full_name_en: string | null } | null), locale)} (${p.employee_code})`,
  }));

  return (
    <>
      <PageHeader title={t("configure")} />
      <div className="max-w-4xl space-y-4">
        {workflows.map((wf) => (
          <Card key={wf.id}>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-slate-900">{locale === "ar" ? wf.name_ar : wf.name_en}</h3>
                <p className="text-xs text-slate-500">{t.has(`entities.${wf.entity_type}`) ? t(`entities.${wf.entity_type}`) : wf.entity_type}</p>
              </div>
              <Badge tone={wf.is_active ? "green" : "slate"}>{wf.is_active ? tc("active") : tc("inactive")}</Badge>
            </div>
            <WorkflowEditor
              workflowId={wf.id}
              initialSteps={(Array.isArray(wf.steps) ? wf.steps : []) as never[]}
              isActive={wf.is_active}
              roles={roleOptions}
              people={peopleOptions}
            />
          </Card>
        ))}
      </div>
    </>
  );
}
