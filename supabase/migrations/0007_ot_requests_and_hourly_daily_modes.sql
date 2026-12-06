-- Migration 0007: Chế độ tính lương theo giờ/theo ngày từng chi nhánh & Phiếu đăng ký Tăng ca (OT) cần phê duyệt

-- 1. Cấu hình bật/tắt phụ cấp theo giờ / theo ngày và quy tắc tính 1 công ngày thường trên bảng branches
alter table public.branches
  add column if not exists payroll_calculation_mode text not null default 'daily'
    check (payroll_calculation_mode in ('daily', 'hourly')),
  add column if not exists enable_daily_allowance boolean not null default true,
  add column if not exists enable_hourly_allowance boolean not null default false,
  add column if not exists default_hourly_rate numeric(14,2) not null default 0
    check (default_hourly_rate >= 0),
  add column if not exists auto_full_day_on_working_day boolean not null default true;

-- 2. Mở rộng payroll_items để lưu tách bạch phụ cấp theo giờ và tổng phút làm việc thực tế
alter table public.payroll_items
  add column if not exists actual_work_minutes integer not null default 0,
  add column if not exists hourly_allowance numeric(14,2) not null default 0;

-- 3. Bảng phiếu đăng ký tăng ca (OT) - chỉ khi HR/Admin duyệt mới được tính vào bảng lương
create table if not exists public.overtime_requests (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  work_date date not null,
  start_time time not null,
  end_time time not null,
  requested_hours numeric(5,2) not null check (requested_hours > 0 and requested_hours <= 24),
  approved_hours numeric(5,2) check (approved_hours is null or (approved_hours >= 0 and approved_hours <= 24)),
  reason text not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'withdrawn')),
  reviewed_by uuid references public.user_profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists overtime_requests_emp_date_idx
  on public.overtime_requests (employee_id, work_date desc);
create index if not exists overtime_requests_status_idx
  on public.overtime_requests (status, work_date desc);

drop trigger if exists trg_overtime_requests_updated_at on public.overtime_requests;
create trigger trg_overtime_requests_updated_at
  before update on public.overtime_requests
  for each row execute function private.set_updated_at();

alter table public.overtime_requests enable row level security;

drop policy if exists overtime_requests_select_scoped on public.overtime_requests;
create policy overtime_requests_select_scoped
  on public.overtime_requests
  for select
  to authenticated
  using (
    employee_id = (select private.current_employee_id())
    or (select private.can_manage_employee(employee_id))
  );

-- 4. Cập nhật trigger khóa kỳ lương paid_locked cho cả overtime_requests
create or replace function private.block_records_in_locked_payroll()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  check_start date;
  check_end date;
begin
  if tg_table_name in ('attendance_records', 'overtime_requests') then
    check_start := coalesce(new.work_date, old.work_date);
    check_end := check_start;
  else
    check_start := coalesce(new.start_date, old.start_date);
    check_end := coalesce(new.end_date, old.end_date);
  end if;

  if exists (
    select 1
    from public.payroll_periods pp
    where pp.status = 'paid_locked'
      and pp.start_date <= check_end
      and pp.end_date >= check_start
  ) then
    raise exception 'Cannot mutate attendance, overtime or leave records inside a paid_locked payroll period'
      using errcode = '42501';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_overtime_requests_locked_payroll on public.overtime_requests;
create trigger trg_overtime_requests_locked_payroll
  before insert or update or delete on public.overtime_requests
  for each row execute function private.block_records_in_locked_payroll();
