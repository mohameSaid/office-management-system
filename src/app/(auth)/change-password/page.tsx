import { redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/auth/session";
import { ChangePasswordForm } from "./change-password-form";

export default async function ChangePasswordPage() {
  const profile = await getSessionProfile();
  if (!profile) redirect("/login");
  return <ChangePasswordForm />;
}
