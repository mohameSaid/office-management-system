"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { editAttendance, type FormState } from "@/features/attendance/actions";
import { Alert, Button, Field, Input, Select } from "@/components/ui";

const STATUSES = ["present", "late", "absent", "half_day", "remote", "holiday", "weekend"] as const;

type Props = {
  /** Fixed employee (editing a row) or a pick list (adding a record). */
  employeeId?: string;
  employees?: { id: string; label: string }[];
  date: string;
  checkIn?: string;
  checkOut?: string;
  status?: string;
  notes?: string | null;
};

/** Times are office-local wall-clock times (HH:MM); the server converts them. */
export function AttendanceEditForm({ employeeId, employees, date, checkIn, checkOut, status, notes }: Props) {
  const t = useTranslations("attendance");
  const tc = useTranslations("common");
  const [state, action, pending] = useActionState<FormState, FormData>(editAttendance, undefined);
  return (
    <form action={action} className="space-y-3">
      {state?.error && <Alert tone="red">{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</Alert>}
      <div className="grid gap-3 sm:grid-cols-2">
        {employeeId ? (
          <input type="hidden" name="employee_id" value={employeeId} />
        ) : (
          <Field label={tc("employee")} required>
            <Select name="employee_id" required defaultValue="">
              <option value="" disabled>—</option>
              {(employees ?? []).map((e) => (
                <option key={e.id} value={e.id}>{e.label}</option>
              ))}
            </Select>
          </Field>
        )}
        {employeeId ? (
          <input type="hidden" name="date" value={date} />
        ) : (
          <Field label={t("date")} required>
            <Input name="date" type="date" required defaultValue={date} dir="ltr" />
          </Field>
        )}
        <Field label={t("checkInTime")}>
          <Input name="check_in" type="time" defaultValue={checkIn ?? ""} dir="ltr" />
        </Field>
        <Field label={t("checkOutTime")}>
          <Input name="check_out" type="time" defaultValue={checkOut ?? ""} dir="ltr" />
        </Field>
        <Field label={t("status")} required>
          <Select name="status" defaultValue={status ?? "present"}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{t(`statuses.${s}`)}</option>
            ))}
          </Select>
        </Field>
        <Field label={t("notes")}>
          <Input name="notes" maxLength={500} defaultValue={notes ?? ""} />
        </Field>
      </div>
      <Button type="submit" size="sm" disabled={pending} loading={pending}>{tc("save")}</Button>
    </form>
  );
}
