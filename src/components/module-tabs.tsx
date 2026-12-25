import { getTranslations } from "next-intl/server";
import { getMyPermissions } from "@/lib/auth/session";
import { allowedTabs } from "@/lib/nav/modules";
import { SubNav } from "./sub-nav";

/** Server wrapper: permission-filtered, translated tabs for a module. */
export async function ModuleTabs({ module }: { module: string }) {
  const [t, perms] = await Promise.all([getTranslations(), getMyPermissions()]);
  return <SubNav items={allowedTabs(module, perms).map((tab) => ({ href: tab.href, label: t(tab.labelKey) }))} />;
}
