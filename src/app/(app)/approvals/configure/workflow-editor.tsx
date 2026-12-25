"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { updateWorkflow, type FormState } from "@/features/approvals/actions";
import { Alert, Button, Select } from "@/components/ui";

type Step = { type: "department_manager" | "manager" | "role" | "specific_user"; role_key?: string; user_id?: string };
type Option = { value: string; label: string };

const TYPES: Step["type"][] = ["department_manager", "manager", "role", "specific_user"];

export function WorkflowEditor({
  workflowId,
  initialSteps,
  isActive,
  roles,
  people,
}: {
  workflowId: string;
  initialSteps: Step[];
  isActive: boolean;
  roles: Option[];
  people: Option[];
}) {
  const t = useTranslations("approvals");
  const te = useTranslations("errors");
  const tc = useTranslations("common");
  const [state, action, pending] = useActionState<FormState, FormData>(updateWorkflow, undefined);
  const [steps, setSteps] = useState<Step[]>(initialSteps.length ? initialSteps : [{ type: "department_manager" }]);

  const update = (i: number, patch: Partial<Step>) => setSteps((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: -1 | 1) =>
    setSteps((s) => {
      const n = [...s];
      [n[i], n[i + d]] = [n[i + d], n[i]];
      return n;
    });
  const valid = steps.length > 0 && steps.every((s) => (s.type !== "role" || s.role_key) && (s.type !== "specific_user" || s.user_id));
  // Only send the fields each step type uses
  const payload = steps.map((s, i) => ({
    step: i + 1,
    type: s.type,
    ...(s.type === "role" ? { role_key: s.role_key } : {}),
    ...(s.type === "specific_user" ? { user_id: s.user_id } : {}),
  }));

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={workflowId} />
      <input type="hidden" name="steps" value={JSON.stringify(payload)} />
      {state?.error && <Alert tone="red">{te.has(state.error) ? te(state.error) : te("generic")}</Alert>}
      {state?.ok && <Alert tone="green">{tc("saved")}</Alert>}

      {steps.map((s, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
          <span className="w-16 font-medium text-slate-600">{t("stepN", { n: i + 1 })}</span>
          <Select value={s.type} onChange={(e) => update(i, { type: e.target.value as Step["type"] })} className="w-48" aria-label={t("stepType")}>
            {TYPES.map((type) => (
              <option key={type} value={type}>{t(`stepTypes.${type}`)}</option>
            ))}
          </Select>
          {s.type === "role" && (
            <Select value={s.role_key ?? ""} onChange={(e) => update(i, { role_key: e.target.value })} className="w-44" aria-label={t("role")}>
              <option value="" disabled>—</option>
              {roles.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </Select>
          )}
          {s.type === "specific_user" && (
            <Select value={s.user_id ?? ""} onChange={(e) => update(i, { user_id: e.target.value })} className="w-56" aria-label={t("specificUser")}>
              <option value="" disabled>—</option>
              {people.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </Select>
          )}
          <div className="ms-auto flex gap-1">
            <Button type="button" size="sm" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("moveUp")}>
              <ArrowUp className="h-4 w-4" />
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={i === steps.length - 1} onClick={() => move(i, 1)} aria-label={t("moveDown")}>
              <ArrowDown className="h-4 w-4" />
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={steps.length === 1} onClick={() => setSteps((x) => x.filter((_, j) => j !== i))} aria-label={tc("delete")}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ))}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" size="sm" variant="secondary" disabled={steps.length >= 10} onClick={() => setSteps((s) => [...s, { type: "role", role_key: "hr" }])}>
          <Plus className="h-4 w-4" />
          {t("addStep")}
        </Button>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <select name="is_active" defaultValue={String(isActive)} className="rounded-lg border border-slate-200 px-2 py-1.5 text-sm">
            <option value="true">{tc("active")}</option>
            <option value="false">{tc("inactive")}</option>
          </select>
        </label>
        <Button type="submit" size="sm" disabled={pending || !valid} loading={pending}>{tc("save")}</Button>
      </div>
      <p className="text-xs text-slate-500">{t("fallbackHint")}</p>
    </form>
  );
}
