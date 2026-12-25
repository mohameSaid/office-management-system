"use client";
import { useActionState, useRef } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui";

type State = { error?: string } | undefined;

/** Withdraw a pending request (leave / permission / expense) after a confirmation dialog. */
export function CancelRequestButton({ action, id }: { action: (prev: State, formData: FormData) => Promise<State>; id: string }) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState(action, undefined);
  const dialogRef = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => dialogRef.current?.showModal()}>
        {t("common.withdraw")}
      </Button>
      {state?.error && <span className="ms-2 text-xs text-red-600">{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</span>}
      <dialog ref={dialogRef} className="rounded-xl border border-slate-200 bg-white p-6 shadow-xl backdrop:bg-black/40 backdrop:backdrop-blur-sm">
        <p className="mb-5 text-sm text-slate-600">{t("common.withdrawConfirm")}</p>
        <div className="flex gap-2">
          <form action={formAction}>
            <input type="hidden" name="id" value={id} />
            <Button type="submit" variant="danger" size="sm" onClick={() => dialogRef.current?.close()}>
              {t("common.withdraw")}
            </Button>
          </form>
          <Button type="button" variant="secondary" size="sm" onClick={() => dialogRef.current?.close()}>
            {t("common.cancel")}
          </Button>
        </div>
      </dialog>
    </>
  );
}
