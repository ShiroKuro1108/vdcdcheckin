-- Migration 0008: Performance Indexes for Hot API & Dashboard Queries
-- Tối ưu truy vấn theo thời gian giảm dần, scope nhân viên và đếm đơn chờ duyệt.

create index if not exists attendance_records_work_date_checkin_idx
  on public.attendance_records (work_date desc, check_in_at desc);

create index if not exists notifications_recipient_created_idx
  on public.notifications (recipient_user_id, created_at desc);

create index if not exists leave_requests_emp_created_idx
  on public.leave_requests (employee_id, created_at desc);

create index if not exists overtime_requests_emp_created_idx
  on public.overtime_requests (employee_id, work_date desc, created_at desc);

create index if not exists overtime_requests_created_at_idx
  on public.overtime_requests (work_date desc, created_at desc);

create index if not exists attendance_adjustments_emp_created_idx
  on public.attendance_adjustments (employee_id, created_at desc);

create index if not exists wfh_requests_emp_work_date_idx
  on public.wfh_requests (employee_id, work_date desc);
