-- Phase 1 - Migration 0003: RLS Policies, Helper Functions & Immutability/Lock Triggers
-- Lưu ý bảo mật:
-- 1) Không dùng auth.role() hay user_metadata trong RLS.
-- 2) Luôn dùng TO authenticated và bọc auth.uid() / helper trong (select ...) để tối ưu hiệu năng.
-- 3) Chặn toàn bộ INSERT/UPDATE/DELETE trực tiếp từ client vào các bảng nghiệp vụ nhạy cảm.

-- ============================================================================
-- A. PRIVATE SECURITY DEFINER HELPERS (Schema `private` không expose Data API)
-- ============================================================================

create or replace function private.current_user_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select up.role
  from public.user_profiles up
  where up.id = (select auth.uid())
    and up.is_active = true
  limit 1;
$$;

create or replace function private.current_employee_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select e.id
  from public.employees e
  join public.user_profiles up on up.id = e.user_id
  where e.user_id = (select auth.uid())
    and up.is_active = true
    and e.employment_status <> 'resigned'
  limit 1;
$$;

create or replace function private.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_profiles up
    where up.id = (select auth.uid())
      and up.role = 'admin'
      and up.is_active = true
  );
$$;

create or replace function private.can_manage_employee(target_employee_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select private.is_active_admin())
    or exists (
      select 1
      from public.employees target
      join public.employees mgr on mgr.user_id = (select auth.uid())
      join public.user_profiles up on up.id = mgr.user_id and up.is_active = true and up.role = 'manager'
      where target.id = target_employee_id
        and (
          target.direct_manager_id = mgr.id
          or exists (
            select 1
            from public.manager_scopes ms
            where ms.employee_id = mgr.id
              and (ms.branch_id is null or ms.branch_id = target.primary_branch_id)
              and (ms.department_id is null or ms.department_id = target.department_id)
          )
        )
    );
$$;

create or replace function private.can_view_employee_payroll(target_employee_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select private.is_active_admin())
    or target_employee_id = (select private.current_employee_id())
    or exists (
      select 1
      from public.employees target
      join public.employees mgr on mgr.user_id = (select auth.uid())
      join public.user_profiles up on up.id = mgr.user_id and up.is_active = true and up.role = 'manager'
      join public.manager_scopes ms on ms.employee_id = mgr.id
      where target.id = target_employee_id
        and ms.can_view_payroll = true
        and (ms.branch_id is null or ms.branch_id = target.primary_branch_id)
        and (ms.department_id is null or ms.department_id = target.department_id)
    );
$$;

create or replace function private.can_read_employee_asset(folder_employee_id text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  parsed_id uuid;
begin
  if (select auth.uid()) is null then
    return false;
  end if;

  begin
    parsed_id := folder_employee_id::uuid;
  exception when invalid_text_representation then
    return false;
  end;

  return parsed_id = (select private.current_employee_id())
    or (select private.can_manage_employee(parsed_id));
end;
$$;

revoke execute on function private.current_user_role() from public, anon;
revoke execute on function private.current_employee_id() from public, anon;
revoke execute on function private.is_active_admin() from public, anon;
revoke execute on function private.can_manage_employee(uuid) from public, anon;
revoke execute on function private.can_view_employee_payroll(uuid) from public, anon;
revoke execute on function private.can_read_employee_asset(text) from public, anon;

grant execute on function private.current_user_role() to authenticated;
grant execute on function private.current_employee_id() to authenticated;
grant execute on function private.is_active_admin() to authenticated;
grant execute on function private.can_manage_employee(uuid) to authenticated;
grant execute on function private.can_view_employee_payroll(uuid) to authenticated;
grant execute on function private.can_read_employee_asset(text) to authenticated;

-- ============================================================================
-- B. BẬT RLS TRÊN TOÀN BỘ BẢNG PUBLIC & ĐỊNH NGHĨA POLICIES
-- ============================================================================

alter table public.company_settings enable row level security;
alter table public.branches enable row level security;
alter table public.departments enable row level security;
alter table public.shifts enable row level security;
alter table public.holidays enable row level security;
alter table public.user_profiles enable row level security;
alter table public.employees enable row level security;
alter table public.employee_allowed_branches enable row level security;
alter table public.employee_shift_assignments enable row level security;
alter table public.manager_scopes enable row level security;
alter table public.employee_compensation enable row level security;
alter table public.employee_documents enable row level security;
alter table public.password_reset_requests enable row level security;
alter table public.attendance_records enable row level security;
alter table public.field_visit_logs enable row level security;
alter table public.attendance_adjustments enable row level security;
alter table public.leave_balances enable row level security;
alter table public.leave_requests enable row level security;
alter table public.wfh_requests enable row level security;
alter table public.payroll_periods enable row level security;
alter table public.payroll_items enable row level security;
alter table public.notifications enable row level security;
alter table public.web_push_subscriptions enable row level security;
alter table public.audit_logs enable row level security;

-- Bảng danh mục chung: chỉ người dùng nội bộ đã đăng nhập (active) được đọc
create policy company_settings_select_authenticated
  on public.company_settings for select
  to authenticated
  using ((select private.current_user_role()) is not null);

create policy branches_select_authenticated
  on public.branches for select
  to authenticated
  using ((select private.current_user_role()) is not null);

create policy departments_select_authenticated
  on public.departments for select
  to authenticated
  using ((select private.current_user_role()) is not null);

create policy shifts_select_authenticated
  on public.shifts for select
  to authenticated
  using ((select private.current_user_role()) is not null);

create policy holidays_select_authenticated
  on public.holidays for select
  to authenticated
  using ((select private.current_user_role()) is not null);

-- user_profiles: chính chủ hoặc Admin
create policy user_profiles_select_self_or_admin
  on public.user_profiles for select
  to authenticated
  using (
    id = (select auth.uid())
    or (select private.is_active_admin())
  );

-- employees: chính chủ, Quản lý phạm vi, hoặc Admin
create policy employees_select_scoped
  on public.employees for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.can_manage_employee(id))
  );

create policy employee_allowed_branches_select_scoped
  on public.employee_allowed_branches for select
  to authenticated
  using (
    employee_id = (select private.current_employee_id())
    or (select private.can_manage_employee(employee_id))
  );

create policy employee_shift_assignments_select_scoped
  on public.employee_shift_assignments for select
  to authenticated
  using (
    employee_id = (select private.current_employee_id())
    or (select private.can_manage_employee(employee_id))
  );

create policy manager_scopes_select_self_or_admin
  on public.manager_scopes for select
  to authenticated
  using (
    employee_id = (select private.current_employee_id())
    or (select private.is_active_admin())
  );

-- employee_compensation: tách biệt chặt chẽ (chính chủ, Admin, hoặc Manager có quyền xem lương)
create policy employee_compensation_select_strict
  on public.employee_compensation for select
  to authenticated
  using ((select private.can_view_employee_payroll(employee_id)));

-- employee_documents: chính chủ hoặc Admin
create policy employee_documents_select_owner_or_admin
  on public.employee_documents for select
  to authenticated
  using (
    employee_id = (select private.current_employee_id())
    or (select private.is_active_admin())
  );

-- password_reset_requests: chỉ Admin đọc (không expose qua client công khai)
create policy password_reset_requests_select_admin
  on public.password_reset_requests for select
  to authenticated
  using ((select private.is_active_admin()));

-- attendance_records & field_visit_logs & attendance_adjustments: chính chủ hoặc quản lý phạm vi/admin
-- Lưu ý: không tạo policy INSERT/UPDATE/DELETE cho authenticated -> bắt buộc đi qua Backend API!
create policy attendance_records_select_scoped
  on public.attendance_records for select
  to authenticated
  using (
    employee_id = (select private.current_employee_id())
    or (select private.can_manage_employee(employee_id))
  );

create policy field_visit_logs_select_scoped
  on public.field_visit_logs for select
  to authenticated
  using (
    employee_id = (select private.current_employee_id())
    or (select private.can_manage_employee(employee_id))
  );

create policy attendance_adjustments_select_scoped
  on public.attendance_adjustments for select
  to authenticated
  using (
    employee_id = (select private.current_employee_id())
    or (select private.can_manage_employee(employee_id))
  );

-- leave_balances, leave_requests, wfh_requests
create policy leave_balances_select_scoped
  on public.leave_balances for select
  to authenticated
  using (
    employee_id = (select private.current_employee_id())
    or (select private.can_manage_employee(employee_id))
  );

create policy leave_requests_select_scoped
  on public.leave_requests for select
  to authenticated
  using (
    employee_id = (select private.current_employee_id())
    or (select private.can_manage_employee(employee_id))
  );

create policy wfh_requests_select_scoped
  on public.wfh_requests for select
  to authenticated
  using (
    employee_id = (select private.current_employee_id())
    or (select private.can_manage_employee(employee_id))
  );

-- payroll_periods: nhân viên chỉ thấy kỳ đã duyệt/khóa sổ; admin thấy cả draft
create policy payroll_periods_select_policy
  on public.payroll_periods for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.current_user_role()) is not null
      and status in ('approved', 'paid_locked')
    )
  );

-- payroll_items: chính chủ (chỉ khi kỳ đã approved/paid_locked), Admin, hoặc Manager có quyền xem lương
create policy payroll_items_select_strict
  on public.payroll_items for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.can_view_employee_payroll(employee_id))
      and exists (
        select 1
        from public.payroll_periods pp
        where pp.id = payroll_period_id
          and pp.status in ('approved', 'paid_locked')
      )
    )
  );

-- notifications: chính chủ đọc và đánh dấu đã đọc
create policy notifications_select_own
  on public.notifications for select
  to authenticated
  using (recipient_user_id = (select auth.uid()));

create policy notifications_update_own
  on public.notifications for update
  to authenticated
  using (recipient_user_id = (select auth.uid()))
  with check (recipient_user_id = (select auth.uid()));

-- web_push_subscriptions: chính chủ quản lý subscription trình duyệt của mình
create policy web_push_subscriptions_select_own
  on public.web_push_subscriptions for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy web_push_subscriptions_insert_own
  on public.web_push_subscriptions for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy web_push_subscriptions_update_own
  on public.web_push_subscriptions for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy web_push_subscriptions_delete_own
  on public.web_push_subscriptions for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- audit_logs: chỉ Admin được SELECT; không ai được sửa/xóa
create policy audit_logs_select_admin_only
  on public.audit_logs for select
  to authenticated
  using ((select private.is_active_admin()));

-- ============================================================================
-- C. TRIGGERS TỰ ĐỘNG CẬP NHẬT, CHỐNG SỬA XÓA & KHÓA SỔ DỮ LIỆU
-- ============================================================================

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'company_settings',
    'branches',
    'departments',
    'shifts',
    'user_profiles',
    'employees',
    'employee_compensation',
    'attendance_records',
    'attendance_adjustments',
    'leave_balances',
    'leave_requests',
    'wfh_requests',
    'payroll_periods',
    'payroll_items',
    'web_push_subscriptions'
  ]
  loop
    execute format(
      'drop trigger if exists trg_%I_updated_at on public.%I;
       create trigger trg_%I_updated_at
       before update on public.%I
       for each row execute function private.set_updated_at();',
      tbl, tbl, tbl, tbl
    );
  end loop;
end $$;

-- 1) Nhật ký kiểm toán bất biến tuyệt đối
create or replace function private.prevent_audit_log_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_logs is immutable: % is forbidden', tg_op
    using errcode = '42501';
end;
$$;

drop trigger if exists trg_audit_logs_immutable on public.audit_logs;
create trigger trg_audit_logs_immutable
  before update or delete on public.audit_logs
  for each row execute function private.prevent_audit_log_mutation();

-- 2) Ngăn hạ quyền / khóa / xóa Quản trị viên hoạt động cuối cùng của doanh nghiệp
create or replace function private.prevent_last_admin_removal()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  remaining_admins integer;
begin
  if old.role = 'admin' and old.is_active = true then
    if tg_op = 'DELETE' or (new.role <> 'admin' or new.is_active = false) then
      select count(*)
      into remaining_admins
      from public.user_profiles
      where role = 'admin'
        and is_active = true
        and id <> old.id;

      if remaining_admins = 0 then
        raise exception 'Cannot deactivate, demote, or delete the last active admin'
          using errcode = '23514';
      end if;
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_user_profiles_protect_last_admin on public.user_profiles;
create trigger trg_user_profiles_protect_last_admin
  before update or delete on public.user_profiles
  for each row execute function private.prevent_last_admin_removal();

-- 3) Khóa các trường cốt lõi của đơn nghỉ phép sau khi đã duyệt hoặc từ chối
create or replace function private.lock_leave_after_decision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status in ('approved', 'rejected', 'cancelled') then
    if tg_op = 'DELETE' then
      raise exception 'Cannot delete decided leave request (%).', old.status
        using errcode = '42501';
    end if;

    if new.employee_id is distinct from old.employee_id
       or new.leave_type is distinct from old.leave_type
       or new.duration_type is distinct from old.duration_type
       or new.start_date is distinct from old.start_date
       or new.end_date is distinct from old.end_date
       or new.deducted_days is distinct from old.deducted_days
       or new.is_system_generated is distinct from old.is_system_generated
       or new.parent_leave_request_id is distinct from old.parent_leave_request_id then
      raise exception 'Core fields of a decided leave request are immutable'
        using errcode = '42501';
    end if;

    -- Chỉ cho phép luồng hủy đơn có kiểm soát từ approved -> cancel_requested -> cancelled
    if old.status = 'approved' and new.status not in ('approved', 'cancel_requested', 'cancelled') then
      raise exception 'Invalid status transition from approved to %', new.status
        using errcode = '23514';
    end if;

    if old.status in ('rejected', 'cancelled') and new.status is distinct from old.status then
      raise exception 'Cannot change status once leave request is %', old.status
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_leave_requests_lock_after_decision on public.leave_requests;
create trigger trg_leave_requests_lock_after_decision
  before update or delete on public.leave_requests
  for each row execute function private.lock_leave_after_decision();

-- 4) Khóa bảng lương khi kỳ lương đã chuyển sang paid_locked
create or replace function private.lock_paid_payroll_period()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  allow_unlock text := current_setting('app.allow_payroll_unlock', true);
  target_status text;
begin
  if tg_table_name = 'payroll_periods' then
    target_status := old.status;
  else
    select pp.status into target_status
    from public.payroll_periods pp
    where pp.id = old.payroll_period_id;
  end if;

  if target_status = 'paid_locked' and coalesce(allow_unlock, '') <> 'on' then
    raise exception 'Payroll period is paid_locked and cannot be modified directly'
      using errcode = '42501';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_payroll_periods_lock_paid on public.payroll_periods;
create trigger trg_payroll_periods_lock_paid
  before update or delete on public.payroll_periods
  for each row execute function private.lock_paid_payroll_period();

drop trigger if exists trg_payroll_items_lock_paid on public.payroll_items;
create trigger trg_payroll_items_lock_paid
  before update or delete on public.payroll_items
  for each row execute function private.lock_paid_payroll_period();

-- 5) Chặn sửa/xóa/thêm công và nghỉ phép nằm trong kỳ lương đã khóa sổ (paid_locked)
create or replace function private.block_records_in_locked_payroll()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  check_start date;
  check_end date;
begin
  if tg_table_name = 'attendance_records' then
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
    raise exception 'Cannot mutate attendance or leave records inside a paid_locked payroll period'
      using errcode = '42501';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_attendance_records_locked_payroll on public.attendance_records;
create trigger trg_attendance_records_locked_payroll
  before insert or update or delete on public.attendance_records
  for each row execute function private.block_records_in_locked_payroll();

drop trigger if exists trg_leave_requests_locked_payroll on public.leave_requests;
create trigger trg_leave_requests_locked_payroll
  before insert or update or delete on public.leave_requests
  for each row execute function private.block_records_in_locked_payroll();
