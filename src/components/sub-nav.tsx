"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export type SubNavItem = { href: string; label: string };

/** Tabs for a module's sub-pages. Items are already filtered by permission on the server. */
export function SubNav({ items }: { items: SubNavItem[] }) {
  const pathname = usePathname();
  if (items.length < 2) return null;
  // Longest matching prefix wins, so "/leaves/balances" doesn't also activate "/leaves"
  const active = [...items]
    .sort((a, b) => b.href.length - a.href.length)
    .find((i) => pathname === i.href || pathname.startsWith(i.href + "/"))?.href;

  return (
    <nav className="mb-6 flex flex-wrap gap-1 border-b border-slate-200">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          className={cn(
            "-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors",
            active === i.href
              ? "border-primary-600 text-primary-700"
              : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800",
          )}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
