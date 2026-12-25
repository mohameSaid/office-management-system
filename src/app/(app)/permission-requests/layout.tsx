import { ModuleTabs } from "@/components/module-tabs";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ModuleTabs module="permissionRequests" />
      {children}
    </>
  );
}
