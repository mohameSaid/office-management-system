"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { generateReport, type ReportResult } from "@/features/reports/actions";
import { Button, Input, Select, Field, Card, Alert, TableWrap } from "@/components/ui";

const REPORT_TYPES = ["attendance", "leave", "payroll", "expense", "roster"] as const;

export function ReportViewer() {
  const t = useTranslations("reports");
  const [type, setType] = useState<string>("");
  const [params, setParams] = useState<Record<string, string>>({});
  const [result, setResult] = useState<ReportResult | null>(null);
  const [pending, startTransition] = useTransition();

  const run = () => {
    if (!type) return;
    startTransition(async () => {
      const r = await generateReport(type, params);
      setResult(r);
    });
  };

  const downloadCsv = () => {
    if (!result || "error" in result) return;
    const blob = new Blob(["﻿" + result.csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `report-${type}-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-end gap-4">
          <Field label={t("reportType")}>
            <Select value={type} onChange={(e) => { setType(e.target.value); setResult(null); }}>
              <option value="">{t("selectType")}</option>
              {REPORT_TYPES.map((rt) => (
                <option key={rt} value={rt}>{t(`types.${rt}`)}</option>
              ))}
            </Select>
          </Field>

          {(type === "attendance" || type === "expense") && (
            <>
              <Field label={t("startDate")}>
                <Input type="date" value={params.startDate ?? ""} onChange={(e) => setParams({ ...params, startDate: e.target.value })} />
              </Field>
              <Field label={t("endDate")}>
                <Input type="date" value={params.endDate ?? ""} onChange={(e) => setParams({ ...params, endDate: e.target.value })} />
              </Field>
            </>
          )}

          {type === "leave" && (
            <Field label={t("year")}>
              <Input type="number" min={2020} max={2099} value={params.year ?? new Date().getFullYear()} onChange={(e) => setParams({ ...params, year: e.target.value })} />
            </Field>
          )}

          {type === "payroll" && (
            <Field label={t("periodId")}>
              <Input placeholder="UUID" value={params.periodId ?? ""} onChange={(e) => setParams({ ...params, periodId: e.target.value })} />
            </Field>
          )}

          <Button onClick={run} disabled={pending || !type}>{pending ? t("generating") : t("generate")}</Button>
        </div>
      </Card>

      {result && "error" in result && <Alert tone="red">{result.error}</Alert>}

      {result && "rows" in result && result.rows.length > 0 && (
        <>
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">{result.rows.length} {t("rows")}</p>
            <Button variant="ghost" size="sm" onClick={downloadCsv}>{t("exportCsv")}</Button>
          </div>
          <TableWrap>
            <table className="w-full text-sm">
              <thead className="bg-slate-50/80">
                <tr>
                  {Object.keys(result.rows[0]).map((h) => (
                    <th key={h} className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{h.replace(/_/g, " ")}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {result.rows.map((row, i) => (
                  <tr key={i} className="transition-colors hover:bg-slate-50/50">
                    {Object.values(row).map((v, j) => (
                      <td key={j} className="px-4 py-3 text-slate-600">{v ?? "—"}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </>
      )}

      {result && "rows" in result && result.rows.length === 0 && (
        <p className="text-center text-sm text-slate-500 py-8">{t("noData")}</p>
      )}
    </div>
  );
}
