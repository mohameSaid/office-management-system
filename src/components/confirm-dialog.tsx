"use client";
import { useRef } from "react";
import { Button } from "@/components/ui";

export function ConfirmForm({
  message,
  confirmLabel,
  cancelLabel,
  variant = "danger",
  action,
  hiddenInputs,
  children,
}: {
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  variant?: "danger" | "secondary";
  action: (formData: FormData) => void;
  hiddenInputs: Record<string, string>;
  children: React.ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  return (
    <>
      <Button type="button" variant={variant} size="sm" onClick={() => dialogRef.current?.showModal()}>
        {children}
      </Button>
      <dialog
        ref={dialogRef}
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-xl backdrop:bg-black/40 backdrop:backdrop-blur-sm"
      >
        <p className="mb-5 text-sm text-slate-600">{message}</p>
        <div className="flex gap-2">
          <form action={action}>
            {Object.entries(hiddenInputs).map(([name, value]) => (
              <input key={name} type="hidden" name={name} value={value} />
            ))}
            <Button type="submit" variant="danger" size="sm" onClick={() => dialogRef.current?.close()}>
              {confirmLabel}
            </Button>
          </form>
          <Button type="button" variant="secondary" size="sm" onClick={() => dialogRef.current?.close()}>
            {cancelLabel}
          </Button>
        </div>
      </dialog>
    </>
  );
}
