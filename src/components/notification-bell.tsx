import { createClient } from "@/lib/supabase/server";
import { getLocale } from "next-intl/server";
import { Bell } from "lucide-react";
import Link from "next/link";

export async function NotificationBell() {
  const supabase = await createClient();
  const locale = await getLocale();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("is_read", false);

  return (
    <Link href="/notifications" className="relative inline-flex items-center justify-center rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors" title={locale === "ar" ? "الإشعارات" : "Notifications"}>
      <Bell className="h-5 w-5" />
      {(count ?? 0) > 0 && (
        <span className="absolute -top-0.5 -end-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
          {count! > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
