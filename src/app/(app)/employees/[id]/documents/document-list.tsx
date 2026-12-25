"use client";

import { useActionState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { uploadDocument, deleteDocument, getDocumentDownloadUrl, type DocFormState } from "@/features/employees/document-actions";
import { Alert, Button, Card, Field, Input, TableWrap, EmptyState } from "@/components/ui";
import { Download, FileText, Trash2 } from "lucide-react";

type Doc = { id: string; name: string; file_size: number | null; mime_type: string | null; created_at: string };

export function DocumentList({
  employeeId,
  documents,
  canManage,
}: {
  employeeId: string;
  documents: Doc[];
  canManage: boolean;
}) {
  const t = useTranslations();
  const [state, action, pending] = useActionState<DocFormState, FormData>(uploadDocument, undefined);

  return (
    <div className="max-w-3xl space-y-6">
      {canManage && (
        <Card title={t("employees.uploadDocument")}>
          <form action={action} className="space-y-4">
            {state?.error && <Alert tone="red">{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</Alert>}
            <Field label={t("employees.documentName")} required>
              <Input name="name" required />
            </Field>
            <Field label={t("employees.file")} required>
              <input
                name="file"
                type="file"
                required
                className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 file:me-3 file:rounded-md file:border-0 file:bg-primary-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary-700 hover:file:bg-primary-100"
              />
            </Field>
            <input type="hidden" name="employee_id" value={employeeId} />
            <Button type="submit" disabled={pending} loading={pending}>
              {t("employees.upload")}
            </Button>
          </form>
        </Card>
      )}

      {documents.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={t("employees.noDocuments")}
        />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("employees.documentName")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("employees.fileSize")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("employees.uploadDate")}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {documents.map((doc) => (
                <tr key={doc.id} className="transition-colors hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium">{doc.name}</td>
                  <td className="px-4 py-3 text-slate-600">{doc.file_size ? `${(doc.file_size / 1024).toFixed(1)} KB` : "-"}</td>
                  <td className="px-4 py-3 text-slate-600">{new Date(doc.created_at).toLocaleDateString()}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <DownloadButton docId={doc.id} label={t("employees.download")} />
                      {canManage && (
                        <form action={deleteDocument}>
                          <input type="hidden" name="doc_id" value={doc.id} />
                          <input type="hidden" name="employee_id" value={employeeId} />
                          <button type="submit" className="inline-flex items-center gap-1 text-xs font-medium text-red-600 transition-colors hover:text-red-700">
                            <Trash2 className="h-3 w-3" />
                            {t("common.delete")}
                          </button>
                        </form>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </div>
  );
}

function DownloadButton({ docId, label }: { docId: string; label: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await getDocumentDownloadUrl(docId);
          if (result.url) window.open(result.url, "_blank");
        })
      }
      className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 transition-colors hover:text-primary-700 disabled:opacity-50"
    >
      <Download className="h-3 w-3" />
      {label}
    </button>
  );
}
