import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Users2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requirePermission, getMyPermissions } from "@/lib/auth/session";
import { must } from "@/lib/supabase/query";
import { displayName, localName, one } from "@/lib/utils";
import { toggleClientStatus, removeAssignment } from "@/features/clients/actions";
import { PageHeader, Badge, Button, Card, TableWrap, EmptyState } from "@/components/ui";
import { AssignEmployeeForm } from "./assign-form";

type Named = { full_name_ar: string; full_name_en: string | null };

export default async function ClientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("clients.view");
  const [{ id }, t, tc, locale, perms, supabase] = await Promise.all([
    params,
    getTranslations("clients"),
    getTranslations("common"),
    getLocale(),
    getMyPermissions(),
    createClient(),
  ]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const canManage = perms.includes("clients.manage");
  const canAssign = perms.includes("assignments.manage");

  const [clientRes, assignmentsRes, peopleRes] = await Promise.all([
    supabase.from("clients").select("id, name_ar, name_en, contact_person, phone, email, address, notes, status").eq("id", id).maybeSingle(),
    supabase
      .from("client_assignments")
      .select("id, role, start_date, end_date, is_active, employee:employees(employee_code, profile:profiles(full_name_ar, full_name_en))")
      .eq("client_id", id)
      .order("is_active", { ascending: false })
      .order("start_date", { ascending: false }),
    canAssign
      ? supabase
          .from("employees")
          .select("id, employee_code, profile:profiles(full_name_ar, full_name_en)")
          .in("status", ["active", "on_leave"])
          .order("employee_code")
          .limit(1000)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const client = must(clientRes, "client");
  if (!client) notFound();
  const assignments = must(assignmentsRes, "client assignments") ?? [];
  const people = (must(peopleRes, "employees") ?? []).map((e) => {
    const emp = e as unknown as { id: string; employee_code: string; profile: Named | Named[] | null };
    return { id: emp.id, label: `${displayName(one(emp.profile), locale)} (${emp.employee_code})` };
  });

  const row = (label: string, value: React.ReactNode) => (
    <div className="flex gap-4 py-3">
      <span className="w-32 shrink-0 font-medium text-slate-500">{label}</span>
      <span>{value}</span>
    </div>
  );

  return (
    <>
      <PageHeader
        title={localName(client, locale)}
        actions={
          canManage ? (
            <>
              <form action={toggleClientStatus}>
                <input type="hidden" name="id" value={client.id} />
                <Button type="submit" variant="secondary">{client.status === "active" ? t("deactivate") : t("activate")}</Button>
              </form>
              <Link href={`/clients/${client.id}/edit`}>
                <Button>{t("edit")}</Button>
              </Link>
            </>
          ) : undefined
        }
      />

      <Card className="mb-6 max-w-xl">
        <div className="divide-y divide-slate-100 text-sm">
          {client.contact_person && row(t("contactPerson"), client.contact_person)}
          {client.phone && row(t("phone"), <span dir="ltr">{client.phone}</span>)}
          {client.email && row(t("email"), <span dir="ltr">{client.email}</span>)}
          {client.address && row(t("address"), client.address)}
          {client.notes && row(t("notes"), <span className="whitespace-pre-line">{client.notes}</span>)}
          {row(
            t("status"),
            <Badge tone={client.status === "active" ? "green" : "slate"}>{client.status === "active" ? tc("active") : tc("inactive")}</Badge>,
          )}
        </div>
      </Card>

      <h2 className="mb-3 text-lg font-semibold text-slate-900">{t("assignments")}</h2>
      {canAssign && (
        <Card className="mb-4">
          <h3 className="mb-3 text-sm font-semibold text-slate-700">{t("assignEmployee")}</h3>
          <AssignEmployeeForm clientId={client.id} people={people} />
        </Card>
      )}
      {assignments.length === 0 ? (
        <EmptyState icon={Users2} title={t("noAssignments")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("employee")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("role")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("startDate")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("endDate")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{tc("status")}</th>
                {canAssign && <th className="px-4 py-3" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {assignments.map((a) => {
                const emp = one(a.employee as unknown as { employee_code: string; profile: Named | Named[] | null } | null);
                return (
                  <tr key={a.id} className="transition-colors hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-medium">
                      {displayName(one(emp?.profile), locale)}
                      {emp && <span className="ms-2 text-xs text-slate-400">{emp.employee_code}</span>}
                    </td>
                    <td className="px-4 py-3"><Badge tone="blue">{t(`roles.${a.role}`)}</Badge></td>
                    <td className="px-4 py-3 text-slate-600">{a.start_date}</td>
                    <td className="px-4 py-3 text-slate-600">{a.end_date ?? "-"}</td>
                    <td className="px-4 py-3">
                      <Badge tone={a.is_active ? "green" : "slate"}>{a.is_active ? tc("active") : t("ended")}</Badge>
                    </td>
                    {canAssign && (
                      <td className="px-4 py-3 text-end">
                        {a.is_active && (
                          <form action={removeAssignment}>
                            <input type="hidden" name="id" value={a.id} />
                            <input type="hidden" name="client_id" value={client.id} />
                            <Button type="submit" variant="ghost" size="sm">{t("remove")}</Button>
                          </form>
                        )}
                      </td>
                    )}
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
