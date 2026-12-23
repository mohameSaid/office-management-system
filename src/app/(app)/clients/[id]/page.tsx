import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { PageHeader, Badge, Card, TableWrap, EmptyState } from "@/components/ui";
import { Users2 } from "lucide-react";

export default async function ClientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("clients.view");
  const { id } = await params;
  const [t, locale] = await Promise.all([getTranslations("clients"), getLocale()]);
  const supabase = await createClient();

  const { data: client } = await supabase.from("clients").select("*").eq("id", id).single();
  if (!client) return <p>Not found</p>;

  const { data: assignments } = await supabase
    .from("client_assignments")
    .select("id, role, start_date, is_active, employee:employees(employee_code, profiles:profiles(full_name_ar, full_name_en))")
    .eq("client_id", id)
    .order("start_date", { ascending: false });

  const name = locale === "ar" ? client.name_ar : client.name_en || client.name_ar;

  return (
    <>
      <PageHeader title={name} />

      <Card className="mb-6 max-w-xl">
        <div className="divide-y divide-slate-100 text-sm">
          {client.contact_person && <div className="flex gap-4 py-3"><span className="w-32 shrink-0 font-medium text-slate-500">{t("contactPerson")}</span><span>{client.contact_person}</span></div>}
          {client.phone && <div className="flex gap-4 py-3"><span className="w-32 shrink-0 font-medium text-slate-500">{t("phone")}</span><span dir="ltr">{client.phone}</span></div>}
          {client.email && <div className="flex gap-4 py-3"><span className="w-32 shrink-0 font-medium text-slate-500">{t("email")}</span><span dir="ltr">{client.email}</span></div>}
          {client.address && <div className="flex gap-4 py-3"><span className="w-32 shrink-0 font-medium text-slate-500">{t("address")}</span><span>{client.address}</span></div>}
          <div className="flex gap-4 py-3">
            <span className="w-32 shrink-0 font-medium text-slate-500">{t("status")}</span>
            <Badge tone={client.status === "active" ? "green" : "slate"}>{client.status === "active" ? (locale === "ar" ? "نشط" : "Active") : (locale === "ar" ? "معطل" : "Inactive")}</Badge>
          </div>
        </div>
      </Card>

      <h2 className="mb-3 text-lg font-semibold text-slate-900">{t("assignments")}</h2>
      {!assignments || assignments.length === 0 ? (
        <EmptyState icon={Users2} title={locale === "ar" ? "لا يوجد تكليفات" : "No assignments"} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{locale === "ar" ? "الموظف" : "Employee"}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("role")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("startDate")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{locale === "ar" ? "الحالة" : "Status"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {assignments.map((a) => {
                const emp = a.employee as unknown as { employee_code: string; profiles: { full_name_ar: string; full_name_en: string | null } } | null;
                const empName = emp?.profiles ? (locale === "ar" ? emp.profiles.full_name_ar : emp.profiles.full_name_en || emp.profiles.full_name_ar) : "-";
                return (
                  <tr key={a.id} className="transition-colors hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-medium">{empName}</td>
                    <td className="px-4 py-3"><Badge tone="blue">{t(`roles.${a.role}`)}</Badge></td>
                    <td className="px-4 py-3 text-slate-600">{a.start_date}</td>
                    <td className="px-4 py-3"><Badge tone={a.is_active ? "green" : "slate"}>{a.is_active ? (locale === "ar" ? "نشط" : "Active") : (locale === "ar" ? "منتهي" : "Ended")}</Badge></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
