"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { markAllRead } from "@/features/notifications/actions";
import { Button } from "@/components/ui";

export function MarkAllReadButton() {
  const [pending, startTransition] = useTransition();
  const t = useTranslations("notifications");

  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() => startTransition(() => markAllRead())}
    >
      {t("markAllRead")}
    </Button>
  );
}
