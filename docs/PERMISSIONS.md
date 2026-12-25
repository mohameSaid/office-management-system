# Permissions Matrix

Default role permissions as seeded by `supabase/migrations/0001_full_schema.sql`
and `0003_department_managers.sql`. Roles and their permissions can be changed
from **Roles & Permissions** in the app; this table shows the defaults.

## Roles

| Key                  | Arabic            | English            | Scope |
|----------------------|-------------------|--------------------|-------|
| `admin`              | مدير النظام       | Admin              | Everything. Fallback approver for any step that resolves to nobody. |
| `hr`                 | الموارد البشرية   | HR                 | All employees, salaries, leave setup, payroll. |
| `manager`            | مدير              | Manager            | Their direct and indirect reports (`employees.manager_id`). |
| `department_manager` | مدير القسم        | Department Manager | Members of the departments they manage (`departments.manager_id`). Monitors and approves; no HR records, salaries or payroll. |
| `employee`           | موظف              | Employee           | Their own records. |

### Team scope

Every `*.view_team` permission is scoped by `my_team_ids()`: the user's direct
and indirect reports **plus** the members of every active department they
manage (never themselves). A Manager who is also assigned as a department
manager sees both groups.

### Department managers and roles

Assigning a department manager (Departments → open a department → Edit) keeps
roles in step automatically, and both changes are written to the audit log:

- a user with the **Employee** role who is assigned becomes **Department Manager**;
- a **Department Manager** who no longer manages any active department reverts to **Employee**;
- Admin, HR, Manager and custom roles are never changed.

### Approval routing

The default leave, expense and permission workflows start with the
**department manager** step. If the requester's department has no manager, or
the requester *is* the manager, the step goes to the Admins instead. Nobody can
approve their own request. The `manager` step type (direct line manager) is
still available for custom workflows.

## Permission Matrix

| Permission | Module | Description | Admin | HR | Manager | Dept. Manager | Employee |
|---|---|---|:---:|:---:|:---:|:---:|:---:|
| `users.view` | users | View users | ✅ | ✅ |  |  |  |
| `users.create` | users | Create users | ✅ |  |  |  |  |
| `users.update` | users | Update users | ✅ |  |  |  |  |
| `users.deactivate` | users | Activate / deactivate users | ✅ |  |  |  |  |
| `users.reset_password` | users | Reset user passwords | ✅ |  |  |  |  |
| `roles.manage` | roles | Manage roles and permissions | ✅ |  |  |  |  |
| `settings.view` | settings | View system settings | ✅ |  |  |  |  |
| `settings.update` | settings | Change system settings | ✅ |  |  |  |  |
| `audit.view` | audit | View the audit log | ✅ |  |  |  |  |
| `employees.view_all` | employees | View all employees | ✅ | ✅ |  |  |  |
| `employees.view_team` | employees | View team employees | ✅ |  | ✅ | ✅ |  |
| `employees.create` | employees | Create employees | ✅ | ✅ |  |  |  |
| `employees.update` | employees | Update employees | ✅ | ✅ |  |  |  |
| `employees.view_salary` | employees | View salaries | ✅ | ✅ |  |  |  |
| `employees.manage_salary` | employees | Manage salaries | ✅ | ✅ |  |  |  |
| `attendance.checkin` | attendance | Check in / out | ✅ | ✅ | ✅ | ✅ | ✅ |
| `attendance.view_own` | attendance | View own attendance | ✅ | ✅ | ✅ | ✅ | ✅ |
| `attendance.view_team` | attendance | View team attendance | ✅ |  | ✅ | ✅ |  |
| `attendance.view_all` | attendance | View all attendance | ✅ | ✅ |  |  |  |
| `attendance.edit` | attendance | Edit attendance records | ✅ | ✅ |  |  |  |
| `leaves.request` | leaves | Request leave | ✅ | ✅ | ✅ | ✅ | ✅ |
| `leaves.view_team` | leaves | View team leaves | ✅ |  | ✅ | ✅ |  |
| `leaves.view_all` | leaves | View all leaves | ✅ | ✅ |  |  |  |
| `leaves.manage_types` | leaves | Manage leave types | ✅ | ✅ |  |  |  |
| `leaves.manage_balances` | leaves | Manage leave balances | ✅ | ✅ |  |  |  |
| `permissions_requests.request` | leaves | Request short permission | ✅ | ✅ | ✅ | ✅ | ✅ |
| `permissions_requests.view_all` | leaves | View all permission requests | ✅ | ✅ |  |  |  |
| `approvals.act` | approvals | Act on approvals | ✅ | ✅ | ✅ | ✅ |  |
| `approvals.configure` | approvals | Configure approval workflows | ✅ |  |  |  |  |
| `approvals.delegate` | approvals | Delegate approvals | ✅ |  | ✅ | ✅ |  |
| `clients.view` | clients | View clients | ✅ | ✅ | ✅ | ✅ | ✅ |
| `clients.manage` | clients | Manage clients | ✅ |  | ✅ |  |  |
| `assignments.manage` | clients | Manage assignments | ✅ |  | ✅ |  |  |
| `workproof.submit` | workproof | Submit daily work proof | ✅ | ✅ | ✅ | ✅ | ✅ |
| `workproof.view_team` | workproof | View team work proof | ✅ |  | ✅ | ✅ |  |
| `workproof.view_all` | workproof | View all work proof | ✅ | ✅ |  |  |  |
| `expenses.submit` | expenses | Submit expenses | ✅ | ✅ | ✅ | ✅ | ✅ |
| `expenses.view_all` | expenses | View all expenses | ✅ | ✅ |  |  |  |
| `expenses.approve` | expenses | Approve expenses | ✅ |  |  |  |  |
| `expenses.configure` | expenses | Configure expense types | ✅ |  |  |  |  |
| `payroll.view` | payroll | View payroll | ✅ | ✅ |  |  |  |
| `payroll.run` | payroll | Run payroll calculation | ✅ | ✅ |  |  |  |
| `payroll.approve` | payroll | Approve payroll | ✅ | ✅ |  |  |  |
| `payroll.close` | payroll | Close payroll month | ✅ | ✅ |  |  |  |
| `payroll.adjust` | payroll | Create payroll adjustments | ✅ | ✅ |  |  |  |
| `payroll.configure` | payroll | Configure payroll rules | ✅ |  |  |  |  |
| `reports.view` | reports | View reports | ✅ | ✅ | ✅ | ✅ |  |
| `reports.export` | reports | Export reports | ✅ | ✅ | ✅ | ✅ |  |
| `notifications.configure` | notifications | Configure notifications | ✅ |  |  |  |  |
| `permissions_requests.view_team` | leaves | View team permission requests | ✅ |  | ✅ | ✅ |  |
| `expenses.view_team` | expenses | View team expenses | ✅ |  | ✅ | ✅ |  |

**Totals:** admin = 51, hr = 29, manager = 19, department_manager = 17, employee = 7 (of 51)

## Notes

- New permissions are **not** granted to Admin automatically: the `0001` cross join ran once. Every migration that adds permissions grants them to `admin` explicitly (see `0003`).
- The `admin` role is **immutable**: calling `set_role_permissions('admin', ...)` raises an exception.
- Permissions with `is_locked = true` cannot be removed from any role that has them (enforced at the application level).
- Individual permission overrides can be added per user via the `user_permission_overrides` table (grant or revoke).
- Row-level security is the second layer: pages and server actions check permissions first, and the database only returns rows the user may see.
- Users can't change their own role, active flag or password flag through the API: since `0002`, `profiles` only allows self-updates of the name, locale and avatar columns.
