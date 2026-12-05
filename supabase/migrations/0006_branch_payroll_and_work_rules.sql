-- Migration 0006: Định mức Lương Tăng ca, Phụ cấp Hiện trường & Quy tắc Ngày công riêng từng Chi nhánh

alter table public.branches
  add column if not exists default_overtime_hourly_rate numeric(14,2) not null default 0
    check (default_overtime_hourly_rate >= 0),
  add column if not exists default_field_allowance_per_day numeric(14,2) not null default 0
    check (default_field_allowance_per_day >= 0),
  add column if not exists full_day_hours_threshold numeric(4,2)
    check (full_day_hours_threshold is null or full_day_hours_threshold > 0),
  add column if not exists half_day_hours_threshold numeric(4,2)
    check (half_day_hours_threshold is null or half_day_hours_threshold >= 0),
  add column if not exists late_grace_minutes integer
    check (late_grace_minutes is null or late_grace_minutes >= 0);

-- Backfill mức phụ cấp mặc định ban đầu từ cấu hình nhân sự hiện có (nếu có) để giữ nguyên hành vi cũ
update public.branches b
set
  default_overtime_hourly_rate = coalesce((
    select max(ec.overtime_hourly_rate)
    from public.employees e
    join public.employee_compensation ec on ec.employee_id = e.id
    where e.primary_branch_id = b.id
  ), 0),
  default_field_allowance_per_day = coalesce((
    select max(ec.field_allowance_per_day)
    from public.employees e
    join public.employee_compensation ec on ec.employee_id = e.id
    where e.primary_branch_id = b.id
  ), 0);
