-- Phase 1 - Migration 0001: Core Single-Tenant Organization, HR & Auth Schema
-- Tuân thủ supabase-postgres-best-practices: uuid/bigint/text/timestamptz/numeric, index mọi FK.

create extension if not exists pgcrypto with schema extensions;

-- Schema nội bộ không expose qua PostgREST Data API (chứa helper SECURITY DEFINER & triggers)
create schema if not exists private;
revoke all on schema private from public;
revoke all on schema private from anon;
grant usage on schema private to authenticated;

-- 1. Cấu hình Doanh nghiệp duy nhất (Single-Tenant Singleton)
create table if not exists public.company_settings (
  singleton_key boolean primary key default true check (singleton_key = true),
  company_name text not null,
  tax_code text,
  logo_url text,
  timezone text not null default 'Asia/Ho_Chi_Minh',
  currency text not null default 'VND',
  locale text not null default 'vi-VN',
  default_work_hours_per_day numeric(4,2) not null default 8.00 check (default_work_hours_per_day > 0),
  default_late_grace_minutes integer not null default 10 check (default_late_grace_minutes >= 0),
  default_half_day_hours_threshold numeric(4,2) not null default 4.00 check (default_half_day_hours_threshold >= 0),
  require_photo_on_check_in boolean not null default true,
  require_photo_on_check_out boolean not null default false,
  allow_mobile_web boolean not null default true,
  mobile_web_policy text not null default 'field_requires_review'
    check (mobile_web_policy in ('all', 'branch_only', 'field_requires_review')),
  enable_sandwich_rule boolean not null default false,
  allow_same_day_ot_offset boolean not null default false,
  auto_checkout_time time not null default '23:55:00',
  standard_workdays_mode text not null default 'calendar_weekdays'
    check (standard_workdays_mode in ('calendar_weekdays', 'fixed_days')),
  fixed_standard_workdays numeric(4,2) not null default 22.00 check (fixed_standard_workdays > 0),
  weekly_off_days smallint[] not null default '{0}',
  photo_retention_months integer not null default 12 check (photo_retention_months >= 1),
  require_admin_2fa boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Chi nhánh / Địa điểm làm việc
create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  address text not null,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  geofence_radius_meters integer not null default 150 check (geofence_radius_meters between 10 and 10000),
  timezone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists branches_is_active_idx on public.branches (is_active);

-- 3. Phòng ban (Cấu trúc cây)
create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  parent_id uuid references public.departments(id) on delete set null,
  branch_id uuid references public.branches(id) on delete set null,
  manager_employee_id uuid,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists departments_parent_id_idx on public.departments (parent_id);
create index if not exists departments_branch_id_idx on public.departments (branch_id);

-- 4. Ca làm việc chuẩn
create table if not exists public.shifts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  start_time time not null,
  end_time time not null,
  is_overnight boolean not null default false,
  late_grace_minutes integer not null default 10 check (late_grace_minutes >= 0),
  early_leave_grace_minutes integer not null default 5 check (early_leave_grace_minutes >= 0),
  half_day_hours_threshold numeric(4,2) not null default 4.00 check (half_day_hours_threshold >= 0),
  full_day_hours_threshold numeric(4,2) not null default 7.50 check (full_day_hours_threshold > 0),
  weekly_off_days smallint[] not null default '{0}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Ngày nghỉ lễ (Quốc gia & Doanh nghiệp)
create table if not exists public.holidays (
  id uuid primary key default gen_random_uuid(),
  holiday_date date not null unique,
  name text not null,
  is_national boolean not null default true,
  is_paid boolean not null default true,
  created_at timestamptz not null default now()
);

-- 6. Hồ sơ tài khoản xác thực (liên kết 1-1 auth.users)
create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  role text not null check (role in ('admin', 'manager', 'employee')),
  is_active boolean not null default true,
  must_change_password boolean not null default true,
  last_password_changed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_profiles_role_active_idx
  on public.user_profiles (role, is_active);

-- 7. Hồ sơ nhân sự (tách biệt dữ liệu lương sang bảng riêng)
create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references public.user_profiles(id) on delete set null,
  employee_code text not null unique,
  full_name text not null,
  phone text,
  work_email text not null unique,
  primary_branch_id uuid not null references public.branches(id) on delete restrict,
  department_id uuid not null references public.departments(id) on delete restrict,
  job_title text,
  direct_manager_id uuid references public.employees(id) on delete set null,
  default_shift_id uuid references public.shifts(id) on delete set null,
  can_field_check_in boolean not null default false,
  can_wfh_check_in boolean not null default false,
  field_auto_approve boolean not null default false,
  hire_date date not null default current_date,
  termination_date date,
  employment_status text not null default 'active'
    check (employment_status in ('active', 'suspended', 'resigned')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists employees_user_id_idx on public.employees (user_id);
create index if not exists employees_primary_branch_id_idx on public.employees (primary_branch_id);
create index if not exists employees_department_id_idx on public.employees (department_id);
create index if not exists employees_direct_manager_id_idx on public.employees (direct_manager_id);
create index if not exists employees_default_shift_id_idx on public.employees (default_shift_id);
create index if not exists employees_status_idx on public.employees (employment_status);

-- Bổ sung khóa ngoại trưởng phòng ban sau khi bảng employees đã tồn tại
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'departments_manager_employee_id_fkey'
      and conrelid = 'public.departments'::regclass
  ) then
    alter table public.departments
      add constraint departments_manager_employee_id_fkey
      foreign key (manager_employee_id) references public.employees(id) on delete set null;
  end if;
end $$;

create index if not exists departments_manager_employee_id_idx
  on public.departments (manager_employee_id);

-- 8. Danh sách chi nhánh được phép chấm công của nhân viên
create table if not exists public.employee_allowed_branches (
  employee_id uuid not null references public.employees(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (employee_id, branch_id)
);

create index if not exists employee_allowed_branches_branch_id_idx
  on public.employee_allowed_branches (branch_id);

-- 9. Phân lịch ca làm việc theo hiệu lực / ngày trong tuần
create table if not exists public.employee_shift_assignments (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  shift_id uuid not null references public.shifts(id) on delete restrict,
  effective_from date not null,
  effective_to date,
  weekday smallint check (weekday is null or weekday between 0 and 6),
  created_at timestamptz not null default now(),
  check (effective_to is null or effective_to >= effective_from)
);

create index if not exists employee_shift_assignments_emp_date_idx
  on public.employee_shift_assignments (employee_id, effective_from, effective_to);
create index if not exists employee_shift_assignments_shift_id_idx
  on public.employee_shift_assignments (shift_id);

-- 10. Phạm vi quản lý theo chi nhánh / phòng ban của vai trò Manager
create table if not exists public.manager_scopes (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete cascade,
  department_id uuid references public.departments(id) on delete cascade,
  can_view_payroll boolean not null default false,
  created_at timestamptz not null default now(),
  check (branch_id is not null or department_id is not null)
);

create unique index if not exists manager_scopes_unique_scope_idx
  on public.manager_scopes (
    employee_id,
    coalesce(branch_id, '00000000-0000-0000-0000-000000000000'::uuid),
    coalesce(department_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );
create index if not exists manager_scopes_branch_id_idx on public.manager_scopes (branch_id);
create index if not exists manager_scopes_department_id_idx on public.manager_scopes (department_id);

-- 11. Dữ liệu lương & tài khoản ngân hàng (tách riêng để kiểm soát quyền chặt chẽ)
create table if not exists public.employee_compensation (
  employee_id uuid primary key references public.employees(id) on delete cascade,
  base_salary numeric(14,2) not null default 0 check (base_salary >= 0),
  fixed_allowance numeric(14,2) not null default 0 check (fixed_allowance >= 0),
  field_allowance_per_day numeric(14,2) not null default 0 check (field_allowance_per_day >= 0),
  overtime_hourly_rate numeric(14,2) not null default 0 check (overtime_hourly_rate >= 0),
  pay_cycle text not null default 'monthly' check (pay_cycle in ('monthly', 'biweekly')),
  bank_name text,
  bank_account_number text,
  bank_account_holder text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 12. Kho tài liệu cá nhân nhân viên
create table if not exists public.employee_documents (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  doc_type text not null check (doc_type in ('contract', 'identity', 'certificate', 'other')),
  title text not null,
  storage_path text not null unique,
  mime_type text not null,
  file_size_bytes bigint not null check (file_size_bytes > 0 and file_size_bytes <= 10485760),
  uploaded_by uuid references public.user_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists employee_documents_employee_id_idx on public.employee_documents (employee_id);
create index if not exists employee_documents_uploaded_by_idx on public.employee_documents (uploaded_by);

-- 13. Yêu cầu đặt lại mật khẩu qua Admin (khi nhân viên không dùng email cá nhân)
create table if not exists public.password_reset_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.user_profiles(id) on delete set null,
  employee_id uuid references public.employees(id) on delete set null,
  requested_identifier text not null,
  status text not null default 'pending' check (status in ('pending', 'resolved', 'rejected')),
  resolved_by uuid references public.user_profiles(id) on delete set null,
  resolution_note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists password_reset_requests_status_idx
  on public.password_reset_requests (status, created_at desc);
create index if not exists password_reset_requests_user_id_idx
  on public.password_reset_requests (user_id);
create index if not exists password_reset_requests_employee_id_idx
  on public.password_reset_requests (employee_id);
