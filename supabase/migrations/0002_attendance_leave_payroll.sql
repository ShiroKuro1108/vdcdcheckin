-- Phase 1 - Migration 0002: Attendance, Field Visits, Leave, Payroll, Notifications, Web Push & Audit Logs

-- 1. Bản ghi chấm công gốc theo phiên ngày
create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete restrict,
  work_date date not null,
  shift_id uuid references public.shifts(id) on delete set null,
  branch_id uuid references public.branches(id) on delete set null,
  check_in_mode text not null check (check_in_mode in ('branch', 'field', 'wfh')),
  check_in_channel text not null check (check_in_channel in ('mobile_web', 'mobile_app')),
  check_out_channel text check (check_out_channel is null or check_out_channel in ('mobile_web', 'mobile_app')),
  check_in_at timestamptz not null,
  check_out_at timestamptz,
  is_auto_checkout boolean not null default false,
  is_late_sync boolean not null default false,
  check_in_lat double precision not null check (check_in_lat between -90 and 90),
  check_in_lng double precision not null check (check_in_lng between -180 and 180),
  check_in_accuracy_meters double precision,
  check_in_address text,
  check_in_photo_path text not null,
  check_out_lat double precision check (check_out_lat is null or check_out_lat between -90 and 90),
  check_out_lng double precision check (check_out_lng is null or check_out_lng between -180 and 180),
  check_out_accuracy_meters double precision,
  check_out_address text,
  check_out_photo_path text,
  device_integrity jsonb not null default '{}'::jsonb,
  field_note text,
  work_summary text,
  approval_status text not null default 'auto_approved'
    check (approval_status in ('auto_approved', 'pending_review', 'approved', 'rejected')),
  reviewed_by uuid references public.user_profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  actual_work_minutes integer not null default 0 check (actual_work_minutes >= 0),
  late_minutes integer not null default 0 check (late_minutes >= 0),
  early_leave_minutes integer not null default 0 check (early_leave_minutes >= 0),
  overtime_minutes integer not null default 0 check (overtime_minutes >= 0),
  day_credit numeric(3,2) not null default 0 check (day_credit in (0, 0.50, 1.00)),
  day_status text not null default 'working'
    check (day_status in ('working', 'full_day', 'late', 'half_day', 'incomplete', 'absent')),
  client_idempotency_key text not null,
  manual_adjusted boolean not null default false,
  manual_adjust_reason text,
  manual_adjusted_by uuid references public.user_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint attendance_records_unique_employee_date unique (employee_id, work_date),
  constraint attendance_records_unique_idempotency unique (employee_id, client_idempotency_key),
  constraint attendance_records_check_out_after_in check (check_out_at is null or check_out_at >= check_in_at)
);

create index if not exists attendance_records_work_date_idx
  on public.attendance_records (work_date desc, branch_id);
create index if not exists attendance_records_emp_date_idx
  on public.attendance_records (employee_id, work_date desc);
create index if not exists attendance_records_approval_idx
  on public.attendance_records (approval_status, work_date desc)
  where approval_status = 'pending_review';
create index if not exists attendance_records_open_session_idx
  on public.attendance_records (work_date)
  where check_out_at is null;
create index if not exists attendance_records_shift_id_idx on public.attendance_records (shift_id);
create index if not exists attendance_records_branch_id_idx on public.attendance_records (branch_id);

-- 2. Nhật ký ghé thăm đa chặng hiện trường trong cùng phiên làm việc
create table if not exists public.field_visit_logs (
  id uuid primary key default gen_random_uuid(),
  attendance_record_id uuid not null references public.attendance_records(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  visited_at timestamptz not null default now(),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  accuracy_meters double precision,
  resolved_address text,
  photo_path text not null,
  note text not null,
  client_idempotency_key text not null,
  created_at timestamptz not null default now(),
  constraint field_visit_logs_unique_idempotency unique (employee_id, client_idempotency_key)
);

create index if not exists field_visit_logs_attendance_idx
  on public.field_visit_logs (attendance_record_id, visited_at);
create index if not exists field_visit_logs_employee_idx
  on public.field_visit_logs (employee_id, visited_at desc);

-- 3. Giải trình chấm công
create table if not exists public.attendance_adjustments (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  attendance_record_id uuid references public.attendance_records(id) on delete set null,
  work_date date not null,
  adjustment_type text not null
    check (adjustment_type in ('forgot_check_in', 'forgot_check_out', 'location_issue', 'other')),
  requested_check_in_at timestamptz,
  requested_check_out_at timestamptz,
  reason text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.user_profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists attendance_adjustments_emp_date_idx
  on public.attendance_adjustments (employee_id, work_date desc);
create index if not exists attendance_adjustments_status_idx
  on public.attendance_adjustments (status, created_at desc);
create index if not exists attendance_adjustments_record_id_idx
  on public.attendance_adjustments (attendance_record_id);

-- 4. Quỹ phép theo năm của nhân viên
create table if not exists public.leave_balances (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  year integer not null check (year between 2020 and 2100),
  leave_type text not null
    check (leave_type in ('annual', 'sick', 'personal', 'unpaid', 'compensatory', 'statutory')),
  entitled_days numeric(5,2) not null default 0 check (entitled_days >= 0),
  carried_over_days numeric(5,2) not null default 0 check (carried_over_days >= 0),
  used_days numeric(5,2) not null default 0 check (used_days >= 0),
  pending_days numeric(5,2) not null default 0 check (pending_days >= 0),
  updated_at timestamptz not null default now(),
  constraint leave_balances_unique_emp_year_type unique (employee_id, year, leave_type)
);

create index if not exists leave_balances_emp_year_idx on public.leave_balances (employee_id, year);

-- 5. Đơn nghỉ phép (hỗ trợ nửa ngày & bản ghi gộp Sandwich Rule)
create table if not exists public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete restrict,
  leave_type text not null
    check (leave_type in ('annual', 'sick', 'personal', 'unpaid', 'compensatory', 'statutory')),
  duration_type text not null check (duration_type in ('full_day', 'half_morning', 'half_afternoon')),
  start_date date not null,
  end_date date not null,
  deducted_days numeric(5,2) not null check (deducted_days > 0),
  reason text not null,
  attachment_path text,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'withdrawn', 'cancel_requested', 'cancelled')),
  is_system_generated boolean not null default false,
  parent_leave_request_id uuid references public.leave_requests(id) on delete cascade,
  reviewed_by uuid references public.user_profiles(id) on delete set null,
  reviewed_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint leave_requests_date_order check (end_date >= start_date)
);

create index if not exists leave_requests_emp_dates_idx
  on public.leave_requests (employee_id, start_date, end_date);
create index if not exists leave_requests_status_idx
  on public.leave_requests (status, created_at desc);
create index if not exists leave_requests_parent_id_idx
  on public.leave_requests (parent_leave_request_id);

-- 6. Đơn đăng ký làm việc từ xa (WFH)
create table if not exists public.wfh_requests (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  work_date date not null,
  reason text not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'withdrawn')),
  reviewed_by uuid references public.user_profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists wfh_requests_active_unique_idx
  on public.wfh_requests (employee_id, work_date)
  where status in ('pending', 'approved');
create index if not exists wfh_requests_status_idx on public.wfh_requests (status, work_date);

-- 7. Kỳ tính lương
create table if not exists public.payroll_periods (
  id uuid primary key default gen_random_uuid(),
  period_code text not null unique,
  title text not null,
  start_date date not null,
  end_date date not null,
  status text not null default 'draft' check (status in ('draft', 'approved', 'paid_locked')),
  total_employees integer not null default 0 check (total_employees >= 0),
  total_net_pay numeric(16,2) not null default 0,
  created_by uuid references public.user_profiles(id) on delete set null,
  approved_by uuid references public.user_profiles(id) on delete set null,
  approved_at timestamptz,
  locked_by uuid references public.user_profiles(id) on delete set null,
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payroll_periods_date_order check (end_date >= start_date)
);

create index if not exists payroll_periods_dates_idx on public.payroll_periods (start_date, end_date);
create index if not exists payroll_periods_status_idx on public.payroll_periods (status);

-- 8. Chi tiết bảng lương từng nhân viên theo kỳ
create table if not exists public.payroll_items (
  id uuid primary key default gen_random_uuid(),
  payroll_period_id uuid not null references public.payroll_periods(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete restrict,
  standard_workdays numeric(5,2) not null default 0,
  full_days numeric(5,2) not null default 0,
  half_days numeric(5,2) not null default 0,
  field_days numeric(5,2) not null default 0,
  wfh_days numeric(5,2) not null default 0,
  paid_leave_days numeric(5,2) not null default 0,
  unpaid_leave_days numeric(5,2) not null default 0,
  holiday_days numeric(5,2) not null default 0,
  absent_days numeric(5,2) not null default 0,
  late_minutes integer not null default 0,
  overtime_minutes integer not null default 0,
  base_salary numeric(14,2) not null default 0,
  fixed_allowance numeric(14,2) not null default 0,
  field_allowance numeric(14,2) not null default 0,
  overtime_pay numeric(14,2) not null default 0,
  manual_bonus numeric(14,2) not null default 0,
  manual_deduction numeric(14,2) not null default 0,
  adjustment_note text,
  gross_pay numeric(14,2) not null default 0,
  net_pay numeric(14,2) not null default 0,
  daily_breakdown jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payroll_items_unique_period_emp unique (payroll_period_id, employee_id)
);

create index if not exists payroll_items_employee_id_idx on public.payroll_items (employee_id);

-- 9. Thông báo trong ứng dụng & Realtime
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_user_id uuid not null references public.user_profiles(id) on delete cascade,
  event_type text not null,
  title text not null,
  body text not null,
  target_url text,
  metadata jsonb not null default '{}'::jsonb,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_recipient_unread_idx
  on public.notifications (recipient_user_id, is_read, created_at desc);

-- 10. Đăng ký Web Push (VAPID) cho trình duyệt / PWA
create table if not exists public.web_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth_secret text not null,
  user_agent text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint web_push_subscriptions_unique_endpoint unique (user_id, endpoint)
);

create index if not exists web_push_subscriptions_user_active_idx
  on public.web_push_subscriptions (user_id)
  where is_active = true;

-- 11. Nhật ký kiểm toán bất biến (chỉ cho phép INSERT)
create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid references public.user_profiles(id) on delete set null,
  actor_role text,
  action text not null,
  entity_type text not null,
  entity_id text,
  before_data jsonb,
  after_data jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_created_at_idx on public.audit_logs (created_at desc);
create index if not exists audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);
create index if not exists audit_logs_actor_idx on public.audit_logs (actor_user_id, created_at desc);
