"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";

export function Pagination({
  page,
  totalPages,
  baseHref,
  searchParams,
}: {
  page: number;
  totalPages: number;
  baseHref: string;
  searchParams?: Record<string, string>;
}) {
  const t = useTranslations("common");

  if (totalPages <= 1) return null;

  function href(p: number) {
    const params = new URLSearchParams(searchParams);
    params.set("page", String(p));
    return `${baseHref}?${params.toString()}`;
  }

  const pages: (number | "...")[] = [];
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || (i >= page - 1 && i <= page + 1)) {
      pages.push(i);
    } else if (pages[pages.length - 1] !== "...") {
      pages.push("...");
    }
  }

  return (
    <nav className="flex items-center justify-center gap-1 pt-4">
      <Link
        href={href(page - 1)}
        className={cn(
          "inline-flex h-8 w-8 items-center justify-center rounded-lg text-sm transition-colors",
          page <= 1
            ? "pointer-events-none text-slate-300"
            : "text-slate-600 hover:bg-slate-100",
        )}
        aria-disabled={page <= 1}
        tabIndex={page <= 1 ? -1 : undefined}
      >
        <ChevronLeft className="h-4 w-4" />
      </Link>

      {pages.map((p, i) =>
        p === "..." ? (
          <span key={`dots-${i}`} className="px-1 text-sm text-slate-400">
            ...
          </span>
        ) : (
          <Link
            key={p}
            href={href(p)}
            className={cn(
              "inline-flex h-8 w-8 items-center justify-center rounded-lg text-sm font-medium transition-colors",
              p === page
                ? "bg-primary-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100",
            )}
          >
            {p}
          </Link>
        ),
      )}

      <Link
        href={href(page + 1)}
        className={cn(
          "inline-flex h-8 w-8 items-center justify-center rounded-lg text-sm transition-colors",
          page >= totalPages
            ? "pointer-events-none text-slate-300"
            : "text-slate-600 hover:bg-slate-100",
        )}
        aria-disabled={page >= totalPages}
        tabIndex={page >= totalPages ? -1 : undefined}
      >
        <ChevronRight className="h-4 w-4" />
      </Link>
    </nav>
  );
}
