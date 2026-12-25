"use client";

import { useActionState, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { checkIn, checkOut, type FormState } from "@/features/attendance/actions";
import { Alert, Button, Field, Input } from "@/components/ui";

export type CheckInRules = { requirePhoto: boolean; requireGps: boolean; allowRemote: boolean; maxMb: number };

type Geo = { status: "idle" | "locating" | "ok" | "error"; lat?: number; lng?: number };

export function CheckInOutForm({ mode, rules }: { mode: "in" | "out"; rules?: CheckInRules }) {
  const t = useTranslations("attendance");
  const action = mode === "in" ? checkIn : checkOut;
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, undefined);
  const wantsGps = mode === "in" && !!rules?.requireGps;
  const [geo, setGeo] = useState<Geo>({ status: "idle" });

  const locate = () => {
    if (!("geolocation" in navigator)) return setGeo({ status: "error" });
    setGeo({ status: "locating" });
    navigator.geolocation.getCurrentPosition(
      (p) => setGeo({ status: "ok", lat: p.coords.latitude, lng: p.coords.longitude }),
      () => setGeo({ status: "error" }),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  };
  useEffect(() => {
    if (wantsGps) locate();
  }, [wantsGps]);

  return (
    <form action={formAction} className="space-y-3">
      {state?.error && <Alert>{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</Alert>}

      {mode === "in" && rules?.requirePhoto && (
        <Field label={t("photo")} hint={t("photoHint", { mb: rules.maxMb })} required>
          <Input name="photo" type="file" accept="image/*" capture="user" required />
        </Field>
      )}

      {wantsGps && (
        <div className="text-sm">
          {geo.status === "ok" && (
            <>
              <input type="hidden" name="gps_lat" value={geo.lat} />
              <input type="hidden" name="gps_lng" value={geo.lng} />
              <p className="text-emerald-700">{t("locationReady")}</p>
            </>
          )}
          {geo.status === "locating" && <p className="text-slate-500">{t("locating")}</p>}
          {geo.status === "error" && (
            <p className="text-red-600">
              {t("locationFailed")}{" "}
              <button type="button" className="font-medium underline" onClick={locate}>
                {t("retry")}
              </button>
            </p>
          )}
        </div>
      )}

      {mode === "in" && rules?.allowRemote && (
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" name="remote" className="h-4 w-4 rounded border-slate-300" />
          {t("workingRemotely")}
        </label>
      )}

      <Button type="submit" disabled={pending || (wantsGps && geo.status !== "ok")} loading={pending}>
        {mode === "in" ? t("checkIn") : t("checkOut")}
      </Button>
    </form>
  );
}
