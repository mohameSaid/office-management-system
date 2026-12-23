# Permissions Matrix

This document describes the default role-permission assignments seeded by `supabase/migrations/0002_seed.sql`. The admin role automatically receives **all** permissions and cannot be modified via `set_role_permissions()`.

## Roles

| Key        | Arabic             | English   |
|------------|-------------------|-----------|
| `admin`    | مدير النظام       | Admin     |
| `manager`  | مدير              | Manager   |
| `hr`       | الموارد البشرية   | HR        |
| `employee` | موظف              | Employee  |

## Permission Matrix

| Permission Key                      | Module        | Admin | Manager | HR  | Employee |
|-------------------------------------|---------------|:-----:|:-------:|:---:|:--------:|
| `users.view`                        | users         | ✅    |         | ✅  |          |
| `users.create`                      | users         | ✅    |         |     |          |
| `users.update`                      | users         | ✅    |         |     |          |
| `users.deactivate`                  | users         | ✅    |         |     |          |
| `users.reset_password`              | users         | ✅    |         |     |          |
| `roles.manage`                      | roles         | ✅    |         |     |          |
| `settings.view`                     | settings      | ✅    |         |     |          |
| `settings.update`                   | settings      | ✅    |         |     |          |
| `audit.view`                        | audit         | ✅    |         |     |          |
| `employees.view_all`                | employees     | ✅    |         | ✅  |          |
| `employees.view_team`               | employees     | ✅    | ✅      |     |          |
| `employees.create`                  | employees     | ✅    |         | ✅  |          |
| `employees.update`                  | employees     | ✅    |         | ✅  |          |
| `employees.view_salary`             | employees     | ✅    |         | ✅  |          |
| `employees.manage_salary`           | employees     | ✅    |         | ✅  |          |
| `attendance.checkin`                | attendance    | ✅    | ✅      | ✅  | ✅       |
| `attendance.view_own`               | attendance    | ✅    | ✅      | ✅  | ✅       |
| `attendance.view_team`              | attendance    | ✅    | ✅      |     |          |
| `attendance.view_all`               | attendance    | ✅    |         | ✅  |          |
| `attendance.edit`                   | attendance    | ✅    |         | ✅  |          |
| `leaves.request`                    | leaves        | ✅    | ✅      | ✅  | ✅       |
| `leaves.view_team`                  | leaves        | ✅    | ✅      |     |          |
| `leaves.view_all`                   | leaves        | ✅    |         | ✅  |          |
| `leaves.manage_types`               | leaves        | ✅    |         | ✅  |          |
| `leaves.manage_balances`            | leaves        | ✅    |         | ✅  |          |
| `permissions_requests.request`      | leaves        | ✅    | ✅      | ✅  | ✅       |
| `permissions_requests.view_all`     | leaves        | ✅    |         | ✅  |          |
| `approvals.act`                     | approvals     | ✅    | ✅      | ✅  |          |
| `approvals.configure`               | approvals     | ✅    |         |     |          |
| `approvals.delegate`                | approvals     | ✅    | ✅      |     |          |
| `clients.view`                      | clients       | ✅    | ✅      | ✅  |          |
| `clients.manage`                    | clients       | ✅    | ✅      |     |          |
| `assignments.manage`                | clients       | ✅    | ✅      |     |          |
| `workproof.submit`                  | workproof     | ✅    | ✅      | ✅  | ✅       |
| `workproof.view_team`               | workproof     | ✅    | ✅      |     |          |
| `workproof.view_all`                | workproof     | ✅    |         | ✅  |          |
| `expenses.submit`                   | expenses      | ✅    | ✅      | ✅  | ✅       |
| `expenses.view_all`                 | expenses      | ✅    |         | ✅  |          |
| `expenses.approve`                  | expenses      | ✅    |         |     |          |
| `expenses.configure`                | expenses      | ✅    |         |     |          |
| `payroll.view`                      | payroll       | ✅    |         | ✅  |          |
| `payroll.run`                       | payroll       | ✅    |         | ✅  |          |
| `payroll.approve`                   | payroll       | ✅    |         |     |          |
| `payroll.close`                     | payroll       | ✅    |         |     |          |
| `payroll.adjust`                    | payroll       | ✅    |         |     |          |
| `payroll.configure`                 | payroll       | ✅    |         |     |          |
| `reports.view`                      | reports       | ✅    | ✅      | ✅  |          |
| `reports.export`                    | reports       | ✅    |         | ✅  |          |
| `notifications.configure`           | notifications | ✅    |         |     |          |

**Totals:** Admin = 48 (all), Manager = 16, HR = 26, Employee = 6

## Notes

- The `admin` role receives all permissions via a cross join — when new permissions are added, admin automatically gets them.
- The `admin` role is **immutable**: calling `set_role_permissions('admin', ...)` raises an exception.
- Permissions with `is_locked = true` cannot be removed from any role that has them (enforced at the application level).
- Individual permission overrides can be added per-user via the `user_permission_overrides` table (grant or revoke).
