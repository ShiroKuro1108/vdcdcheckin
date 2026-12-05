export const DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh" as const;
export const DEFAULT_CURRENCY = "VND" as const;
export const DEFAULT_LOCALE = "vi-VN" as const;

export const USER_ROLES = ["superadmin", "admin", "manager", "employee"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const BRANCH_ASSIGNABLE_ROLES = ["manager", "employee"] as const;
export type BranchAssignableRole = (typeof BRANCH_ASSIGNABLE_ROLES)[number];

export const CHECK_IN_MODES = ["branch", "field", "wfh"] as const;
export type CheckInMode = (typeof CHECK_IN_MODES)[number];

export const ATTENDANCE_CHANNELS = ["mobile_web", "mobile_app"] as const;
export type AttendanceChannel = (typeof ATTENDANCE_CHANNELS)[number];

export const ATTENDANCE_APPROVAL_STATUSES = [
  "auto_approved",
  "pending_review",
  "approved",
  "rejected",
] as const;
export type AttendanceApprovalStatus =
  (typeof ATTENDANCE_APPROVAL_STATUSES)[number];

export const PAYROLL_STATUSES = ["draft", "approved", "paid_locked"] as const;
export type PayrollStatus = (typeof PAYROLL_STATUSES)[number];

export const LEAVE_TYPES = [
  "annual",
  "sick",
  "personal",
  "unpaid",
  "compensatory",
  "statutory",
] as const;
export type LeaveType = (typeof LEAVE_TYPES)[number];

export const LEAVE_DURATION_TYPES = ["full_day", "half_morning", "half_afternoon"] as const;
export type LeaveDurationType = (typeof LEAVE_DURATION_TYPES)[number];

export const MAX_ATTENDANCE_PHOTO_BYTES = 300 * 1024;

export const PAYROLL_CALCULATION_MODES = ["daily", "hourly"] as const;
export type PayrollCalculationMode = (typeof PAYROLL_CALCULATION_MODES)[number];

export const OVERTIME_REQUEST_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "withdrawn",
] as const;
export type OvertimeRequestStatus = (typeof OVERTIME_REQUEST_STATUSES)[number];
