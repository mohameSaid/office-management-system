import { getRequestConfig } from "next-intl/server";
import { cookies } from "next/headers";

export default getRequestConfig(async () => {
  const stored = (await cookies()).get("locale")?.value;
  const locale = stored === "en" ? "en" : "ar";
  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
