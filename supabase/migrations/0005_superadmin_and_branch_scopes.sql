-- Migration 0005: Multi-Branch Admin Isolation & Superadmin Role
-- 1) Bổ sung role `superadmin`
-- 2) Bảng `admin_branch_scopes` phân quyền Admin theo từng chi nhánh / doanh nghiệp
-- 3) Gắn `branch_id` cho `payroll_periods`, `shifts`, `holidays`, `audit_logs` để tách biệt dữ liệu giữa các chi nhánh
-- 4) Cập nhật `private.*` helpers, RLS policies và triggers bảo vệ toàn vẹn dữ liệu

-- ============================================================================
-- A. CẬP NHẬT ROLE CHECK & TẠO BẢNG PHÂN QUYỀN CHI NHÁNH CHO ADMIN
-- ============================================================================

alter table public.user_profiles
  drop constraint if exists user_profiles_role_check;

alter table public.user_profiles
  add constraint user_profiles_role_check
  check (role in ('superadmin', 'admin', 'manager', 'employee'));

create table if not exists public.admin_branch_scopes (
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, branch_id)
);

create index if not exists admin_branch_scopes_branch_id_idx
  on public.admin_branch_scopes (branch_id);

alter table public.admin_branch_scopes enable row level security;

-- ============================================================================
-- B. PHÂN TÁCH DỮ LIỆU ĐA CHI NHÁNH CHO PAYROLL, SHIFTS, HOLIDAYS, AUDIT LOGS
-- ============================================================================

alter table public.payroll_periods
  add column if not exists branch_id uuid references public.branches(id) on delete restrict;

alter table public.payroll_periods
  drop constraint if exists payroll_periods_period_code_key;

create index if not exists payroll_periods_branch_id_idx
  on public.payroll_periods (branch_id);

create unique index if not exists payroll_periods_branch_period_code_unique_idx
  on public.payroll_periods (
    coalesce(branch_id, '00000000-0000-0000-0000-000000000000'::uuid),
    period_code
  );

alter table public.shifts
  add column if not exists branch_id uuid references public.branches(id) on delete cascade;

create index if not exists shifts_branch_id_idx
  on public.shifts (branch_id);

alter table public.holidays
  add column if not exists branch_id uuid references public.branches(id) on delete cascade;

alter table public.holidays
  drop constraint if exists holidays_holiday_date_key;

create index if not exists holidays_branch_id_idx
  on public.holidays (branch_id);

create unique index if not exists holidays_branch_date_unique_idx
  on public.holidays (
    coalesce(branch_id, '00000000-0000-0000-0000-000000000000'::uuid),
    holiday_date
  );

alter table public.audit_logs
  add column if not exists branch_id uuid;

create index if not exists audit_logs_branch_id_idx
  on public.audit_logs (branch_id, created_at desc);

-- ============================================================================
-- C. BACKFILL AN TOÀN CHO DỮ LIỆU HIỆN CÓ
-- ============================================================================

-- Gắn chi nhánh mặc định cho các tài khoản admin cũ dựa trên hồ sơ nhân sự (nếu có)
insert into public.admin_branch_scopes (user_id, branch_id)
select up.id, e.primary_branch_id
from public.user_profiles up
join public.employees e on e.user_id = up.id
where up.role = 'admin'
on conflict (user_id, branch_id) do nothing;

-- Gắn branch_id cho payroll_periods cũ nếu chưa có
update public.payroll_periods pp
set branch_id = coalesce(
  (
    select e.primary_branch_id
    from public.payroll_items pi
    join public.employees e on e.id = pi.employee_id
    where pi.payroll_period_id = pp.id
    limit 1
  ),
  (
    select b.id
    from public.branches b
    where b.is_active = true
    order by b.created_at asc
    limit 1
  )
)
where pp.branch_id is null;

-- ============================================================================
-- D. CẬP NHẬT PRIVATE SECURITY DEFINER HELPERS & RLS POLICIES
-- ============================================================================

create or replace function private.is_active_superadmin()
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
      and up.role = 'superadmin'
      and up.is_active = true
  );
$$;

create or replace function private.can_admin_access_branch(target_branch_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select private.is_active_superadmin())
    or (
      (select private.is_active_admin())
      and target_branch_id is not null
      and exists (
        select 1
        from public.admin_branch_scopes abs
        where abs.user_id = (select auth.uid())
          and abs.branch_id = target_branch_id
      )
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
    (select private.is_active_superadmin())
    or exists (
      select 1
      from public.employees target
      join public.admin_branch_scopes abs on abs.branch_id = target.primary_branch_id
      where target.id = target_employee_id
        and abs.user_id = (select auth.uid())
        and (select private.is_active_admin())
    )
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
    (select private.is_active_superadmin())
    or target_employee_id = (select private.current_employee_id())
    or exists (
      select 1
      from public.employees target
      join public.admin_branch_scopes abs on abs.branch_id = target.primary_branch_id
      where target.id = target_employee_id
        and abs.user_id = (select auth.uid())
        and (select private.is_active_admin())
    )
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

revoke execute on function private.is_active_superadmin() from public, anon;
revoke execute on function private.can_admin_access_branch(uuid) from public, anon;
grant execute on function private.is_active_superadmin() to authenticated;
grant execute on function private.can_admin_access_branch(uuid) to authenticated;

drop policy if exists admin_branch_scopes_select_self_or_superadmin on public.admin_branch_scopes;
create policy admin_branch_scopes_select_self_or_superadmin
  on public.admin_branch_scopes for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.is_active_superadmin())
  );

drop policy if exists user_profiles_select_self_or_admin on public.user_profiles;
create policy user_profiles_select_self_or_admin
  on public.user_profiles for select
  to authenticated
  using (
    id = (select auth.uid())
    or (select private.is_active_superadmin())
    or (
      (select private.is_active_admin())
      and role in ('manager', 'employee')
      and exists (
        select 1
        from public.employees e
        join public.admin_branch_scopes abs on abs.branch_id = e.primary_branch_id
        where e.user_id = public.user_profiles.id
          and abs.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists manager_scopes_select_self_or_admin on public.manager_scopes;
create policy manager_scopes_select_self_or_admin
  on public.manager_scopes for select
  to authenticated
  using (
    employee_id = (select private.current_employee_id())
    or (select private.is_active_superadmin())
    or (select private.can_manage_employee(employee_id))
  );

drop policy if exists employee_documents_select_owner_or_admin on public.employee_documents;
create policy employee_documents_select_owner_or_admin
  on public.employee_documents for select
  to authenticated
  using (
    employee_id = (select private.current_employee_id())
    or (select private.is_active_superadmin())
    or (select private.can_manage_employee(employee_id))
  );

drop policy if exists password_reset_requests_select_admin on public.password_reset_requests;
create policy password_reset_requests_select_admin
  on public.password_reset_requests for select
  to authenticated
  using (
    (select private.is_active_superadmin())
    or (
      employee_id is not null
      and (select private.can_manage_employee(employee_id))
    )
  );

drop policy if exists payroll_periods_select_policy on public.payroll_periods;
create policy payroll_periods_select_policy
  on public.payroll_periods for select
  to authenticated
  using (
    (select private.is_active_superadmin())
    or (
      branch_id is not null
      and (select private.can_admin_access_branch(branch_id))
    )
    or (
      (select private.current_user_role()) is not null
      and status in ('approved', 'paid_locked')
      and (
        branch_id is null
        or exists (
          select 1
          from public.employees e
          where e.id = (select private.current_employee_id())
            and e.primary_branch_id = public.payroll_periods.branch_id
        )
      )
    )
  );

drop policy if exists payroll_items_select_strict on public.payroll_items;
create policy payroll_items_select_strict
  on public.payroll_items for select
  to authenticated
  using (
    (select private.is_active_superadmin())
    or (
      (select private.is_active_admin())
      and (select private.can_view_employee_payroll(employee_id))
    )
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

drop policy if exists audit_logs_select_admin_only on public.audit_logs;
create policy audit_logs_select_admin_only
  on public.audit_logs for select
  to authenticated
  using (
    (select private.is_active_superadmin())
    or (
      branch_id is not null
      and (select private.can_admin_access_branch(branch_id))
    )
  );

-- ============================================================================
-- E. CẬP NHẬT TRIGGERS (BẢO VỆ SUPERADMIN CUỐI CÙNG & KHÓA SỔ THEO CHI NHÁNH)
-- ============================================================================

create or replace function private.prevent_last_admin_removal()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  remaining_superadmins integer;
  remaining_admins integer;
begin
  if old.role = 'superadmin' and old.is_active = true then
    if tg_op = 'DELETE' or (new.role <> 'superadmin' or new.is_active = false) then
      select count(*)
      into remaining_superadmins
      from public.user_profiles
      where role = 'superadmin'
        and is_active = true
        and id <> old.id;

      if remaining_superadmins = 0 then
        raise exception 'Cannot deactivate, demote, or delete the last active superadmin'
          using errcode = '23514';
      end if;
    end if;
  elsif old.role = 'admin' and old.is_active = true then
    if tg_op = 'DELETE' or (new.role <> 'admin' or new.is_active = false) then
      select count(*)
      into remaining_superadmins
      from public.user_profiles
      where role = 'superadmin'
        and is_active = true;

      if remaining_superadmins = 0 then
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
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create or replace function private.block_records_in_locked_payroll()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  check_start date;
  check_end date;
  target_employee_id uuid;
  emp_branch_id uuid;
begin
  target_employee_id := coalesce(new.employee_id, old.employee_id);

  if tg_table_name = 'attendance_records' then
    check_start := coalesce(new.work_date, old.work_date);
    check_end := check_start;
  else
    check_start := coalesce(new.start_date, old.start_date);
    check_end := coalesce(new.end_date, old.end_date);
  end if;

  select e.primary_branch_id
  into emp_branch_id
  from public.employees e
  where e.id = target_employee_id;

  if exists (
    select 1
    from public.payroll_periods pp
    where pp.status = 'paid_locked'
      and pp.start_date <= check_end
      and pp.end_date >= check_start
      and (pp.branch_id is null or pp.branch_id = emp_branch_id)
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
