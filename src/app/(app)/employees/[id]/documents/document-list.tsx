"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { uploadDocument, deleteDocument, type DocFormState } from "@/features/employees/document-actions";
import { Alert, Button, Input } from "@/components/ui";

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
        <form action={action} className="space-y-3 rounded-lg border border-slate-200 p-4">
          <h3 className="font-semibold">{t("employees.uploadDocument")}</h3>
          {state?.error && <Alert tone="red">{t(`errors.${state.error}`)}</Alert>}
          <div>
            <label htmlFor="name" className="block text-sm font-medium mb-1">{t("employees.documentName")}</label>
            <Input id="name" name="name" required />
          </div>
          <div>
            <label htmlFor="file" className="block text-sm font-medium mb-1">{t("employees.file")}</label>
            <input id="file" name="file" type="file" required className="block text-sm" />
          </div>
          <input type="hidden" name="employee_id" value={employeeId} />
          <Button type="submit" disabled={pending}>
            {pending ? t("common.saving") : t("employees.upload")}
          </Button>
        </form>
      )}

      {documents.length === 0 ? (
        <p className="text-sm text-slate-500">{t("employees.noDocuments")}</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-start">
              <th className="py-2 text-start">{t("employees.documentName")}</th>
              <th className="py-2 text-start">{t("employees.fileSize")}</th>
              <th className="py-2 text-start">{t("employees.uploadDate")}</th>
              {canManage && <th className="py-2" />}
            </tr>
          </thead>
          <tbody>
            {documents.map((doc) => (
              <tr key={doc.id} className="border-b">
                <td className="py-2">{doc.name}</td>
                <td className="py-2">{doc.file_size ? `${(doc.file_size / 1024).toFixed(1)} KB` : "-"}</td>
                <td className="py-2">{new Date(doc.created_at).toLocaleDateString()}</td>
                {canManage && (
                  <td className="py-2">
                    <form action={deleteDocument}>
                      <input type="hidden" name="doc_id" value={doc.id} />
                      <input type="hidden" name="employee_id" value={employeeId} />
                      <button type="submit" className="text-red-600 hover:underline text-xs">
                        {t("common.delete")}
                      </button>
                    </form>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
