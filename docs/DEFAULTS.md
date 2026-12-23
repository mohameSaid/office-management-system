# Default Settings

All settings are stored in the `settings` table and can be edited from the Admin UI at `/settings`. Settings support effective-dated versioning via the `setting_versions` table — a future-dated version overrides the base value from its `effective_from` date onward.

## General Settings

| Key                           | Default Value           | Description                                |
|-------------------------------|-------------------------|--------------------------------------------|
| `general.office_name`         | `{"ar":"","en":""}`     | Office name (bilingual AR/EN)              |
| `general.currency`            | `"SAR"`                 | ISO currency code                          |
| `general.timezone`            | `"Asia/Riyadh"`         | IANA timezone for all date/time operations |
| `general.default_locale`      | `"ar"`                  | Default UI language (`ar` or `en`)         |
| `general.date_format`         | `"yyyy-MM-dd"`          | Display date format                        |
| `general.attachment_max_mb`   | `10`                    | Maximum attachment file size in MB         |
| `general.retention_months`    | `84`                    | Data retention period in months (7 years)  |

## Security Settings

| Key                              | Default Value | Description                               |
|----------------------------------|---------------|-------------------------------------------|
| `security.password_min_length`   | `8`           | Minimum password length                   |
| `security.max_failed_attempts`   | `5`           | Failed login attempts before account lock |
| `security.lockout_minutes`       | `15`          | Account lockout duration in minutes       |

## Attendance Settings

| Key                              | Default Value   | Description                                       |
|----------------------------------|-----------------|---------------------------------------------------|
| `attendance.working_days`        | `[0,1,2,3,4]`  | Working weekdays (0=Sunday, matches Saudi week)    |
| `attendance.start_time`          | `"09:00"`       | Work start time (24h format)                       |
| `attendance.end_time`            | `"17:00"`       | Work end time (24h format)                         |
| `attendance.grace_minutes`       | `15`            | Grace period for late arrivals (minutes)           |
| `attendance.max_late_minutes`    | `120`           | Maximum late threshold (minutes)                   |
| `attendance.require_photo`       | `true`          | Require photo proof for check-in                   |
| `attendance.require_gps`         | `false`         | Require GPS location for check-in                  |
| `attendance.allow_remote`        | `false`         | Allow remote (off-site) check-in                   |

## Payroll Settings

| Key                                     | Default Value | Description                                        |
|-----------------------------------------|---------------|----------------------------------------------------|
| `payroll.automatic_deductions_enabled`  | `false`       | Automatic deductions (disabled until approved)      |

## Notes

- All values are stored as JSONB. Strings are JSON-quoted (`"SAR"`), numbers are bare (`8`), booleans are bare (`true`), objects/arrays use standard JSON.
- The `general.office_name` setting uses bilingual format: `{"ar": "...", "en": "..."}`.
- Settings are cached for 60 seconds (via `unstable_cache` with tag `"settings"`). Changes trigger `revalidateTag("settings")`.
- Settings marked as `is_sensitive` in the database are only visible to users with the `settings.view` permission.
