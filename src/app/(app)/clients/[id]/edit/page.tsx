import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { must } from "@/lib/supabase/query";
import { localName } from "@/lib/utils";
import { PageHeader } from "@/components/ui";
import { ClientForm } from "../../client-form";

export default async function EditClientPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("clients.manage");
  const [{ id }, t, locale, supabase] = await Promise.all([params, getTranslations("clients"), getLocale(), createClient()]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const client = must(
    await supabase.from("clients").select("id, name_ar, name_en, contact_person, phone, email, address, notes").eq("id", id).maybeSingle(),
    "client",
  );
  if (!client) notFound();
  return (
    <>
      <PageHeader title={`${t("edit")} — ${localName(client, locale)}`} />
      <ClientForm client={client} />
    </>
  );
}
