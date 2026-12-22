# Assumptions & decisions (change anytime from Settings unless noted)

- **Currency SAR, timezone Asia/Riyadh, Arabic default**: placeholders; edit in Settings -> General.
- **Working days Sun-Thu, 09:00-17:00, grace 15 min**: seeded for Phase 2, awaiting client approval.
- **Every employee is a system user** (`employees.profile_id` NOT NULL). Names live on `profiles`.
- **Salary is not on `employees`**: it lives in `salary_history` (effective-dated, permission-gated, audited).
- **Admin role permissions are immutable** via the UI (`set_role_permissions` refuses); prevents lock-out.
- **Roles are fixed to Admin / Manager / HR / Employee**; permissions per role are editable. Custom roles are not in Phase 1.
- **Setting versions**: newest `effective_from <= now` wins; `effective_to` is stored but not yet enforced.
- **Login lockout counts failures per username** within the lockout window; a successful login clears them.
- **Deductions (the "20%" rule)**: not implemented yet; will ship disabled and require Admin approval + legal review.
- **Legacy Excel import**: not built; pending client confirmation that data exists.
