import { adminBranchSchema } from "@chamcong/shared";
import { NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit/logger";
import { requireAuth, requireBranchAccess, requireRole } from "@/lib/auth/context";
import { ApiError, assertUuid, jsonError, parseJsonBody } from "@/lib/http/responses";
import { createAdminClient } from "@/lib/supabase/admin";

const branchCreateSchema = adminBranchSchema.extend({
  allowAllEmployees: z.boolean().optional().default(false),
});

const branchPatchSchema = adminBranchSchema.partial().extend({
  id: z.string().uuid(),
  syncEmployeesRates: z.boolean().optional().default(true),
});

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request);
    const admin = createAdminClient();
    let query = admin
      .from("branches")
      .select("*")
      .order("code", { ascending: true });

    if (ctx.profile.role === "admin") {
      if (ctx.adminBranchIds.length === 0) {
        return NextResponse.json({ ok: true, items: [] });
      }
      query = query.in("id", ctx.adminBranchIds);
    } else if (ctx.profile.role === "employee" || ctx.profile.role === "manager") {
      if (!ctx.employee) {
        return NextResponse.json({ ok: true, items: [] });
      }
      const { data: extraRows } = await admin
        .from("employee_allowed_branches")
        .select("branch_id")
        .eq("employee_id", ctx.employee.id);
      const allowedIds = Array.from(
        new Set([
          ctx.employee.primary_branch_id,
          ...(extraRows ?? []).map((r) => r.branch_id as string),
        ]),
      );
      query = query.in("id", allowedIds);
    }

    const { data, error } = await query;
    if (error) throw new ApiError(500, "QUERY_FAILED", error.message);
    return NextResponse.json({ ok: true, items: data ?? [] });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["superadmin"]);
    const body = await parseJsonBody(request, branchCreateSchema);
    const admin = createAdminClient();

    const { data: created, error } = await admin
      .from("branches")
      .insert({
        code: body.code,
        name: body.name,
        address: body.address,
        latitude: body.latitude,
        longitude: body.longitude,
        geofence_radius_meters: body.geofenceRadiusMeters,
        timezone: body.timezone ?? null,
        default_overtime_hourly_rate: body.defaultOvertimeHourlyRate,
        default_field_allowance_per_day: body.defaultFieldAllowancePerDay,
        payroll_calculation_mode: body.payrollCalculationMode,
        enable_daily_allowance: body.enableDailyAllowance,
        enable_hourly_allowance: body.enableHourlyAllowance,
        default_hourly_rate: body.defaultHourlyRate,
        auto_full_day_on_working_day: body.autoFullDayOnWorkingDay,
        full_day_hours_threshold: body.fullDayHoursThreshold ?? null,
        half_day_hours_threshold: body.halfDayHoursThreshold ?? null,
        late_grace_minutes: body.lateGraceMinutes ?? null,
        is_active: body.isActive,
      })
      .select("*")
      .single();

    if (error || !created) {
      throw new ApiError(409, "BRANCH_CREATE_FAILED", error?.message || "Lỗi tạo chi nhánh.");
    }

    if (body.allowAllEmployees) {
      const { data: activeEmps } = await admin
        .from("employees")
        .select("id")
        .eq("employment_status", "active");
      if (activeEmps && activeEmps.length > 0) {
        await admin.from("employee_allowed_branches").upsert(
          activeEmps.map((e) => ({
            employee_id: e.id as string,
            branch_id: created.id as string,
          })),
          { onConflict: "employee_id,branch_id" },
        );
      }
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      branchId: created.id,
      action: "BRANCH_CREATE",
      entityType: "branches",
      entityId: created.id,
      afterData: { ...created, allowAllEmployees: body.allowAllEmployees },
    });

    return NextResponse.json({ ok: true, item: created }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["superadmin", "admin"]);
    const body = await parseJsonBody(request, branchPatchSchema);
    requireBranchAccess(ctx, body.id);
    const admin = createAdminClient();

    if (
      body.fullDayHoursThreshold !== undefined &&
      body.halfDayHoursThreshold !== undefined &&
      body.fullDayHoursThreshold !== null &&
      body.halfDayHoursThreshold !== null &&
      body.halfDayHoursThreshold > body.fullDayHoursThreshold
    ) {
      throw new ApiError(
        400,
        "INVALID_HOUR_THRESHOLDS",
        "Số giờ tính 0.5 công không được lớn hơn số giờ tính 1 công.",
      );
    }

    const patch: Record<string, unknown> = {};
    if (body.code !== undefined) patch.code = body.code;
    if (body.name !== undefined) patch.name = body.name;
    if (body.address !== undefined) patch.address = body.address;
    if (body.latitude !== undefined) patch.latitude = body.latitude;
    if (body.longitude !== undefined) patch.longitude = body.longitude;
    if (body.geofenceRadiusMeters !== undefined) {
      patch.geofence_radius_meters = body.geofenceRadiusMeters;
    }
    if (body.timezone !== undefined) patch.timezone = body.timezone;
    if (body.defaultOvertimeHourlyRate !== undefined) {
      patch.default_overtime_hourly_rate = body.defaultOvertimeHourlyRate;
    }
    if (body.defaultFieldAllowancePerDay !== undefined) {
      patch.default_field_allowance_per_day = body.defaultFieldAllowancePerDay;
    }
    if (body.payrollCalculationMode !== undefined) {
      patch.payroll_calculation_mode = body.payrollCalculationMode;
    }
    if (body.enableDailyAllowance !== undefined) {
      patch.enable_daily_allowance = body.enableDailyAllowance;
    }
    if (body.enableHourlyAllowance !== undefined) {
      patch.enable_hourly_allowance = body.enableHourlyAllowance;
    }
    if (body.defaultHourlyRate !== undefined) {
      patch.default_hourly_rate = body.defaultHourlyRate;
    }
    if (body.autoFullDayOnWorkingDay !== undefined) {
      patch.auto_full_day_on_working_day = body.autoFullDayOnWorkingDay;
    }
    if (body.fullDayHoursThreshold !== undefined) {
      patch.full_day_hours_threshold = body.fullDayHoursThreshold;
    }
    if (body.halfDayHoursThreshold !== undefined) {
      patch.half_day_hours_threshold = body.halfDayHoursThreshold;
    }
    if (body.lateGraceMinutes !== undefined) {
      patch.late_grace_minutes = body.lateGraceMinutes;
    }
    if (body.isActive !== undefined && ctx.profile.role === "superadmin") {
      patch.is_active = body.isActive;
    }

    const { data: updated, error } = await admin
      .from("branches")
      .update(patch)
      .eq("id", body.id)
      .select("*")
      .single();

    if (error || !updated) {
      throw new ApiError(404, "BRANCH_UPDATE_FAILED", error?.message || "Lỗi cập nhật.");
    }

    let syncedCount = 0;
    if (
      body.syncEmployeesRates &&
      (body.defaultOvertimeHourlyRate !== undefined ||
        body.defaultFieldAllowancePerDay !== undefined)
    ) {
      const { data: branchEmps } = await admin
        .from("employees")
        .select("id")
        .eq("primary_branch_id", body.id);

      const empIds = (branchEmps ?? []).map((e) => e.id as string);
      if (empIds.length > 0) {
        const compPatch: Record<string, unknown> = {};
        if (body.defaultOvertimeHourlyRate !== undefined) {
          compPatch.overtime_hourly_rate = body.defaultOvertimeHourlyRate;
        }
        if (body.defaultFieldAllowancePerDay !== undefined) {
          compPatch.field_allowance_per_day = body.defaultFieldAllowancePerDay;
        }
        await admin
          .from("employee_compensation")
          .update(compPatch)
          .in("employee_id", empIds);
        syncedCount = empIds.length;
      }
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      branchId: body.id,
      action: "BRANCH_UPDATE",
      entityType: "branches",
      entityId: body.id,
      afterData: { ...updated, syncedEmployeesCount: syncedCount },
    });

    return NextResponse.json({ ok: true, item: updated, syncedEmployeesCount: syncedCount });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireAuth(request);
    requireRole(ctx, ["superadmin"]);
    const { searchParams } = new URL(request.url);
    const id = assertUuid(searchParams.get("id") || "", "Branch ID");
    const admin = createAdminClient();

    const [{ count: empCount }, { count: attCount }] = await Promise.all([
      admin
        .from("employees")
        .select("id", { count: "exact", head: true })
        .eq("primary_branch_id", id),
      admin
        .from("attendance_records")
        .select("id", { count: "exact", head: true })
        .eq("branch_id", id),
    ]);

    if ((empCount ?? 0) > 0 || (attCount ?? 0) > 0) {
      throw new ApiError(
        409,
        "BRANCH_IN_USE",
        "Chi nhánh đang là chi nhánh chính của nhân sự hoặc đã có dữ liệu chấm công; hãy dùng nút Tắt thay vì xóa.",
      );
    }

    const { data: existing } = await admin
      .from("branches")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "BRANCH_NOT_FOUND", "Không tìm thấy chi nhánh.");
    }

    const { error } = await admin.from("branches").delete().eq("id", id);
    if (error) {
      throw new ApiError(409, "BRANCH_DELETE_FAILED", error.message);
    }

    await writeAuditLog({
      actorUserId: ctx.userId,
      actorRole: ctx.profile.role,
      branchId: id,
      action: "BRANCH_DELETE",
      entityType: "branches",
      entityId: id,
      beforeData: existing,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
