-- =====================================================================
-- Attendance records
-- =====================================================================

create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  date date not null,
  check_in timestamptz,
  check_out timestamptz,
  status text not null default 'present'
    check (status in ('present', 'absent', 'late', 'half_day', 'remote', 'holiday', 'weekend')),
  late_minutes int not null default 0,
  early_leave_minutes int not null default 0,
  overtime_minutes int not null default 0,
  notes text,
  source text not null default 'manual'
    check (source in ('manual', 'self', 'system', 'import')),
  photo_path text,
  gps_lat numeric(10,7),
  gps_lng numeric(10,7),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, date)
);
create trigger trg_attendance_updated before update on public.attendance_records
  for each row execute function public.set_updated_at();
create index on public.attendance_records (employee_id, date desc);
create index on public.attendance_records (date);

-- RLS
alter table public.attendance_records enable row level security;

create policy attendance_own_select on public.attendance_records for select to authenticated
  using (employee_id = public.my_employee_id() and public.has_permission('attendance.view_own'));

create policy attendance_team_select on public.attendance_records for select to authenticated
  using (public.has_permission('attendance.view_team') and public.is_in_my_team(employee_id));

create policy attendance_all_select on public.attendance_records for select to authenticated
  using (public.has_permission('attendance.view_all'));

create policy attendance_self_insert on public.attendance_records for insert to authenticated
  with check (employee_id = public.my_employee_id() and public.has_permission('attendance.checkin'));

create policy attendance_self_update on public.attendance_records for update to authenticated
  using (employee_id = public.my_employee_id() and public.has_permission('attendance.checkin'))
  with check (employee_id = public.my_employee_id());

create policy attendance_admin_write on public.attendance_records for all to authenticated
  using (public.has_permission('attendance.edit'))
  with check (public.has_permission('attendance.edit'));

-- Audit
create trigger trg_audit_attendance_records after insert or update or delete on public.attendance_records
  for each row execute function public.audit_row_change();
