-- =====================================================================
-- Seed: roles, permissions, default role matrix, default settings
-- =====================================================================
insert into public.roles (key, name_ar, name_en) values
  ('admin',    'مدير النظام',     'Admin'),
  ('manager',  'مدير',           'Manager'),
  ('hr',       'الموارد البشرية', 'HR'),
  ('employee', 'موظف',           'Employee')
on conflict (key) do nothing;

insert into public.permissions (key, module, description_en, description_ar, is_locked) values
  ('users.view','users','View users','عرض المستخدمين',true),
  ('users.create','users','Create users','إنشاء مستخدمين',false),
  ('users.update','users','Update users','تعديل المستخدمين',true),
  ('users.deactivate','users','Activate / deactivate users','تفعيل وتعطيل المستخدمين',false),
  ('users.reset_password','users','Reset user passwords','إعادة تعيين كلمات المرور',false),
  ('roles.manage','roles','Manage roles and permissions','إدارة الأدوار والصلاحيات',true),
  ('settings.view','settings','View system settings','عرض الإعدادات',true),
  ('settings.update','settings','Change system settings','تعديل الإعدادات',true),
  ('audit.view','audit','View the audit log','عرض سجل العمليات',true),
  ('employees.view_all','employees','View all employees','عرض كل الموظفين',false),
  ('employees.view_team','employees','View team employees','عرض موظفي الفريق',false),
  ('employees.create','employees','Create employees','إضافة موظفين',false),
  ('employees.update','employees','Update employees','تعديل بيانات الموظفين',false),
  ('employees.view_salary','employees','View salaries','عرض الرواتب',false),
  ('employees.manage_salary','employees','Manage salaries','إدارة الرواتب',false),
  ('attendance.checkin','attendance','Check in / out','تسجيل الحضور والانصراف',false),
  ('attendance.view_own','attendance','View own attendance','عرض حضوري',false),
  ('attendance.view_team','attendance','View team attendance','عرض حضور الفريق',false),
  ('attendance.view_all','attendance','View all attendance','عرض كل الحضور',false),
  ('attendance.edit','attendance','Edit attendance records','تعديل سجلات الحضور',false),
  ('leaves.request','leaves','Request leave','طلب إجازة',false),
  ('leaves.view_team','leaves','View team leaves','عرض إجازات الفريق',false),
  ('leaves.view_all','leaves','View all leaves','عرض كل الإجازات',false),
  ('leaves.manage_types','leaves','Manage leave types','إدارة أنواع الإجازات',false),
  ('leaves.manage_balances','leaves','Manage leave balances','إدارة أرصدة الإجازات',false),
  ('permissions_requests.request','leaves','Request short permission','طلب إذن',false),
  ('permissions_requests.view_all','leaves','View all permission requests','عرض كل الأذونات',false),
  ('approvals.act','approvals','Act on approvals','اتخاذ إجراء على الموافقات',false),
  ('approvals.configure','approvals','Configure approval workflows','إعداد دورات الموافقة',false),
  ('approvals.delegate','approvals','Delegate approvals','تفويض الموافقات',false),
  ('clients.view','clients','View clients','عرض العملاء',false),
  ('clients.manage','clients','Manage clients','إدارة العملاء',false),
  ('assignments.manage','clients','Manage assignments','إدارة التكليفات',false),
  ('workproof.submit','workproof','Submit daily work proof','تسجيل إثبات العمل اليومي',false),
  ('workproof.view_team','workproof','View team work proof','عرض إثبات عمل الفريق',false),
  ('workproof.view_all','workproof','View all work proof','عرض كل إثباتات العمل',false),
  ('expenses.submit','expenses','Submit expenses','تقديم مصروفات',false),
  ('expenses.view_all','expenses','View all expenses','عرض كل المصروفات',false),
  ('expenses.approve','expenses','Approve expenses','اعتماد المصروفات',false),
  ('expenses.configure','expenses','Configure expense types','إعداد أنواع المصروفات',false),
  ('payroll.view','payroll','View payroll','عرض المرتبات',false),
  ('payroll.run','payroll','Run payroll calculation','تشغيل احتساب المرتبات',false),
  ('payroll.approve','payroll','Approve payroll','اعتماد المرتبات',false),
  ('payroll.close','payroll','Close payroll month','إغلاق شهر المرتبات',false),
  ('payroll.adjust','payroll','Create payroll adjustments','إضافة تسويات المرتبات',false),
  ('payroll.configure','payroll','Configure payroll rules','إعداد قواعد المرتبات',false),
  ('reports.view','reports','View reports','عرض التقارير',false),
  ('reports.export','reports','Export reports','تصدير التقارير',false),
  ('notifications.configure','notifications','Configure notifications','إعداد الإشعارات',false)
on conflict (key) do nothing;

-- Admin: everything
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p where r.key = 'admin'
on conflict do nothing;

-- Manager
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r join public.permissions p on p.key = any (array[
  'employees.view_team','attendance.checkin','attendance.view_own','attendance.view_team',
  'leaves.request','leaves.view_team','permissions_requests.request','approvals.act','approvals.delegate',
  'clients.view','clients.manage','assignments.manage','workproof.submit','workproof.view_team',
  'expenses.submit','reports.view'
]) where r.key = 'manager' on conflict do nothing;

-- HR
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r join public.permissions p on p.key = any (array[
  'users.view','employees.view_all','employees.create','employees.update','employees.view_salary',
  'employees.manage_salary','attendance.checkin','attendance.view_own','attendance.view_all','attendance.edit',
  'leaves.request','leaves.view_all','leaves.manage_types','leaves.manage_balances',
  'permissions_requests.request','permissions_requests.view_all','approvals.act','clients.view',
  'workproof.submit','workproof.view_all','expenses.submit','expenses.view_all',
  'payroll.view','payroll.run','reports.view','reports.export'
]) where r.key = 'hr' on conflict do nothing;

-- Employee
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r join public.permissions p on p.key = any (array[
  'attendance.checkin','attendance.view_own','leaves.request','permissions_requests.request',
  'workproof.submit','expenses.submit'
]) where r.key = 'employee' on conflict do nothing;

-- Default settings (all editable from the Admin UI). Placeholders pending client approval.
insert into public.settings (key, group_name, value, description_en, description_ar) values
  ('general.office_name','general','{"ar":"","en":""}','Office name','اسم المكتب'),
  ('general.currency','general','"SAR"','Currency code','العملة'),
  ('general.timezone','general','"Asia/Riyadh"','Office timezone','المنطقة الزمنية'),
  ('general.default_locale','general','"ar"','Default language','اللغة الافتراضية'),
  ('general.date_format','general','"yyyy-MM-dd"','Date format','تنسيق التاريخ'),
  ('general.attachment_max_mb','general','10','Max attachment size (MB)','الحد الأقصى للمرفقات'),
  ('general.retention_months','general','84','Data retention (months)','مدة الاحتفاظ بالبيانات'),
  ('security.password_min_length','security','8','Minimum password length','الحد الأدنى لطول كلمة المرور'),
  ('security.max_failed_attempts','security','5','Failed logins before lockout','عدد محاولات الدخول الفاشلة'),
  ('security.lockout_minutes','security','15','Lockout duration (minutes)','مدة الإيقاف المؤقت'),
  ('attendance.working_days','attendance','[0,1,2,3,4]','Working weekdays (0=Sun)','أيام العمل'),
  ('attendance.start_time','attendance','"09:00"','Work start','بداية العمل'),
  ('attendance.end_time','attendance','"17:00"','Work end','نهاية العمل'),
  ('attendance.grace_minutes','attendance','15','Late grace period (min)','فترة السماح'),
  ('attendance.max_late_minutes','attendance','120','Max late (min)','الحد الأقصى للتأخير'),
  ('attendance.require_photo','attendance','true','Require photo proof','إثبات الحضور بالصورة'),
  ('attendance.require_gps','attendance','false','Require GPS','إثبات الموقع GPS'),
  ('attendance.allow_remote','attendance','false','Allow remote check-in','الحضور من خارج المكتب'),
  ('payroll.automatic_deductions_enabled','payroll','false','Automatic deductions (OFF until approved)','الخصومات التلقائية (معطلة حتى الاعتماد)')
on conflict (key) do nothing;
