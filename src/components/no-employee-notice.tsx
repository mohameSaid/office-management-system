import { getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui";

/** Shown on self-service pages when the signed-in user has no linked employee record. */
export async function NoEmployeeNotice() {
  const t = await getTranslations("common");
  return (
    <Alert tone="amber" className="mb-6">
      {t("noEmployeeRecord")}
    </Alert>
  );
}
