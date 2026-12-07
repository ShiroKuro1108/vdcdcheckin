"use client";

import { useEffect, useRef, useState } from "react";
import type {
  Branch,
  CompanySettings,
  Department,
  MobileWebPolicy,
  Shift,
} from "@chamcong/shared";
import { Pencil, Trash2 } from "lucide-react";
import { useAdminSession } from "@/lib/admin/use-admin-session";
import { getCachedValue, invalidateCachePrefix, setCachedValue } from "@/lib/client-cache";

interface HolidayRow {
  id: string;
  branch_id?: string | null;
  holiday_date: string;
  name: string;
  is_national: boolean;
}

export default function AdminOrganizationPage() {
  const session = useAdminSession();
  const isSuperadmin = session.profile?.role === "superadmin";
  const initialSettings = getCachedValue<{ settings?: CompanySettings }>("ref:settings", 120_000);
  const initialBranches = getCachedValue<{ items?: Branch[] }>("ref:branches", 120_000);
  const initialDepts = getCachedValue<{ items?: Department[] }>("ref:departments", 120_000);
  const initialShifts = getCachedValue<{ items?: Shift[] }>("ref:shifts", 120_000);
  const initialHolidays = getCachedValue<HolidayRow[]>("admin:holidays", 120_000);

  const [settings, setSettings] = useState<CompanySettings | null>(
    initialSettings?.settings ?? null,
  );
  const [branches, setBranches] = useState<Branch[]>(initialBranches?.items ?? []);
  const [departments, setDepartments] = useState<Department[]>(initialDepts?.items ?? []);
  const [shifts, setShifts] = useState<Shift[]>(initialShifts?.items ?? []);
  const [holidays, setHolidays] = useState<HolidayRow[]>(initialHolidays ?? []);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null,
  );

  // Branch create form
  const [bCode, setBCode] = useState("");
  const [bName, setBName] = useState("");
  const [bAddr, setBAddr] = useState("");
  const [bLat, setBLat] = useState("13.9833");
  const [bLng, setBLng] = useState("108.0000");
  const [bRadius, setBRadius] = useState("200");
  const [bAllowAll, setBAllowAll] = useState(true);

  // Branch edit modal
  const editBranchRef = useRef<HTMLDialogElement>(null);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [syncRatesOnSave, setSyncRatesOnSave] = useState(true);

  // Department create + edit
  const [dCode, setDCode] = useState("");
  const [dName, setDName] = useState("");
  const [dBranchId, setDBranchId] = useState("");
  const editDeptRef = useRef<HTMLDialogElement>(null);
  const [editingDept, setEditingDept] = useState<Department | null>(null);

  // Shift create + edit
  const [sCode, setSCode] = useState("");
  const [sName, setSName] = useState("");
  const [sBranchId, setSBranchId] = useState("");
  const [sStart, setSStart] = useState("08:00");
  const [sEnd, setSEnd] = useState("17:30");
  const editShiftRef = useRef<HTMLDialogElement>(null);
  const [editingShift, setEditingShift] = useState<Shift | null>(null);

  // Holiday create form
  const [hDate, setHDate] = useState("");
  const [hName, setHName] = useState("");
  const [hBranchId, setHBranchId] = useState("");

  async function reload() {
    invalidateCachePrefix("ref:");
    const [sRes, bRes, dRes, shRes, hRes] = await Promise.all([
      fetch("/api/v1/admin/settings"),
      fetch("/api/v1/admin/branches"),
      fetch("/api/v1/admin/departments"),
      fetch("/api/v1/admin/shifts"),
      fetch("/api/v1/admin/holidays"),
    ]);
    if (sRes.ok) {
      const sj = (await sRes.json()) as { settings?: CompanySettings };
      if (sj.settings) {
        setSettings(sj.settings);
        setCachedValue("ref:settings", sj);
      }
    }
    if (bRes.ok) {
      const bj = (await bRes.json()) as { items?: Branch[] };
      setBranches(bj.items ?? []);
      setCachedValue("ref:branches", bj);
    }
    if (dRes.ok) {
      const dj = (await dRes.json()) as { items?: Department[] };
      setDepartments(dj.items ?? []);
      setCachedValue("ref:departments", dj);
    }
    if (shRes.ok) {
      const shj = (await shRes.json()) as { items?: Shift[] };
      setShifts(shj.items ?? []);
      setCachedValue("ref:shifts", shj);
    }
    if (hRes.ok) {
      const hj = ((await hRes.json()) as { items?: HolidayRow[] }).items ?? [];
      setHolidays(hj);
      setCachedValue("admin:holidays", hj);
    }
  }

  useEffect(() => {
    let active = true;
    async function init() {
      const [sRes, bRes, dRes, shRes, hRes] = await Promise.all([
        fetch("/api/v1/admin/settings"),
        fetch("/api/v1/admin/branches"),
        fetch("/api/v1/admin/departments"),
        fetch("/api/v1/admin/shifts"),
        fetch("/api/v1/admin/holidays"),
      ]);
      if (!active) return;
      if (sRes.ok) {
        const sj = (await sRes.json()) as { settings?: CompanySettings };
        if (sj.settings) {
          setSettings(sj.settings);
          setCachedValue("ref:settings", sj);
        }
      }
      if (bRes.ok) {
        const bj = (await bRes.json()) as { items?: Branch[] };
        const bList = bj.items ?? [];
        setBranches(bList);
        setCachedValue("ref:branches", bj);
        const firstBranch = bList[0];
        if (firstBranch) {
          setDBranchId((prev) => prev || firstBranch.id);
        }
      }
      if (dRes.ok) {
        const dj = (await dRes.json()) as { items?: Department[] };
        setDepartments(dj.items ?? []);
        setCachedValue("ref:departments", dj);
      }
      if (shRes.ok) {
        const shj = (await shRes.json()) as { items?: Shift[] };
        setShifts(shj.items ?? []);
        setCachedValue("ref:shifts", shj);
      }
      if (hRes.ok) {
        const hj = ((await hRes.json()) as { items?: HolidayRow[] }).items ?? [];
        setHolidays(hj);
        setCachedValue("admin:holidays", hj);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  async function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings) return;
    const res = await fetch("/api/v1/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company_name: settings.company_name,
        allow_mobile_web: settings.allow_mobile_web,
        mobile_web_policy: settings.mobile_web_policy,
        enable_sandwich_rule: settings.enable_sandwich_rule,
        allow_same_day_ot_offset: settings.allow_same_day_ot_offset,
        default_late_grace_minutes: Number(settings.default_late_grace_minutes),
      }),
    });
    if (res.ok) {
      setFeedback({ type: "ok", text: "Đã lưu chính sách doanh nghiệp." });
      await reload();
    } else {
      const j = (await res.json()) as { error?: string };
      setFeedback({ type: "err", text: j.error || "Không thể lưu chính sách." });
    }
  }

  async function createBranch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const res = await fetch("/api/v1/admin/branches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: bCode.trim(),
        name: bName.trim(),
        address: bAddr.trim(),
        latitude: Number(bLat),
        longitude: Number(bLng),
        geofenceRadiusMeters: Number(bRadius),
        allowAllEmployees: bAllowAll,
      }),
    });
    const j = (await res.json()) as { ok?: boolean; error?: string };
    if (res.ok && j.ok) {
      setBCode("");
      setBName("");
      setBAddr("");
      setFeedback({ type: "ok", text: "Đã thêm chi nhánh mới." });
      await reload();
    } else {
      setFeedback({ type: "err", text: j.error || "Không thể thêm chi nhánh." });
    }
  }

  async function saveBranchEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingBranch) return;
    const res = await fetch("/api/v1/admin/branches", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editingBranch.id,
        code: editingBranch.code,
        name: editingBranch.name,
        address: editingBranch.address,
        latitude: Number(editingBranch.latitude),
        longitude: Number(editingBranch.longitude),
        geofenceRadiusMeters: Number(editingBranch.geofence_radius_meters),
        defaultOvertimeHourlyRate: Number(editingBranch.default_overtime_hourly_rate ?? 0),
        defaultFieldAllowancePerDay: Number(editingBranch.default_field_allowance_per_day ?? 0),
        payrollCalculationMode: editingBranch.payroll_calculation_mode ?? "daily",
        enableDailyAllowance: editingBranch.enable_daily_allowance ?? false,
        enableHourlyAllowance: editingBranch.enable_hourly_allowance ?? true,
        defaultHourlyRate: Number(editingBranch.default_hourly_rate ?? 0),
        autoFullDayOnWorkingDay: editingBranch.auto_full_day_on_working_day ?? true,
        fullDayHoursThreshold:
          editingBranch.full_day_hours_threshold !== null &&
          editingBranch.full_day_hours_threshold !== undefined
            ? Number(editingBranch.full_day_hours_threshold)
            : null,
        halfDayHoursThreshold:
          editingBranch.half_day_hours_threshold !== null &&
          editingBranch.half_day_hours_threshold !== undefined
            ? Number(editingBranch.half_day_hours_threshold)
            : null,
        lateGraceMinutes:
          editingBranch.late_grace_minutes !== null &&
          editingBranch.late_grace_minutes !== undefined
            ? Number(editingBranch.late_grace_minutes)
            : null,
        syncEmployeesRates: syncRatesOnSave,
      }),
    });
    const j = (await res.json()) as {
      ok?: boolean;
      error?: string;
      syncedEmployeesCount?: number;
    };
    if (res.ok && j.ok) {
      editBranchRef.current?.close();
      setFeedback({
        type: "ok",
        text:
          syncRatesOnSave && (j.syncedEmployeesCount ?? 0) > 0
            ? `Đã cập nhật chi nhánh & đồng bộ định mức cho ${j.syncedEmployeesCount} nhân sự.`
            : "Đã cập nhật chi nhánh.",
      });
      await reload();
    } else {
      setFeedback({ type: "err", text: j.error || "Không thể cập nhật chi nhánh." });
    }
  }

  async function toggleBranch(branch: Branch) {
    await fetch("/api/v1/admin/branches", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: branch.id, isActive: !branch.is_active }),
    });
    await reload();
  }

  async function deleteBranch(branch: Branch) {
    if (!window.confirm(`Xóa chi nhánh "${branch.name}" (${branch.code})?`)) return;
    const res = await fetch(`/api/v1/admin/branches?id=${branch.id}`, {
      method: "DELETE",
    });
    const j = (await res.json()) as { ok?: boolean; error?: string };
    if (res.ok && j.ok) {
      setFeedback({ type: "ok", text: `Đã xóa chi nhánh ${branch.name}.` });
      await reload();
    } else {
      setFeedback({ type: "err", text: j.error || "Không thể xóa chi nhánh." });
    }
  }

  async function createDepartment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const res = await fetch("/api/v1/admin/departments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: dCode.trim(),
        name: dName.trim(),
        branchId: dBranchId || branches[0]?.id || undefined,
      }),
    });
    const j = (await res.json()) as { ok?: boolean; error?: string };
    if (res.ok && j.ok) {
      setDCode("");
      setDName("");
      setFeedback({ type: "ok", text: "Đã thêm phòng ban." });
      await reload();
    } else {
      setFeedback({ type: "err", text: j.error || "Không thể thêm phòng ban." });
    }
  }

  async function saveDeptEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingDept) return;
    const res = await fetch("/api/v1/admin/departments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editingDept.id,
        code: editingDept.code,
        name: editingDept.name,
      }),
    });
    if (res.ok) {
      editDeptRef.current?.close();
      setFeedback({ type: "ok", text: "Đã cập nhật phòng ban." });
      await reload();
    }
  }

  async function deleteDepartment(dept: Department) {
    if (!window.confirm(`Xóa phòng ban "${dept.name}" (${dept.code})?`)) return;
    const res = await fetch(`/api/v1/admin/departments?id=${dept.id}`, {
      method: "DELETE",
    });
    const j = (await res.json()) as { ok?: boolean; error?: string };
    if (res.ok && j.ok) {
      setFeedback({ type: "ok", text: `Đã xóa phòng ban ${dept.name}.` });
      await reload();
    } else {
      setFeedback({ type: "err", text: j.error || "Không thể xóa phòng ban." });
    }
  }

  async function createShift(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const res = await fetch("/api/v1/admin/shifts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: sCode.trim(),
        name: sName.trim(),
        branchId: sBranchId || (isSuperadmin ? null : branches[0]?.id ?? null),
        startTime: sStart,
        endTime: sEnd,
      }),
    });
    const j = (await res.json()) as { ok?: boolean; error?: string };
    if (res.ok && j.ok) {
      setSCode("");
      setSName("");
      setFeedback({ type: "ok", text: "Đã thêm ca làm việc." });
      await reload();
    } else {
      setFeedback({ type: "err", text: j.error || "Không thể thêm ca làm." });
    }
  }

  async function saveShiftEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingShift) return;
    const res = await fetch("/api/v1/admin/shifts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editingShift.id,
        code: editingShift.code,
        name: editingShift.name,
        startTime: editingShift.start_time.slice(0, 5),
        endTime: editingShift.end_time.slice(0, 5),
      }),
    });
    if (res.ok) {
      editShiftRef.current?.close();
      setFeedback({ type: "ok", text: "Đã cập nhật ca làm việc." });
      await reload();
    }
  }

  async function deleteShift(shift: Shift) {
    if (!window.confirm(`Xóa ca làm việc "${shift.name}"?`)) return;
    const res = await fetch(`/api/v1/admin/shifts?id=${shift.id}`, {
      method: "DELETE",
    });
    const j = (await res.json()) as { ok?: boolean; error?: string };
    if (res.ok && j.ok) {
      setFeedback({ type: "ok", text: `Đã xóa ca ${shift.name}.` });
      await reload();
    } else {
      setFeedback({ type: "err", text: j.error || "Không thể xóa ca làm." });
    }
  }

  async function createHoliday(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const res = await fetch("/api/v1/admin/holidays", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        holidayDate: hDate,
        name: hName.trim(),
        branchId: hBranchId || (isSuperadmin ? null : branches[0]?.id ?? null),
      }),
    });
    const j = (await res.json()) as { ok?: boolean; error?: string };
    if (res.ok && j.ok) {
      setHDate("");
      setHName("");
      setFeedback({ type: "ok", text: "Đã thêm ngày nghỉ lễ." });
      await reload();
    } else {
      setFeedback({ type: "err", text: j.error || "Không thể thêm ngày lễ." });
    }
  }

  async function deleteHoliday(id: string) {
    const res = await fetch(`/api/v1/admin/holidays?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      setFeedback({ type: "ok", text: "Đã xóa ngày nghỉ lễ." });
      await reload();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          Cơ cấu Tổ chức, Chi nhánh, Ca làm &amp; Chính sách Doanh nghiệp
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
          {isSuperadmin
            ? "Quản lý đa chi nhánh / doanh nghiệp và các thiết lập chung toàn hệ thống"
            : "Quản lý chi nhánh được phân công, phòng ban, ca làm việc và lịch nghỉ của chi nhánh"}
        </p>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${feedback.type === "ok"
            ? "border-emerald-200 bg-emerald-50 text-emerald-900"
            : "border-red-200 bg-red-50 text-red-900"
            }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 1. Chính sách doanh nghiệp */}
      {settings && (
        <form
          onSubmit={saveSettings}
          className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">Chính sách vận hành chung</h3>
            {!isSuperadmin && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                Chỉ xem · Do Superadmin cấu hình
              </span>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="c-name" className="block text-xs font-semibold text-slate-700">
                Tên doanh nghiệp
              </label>
              <input
                id="c-name"
                type="text"
                value={settings.company_name}
                onChange={(e) =>
                  setSettings({ ...settings, company_name: e.target.value })
                }
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-xs"
              />
            </div>

            <div>
              <label htmlFor="c-mw-policy" className="block text-xs font-semibold text-slate-700">
                Chính sách Mobile Web
              </label>
              <select
                id="c-mw-policy"
                value={settings.mobile_web_policy}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    mobile_web_policy: e.target.value as MobileWebPolicy,
                  })
                }
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs"
              >
                <option value="all">Cho phép toàn bộ chế độ (Tự động duyệt)</option>
                <option value="branch_only">Chỉ cho phép tại chi nhánh</option>
                <option value="field_requires_review">Hiện trường (vẫn tự động duyệt khi Check-in)</option>
              </select>
            </div>

            <div>
              <label htmlFor="c-grace" className="block text-xs font-semibold text-slate-700">
                Ân hạn đi muộn mặc định (phút)
              </label>
              <input
                id="c-grace"
                type="number"
                value={settings.default_late_grace_minutes}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    default_late_grace_minutes: Number(e.target.value),
                  })
                }
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-5 text-xs font-medium text-slate-800">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={settings.allow_mobile_web}
                onChange={(e) =>
                  setSettings({ ...settings, allow_mobile_web: e.target.checked })
                }
                className="accent-[#d71920]"
              />
              Cho phép chấm công qua Mobile Web
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={settings.enable_sandwich_rule}
                onChange={(e) =>
                  setSettings({ ...settings, enable_sandwich_rule: e.target.checked })
                }
                className="accent-[#d71920]"
              />
              Bật Sandwich Rule (gộp ngày nghỉ xen kẽ)
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={settings.allow_same_day_ot_offset}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    allow_same_day_ot_offset: e.target.checked,
                  })
                }
                className="accent-[#d71920]"
              />
              Bù trừ tăng ca cùng ngày cho đi muộn/về sớm
            </label>
          </div>

          {isSuperadmin && (
            <button
              type="submit"
              className="min-h-10 rounded-xl bg-[#d71920] px-4 text-xs font-bold text-white hover:bg-[#b91c1c]"
            >
              Lưu chính sách
            </button>
          )}
        </form>
      )}

      {/* 2. Chi nhánh */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">
            {isSuperadmin
              ? "Chi nhánh / Doanh nghiệp & Hàng rào GPS"
              : "Chi nhánh được phân công & Hàng rào GPS"}
          </h3>
          {!isSuperadmin && (
            <span className="text-[11px] text-slate-500">
              Chỉ Superadmin mới có quyền thêm mới hoặc xóa chi nhánh
            </span>
          )}
        </div>
        {isSuperadmin && (
          <form onSubmit={createBranch} className="mt-3 space-y-2.5">
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              <input
                required
                placeholder="Mã CN (VD: GL-HQ)"
                value={bCode}
                onChange={(e) => setBCode(e.target.value)}
                className="min-h-10 min-w-0 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
              />
              <input
                required
                placeholder="Tên chi nhánh"
                value={bName}
                onChange={(e) => setBName(e.target.value)}
                className="min-h-10 min-w-0 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
              />
              <input
                required
                placeholder="Địa chỉ"
                value={bAddr}
                onChange={(e) => setBAddr(e.target.value)}
                className="min-h-10 min-w-0 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
              />
              <input
                required
                placeholder="Vĩ độ (Lat)"
                value={bLat}
                onChange={(e) => setBLat(e.target.value)}
                className="min-h-10 min-w-0 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
              />
              <input
                required
                placeholder="Kinh độ (Lng)"
                value={bLng}
                onChange={(e) => setBLng(e.target.value)}
                className="min-h-10 min-w-0 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
              />
              <div className="flex min-w-0 gap-1.5">
                <input
                  required
                  placeholder="Bán kính (m)"
                  value={bRadius}
                  onChange={(e) => setBRadius(e.target.value)}
                  className="min-h-10 min-w-0 w-24 rounded-lg border border-slate-300 px-2 text-xs"
                />
                <button
                  type="submit"
                  className="min-h-10 shrink-0 flex-1 rounded-lg bg-[#d71920] px-3 text-xs font-semibold text-white hover:bg-[#b91c1c]"
                >
                  Thêm
                </button>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={bAllowAll}
                onChange={(e) => setBAllowAll(e.target.checked)}
                className="accent-[#d71920]"
              />
              Cấp quyền chấm công tại chi nhánh này cho tất cả nhân viên đang hoạt động
            </label>
          </form>
        )}

        <div className="mt-3 divide-y divide-slate-100 text-xs">
          {branches.map((b) => (
            <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <strong className="text-slate-900">
                  {b.name} ({b.code})
                </strong>
                <p className="text-slate-500">
                  {b.address} · GPS ({b.latitude}, {b.longitude}) · Bán kính{" "}
                  {b.geofence_radius_meters}m
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-slate-600">
                  Lương chính:{" "}
                  <strong className="text-slate-900">
                    {(b.payroll_calculation_mode ?? "daily") === "hourly"
                      ? `Theo giờ (${new Intl.NumberFormat("vi-VN").format(Number(b.default_hourly_rate ?? 0))}đ/h)`
                      : `Theo ngày công (${b.full_day_hours_threshold ? `${b.full_day_hours_threshold}h` : "Theo ca"})`}
                  </strong>
                  {" · "}Phụ cấp OT:{" "}
                  <strong className="text-slate-900">
                    {(b.enable_hourly_allowance ?? false)
                      ? `Theo giờ (${new Intl.NumberFormat("vi-VN").format(Number(b.default_overtime_hourly_rate ?? 0))}đ/h)`
                      : (b.enable_daily_allowance ?? false)
                        ? `Quy đổi ngày công (${b.full_day_hours_threshold ?? 8}h OT = +1 ngày)`
                        : "Đã tắt"}
                  </strong>
                  {Number(b.default_field_allowance_per_day ?? 0) > 0 && (
                    <>
                      {" · "}Phụ cấp hiện trường:{" "}
                      <strong className="text-slate-900">
                        {new Intl.NumberFormat("vi-VN").format(
                          Number(b.default_field_allowance_per_day ?? 0),
                        )}{" "}
                        đ/ngày
                      </strong>
                    </>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {isSuperadmin && (
                  <button
                    type="button"
                    onClick={() => void toggleBranch(b)}
                    className={`rounded-lg px-3 py-1 font-semibold ${b.is_active
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-slate-100 text-slate-600"
                      }`}
                  >
                    {b.is_active ? "Đang bật" : "Đang tắt"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditingBranch({ ...b });
                    setSyncRatesOnSave(true);
                    editBranchRef.current?.showModal();
                  }}
                  aria-label={`Sửa ${b.name}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                  Sửa
                </button>
                {isSuperadmin && (
                  <button
                    type="button"
                    onClick={() => void deleteBranch(b)}
                    aria-label={`Xóa ${b.name}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 font-semibold text-[#d71920] hover:bg-red-50"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    Xóa
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Phòng ban & Ca làm & Ngày lễ */}
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900">Phòng ban</h3>
          <form onSubmit={createDepartment} className="mt-3 space-y-2">
            {(isSuperadmin || branches.length > 1) && (
              <select
                aria-label="Chi nhánh của phòng ban"
                value={dBranchId}
                onChange={(e) => setDBranchId(e.target.value)}
                className="min-h-9 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 text-xs"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} · {b.name}
                  </option>
                ))}
              </select>
            )}
            <div className="grid grid-cols-[76px_minmax(0,1fr)_auto] gap-2">
              <input
                required
                placeholder="Mã"
                value={dCode}
                onChange={(e) => setDCode(e.target.value)}
                className="min-h-9 w-full min-w-0 rounded-lg border border-slate-300 px-2.5 text-xs"
              />
              <input
                required
                placeholder="Tên phòng ban"
                value={dName}
                onChange={(e) => setDName(e.target.value)}
                className="min-h-9 w-full min-w-0 rounded-lg border border-slate-300 px-2.5 text-xs"
              />
              <button
                type="submit"
                className="min-h-9 shrink-0 rounded-lg bg-[#d71920] px-3 text-xs font-semibold text-white hover:bg-[#b91c1c]"
              >
                Thêm
              </button>
            </div>
          </form>
          {departments.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400">
              Chưa có phòng ban nào.
            </p>
          ) : (
            <ul className="mt-3 max-h-60 space-y-1.5 overflow-y-auto text-xs text-slate-700">
              {departments.map((d) => (
                <li
                  key={d.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2"
                >
                  <span className="min-w-0 break-words">
                    <strong>{d.code}</strong> — {d.name}
                  </span>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDept({ ...d });
                        editDeptRef.current?.showModal();
                      }}
                      className="font-semibold text-sky-700 hover:underline"
                    >
                      Sửa
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteDepartment(d)}
                      className="font-semibold text-[#d71920] hover:underline"
                    >
                      Xóa
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900">Ca làm việc</h3>
          <form onSubmit={createShift} className="mt-3 space-y-2">
            {(isSuperadmin || branches.length > 1) && (
              <select
                aria-label="Phạm vi ca làm việc"
                value={sBranchId}
                onChange={(e) => setSBranchId(e.target.value)}
                className="min-h-9 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 text-xs"
              >
                {isSuperadmin && <option value="">Áp dụng chung toàn hệ thống</option>}
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} · {b.name}
                  </option>
                ))}
              </select>
            )}
            <div className="grid grid-cols-[84px_minmax(0,1fr)] gap-2">
              <input
                required
                placeholder="Mã ca"
                value={sCode}
                onChange={(e) => setSCode(e.target.value)}
                className="min-h-9 w-full min-w-0 rounded-lg border border-slate-300 px-2.5 text-xs"
              />
              <input
                required
                placeholder="Tên ca"
                value={sName}
                onChange={(e) => setSName(e.target.value)}
                className="min-h-9 w-full min-w-0 rounded-lg border border-slate-300 px-2.5 text-xs"
              />
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2">
              <input
                type="time"
                aria-label="Giờ bắt đầu"
                value={sStart}
                onChange={(e) => setSStart(e.target.value)}
                className="min-h-9 w-full min-w-0 rounded-lg border border-slate-300 px-2 text-xs"
              />
              <input
                type="time"
                aria-label="Giờ kết thúc"
                value={sEnd}
                onChange={(e) => setSEnd(e.target.value)}
                className="min-h-9 w-full min-w-0 rounded-lg border border-slate-300 px-2 text-xs"
              />
              <button
                type="submit"
                className="min-h-9 shrink-0 rounded-lg bg-[#d71920] px-3 text-xs font-semibold text-white hover:bg-[#b91c1c]"
              >
                Thêm
              </button>
            </div>
          </form>
          {shifts.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400">
              Chưa có ca làm việc nào.
            </p>
          ) : (
            <ul className="mt-3 max-h-60 space-y-1.5 overflow-y-auto text-xs text-slate-700">
              {shifts.map((s) => {
                const canEditShift = isSuperadmin || Boolean(s.branch_id);
                return (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2"
                  >
                    <span className="min-w-0 break-words">
                      <strong>{s.name}</strong> ({s.start_time.slice(0, 5)} –{" "}
                      {s.end_time.slice(0, 5)})
                      {!s.branch_id && (
                        <span className="ml-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          Chung
                        </span>
                      )}
                    </span>
                    {canEditShift && (
                      <div className="flex shrink-0 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingShift({ ...s });
                            editShiftRef.current?.showModal();
                          }}
                          className="font-semibold text-sky-700 hover:underline"
                        >
                          Sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteShift(s)}
                          className="font-semibold text-[#d71920] hover:underline"
                        >
                          Xóa
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs md:col-span-2 xl:col-span-1">
          <h3 className="text-sm font-bold text-slate-900">Lịch ngày lễ</h3>
          <form onSubmit={createHoliday} className="mt-3 space-y-2">
            {(isSuperadmin || branches.length > 1) && (
              <select
                aria-label="Phạm vi ngày lễ"
                value={hBranchId}
                onChange={(e) => setHBranchId(e.target.value)}
                className="min-h-9 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 text-xs"
              >
                {isSuperadmin && <option value="">Quốc gia / Toàn hệ thống</option>}
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} · {b.name}
                  </option>
                ))}
              </select>
            )}
            <input
              type="date"
              aria-label="Ngày lễ"
              required
              value={hDate}
              onChange={(e) => setHDate(e.target.value)}
              className="min-h-9 w-full min-w-0 rounded-lg border border-slate-300 px-2.5 text-xs"
            />
            <div className="flex items-center gap-2">
              <input
                required
                placeholder="Tên ngày lễ"
                value={hName}
                onChange={(e) => setHName(e.target.value)}
                className="min-h-9 min-w-0 flex-1 rounded-lg border border-slate-300 px-2.5 text-xs"
              />
              <button
                type="submit"
                className="min-h-9 shrink-0 rounded-lg bg-[#d71920] px-3.5 text-xs font-semibold text-white hover:bg-[#b91c1c]"
              >
                Thêm
              </button>
            </div>
          </form>
          {holidays.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400">
              Chưa có ngày nghỉ lễ nào.
            </p>
          ) : (
            <ul className="mt-3 max-h-60 space-y-1.5 overflow-y-auto text-xs text-slate-700">
              {holidays.map((h) => {
                const canDeleteHoliday = isSuperadmin || Boolean(h.branch_id);
                return (
                  <li
                    key={h.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2"
                  >
                    <span className="min-w-0 break-words">
                      <strong>{h.holiday_date}</strong> · {h.name}
                      {!h.branch_id && (
                        <span className="ml-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          Quốc gia/Chung
                        </span>
                      )}
                    </span>
                    {canDeleteHoliday && (
                      <button
                        type="button"
                        onClick={() => void deleteHoliday(h.id)}
                        className="shrink-0 text-[11px] font-semibold text-[#d71920] hover:underline"
                      >
                        Xóa
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Modal sửa Chi nhánh */}
      <dialog
        ref={editBranchRef}
        aria-labelledby="edit-branch-title"
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
      >
        <h3 id="edit-branch-title" className="text-base font-bold text-slate-900">
          Chỉnh sửa chi nhánh
        </h3>
        {editingBranch && (
          <form onSubmit={saveBranchEdit} className="mt-4 space-y-3 text-xs">
            <input
              required
              value={editingBranch.code}
              onChange={(e) => setEditingBranch({ ...editingBranch, code: e.target.value })}
              placeholder="Mã chi nhánh"
              className="min-h-10 w-full rounded-lg border border-slate-300 px-3"
            />
            <input
              required
              value={editingBranch.name}
              onChange={(e) => setEditingBranch({ ...editingBranch, name: e.target.value })}
              placeholder="Tên chi nhánh"
              className="min-h-10 w-full rounded-lg border border-slate-300 px-3"
            />
            <input
              required
              value={editingBranch.address}
              onChange={(e) =>
                setEditingBranch({ ...editingBranch, address: e.target.value })
              }
              placeholder="Địa chỉ"
              className="min-h-10 w-full rounded-lg border border-slate-300 px-3"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                required
                type="number"
                step="any"
                value={editingBranch.latitude}
                onChange={(e) =>
                  setEditingBranch({ ...editingBranch, latitude: Number(e.target.value) })
                }
                className="min-h-10 rounded-lg border border-slate-300 px-2"
              />
              <input
                required
                type="number"
                step="any"
                value={editingBranch.longitude}
                onChange={(e) =>
                  setEditingBranch({ ...editingBranch, longitude: Number(e.target.value) })
                }
                className="min-h-10 rounded-lg border border-slate-300 px-2"
              />
              <input
                required
                type="number"
                value={editingBranch.geofence_radius_meters}
                onChange={(e) =>
                  setEditingBranch({
                    ...editingBranch,
                    geofence_radius_meters: Number(e.target.value),
                  })
                }
                className="min-h-10 rounded-lg border border-slate-300 px-2"
              />
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              {/* Khối 1: Lương chính & Ngày công */}
              <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
                  Lương chính &amp; Ngày công
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <label htmlFor="eb-calc-mode" className="block text-[11px] font-semibold text-slate-600">
                      Chế độ tính lương chính
                    </label>
                    <select
                      id="eb-calc-mode"
                      value={editingBranch.payroll_calculation_mode ?? "daily"}
                      onChange={(e) =>
                        setEditingBranch({
                          ...editingBranch,
                          payroll_calculation_mode: e.target.value as "daily" | "hourly",
                        })
                      }
                      className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2"
                    >
                      <option value="daily">Tính hoàn toàn theo ngày công</option>
                      <option value="hourly">Tính hoàn toàn theo giờ làm</option>
                    </select>
                  </div>
                  {(editingBranch.payroll_calculation_mode ?? "daily") === "hourly" ? (
                    <div>
                      <label htmlFor="eb-hourly-rate" className="block text-[11px] font-semibold text-slate-600">
                        Đơn giá lương giờ (đ/h, 0 = quy đổi từ Lương CB)
                      </label>
                      <input
                        id="eb-hourly-rate"
                        type="number"
                        min={0}
                        value={editingBranch.default_hourly_rate ?? 0}
                        onChange={(e) =>
                          setEditingBranch({
                            ...editingBranch,
                            default_hourly_rate: Number(e.target.value),
                          })
                        }
                        className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5"
                      />
                    </div>
                  ) : (
                    <div>
                      <label htmlFor="eb-grace" className="block text-[11px] font-semibold text-slate-600">
                        Ân hạn đi trễ (phút)
                      </label>
                      <input
                        id="eb-grace"
                        type="number"
                        min={0}
                        max={180}
                        placeholder="Theo ca"
                        value={editingBranch.late_grace_minutes ?? ""}
                        onChange={(e) =>
                          setEditingBranch({
                            ...editingBranch,
                            late_grace_minutes:
                              e.target.value === "" ? null : Number(e.target.value),
                          })
                        }
                        className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2"
                      />
                    </div>
                  )}
                </div>

                {(editingBranch.payroll_calculation_mode ?? "daily") === "daily" && (
                  <label className="flex items-center gap-2 pt-1 text-[11px] font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={editingBranch.auto_full_day_on_working_day ?? true}
                      onChange={(e) =>
                        setEditingBranch({
                          ...editingBranch,
                          auto_full_day_on_working_day: e.target.checked,
                        })
                      }
                      className="accent-[#E11D2E]"
                    />
                    Ngày thường (trừ CN/Lễ) chấm công hợp lệ = đủ 1 công (quên checkout không sinh OT)
                  </label>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="eb-full" className="block text-[11px] font-semibold text-slate-600">
                      Số giờ chuẩn = 1 công (VD: 8)
                    </label>
                    <input
                      id="eb-full"
                      type="number"
                      step="0.5"
                      min={0.5}
                      max={24}
                      placeholder="VD: 8"
                      value={editingBranch.full_day_hours_threshold ?? ""}
                      onChange={(e) =>
                        setEditingBranch({
                          ...editingBranch,
                          full_day_hours_threshold:
                            e.target.value === "" ? null : Number(e.target.value),
                        })
                      }
                      className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2"
                    />
                  </div>
                  <div>
                    <label htmlFor="eb-half" className="block text-[11px] font-semibold text-slate-600">
                      Giờ tối thiểu = 0.5 công (VD: 4)
                    </label>
                    <input
                      id="eb-half"
                      type="number"
                      step="0.5"
                      min={0}
                      max={24}
                      placeholder="VD: 4"
                      value={editingBranch.half_day_hours_threshold ?? ""}
                      onChange={(e) =>
                        setEditingBranch({
                          ...editingBranch,
                          half_day_hours_threshold:
                            e.target.value === "" ? null : Number(e.target.value),
                        })
                      }
                      className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2"
                    />
                  </div>
                </div>
              </div>

              {/* Khối 2: Phụ cấp Tăng ca (OT) */}
              <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
                  Phụ cấp Tăng ca (OT)
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <label htmlFor="eb-ot-mode" className="block text-[11px] font-semibold text-slate-600">
                      Hình thức trả phụ cấp OT
                    </label>
                    <select
                      id="eb-ot-mode"
                      value={
                        (editingBranch.enable_hourly_allowance ?? false)
                          ? "hourly"
                          : (editingBranch.enable_daily_allowance ?? false)
                            ? "daily"
                            : "off"
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditingBranch({
                          ...editingBranch,
                          enable_hourly_allowance: val === "hourly",
                          enable_daily_allowance: val === "daily",
                        });
                      }}
                      className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2"
                    >
                      <option value="hourly">Tính OT theo giờ (đ / giờ OT)</option>
                      <option value="daily">Quy đổi OT theo ngày công (đủ X giờ = 1 ngày)</option>
                      <option value="off">Tắt phụ cấp OT (0 đ)</option>
                    </select>
                  </div>
                  {(editingBranch.enable_hourly_allowance ?? false) && (
                    <div>
                      <label htmlFor="eb-ot" className="block text-[11px] font-semibold text-slate-600">
                        Đơn giá OT (đ/giờ)
                      </label>
                      <input
                        id="eb-ot"
                        type="number"
                        min={0}
                        value={editingBranch.default_overtime_hourly_rate ?? 0}
                        onChange={(e) =>
                          setEditingBranch({
                            ...editingBranch,
                            default_overtime_hourly_rate: Number(e.target.value),
                          })
                        }
                        className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5"
                      />
                    </div>
                  )}
                </div>

                {(editingBranch.enable_hourly_allowance ?? false) && (
                  <label className="flex items-center gap-2 pt-0.5 text-[11px] font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={syncRatesOnSave}
                      onChange={(e) => setSyncRatesOnSave(e.target.checked)}
                      className="accent-[#E11D2E]"
                    />
                    Đồng bộ đơn giá OT/giờ mới cho toàn bộ nhân sự hiện có của chi nhánh
                  </label>
                )}
              </div>

              {/* Khối 3: Phụ cấp hiện trường */}
              <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
                  Phụ cấp hiện trường
                </p>
                <div>
                  <label htmlFor="eb-fa" className="block text-[11px] font-semibold text-slate-600">
                    Số tiền phụ cấp (đ/ngày)
                  </label>
                  <input
                    id="eb-fa"
                    type="number"
                    min={0}
                    value={editingBranch.default_field_allowance_per_day ?? 0}
                    onChange={(e) =>
                      setEditingBranch({
                        ...editingBranch,
                        default_field_allowance_per_day: Number(e.target.value),
                      })
                    }
                    className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => editBranchRef.current?.close()}
                className="min-h-10 rounded-xl border border-slate-300 px-4 font-semibold"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="min-h-10 rounded-xl bg-[#d71920] px-4 font-bold text-white hover:bg-[#b91c1c]"
              >
                Lưu thay đổi
              </button>
            </div>
          </form>
        )}
      </dialog>

      {/* Modal sửa Phòng ban */}
      <dialog
        ref={editDeptRef}
        aria-labelledby="edit-dept-title"
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
      >
        <h3 id="edit-dept-title" className="text-base font-bold text-slate-900">
          Chỉnh sửa phòng ban
        </h3>
        {editingDept && (
          <form onSubmit={saveDeptEdit} className="mt-4 space-y-3 text-xs">
            <input
              required
              value={editingDept.code}
              onChange={(e) => setEditingDept({ ...editingDept, code: e.target.value })}
              className="min-h-10 w-full rounded-lg border border-slate-300 px-3"
            />
            <input
              required
              value={editingDept.name}
              onChange={(e) => setEditingDept({ ...editingDept, name: e.target.value })}
              className="min-h-10 w-full rounded-lg border border-slate-300 px-3"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => editDeptRef.current?.close()}
                className="min-h-10 rounded-xl border border-slate-300 px-4 font-semibold"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="min-h-10 rounded-xl bg-[#d71920] px-4 font-bold text-white hover:bg-[#b91c1c]"
              >
                Lưu
              </button>
            </div>
          </form>
        )}
      </dialog>

      {/* Modal sửa Ca làm */}
      <dialog
        ref={editShiftRef}
        aria-labelledby="edit-shift-title"
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
      >
        <h3 id="edit-shift-title" className="text-base font-bold text-slate-900">
          Chỉnh sửa ca làm việc
        </h3>
        {editingShift && (
          <form onSubmit={saveShiftEdit} className="mt-4 space-y-3 text-xs">
            <input
              required
              value={editingShift.code}
              onChange={(e) => setEditingShift({ ...editingShift, code: e.target.value })}
              className="min-h-10 w-full rounded-lg border border-slate-300 px-3"
            />
            <input
              required
              value={editingShift.name}
              onChange={(e) => setEditingShift({ ...editingShift, name: e.target.value })}
              className="min-h-10 w-full rounded-lg border border-slate-300 px-3"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="time"
                value={editingShift.start_time.slice(0, 5)}
                onChange={(e) =>
                  setEditingShift({ ...editingShift, start_time: e.target.value })
                }
                className="min-h-10 rounded-lg border border-slate-300 px-2"
              />
              <input
                type="time"
                value={editingShift.end_time.slice(0, 5)}
                onChange={(e) =>
                  setEditingShift({ ...editingShift, end_time: e.target.value })
                }
                className="min-h-10 rounded-lg border border-slate-300 px-2"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => editShiftRef.current?.close()}
                className="min-h-10 rounded-xl border border-slate-300 px-4 font-semibold"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="min-h-10 rounded-xl bg-[#d71920] px-4 font-bold text-white hover:bg-[#b91c1c]"
              >
                Lưu
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
