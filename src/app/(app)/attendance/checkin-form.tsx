"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { checkIn, checkOut, type FormState } from "@/features/attendance/actions";
import { Alert, Button } from "@/components/ui";

export function CheckInOutForm({ mode }: { mode: "in" | "out" }) {
  const t = useTranslations("attendance");
  const action = mode === "in" ? checkIn : checkOut;
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, undefined);

  return (
    <form action={formAction}>
      {state?.error && <Alert className="mb-2">{t(`errors.${state.error}`)}</Alert>}
      <Button type="submit" disabled={pending} loading={pending}>
        {mode === "in" ? t("checkIn") : t("checkOut")}
      </Button>
    </form>
  );
}
