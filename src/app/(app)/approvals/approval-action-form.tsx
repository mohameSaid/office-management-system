"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { actOnApproval, type FormState } from "@/features/approvals/actions";
import { Button, Input } from "@/components/ui";

export function ApprovalActionForm({ requestId }: { requestId: string }) {
  const t = useTranslations("approvals");
  const te = useTranslations("errors");
  const [state, action, pending] = useActionState<FormState, FormData>(actOnApproval, undefined);

  return (
    <form action={action} className="space-y-1">
      <div className="flex items-center gap-2">
        <input type="hidden" name="request_id" value={requestId} />
        <Input name="comment" placeholder={t("comment")} className="w-32 text-xs" maxLength={500} />
        <Button type="submit" name="action" value="approve" size="sm" disabled={pending} loading={pending}>
          {t("approve")}
        </Button>
        <Button type="submit" name="action" value="reject" size="sm" variant="ghost" disabled={pending}>
          {t("reject")}
        </Button>
      </div>
      {state?.error && <p className="text-xs text-red-600">{te.has(state.error) ? te(state.error) : te("generic")}</p>}
    </form>
  );
}
