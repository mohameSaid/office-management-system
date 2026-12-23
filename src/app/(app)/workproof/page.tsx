import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { PageHeader, EmptyState, TableWrap } from "@/components/ui";
import { ClipboardCheck } from "lucide-react";
import { WorkProofForm } from "./workproof-form";

export default async function WorkProofPage() {
  const actor = await requirePermission("workproof.submit");
  const [t, locale] = await Promise.all([getTranslations("workproof"), getLocale()]);
  const supabase = await createClient();

  const { data: clients } = await supabase.from("clients").select("id, name_ar, name_en").eq("status", "active");
  const { data: employee } = await supabase.from("employees").select("id").eq("profile_id", actor.id).maybeSingle();

  let entries: { id: string; date: string; hours: number; description: string; client: { name_ar: string; name_en: string | null } | null }[] = [];
  if (employee) {
    const { data } = await supabase
      .from("work_proof_entries")
      .select("id, date, hours, description, client:clients(name_ar, name_en)")
      .eq("employee_id", employee.id)
      .order("date", { ascending: false })
      .limit(50);
    entries = (data ?? []) as unknown as typeof entries;
  }

  return (
    <>
      <PageHeader title={t("title")} />

      <div className="mb-6 max-w-xl">
        <WorkProofForm clients={(clients ?? []).map((c) => ({ id: c.id, name: locale === "ar" ? c.name_ar : c.name_en || c.name_ar }))} />
      </div>

      {entries.length === 0 ? (
        <EmptyState icon={ClipboardCheck} title={t("noEntries")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("date")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("client")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("hours")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("description")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((e) => (
                <tr key={e.id} className="transition-colors hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium">{e.date}</td>
                  <td className="px-4 py-3 text-slate-600">{e.client ? (locale === "ar" ? e.client.name_ar : e.client.name_en || e.client.name_ar) : "-"}</td>
                  <td className="px-4 py-3 text-slate-600">{e.hours}</td>
                  <td className="px-4 py-3 text-slate-600 max-w-[300px] truncate">{e.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
