"use client";

import { useEffect, useRef, useState } from "react";
import type { Branch, PayrollPeriod } from "@chamcong/shared";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";

interface AdminPayrollItem {
  id: string;
  employee_id: string;
  standard_workdays: number;
  full_days: number;
  half_days: number;
  field_days: number;
  paid_leave_days: number;
  overtime_minutes: number;
  base_salary: number;
  fixed_allowance: number;
  field_allowance: number;
  hourly_allowance?: number;
  overtime_pay: number;
  manual_bonus: number;
  manual_deduction: number;
  adjustment_note: string | null;
  net_pay: number;
  employees?: {
    employee_code: string;
    full_name: string;
  };
}

function formatVnd(v: number) {
  return `${new Intl.NumberFormat("vi-VN").format(Math.round(v))} đ`;
}

export default function AdminPayrollPage() {
  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [selectedPeriod, setSelectedPeriod] = useState<PayrollPeriod | null>(null);
  const [items, setItems] = useState<AdminPayrollItem[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [periodCode, setPeriodCode] = useState("2026-12");
  const [title, setTitle] = useState("Bảng lương Tháng 12/2026");
  const [startDate, setStartDate] = useState("2026-12-01");
  const [endDate, setEndDate] = useState("2026-12-31");

  // Branch rate rules quick-edit
  const [ruleOtRate, setRuleOtRate] = useState("0");
  const [ruleFieldRate, setRuleFieldRate] = useState("0");
  const [ruleFullHours, setRuleFullHours] = useState("");
  const [ruleHalfHours, setRuleHalfHours] = useState("");
  const [ruleCalcMode, setRuleCalcMode] = useState<"daily" | "hourly">("daily");
  const [ruleOtMode, setRuleOtMode] = useState<"hourly" | "daily" | "off">("hourly");
  const [ruleHourlyRate, setRuleHourlyRate] = useState("0");
  const [ruleAutoFullDay, setRuleAutoFullDay] = useState(true);
  const [savingBranchRules, setSavingBranchRules] = useState(false);

  const adjustRef = useRef<HTMLDialogElement>(null);
  const [adjustTarget, setAdjustTarget] = useState<AdminPayrollItem | null>(null);
  const [bonus, setBonus] = useState("0");
  const [deduction, setDeduction] = useState("0");
  const [adjustNote, setAdjustNote] = useState("");

  async function loadPeriods(selectId?: string) {
    const res = await fetch("/api/v1/payroll/periods");
    if (!res.ok) return;
    const json = (await res.json()) as { items?: PayrollPeriod[] };
    const list = json.items ?? [];
    setPeriods(list);
    const nextId = selectId || selectedId || list[0]?.id || "";
    if (nextId) setSelectedId(nextId);
  }

  async function loadPeriodDetail(id: string) {
    const res = await fetch(`/api/v1/payroll/periods/${id}`);
    const json = (await res.json()) as {
      period?: PayrollPeriod;
      items?: AdminPayrollItem[];
      error?: string;
    };
    if (!res.ok) {
      setFeedback(json.error || "Không thể tải chi tiết kỳ lương.");
      return;
    }
    setSelectedPeriod(json.period ?? null);
    setItems(json.items ?? []);
  }

  useEffect(() => {
    let active = true;
    async function init() {
      const [pRes, bRes] = await Promise.all([
        fetch("/api/v1/payroll/periods"),
        fetch("/api/v1/admin/branches"),
      ]);
      if (!active) return;
      if (pRes.ok) {
        const json = (await pRes.json()) as { items?: PayrollPeriod[] };
        const list = json.items ?? [];
        setPeriods(list);
        if (list[0]) setSelectedId(list[0].id);
      }
      if (bRes.ok) {
        const bList = ((await bRes.json()) as { items?: Branch[] }).items ?? [];
        setBranches(bList);
        const first = bList[0];
        if (first) {
          setBranchId(first.id);
          setRuleOtRate(String(first.default_overtime_hourly_rate ?? 0));
          setRuleFieldRate(String(first.default_field_allowance_per_day ?? 0));
          setRuleFullHours(
            first.full_day_hours_threshold !== null &&
              first.full_day_hours_threshold !== undefined
              ? String(first.full_day_hours_threshold)
              : "",
          );
          setRuleHalfHours(
            first.half_day_hours_threshold !== null &&
              first.half_day_hours_threshold !== undefined
              ? String(first.half_day_hours_threshold)
              : "",
          );
          setRuleCalcMode(first.payroll_calculation_mode ?? "daily");
          setRuleOtMode(
            (first.enable_hourly_allowance ?? false)
              ? "hourly"
              : (first.enable_daily_allowance ?? false)
                ? "daily"
                : "off",
          );
          setRuleHourlyRate(String(first.default_hourly_rate ?? 0));
          setRuleAutoFullDay(first.auto_full_day_on_working_day ?? true);
        }
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    async function fetchDetail() {
      const res = await fetch(`/api/v1/payroll/periods/${selectedId}`);
      const json = (await res.json()) as {
        period?: PayrollPeriod;
        items?: AdminPayrollItem[];
        error?: string;
      };
      if (!active) return;
      if (!res.ok) {
        setFeedback(json.error || "Không thể tải chi tiết kỳ lương.");
        return;
      }
      setSelectedPeriod(json.period ?? null);
      setItems(json.items ?? []);
    }
    void fetchDetail();
    return () => {
      active = false;
    };
  }, [selectedId]);

  async function handleGenerate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);
    const res = await fetch("/api/v1/payroll/periods", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        branchId: branchId || undefined,
        periodCode,
        title,
        startDate,
        endDate,
      }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      period?: PayrollPeriod;
      itemCount?: number;
    };
    if (!res.ok || !json.ok || !json.period) {
      setFeedback(json.error || "Không thể khởi tạo kỳ lương.");
      return;
    }
    setFeedback(`Đã tạo bảng lương nháp (${json.itemCount ?? 0} nhân viên).`);
    await loadPeriods(json.period.id);
    await loadPeriodDetail(json.period.id);
  }

  async function handleSaveAdjustment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!adjustTarget) return;
    const res = await fetch(`/api/v1/payroll/items/${adjustTarget.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        manualBonus: Number(bonus) || 0,
        manualDeduction: Number(deduction) || 0,
        adjustmentNote: adjustNote.trim(),
      }),
    });
    if (res.ok) {
      adjustRef.current?.close();
      await loadPeriodDetail(selectedId);
      setFeedback("Đã cập nhật điều chỉnh lương.");
    }
  }

  async function handleApprove() {
    if (!selectedId) return;
    const res = await fetch(`/api/v1/payroll/periods/${selectedId}/approve`, {
      method: "POST",
    });
    if (res.ok) {
      setFeedback("Đã duyệt & phát hành bảng lương kèm thông báo tới nhân viên.");
      await loadPeriods(selectedId);
      await loadPeriodDetail(selectedId);
    }
  }

  async function handleLock() {
    if (!selectedId) return;
    const res = await fetch(`/api/v1/payroll/periods/${selectedId}/lock`, {
      method: "POST",
    });
    if (res.ok) {
      setFeedback("Đã chốt thanh toán và khóa sổ kỳ lương (paid_locked).");
      await loadPeriods(selectedId);
      await loadPeriodDetail(selectedId);
    }
  }

  async function handleRecalculateDraft() {
    if (!selectedPeriod || selectedPeriod.status !== "draft") return;
    setFeedback(null);
    const res = await fetch("/api/v1/payroll/periods", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        branchId: selectedPeriod.branch_id ?? undefined,
        periodCode: selectedPeriod.period_code,
        title: selectedPeriod.title,
        startDate: selectedPeriod.start_date,
        endDate: selectedPeriod.end_date,
        recalculate: true,
      }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      itemCount?: number;
    };
    if (!res.ok || !json.ok) {
      setFeedback(json.error || "Không thể tính lại bảng lương.");
      return;
    }
    setFeedback(`Đã tính lại công & lương nháp (${json.itemCount ?? 0} nhân viên).`);
    await loadPeriods(selectedPeriod.id);
    await loadPeriodDetail(selectedPeriod.id);
  }

  async function handleDeleteDraft() {
    if (!selectedPeriod || selectedPeriod.status !== "draft") return;
    if (!window.confirm(`Xóa kỳ lương bản nháp "${selectedPeriod.title}"?`)) return;
    const res = await fetch(`/api/v1/payroll/periods/${selectedPeriod.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setFeedback("Đã xóa kỳ lương bản nháp.");
      setSelectedId("");
      setSelectedPeriod(null);
      setItems([]);
      await loadPeriods("");
    }
  }

  async function handleSaveBranchRules(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const targetBranch = branches.find((b) => b.id === branchId) ?? branches[0];
    if (!targetBranch) return;
    setSavingBranchRules(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/v1/admin/branches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: targetBranch.id,
          defaultOvertimeHourlyRate: Number(ruleOtRate) || 0,
          defaultFieldAllowancePerDay: Number(ruleFieldRate) || 0,
          payrollCalculationMode: ruleCalcMode,
          enableHourlyAllowance: ruleOtMode === "hourly",
          enableDailyAllowance: ruleOtMode === "daily",
          defaultHourlyRate: Number(ruleHourlyRate) || 0,
          autoFullDayOnWorkingDay: ruleAutoFullDay,
          fullDayHoursThreshold: ruleFullHours.trim() ? Number(ruleFullHours) : null,
          halfDayHoursThreshold: ruleHalfHours.trim() ? Number(ruleHalfHours) : null,
          syncEmployeesRates: true,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        item?: Branch;
        syncedEmployeesCount?: number;
      };
      if (!res.ok || !json.ok) {
        setFeedback(json.error || "Không thể lưu định mức chi nhánh.");
        return;
      }
      if (json.item) {
        setBranches((prev) => prev.map((b) => (b.id === json.item!.id ? json.item! : b)));
      }
      setFeedback(
        `Đã lưu định mức chi nhánh ${targetBranch.name} (áp dụng cho ${json.syncedEmployeesCount ?? 0} nhân sự). Bấm "Tính lại công" nếu đang mở kỳ Bản nháp.`,
      );
    } finally {
      setSavingBranchRules(false);
    }
  }

  const activePeriod =
    selectedPeriod ?? periods.find((p) => p.id === selectedId) ?? null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">
          Vận hành Kỳ lương &amp; Xuất Báo cáo
        </h2>
        <p className="text-xs text-slate-500">
          Quy trình: Bản nháp (Draft) → Duyệt &amp; Phát hành (Approved) → Khóa sổ
          (Paid/Locked)
        </p>
      </div>

      {feedback && (
        <div role="status" className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-medium text-sky-900">
          {feedback}
        </div>
      )}

      {/* Cấu hình 2 khối: Lương chính & Phụ cấp Tăng ca (OT) theo chi nhánh */}
      {branches.length > 0 && (
        <form
          onSubmit={handleSaveBranchRules}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                Cấu hình Cách tính Lương &amp; Phụ cấp Tăng ca (OT) theo Chi nhánh
              </h3>
            </div>
            <button
              type="submit"
              disabled={savingBranchRules}
              className="min-h-9 rounded-xl bg-[#E11D2E] px-3.5 text-xs font-semibold text-white hover:bg-[#be123c] disabled:opacity-50"
            >
              {savingBranchRules ? "Đang lưu..." : "Lưu định mức chi nhánh"}
            </button>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            {/* Khối 1: Lương chính & Ngày công */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">
                  Lương chính &amp; Ngày công
                </span>
                <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                  {ruleCalcMode === "hourly" ? "Tính theo giờ" : "Tính theo ngày"}
                </span>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="br-calc-mode" className="block text-[11px] font-semibold text-slate-600">
                    Chế độ tính lương chính
                  </label>
                  <select
                    id="br-calc-mode"
                    value={ruleCalcMode}
                    onChange={(e) => setRuleCalcMode(e.target.value as "daily" | "hourly")}
                    className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5"
                  >
                    <option value="daily">Tính hoàn toàn theo ngày công</option>
                    <option value="hourly">Tính hoàn toàn theo giờ làm</option>
                  </select>
                </div>

                {ruleCalcMode === "hourly" ? (
                  <div>
                    <label htmlFor="br-hourly-rate" className="block text-[11px] font-semibold text-slate-600">
                      Đơn giá lương giờ (đ/h, 0 = quy đổi từ Lương CB)
                    </label>
                    <input
                      id="br-hourly-rate"
                      type="number"
                      min={0}
                      value={ruleHourlyRate}
                      onChange={(e) => setRuleHourlyRate(e.target.value)}
                      placeholder="VD: 40000"
                      className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5"
                    />
                  </div>
                ) : (
                  <div>
                    <label htmlFor="br-full-hrs" className="block text-[11px] font-semibold text-slate-600">
                      Số giờ chuẩn = 1 công (VD: 8h)
                    </label>
                    <input
                      id="br-full-hrs"
                      type="number"
                      step="0.5"
                      min={0.5}
                      max={24}
                      value={ruleFullHours}
                      onChange={(e) => setRuleFullHours(e.target.value)}
                      placeholder="VD: 8"
                      className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5"
                    />
                  </div>
                )}
              </div>

              {ruleCalcMode === "daily" && (
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-[11px] font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={ruleAutoFullDay}
                      onChange={(e) => setRuleAutoFullDay(e.target.checked)}
                      className="accent-[#E11D2E]"
                    />
                    Ngày thường (trừ Chủ nhật/Lễ) chấm công hợp lệ = đủ 1 công
                  </label>
                  {!ruleAutoFullDay && (
                    <div className="max-w-xs">
                      <label htmlFor="br-half-hrs" className="block text-[11px] font-semibold text-slate-600">
                        Giờ tối thiểu tính 0.5 công (trống = theo ca)
                      </label>
                      <input
                        id="br-half-hrs"
                        type="number"
                        step="0.5"
                        min={0}
                        max={24}
                        value={ruleHalfHours}
                        onChange={(e) => setRuleHalfHours(e.target.value)}
                        placeholder="VD: 4"
                        className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5"
                      />
                    </div>
                  )}
                </div>
              )}

              <p className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px] text-slate-600">
                <strong>Công thức:</strong>{" "}
                {ruleCalcMode === "hourly"
                  ? Number(ruleHourlyRate) > 0
                    ? `Lương chính = [Giờ làm thực tế + (Phép + Lễ) × Giờ chuẩn] × ${formatVnd(Number(ruleHourlyRate))}/giờ.`
                    : "Lương chính = [Giờ làm thực tế + (Phép + Lễ) × Giờ chuẩn] × [Lương CB / (Công chuẩn × Giờ chuẩn)]."
                  : ruleAutoFullDay
                    ? "Lương chính = Lương CB × (Số ngày đi làm + Phép + Lễ) / Công chuẩn. Quên checkout vẫn tính đủ 1 công, không sinh OT."
                    : "Lương chính = Lương CB × (Đủ công + 0.5 × Nửa công + Phép + Lễ) / Công chuẩn dựa trên ngưỡng giờ làm."}
              </p>
            </div>

            {/* Khối 2: Phụ cấp Tăng ca (OT) */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">
                  Phụ cấp Tăng ca (OT)
                </span>
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-[#E11D2E]">
                  Chỉ tính khi HR duyệt phiếu OT
                </span>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="br-ot-mode" className="block text-[11px] font-semibold text-slate-600">
                    Cách tính phụ cấp OT
                  </label>
                  <select
                    id="br-ot-mode"
                    value={ruleOtMode}
                    onChange={(e) =>
                      setRuleOtMode(e.target.value as "hourly" | "daily" | "off")
                    }
                    className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5"
                  >
                    <option value="hourly">Tính OT theo giờ (đ / giờ)</option>
                    <option value="daily">Quy đổi OT thành ngày công (theo giờ chuẩn)</option>
                    <option value="off">Tắt phụ cấp OT (0 đ)</option>
                  </select>
                </div>

                {ruleOtMode === "hourly" ? (
                  <div>
                    <label htmlFor="br-ot-rate" className="block text-[11px] font-semibold text-slate-600">
                      Đơn giá tăng ca (đ / giờ OT)
                    </label>
                    <input
                      id="br-ot-rate"
                      type="number"
                      min={0}
                      value={ruleOtRate}
                      onChange={(e) => setRuleOtRate(e.target.value)}
                      placeholder="VD: 50000"
                      className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5"
                    />
                  </div>
                ) : ruleOtMode === "daily" ? (
                  <div>
                    <label htmlFor="br-ot-day-hrs" className="block text-[11px] font-semibold text-slate-600">
                      Số giờ OT quy đổi 1 ngày công (VD: 8h)
                    </label>
                    <input
                      id="br-ot-day-hrs"
                      type="number"
                      step="0.5"
                      min={0.5}
                      max={24}
                      value={ruleFullHours}
                      onChange={(e) => setRuleFullHours(e.target.value)}
                      placeholder="Mặc định 8h"
                      className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5"
                    />
                  </div>
                ) : null}
              </div>

              <p className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px] text-slate-600">
                <strong>Công thức:</strong>{" "}
                {ruleOtMode === "hourly"
                  ? `Tiền OT = Tổng giờ trên các phiếu OT ĐÃ DUYỆT × ${formatVnd(Number(ruleOtRate) || 0)}/giờ (hoặc đơn giá OT riêng của nhân viên nếu > 0).`
                  : ruleOtMode === "daily"
                    ? `Tiền OT = (Tổng giờ trên các phiếu OT ĐÃ DUYỆT / ${ruleFullHours.trim() || "8"} giờ) × (Lương CB / Công chuẩn). Đủ ${ruleFullHours.trim() || "8"}h OT = +1 ngày lương.`
                    : "Chi nhánh đang tắt phụ cấp OT — mọi phiếu tăng ca được duyệt vẫn lưu lịch sử nhưng cộng 0 đ vào bảng lương."}
              </p>
            </div>

            {/* Khối 3: Phụ cấp hiện trường */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">
                  Phụ cấp hiện trường
                </span>
              </div>
              <div>
                <label htmlFor="br-fa-rate" className="block text-[11px] font-semibold text-slate-600">
                  Số tiền phụ cấp (đ / ngày hiện trường)
                </label>
                <input
                  id="br-fa-rate"
                  type="number"
                  min={0}
                  value={ruleFieldRate}
                  onChange={(e) => setRuleFieldRate(e.target.value)}
                  placeholder="VD: 100000 (nhập 0 nếu không áp dụng)"
                  className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5"
                />
              </div>
              <p className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px] text-slate-600">
                <strong>Công thức:</strong>{" "}
                {Number(ruleFieldRate) > 0
                  ? `Số ngày check-in Hiện trường × ${formatVnd(Number(ruleFieldRate))}/ngày.`
                  : "Nhập 0 nếu chi nhánh không tính phụ cấp hiện trường."}
              </p>
            </div>
          </div>
        </form>
      )}

      {/* Khởi tạo kỳ lương */}
      <form
        onSubmit={handleGenerate}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-6"
      >
        <select
          aria-label="Chi nhánh tính lương"
          value={branchId}
          onChange={(e) => {
            const nextId = e.target.value;
            setBranchId(nextId);
            const selected = branches.find((b) => b.id === nextId);
            if (selected) {
              setRuleOtRate(String(selected.default_overtime_hourly_rate ?? 0));
              setRuleFieldRate(String(selected.default_field_allowance_per_day ?? 0));
              setRuleFullHours(
                selected.full_day_hours_threshold !== null &&
                  selected.full_day_hours_threshold !== undefined
                  ? String(selected.full_day_hours_threshold)
                  : "",
              );
              setRuleHalfHours(
                selected.half_day_hours_threshold !== null &&
                  selected.half_day_hours_threshold !== undefined
                  ? String(selected.half_day_hours_threshold)
                  : "",
              );
              setRuleCalcMode(selected.payroll_calculation_mode ?? "daily");
              setRuleOtMode(
                (selected.enable_hourly_allowance ?? false)
                  ? "hourly"
                  : (selected.enable_daily_allowance ?? false)
                    ? "daily"
                    : "off",
              );
              setRuleHourlyRate(String(selected.default_hourly_rate ?? 0));
              setRuleAutoFullDay(selected.auto_full_day_on_working_day ?? true);
            }
          }}
          className="min-h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
        >
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.code} · {b.name}
            </option>
          ))}
        </select>
        <input
          required
          value={periodCode}
          onChange={(e) => setPeriodCode(e.target.value)}
          placeholder="Mã kỳ (2026-12)"
          className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs"
        />
        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Tên kỳ lương"
          className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs"
        />
        <input
          required
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="min-h-10 rounded-lg border border-slate-300 px-2.5 text-xs"
        />
        <input
          required
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          className="min-h-10 rounded-lg border border-slate-300 px-2.5 text-xs"
        />
        <button
          type="submit"
          className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl bg-slate-900 px-3 text-xs font-bold text-white"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Tổng hợp kỳ mới
        </button>
      </form>

      {/* Chọn kỳ & Thao tác */}
      {periods.length > 0 && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              aria-label="Chọn kỳ lương"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold"
            >
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.branches?.code ? `[${p.branches.code}] ` : ""}
                  {p.title} ({p.period_code}) · [{p.status}]
                </option>
              ))}
            </select>

            {activePeriod && (
              <div className="flex flex-wrap gap-2 text-xs">
                {activePeriod.status === "draft" && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleRecalculateDraft()}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 px-3 font-bold text-slate-800 hover:bg-slate-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Tính lại công
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleApprove()}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 font-bold text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Duyệt &amp; Phát hành
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteDraft()}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-red-200 px-3 font-bold text-[#E11D2E] hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Xóa nháp
                    </button>
                  </>
                )}
                {activePeriod.status === "approved" && (
                  <button
                    type="button"
                    onClick={() => void handleLock()}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#E11D2E] px-3.5 font-bold text-white"
                  >
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    Chốt &amp; Khóa sổ
                  </button>
                )}
                <a
                  href={`/api/v1/payroll/periods/${activePeriod.id}/export?format=pdf`}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 px-3 font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Xuất PDF
                </a>
                <a
                  href={`/api/v1/payroll/periods/${activePeriod.id}/export?format=xlsx`}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 px-3 font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                  Xuất Excel
                </a>
                <a
                  href={`/api/v1/payroll/periods/${activePeriod.id}/export?format=csv`}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 px-3 font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Xuất CSV
                </a>
              </div>
            )}
          </div>

          <div tabIndex={0} role="region" aria-label="Chi tiết bảng lương" className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th scope="col" className="px-3 py-2.5 font-semibold">Nhân viên</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Công</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Lương CB + PC</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">OT / Thưởng / Trừ</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Thực lĩnh</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-slate-900">
                        {item.employees?.full_name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {item.employees?.employee_code}
                      </p>
                    </td>
                    <td className="px-3 py-2.5">
                      Chuẩn {item.standard_workdays} · Đủ {item.full_days} · Nửa{" "}
                      {item.half_days} · Phép {item.paid_leave_days}
                    </td>
                    <td className="px-3 py-2.5">
                      {formatVnd(item.base_salary)} (+
                      {formatVnd(
                        item.fixed_allowance +
                          item.field_allowance +
                          Number(item.hourly_allowance ?? 0),
                      )}
                      )
                    </td>
                    <td className="px-3 py-2.5">
                      OT {formatVnd(item.overtime_pay)} · +{formatVnd(item.manual_bonus)} · -
                      {formatVnd(item.manual_deduction)}
                    </td>
                    <td className="px-3 py-2.5 font-bold text-[#E11D2E]">
                      {formatVnd(item.net_pay)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex gap-2">
                        {activePeriod?.status === "draft" && (
                          <button
                            type="button"
                            onClick={() => {
                              setAdjustTarget(item);
                              setBonus(String(item.manual_bonus));
                              setDeduction(String(item.manual_deduction));
                              setAdjustNote(item.adjustment_note || "");
                              adjustRef.current?.showModal();
                            }}
                            className="font-semibold text-sky-700 hover:underline"
                          >
                            Điều chỉnh
                          </button>
                        )}
                        <a
                          href={`/api/v1/payroll/periods/${activePeriod?.id}/export?format=pdf&employeeId=${item.employee_id}`}
                          className="font-semibold text-slate-800 hover:underline"
                        >
                          PDF
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <dialog
        ref={adjustRef}
        aria-labelledby="adj-payroll-title"
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
      >
        <h3 id="adj-payroll-title" className="text-base font-bold text-slate-900">
          Điều chỉnh lương · {adjustTarget?.employees?.full_name}
        </h3>
        <form onSubmit={handleSaveAdjustment} className="mt-4 space-y-3 text-xs">
          <div>
            <label htmlFor="p-bonus" className="block font-semibold text-slate-700">
              Thưởng / Cộng thêm (VND)
            </label>
            <input
              id="p-bonus"
              type="number"
              min={0}
              value={bonus}
              onChange={(e) => setBonus(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3"
            />
          </div>
          <div>
            <label htmlFor="p-ded" className="block font-semibold text-slate-700">
              Khấu trừ (VND)
            </label>
            <input
              id="p-ded"
              type="number"
              min={0}
              value={deduction}
              onChange={(e) => setDeduction(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3"
            />
          </div>
          <div>
            <label htmlFor="p-note" className="block font-semibold text-slate-700">
              Ghi chú điều chỉnh (bắt buộc) *
            </label>
            <textarea
              id="p-note"
              required
              minLength={3}
              rows={2}
              value={adjustNote}
              onChange={(e) => setAdjustNote(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 p-2.5"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => adjustRef.current?.close()}
              className="min-h-10 rounded-xl border border-slate-300 px-4 font-semibold"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="min-h-10 rounded-xl bg-[#E11D2E] px-4 font-bold text-white"
            >
              Lưu điều chỉnh
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
