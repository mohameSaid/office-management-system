/**
 * Module sub-pages and the permissions that unlock them (any-of).
 * Used for the tab bar of each module and for the sidebar link target,
 * so a user is never sent to a page they cannot open.
 */
export type ModuleTab = { href: string; labelKey: string; any: string[] };

export const MODULE_TABS: Record<string, ModuleTab[]> = {
  attendance: [
    { href: "/attendance", labelKey: "subnav.myAttendance", any: ["attendance.checkin", "attendance.view_own"] },
    { href: "/attendance/log", labelKey: "subnav.attendanceLog", any: ["attendance.view_all", "attendance.view_team"] },
  ],
  leaves: [
    { href: "/leaves", labelKey: "subnav.myLeaves", any: ["leaves.request", "leaves.view_all", "leaves.view_team"] },
    { href: "/leaves/team", labelKey: "subnav.teamLeaves", any: ["leaves.view_team", "leaves.view_all"] },
    { href: "/leaves/balances", labelKey: "subnav.leaveBalances", any: ["leaves.request", "leaves.view_all", "leaves.view_team", "leaves.manage_balances"] },
    { href: "/leaves/types", labelKey: "subnav.leaveTypes", any: ["leaves.manage_types"] },
  ],
  permissionRequests: [
    { href: "/permission-requests", labelKey: "subnav.myPermissionRequests", any: ["permissions_requests.request"] },
    { href: "/permission-requests/team", labelKey: "subnav.teamPermissionRequests", any: ["permissions_requests.view_team", "permissions_requests.view_all"] },
  ],
  approvals: [
    { href: "/approvals", labelKey: "subnav.approvalQueue", any: ["approvals.act", "approvals.configure"] },
    { href: "/approvals/delegations", labelKey: "subnav.approvalDelegations", any: ["approvals.delegate", "approvals.configure"] },
    { href: "/approvals/configure", labelKey: "subnav.approvalWorkflows", any: ["approvals.configure"] },
  ],
  workproof: [
    { href: "/workproof", labelKey: "subnav.myWorkproof", any: ["workproof.submit"] },
    { href: "/workproof/review", labelKey: "subnav.workproofReview", any: ["workproof.view_team", "workproof.view_all"] },
  ],
  expenses: [
    { href: "/expenses", labelKey: "subnav.myExpenses", any: ["expenses.submit"] },
    { href: "/expenses/review", labelKey: "subnav.expenseReview", any: ["expenses.view_all", "expenses.view_team"] },
    { href: "/expenses/types", labelKey: "subnav.expenseTypes", any: ["expenses.configure"] },
  ],
};

export function allowedTabs(module: string, perms: string[]): ModuleTab[] {
  return (MODULE_TABS[module] ?? []).filter((t) => t.any.some((k) => perms.includes(k)));
}

/** First tab of a module the user may open, or null when none. */
export function firstAllowedHref(module: string, perms: string[]): string | null {
  return allowedTabs(module, perms)[0]?.href ?? null;
}
