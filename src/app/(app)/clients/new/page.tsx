import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui";
import { ClientForm } from "../client-form";

export default async function NewClientPage() {
  await requirePermission("clients.manage");
  const t = await getTranslations("clients");

  return (
    <>
      <PageHeader title={t("new")} />
      <ClientForm />
    </>
  );
}
