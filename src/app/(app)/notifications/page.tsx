import { getLocale, getTranslations } from "next-intl/server";
import { Bell } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { must } from "@/lib/supabase/query";
import { getOfficeTimezone } from "@/lib/settings/get-setting";
import { markAsRead, openNotification } from "@/features/notifications/actions";
import { PageHeader, EmptyState, Card, Button } from "@/components/ui";
import { MarkAllReadButton } from "./mark-all-read-button";

export default async function NotificationsPage() {
  const user = await requireUser();
  const [t, locale, tz, supabase] = await Promise.all([getTranslations("notifications"), getLocale(), getOfficeTimezone(), createClient()]);

  const items =
    must(
      await supabase
        .from("notifications")
        .select("id, title_ar, title_en, body_ar, body_en, link, is_read, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(100),
      "notifications",
    ) ?? [];
  const hasUnread = items.some((n) => !n.is_read);
  const fmt = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-US", { dateStyle: "medium", timeStyle: "short", timeZone: tz });

  return (
    <>
      <PageHeader title={t("title")} actions={hasUnread ? <MarkAllReadButton /> : undefined} />

      {items.length === 0 ? (
        <EmptyState icon={Bell} title={t("empty")} />
      ) : (
        <div className="space-y-2">
          {items.map((n) => {
            const body = locale === "ar" ? n.body_ar : n.body_en || n.body_ar;
            return (
              <Card key={n.id} className={`flex items-start gap-3 ${!n.is_read ? "border-s-4 border-s-primary-500 bg-primary-50/30" : ""}`}>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm ${!n.is_read ? "font-semibold text-slate-900" : "text-slate-700"}`}>
                    {locale === "ar" ? n.title_ar : n.title_en || n.title_ar}
                  </p>
                  {body && <p className="mt-1 text-xs text-slate-500">{body}</p>}
                  <p className="mt-1 text-xs text-slate-400">{fmt.format(new Date(n.created_at))}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {n.link && (
                    <form action={openNotification}>
                      <input type="hidden" name="id" value={n.id} />
                      <Button type="submit" variant="ghost" size="sm" className="text-primary-600">{t("view")}</Button>
                    </form>
                  )}
                  {!n.is_read && (
                    <form action={markAsRead}>
                      <input type="hidden" name="id" value={n.id} />
                      <Button type="submit" variant="ghost" size="sm">{t("markRead")}</Button>
                    </form>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
