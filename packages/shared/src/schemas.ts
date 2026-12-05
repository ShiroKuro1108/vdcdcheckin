import { z } from "zod";
import {
  ATTENDANCE_CHANNELS,
  CHECK_IN_MODES,
  LEAVE_DURATION_TYPES,
  LEAVE_TYPES,
  PAYROLL_CALCULATION_MODES,
  USER_ROLES,
} from "./constants";

export const coordinatesSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracyMeters: z.number().min(0).max(100_000).optional(),
});

export const reverseGeocodeRequestSchema = coordinatesSchema.pick({
  latitude: true,
  longitude: true,
});

export const loginRequestSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(6).max(128),
});

export const changePasswordRequestSchema = z.object({
  newPassword: z
    .string()
    .min(8, "Mật khẩu mới phải có ít nhất 8 ký tự.")
    .max(128)
    .regex(/[A-Z]/, "Cần ít nhất 1 chữ hoa.")
    .regex(/[a-z]/, "Cần ít nhất 1 chữ thường.")
    .regex(/[0-9]/, "Cần ít nhất 1 chữ số."),
});

export const forgotPasswordRequestSchema = z.object({
  identifier: z.string().trim().min(3).max(200),
});

export const uploadPhotoUrlRequestSchema = z.object({
  kind: z.enum(["check_in", "check_out", "field_visit"]).default("check_in"),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp"]).default("image/jpeg"),
});

export const checkInRequestSchema = z
  .object({
    mode: z.enum(CHECK_IN_MODES),
    channel: z.enum(ATTENDANCE_CHANNELS),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    accuracyMeters: z.number().min(0).max(100_000).optional(),
    branchId: z.string().uuid().optional(),
    fieldNote: z.string().trim().max(500).optional(),
    photoPath: z.string().trim().min(1).max(500),
    resolvedAddress: z.string().trim().max(500).optional(),
    deviceIntegrity: z.record(z.string(), z.unknown()).optional(),
    isLateSync: z.boolean().optional(),
    clientIdempotencyKey: z.string().trim().min(8).max(128),
    capturedAt: z.string().datetime().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.mode === "field" && (!data.fieldNote || data.fieldNote.length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fieldNote"],
        message: "Check-in hiện trường cần nhập thông tin nhiệm vụ hoặc khách hàng.",
      });
    }
  });

export const checkOutRequestSchema = z.object({
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  accuracyMeters: z.number().min(0).max(100_000).optional(),
  channel: z.enum(ATTENDANCE_CHANNELS).default("mobile_web"),
  photoPath: z.string().trim().min(1).max(500).optional(),
  resolvedAddress: z.string().trim().max(500).optional(),
  workSummary: z.string().trim().max(500).optional(),
  clientIdempotencyKey: z.string().trim().min(8).max(128),
});

export const fieldVisitCreateSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracyMeters: z.number().min(0).max(100_000).optional(),
  resolvedAddress: z.string().trim().max(500).optional(),
  photoPath: z.string().trim().min(1).max(500),
  note: z.string().trim().min(3).max(500),
  clientIdempotencyKey: z.string().trim().min(8).max(128),
});

export const attendanceReviewSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  reviewNote: z.string().trim().min(2).max(500),
});

export const attendanceAdjustmentCreateSchema = z.object({
  attendanceRecordId: z.string().uuid().optional(),
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  adjustmentType: z.enum([
    "forgot_check_in",
    "forgot_check_out",
    "location_issue",
    "other",
  ]),
  requestedCheckInAt: z.string().datetime().optional(),
  requestedCheckOutAt: z.string().datetime().optional(),
  reason: z.string().trim().min(5).max(1000),
});

export const attendanceAdjustmentReviewSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  reviewNote: z.string().trim().min(2).max(500),
});

export const attendanceAdjustmentUpdateSchema = attendanceAdjustmentCreateSchema.extend({
  id: z.string().uuid(),
});

const leaveRequestFields = z.object({
  leaveType: z.enum(LEAVE_TYPES),
  durationType: z.enum(LEAVE_DURATION_TYPES),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().trim().min(3).max(1000),
});

function validateLeaveRange(
  data: z.infer<typeof leaveRequestFields>,
  ctx: z.RefinementCtx,
) {
  if (data.endDate < data.startDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["endDate"],
      message: "Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.",
    });
  }
  if (data.durationType !== "full_day" && data.startDate !== data.endDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["durationType"],
      message: "Nghỉ nửa ngày chỉ được chọn trong cùng 1 ngày.",
    });
  }
}

export const leaveRequestCreateSchema = leaveRequestFields.superRefine(validateLeaveRange);

export const leaveRequestUpdateSchema = leaveRequestFields
  .extend({ id: z.string().uuid() })
  .superRefine(validateLeaveRange);

export const leaveReviewSchema = z
  .object({
    decision: z.enum(["approved", "rejected"]),
    rejectionReason: z.string().trim().max(500).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.decision === "rejected" &&
      (!data.rejectionReason || data.rejectionReason.length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rejectionReason"],
        message: "Bắt buộc nhập lý do khi từ chối đơn nghỉ phép.",
      });
    }
  });

export const wfhRequestCreateSchema = z.object({
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().trim().min(3).max(500),
});

export const wfhRequestUpdateSchema = wfhRequestCreateSchema.extend({
  id: z.string().uuid(),
});

export const overtimeRequestCreateSchema = z.object({
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  requestedHours: z.number().min(0.25, "Tối thiểu 0.25 giờ (15 phút).").max(24),
  reason: z.string().trim().min(3, "Vui lòng nhập lý do tăng ca.").max(500),
});

export const overtimeRequestUpdateSchema = overtimeRequestCreateSchema.extend({
  id: z.string().uuid(),
});

export const overtimeRequestReviewSchema = z
  .object({
    decision: z.enum(["approved", "rejected"]),
    approvedHours: z.number().min(0).max(24).optional(),
    reviewNote: z.string().trim().max(500).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.decision === "rejected" &&
      (!data.reviewNote || data.reviewNote.length < 2)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reviewNote"],
        message: "Bắt buộc nhập lý do khi từ chối phiếu tăng ca.",
      });
    }
  });

export const payrollPeriodCreateSchema = z.object({
  branchId: z.string().uuid().optional(),
  periodCode: z.string().trim().min(4).max(32),
  title: z.string().trim().min(3).max(150),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  recalculate: z.boolean().optional().default(false),
});

export const payrollItemAdjustSchema = z.object({
  manualBonus: z.number().min(0).max(1_000_000_000),
  manualDeduction: z.number().min(0).max(1_000_000_000),
  adjustmentNote: z.string().trim().min(3).max(500),
});

export const webPushSubscribeSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
  userAgent: z.string().max(500).optional(),
});

export const adminBranchSchema = z.object({
  code: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(150),
  address: z.string().trim().min(3).max(300),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  geofenceRadiusMeters: z.number().int().min(10).max(10_000).default(150),
  timezone: z.string().trim().max(64).nullable().optional(),
  defaultOvertimeHourlyRate: z.number().min(0).max(100_000_000).default(0),
  defaultFieldAllowancePerDay: z.number().min(0).max(100_000_000).default(0),
  payrollCalculationMode: z.enum(PAYROLL_CALCULATION_MODES).default("daily"),
  enableDailyAllowance: z.boolean().default(true),
  enableHourlyAllowance: z.boolean().default(false),
  defaultHourlyRate: z.number().min(0).max(100_000_000).default(0),
  autoFullDayOnWorkingDay: z.boolean().default(true),
  fullDayHoursThreshold: z.number().min(0.5).max(24).nullable().optional(),
  halfDayHoursThreshold: z.number().min(0).max(24).nullable().optional(),
  lateGraceMinutes: z.number().int().min(0).max(180).nullable().optional(),
  isActive: z.boolean().default(true),
});

export const adminDepartmentSchema = z.object({
  code: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(150),
  parentId: z.string().uuid().nullable().optional(),
  branchId: z.string().uuid().nullable().optional(),
  managerEmployeeId: z.string().uuid().nullable().optional(),
  isActive: z.boolean().default(true),
});

export const adminShiftSchema = z.object({
  branchId: z.string().uuid().nullable().optional(),
  code: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(150),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  isOvernight: z.boolean().default(false),
  lateGraceMinutes: z.number().int().min(0).max(180).default(10),
  earlyLeaveGraceMinutes: z.number().int().min(0).max(180).default(5),
  halfDayHoursThreshold: z.number().min(0).max(24).default(4),
  fullDayHoursThreshold: z.number().min(0.5).max(24).default(7.5),
  weeklyOffDays: z.array(z.number().int().min(0).max(6)).default([0]),
  isActive: z.boolean().default(true),
});

export const adminEmployeeCreateSchema = z.object({
  email: z.string().trim().email(),
  temporaryPassword: z.string().min(8).max(128).optional(),
  role: z.enum(USER_ROLES).default("employee"),
  employeeCode: z.string().trim().min(2).max(40),
  fullName: z.string().trim().min(2).max(150),
  phone: z.string().trim().max(30).optional(),
  primaryBranchId: z.string().uuid(),
  departmentId: z.string().uuid(),
  jobTitle: z.string().trim().max(120).optional(),
  defaultShiftId: z.string().uuid().optional(),
  canFieldCheckIn: z.boolean().default(false),
  canWfhCheckIn: z.boolean().default(false),
  fieldAutoApprove: z.boolean().default(true),
  baseSalary: z.number().min(0).default(0),
  fixedAllowance: z.number().min(0).default(0),
  fieldAllowancePerDay: z.number().min(0).optional(),
  overtimeHourlyRate: z.number().min(0).optional(),
});

export const superadminCreateAdminSchema = z.object({
  email: z.string().trim().email(),
  temporaryPassword: z.string().min(8).max(128).optional(),
  fullName: z.string().trim().min(2).max(150),
  phone: z.string().trim().max(30).optional(),
  branchIds: z.array(z.string().uuid()).min(1, "Phải chọn ít nhất 1 chi nhánh / doanh nghiệp."),
  createEmployeeProfile: z.boolean().optional().default(false),
  employeeCode: z.string().trim().min(2).max(40).optional(),
  departmentId: z.string().uuid().optional(),
  defaultShiftId: z.string().uuid().optional(),
  jobTitle: z.string().trim().max(120).optional(),
});

export const superadminUpdateAdminSchema = z.object({
  userId: z.string().uuid(),
  branchIds: z.array(z.string().uuid()).min(1).optional(),
  isActive: z.boolean().optional(),
  resetPassword: z.string().min(8).max(128).optional(),
  generateNewTempPassword: z.boolean().optional(),
});

export type CheckInRequest = z.infer<typeof checkInRequestSchema>;
export type CheckOutRequest = z.infer<typeof checkOutRequestSchema>;
export type ReverseGeocodeRequest = z.infer<typeof reverseGeocodeRequestSchema>;
export type LeaveRequestCreate = z.infer<typeof leaveRequestCreateSchema>;
