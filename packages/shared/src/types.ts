import type {
  AttendanceApprovalStatus,
  AttendanceChannel,
  CheckInMode,
  LeaveDurationType,
  LeaveType,
  OvertimeRequestStatus,
  PayrollCalculationMode,
  PayrollStatus,
  UserRole,
} from "./constants";

export type MobileWebPolicy = "all" | "branch_only" | "field_requires_review";
export type StandardWorkdaysMode = "calendar_weekdays" | "fixed_days";
export type EmploymentStatus = "active" | "suspended" | "resigned";
export type DayStatus =
  | "working"
  | "full_day"
  | "late"
  | "half_day"
  | "incomplete"
  | "absent";
export type LeaveStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "withdrawn"
  | "cancel_requested"
  | "cancelled";

export interface CompanySettings {
  singleton_key: true;
  company_name: string;
  tax_code: string | null;
  logo_url: string | null;
  timezone: string;
  currency: string;
  locale: string;
  default_work_hours_per_day: number;
  default_late_grace_minutes: number;
  default_half_day_hours_threshold: number;
  require_photo_on_check_in: boolean;
  require_photo_on_check_out: boolean;
  allow_mobile_web: boolean;
  mobile_web_policy: MobileWebPolicy;
  enable_sandwich_rule: boolean;
  allow_same_day_ot_offset: boolean;
  auto_checkout_time: string;
  standard_workdays_mode: StandardWorkdaysMode;
  fixed_standard_workdays: number;
  weekly_off_days: number[];
  photo_retention_months: number;
  require_admin_2fa: boolean;
}

export interface Branch {
  id: string;
  code: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  geofence_radius_meters: number;
  timezone: string | null;
  default_overtime_hourly_rate?: number;
  default_field_allowance_per_day?: number;
  payroll_calculation_mode?: PayrollCalculationMode;
  enable_daily_allowance?: boolean;
  enable_hourly_allowance?: boolean;
  default_hourly_rate?: number;
  auto_full_day_on_working_day?: boolean;
  full_day_hours_threshold?: number | null;
  half_day_hours_threshold?: number | null;
  late_grace_minutes?: number | null;
  is_active: boolean;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  parent_id: string | null;
  branch_id: string | null;
  manager_employee_id: string | null;
  is_active: boolean;
}

export interface Shift {
  id: string;
  code: string;
  name: string;
  branch_id?: string | null;
  start_time: string;
  end_time: string;
  is_overnight: boolean;
  late_grace_minutes: number;
  early_leave_grace_minutes: number;
  half_day_hours_threshold: number;
  full_day_hours_threshold: number;
  weekly_off_days: number[];
  is_active: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  must_change_password: boolean;
}

export interface EmployeeSummary {
  id: string;
  user_id: string | null;
  employee_code: string;
  full_name: string;
  phone: string | null;
  work_email: string;
  primary_branch_id: string;
  department_id: string;
  job_title: string | null;
  direct_manager_id: string | null;
  default_shift_id: string | null;
  can_field_check_in: boolean;
  can_wfh_check_in: boolean;
  field_auto_approve: boolean;
  employment_status: EmploymentStatus;
}

export interface AttendanceRecord {
  id: string;
  employee_id: string;
  work_date: string;
  shift_id: string | null;
  branch_id: string | null;
  check_in_mode: CheckInMode;
  check_in_channel: AttendanceChannel;
  check_out_channel: AttendanceChannel | null;
  check_in_at: string;
  check_out_at: string | null;
  is_auto_checkout: boolean;
  is_late_sync: boolean;
  check_in_lat: number;
  check_in_lng: number;
  check_in_accuracy_meters: number | null;
  check_in_address: string | null;
  check_in_photo_path: string;
  check_out_lat: number | null;
  check_out_lng: number | null;
  check_out_address: string | null;
  check_out_photo_path: string | null;
  field_note: string | null;
  work_summary: string | null;
  approval_status: AttendanceApprovalStatus;
  actual_work_minutes: number;
  late_minutes: number;
  early_leave_minutes: number;
  overtime_minutes: number;
  day_credit: number;
  day_status: DayStatus;
  client_idempotency_key: string;
  manual_adjusted: boolean;
}

export interface LeaveRequestRecord {
  id: string;
  employee_id: string;
  leave_type: LeaveType;
  duration_type: LeaveDurationType;
  start_date: string;
  end_date: string;
  deducted_days: number;
  reason: string;
  status: LeaveStatus;
  is_system_generated: boolean;
  parent_leave_request_id: string | null;
}

export interface OvertimeRequestRecord {
  id: string;
  employee_id: string;
  work_date: string;
  start_time: string;
  end_time: string;
  requested_hours: number;
  approved_hours: number | null;
  reason: string;
  status: OvertimeRequestStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface PayrollPeriod {
  id: string;
  branch_id?: string | null;
  period_code: string;
  title: string;
  start_date: string;
  end_date: string;
  status: PayrollStatus;
  total_employees: number;
  total_net_pay: number;
  branches?: {
    id?: string;
    code?: string;
    name?: string;
  } | null;
}
