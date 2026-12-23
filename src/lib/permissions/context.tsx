"use client";
import { createContext, useContext, type ReactNode } from "react";

const PermissionsContext = createContext<string[]>([]);

export function PermissionsProvider({
  permissions,
  children,
}: {
  permissions: string[];
  children: ReactNode;
}) {
  return (
    <PermissionsContext.Provider value={permissions}>
      {children}
    </PermissionsContext.Provider>
  );
}

export function usePermissions() {
  return useContext(PermissionsContext);
}

export function Can({
  permission,
  children,
  fallback = null,
}: {
  permission: string | string[];
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const perms = usePermissions();
  const keys = Array.isArray(permission) ? permission : [permission];
  return keys.some((k) => perms.includes(k)) ? <>{children}</> : <>{fallback}</>;
}
