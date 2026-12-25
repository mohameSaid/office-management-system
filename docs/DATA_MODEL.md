# Data Model (Phase 1)

This document describes the Phase 1 database schema defined in `supabase/migrations/0001_core.sql`.

## Entity Relationship Diagram

```
┌─────────────┐       ┌──────────────────┐       ┌──────────────┐
│   roles     │──1:N──│    profiles       │──1:1──│  auth.users  │
│             │       │                  │       │              │
│ id (PK)     │       │ id (PK/FK)       │       │              │
│ key (UQ)    │       │ username (UQ)    │       │              │
│ name_ar     │       │ full_name_ar     │       │              │
│ name_en     │       │ full_name_en     │       │              │
│ is_system   │       │ role_id (FK)     │       │              │
└──────┬──────┘       │ preferred_locale │       └──────────────┘
       │              │ is_active        │
       │              │ must_change_pwd  │
       │              └────────┬─────────┘
       │                       │
       │              ┌────────▼─────────┐       ┌──────────────┐
       │              │   employees      │──N:1──│ departments  │
       │              │                  │       │              │
       │              │ id (PK)          │       │ id (PK)      │
       │              │ profile_id (FK)  │       │ name_ar      │
       │              │ employee_code(UQ)│       │ name_en      │
       │              │ department_id(FK)│       │ is_active    │
       │              │ manager_id (FK)──│──┐    │ manager_id   │
       │              │                  │  │    └──────────────┘
       │              │ hire_date        │  │
       │              │ job_title        │  │ self-ref (N:1)
       │              │ status           │  │ employee → manager
       │              │ employment_type  │  │
       │              │ ...              │◄─┘
       │              └────────┬─────────┘
       │                       │
       │              ┌────────▼─────────┐
       │              │ salary_history   │
       │              │                  │
       │              │ id (PK)          │
       │              │ employee_id (FK) │
       │              │ base_salary      │
       │              │ effective_from   │
       │              │ reason           │
       │              │ created_by (FK)  │
       │              └──────────────────┘
       │
┌──────▼──────┐       ┌──────────────────┐
│ permissions │──N:M──│ role_permissions  │
│             │       │                  │
│ id (PK)     │       │ role_id (FK)     │
│ key (UQ)    │       │ permission_id(FK)│
│ module      │       └──────────────────┘
│ is_locked   │
└─────────────┘       ┌──────────────────────────┐
                      │ user_permission_overrides │
                      │                          │
                      │ id (PK)                  │
                      │ user_id (FK → profiles)  │
                      │ permission_id (FK)       │
                      │ granted (bool)           │
                      └──────────────────────────┘

┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
│    settings      │  │ setting_versions │  │  login_attempts  │
│                  │  │                  │  │                  │
│ key (PK)         │  │ id (PK)          │  │ id (PK)          │
│ group_name       │  │ setting_key (FK) │  │ username         │
│ value (JSONB)    │  │ value (JSONB)    │  │ attempts (int)   │
│ description_en   │  │ effective_from   │  │ locked_until     │
│ description_ar   │  │ created_by (FK)  │  │ updated_at       │
│ is_sensitive     │  │ reason           │  └──────────────────┘
└──────────────────┘  └──────────────────┘

┌──────────────────┐
│   audit_logs     │  (append-only)
│                  │
│ id (PK, serial)  │
│ actor_id (FK)    │
│ actor_username   │
│ action           │
│ entity_type      │
│ entity_id        │
│ old_values       │
│ new_values       │
│ diff             │
│ ip_address       │
│ created_at       │
└──────────────────┘
```

## Table Details

### Core Tables (12)

| Table                        | Rows (est.) | RLS | Description                                |
|------------------------------|:-----------:|:---:|--------------------------------------------|
| `roles`                      | 4           | ✅  | System roles (admin, manager, hr, employee) |
| `permissions`                | 48          | ✅  | Granular permission keys by module          |
| `role_permissions`           | ~96         | ✅  | N:M mapping of roles to permissions         |
| `profiles`                   | ~27         | ✅  | User profiles linked 1:1 with auth.users    |
| `user_permission_overrides`  | ~few        | ✅  | Per-user grant/revoke overrides             |
| `departments`                | ~5          | ✅  | Organizational departments                  |
| `employees`                  | ~27         | ✅  | Employee records (linked to profiles)       |
| `salary_history`             | ~100        | ✅  | Salary changes with effective dates         |
| `settings`                   | 19          | ✅  | System configuration (key-value, JSONB)     |
| `setting_versions`           | ~few        | ✅  | Effective-dated setting overrides           |
| `audit_logs`                 | grows       | ✅  | Append-only audit trail                     |
| `login_attempts`             | ~27         | ✅  | Brute-force lockout tracking                |

### Key Constraints

- `profiles.id` = `auth.users.id` (1:1, FK)
- `employees.profile_id` → `profiles.id` (1:1)
- `employees.manager_id` → `employees.id` (self-referencing, nullable)
- `employees.department_id` → `departments.id`
- `departments.manager_id` → `employees.id` (nullable, `on delete set null`; migration 0003). The department's manager approves step 1 of the default workflows and sees the department's members through `my_team_ids()`
- `salary_history.employee_id` → `employees.id`
- `role_permissions` has a composite unique on `(role_id, permission_id)`

### RLS Strategy

Three levels of access control:

1. **Own-row access**: Users can always read/update their own `profiles` and `employees` row
2. **Team access**: Managers see employees where `manager_id` points to their own employee record (via `is_in_my_team()`)
3. **Permission-gated**: Broader access requires specific permissions checked via `has_permission()`

### Helper Functions

| Function                | Purpose                                                    |
|-------------------------|------------------------------------------------------------|
| `my_role_key()`         | Returns the current user's role key                        |
| `my_employee_id()`      | Returns the current user's employee ID                     |
| `is_in_my_team(uuid)`   | Checks if an employee reports to the current user          |
| `has_permission(text)`   | Checks role permissions + user overrides for a permission  |
| `set_role_permissions()` | Replaces all permissions for a non-admin role              |
| `create_first_admin()`   | Bootstrap function for initial admin user                  |

### Audit Triggers

Database triggers automatically log changes (old/new/diff) to `audit_logs` for: `profiles`, `employees`, `departments`, `salary_history`, `roles`, `permissions`, `role_permissions`, `settings`, `user_permission_overrides`.

The `audit_logs` table is **append-only** — UPDATE and DELETE are blocked by a trigger that raises an exception.
