import { Bell } from "lucide-react";
import Link from "next/link";

/** Unread count comes from the layout's session context (no extra query). */
export function NotificationBell({ count, title }: { count: number; title: string }) {
  return (
    <Link href="/notifications" className="relative inline-flex items-center justify-center rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900" title={title}>
      <Bell className="h-5 w-5" />
      {count > 0 && (
        <span className="absolute -top-0.5 -end-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
