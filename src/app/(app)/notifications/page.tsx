import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { PageHeader, EmptyState, Card } from "@/components/ui";
import { Bell } from "lucide-react";
import { MarkAllReadButton } from "./mark-all-read-button";

export default async function NotificationsPage() {
  await requireUser();
  const [t, locale] = await Promise.all([getTranslations("notifications"), getLocale()]);
  const supabase = await createClient();

  const { data: notifications } = await supabase
    .from("notifications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  const items = notifications ?? [];
  const hasUnread = items.some((n) => !n.is_read);

  return (
    <>
      <div className="flex items-center justify-between mb-6">
        <PageHeader title={t("title")} />
        {hasUnread && <MarkAllReadButton />}
      </div>

      {items.length === 0 ? (
        <EmptyState icon={Bell} title={t("empty")} />
      ) : (
        <div className="space-y-2">
          {items.map((n) => (
            <Card key={n.id} className={`flex items-start gap-3 ${!n.is_read ? "border-s-4 border-s-primary-500 bg-primary-50/30" : ""}`}>
              <div className="flex-1 min-w-0">
                <p className={`text-sm ${!n.is_read ? "font-semibold text-slate-900" : "text-slate-700"}`}>
                  {locale === "ar" ? n.title_ar : n.title_en}
                </p>
                {(locale === "ar" ? n.body_ar : n.body_en) && (
                  <p className="text-xs text-slate-500 mt-1">{locale === "ar" ? n.body_ar : n.body_en}</p>
                )}
                <p className="text-xs text-slate-400 mt-1">{new Date(n.created_at).toLocaleString(locale === "ar" ? "ar-EG" : "en-US")}</p>
              </div>
              {n.link && (
                <a href={n.link} className="text-xs text-primary-600 hover:underline shrink-0">{t("view")}</a>
              )}
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
