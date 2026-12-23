import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission, getMyPermissions } from "@/lib/auth/session";
import { PageHeader, Badge, EmptyState, TableWrap, Button } from "@/components/ui";
import { Users2 } from "lucide-react";

export default async function ClientsPage() {
  await requirePermission("clients.view");
  const [t, locale, perms] = await Promise.all([getTranslations("clients"), getLocale(), getMyPermissions()]);
  const supabase = await createClient();
  const canManage = perms.includes("clients.manage");

  const { data: clients } = await supabase
    .from("clients")
    .select("id, name_ar, name_en, contact_person, phone, status")
    .order("created_at", { ascending: false });

  return (
    <>
      <PageHeader title={t("title")} actions={canManage ? (
          <Link href="/clients/new">
            <Button>{t("newClient")}</Button>
          </Link>
        ) : undefined} />

      {!clients || clients.length === 0 ? (
        <EmptyState icon={Users2} title={t("noClients")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{locale === "ar" ? "الاسم" : "Name"}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("contactPerson")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("phone")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {clients.map((c) => (
                <tr key={c.id} className="transition-colors hover:bg-slate-50/50">
                  <td className="px-4 py-3">
                    <Link href={`/clients/${c.id}`} className="font-medium text-primary-600 hover:text-primary-700">
                      {locale === "ar" ? c.name_ar : c.name_en || c.name_ar}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{c.contact_person ?? "-"}</td>
                  <td className="px-4 py-3 text-slate-600" dir="ltr">{c.phone ?? "-"}</td>
                  <td className="px-4 py-3"><Badge tone={c.status === "active" ? "green" : "slate"}>{c.status === "active" ? (locale === "ar" ? "نشط" : "Active") : (locale === "ar" ? "معطل" : "Inactive")}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
