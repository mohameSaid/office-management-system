-- =====================================================================
-- Approval engine: workflows, requests, actions, delegations
-- =====================================================================

create table public.approval_workflows (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null unique,
  name_ar text not null,
  name_en text not null,
  steps jsonb not null default '[]',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_approval_workflows_updated before update on public.approval_workflows
  for each row execute function public.set_updated_at();

create table public.approval_requests (
  id uuid primary key default gen_random_uuid(),
  workflow_id uuid not null references public.approval_workflows(id),
  entity_type text not null,
  entity_id uuid not null,
  requester_id uuid not null references public.employees(id),
  current_step int not null default 1,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_approval_requests_updated before update on public.approval_requests
  for each row execute function public.set_updated_at();
create index on public.approval_requests (entity_type, entity_id);
create index on public.approval_requests (requester_id);
create index on public.approval_requests (status) where status = 'pending';

create table public.approval_actions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.approval_requests(id) on delete cascade,
  step int not null,
  actor_id uuid not null references public.employees(id),
  action text not null check (action in ('approve', 'reject', 'return', 'delegate')),
  comment text,
  delegated_to uuid references public.employees(id),
  created_at timestamptz not null default now()
);
create index on public.approval_actions (request_id);

create table public.approval_delegations (
  id uuid primary key default gen_random_uuid(),
  delegator_id uuid not null references public.employees(id),
  delegate_id uuid not null references public.employees(id),
  entity_type text,
  start_date date not null,
  end_date date not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- RLS
alter table public.approval_workflows enable row level security;
alter table public.approval_requests enable row level security;
alter table public.approval_actions enable row level security;
alter table public.approval_delegations enable row level security;

create policy approval_workflows_select on public.approval_workflows for select to authenticated using (true);
create policy approval_workflows_write on public.approval_workflows for all to authenticated
  using (public.has_permission('approvals.configure'))
  with check (public.has_permission('approvals.configure'));

create policy approval_requests_select on public.approval_requests for select to authenticated using (
  requester_id = public.my_employee_id()
  or public.has_permission('approvals.act')
);
create policy approval_requests_insert on public.approval_requests for insert to authenticated
  with check (true);
create policy approval_requests_update on public.approval_requests for update to authenticated
  using (public.has_permission('approvals.act') or requester_id = public.my_employee_id());

create policy approval_actions_select on public.approval_actions for select to authenticated using (
  exists (select 1 from public.approval_requests ar where ar.id = request_id
    and (ar.requester_id = public.my_employee_id() or public.has_permission('approvals.act')))
);
create policy approval_actions_insert on public.approval_actions for insert to authenticated
  with check (public.has_permission('approvals.act'));

create policy delegations_select on public.approval_delegations for select to authenticated using (
  delegator_id = public.my_employee_id() or delegate_id = public.my_employee_id()
  or public.has_permission('approvals.configure')
);
create policy delegations_write on public.approval_delegations for all to authenticated
  using (delegator_id = public.my_employee_id() or public.has_permission('approvals.delegate'))
  with check (delegator_id = public.my_employee_id() or public.has_permission('approvals.delegate'));

-- Audit triggers
do $$ declare t text;
begin
  foreach t in array array['approval_workflows','approval_requests','approval_actions','approval_delegations'] loop
    execute format(
      'create trigger trg_audit_%1$s after insert or update or delete on public.%1$s
         for each row execute function public.audit_row_change()', t);
  end loop;
end $$;

-- Seed default workflows
insert into public.approval_workflows (entity_type, name_ar, name_en, steps) values
  ('leave_request', 'دورة اعتماد الإجازات', 'Leave Approval', '[{"step":1,"type":"manager"},{"step":2,"type":"role","role_key":"hr"}]'),
  ('expense', 'دورة اعتماد المصروفات', 'Expense Approval', '[{"step":1,"type":"manager"},{"step":2,"type":"role","role_key":"admin"}]'),
  ('permission_request', 'دورة اعتماد الأذونات', 'Permission Request Approval', '[{"step":1,"type":"manager"}]')
on conflict do nothing;
