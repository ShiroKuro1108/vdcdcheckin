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
import {
  AlertBanner,
  Button,
  ConfirmDialog,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  RequestStatusBadge,
  Select,
  StatusBadge,
  Surface,
  Textarea,
} from "@/components/ui";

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
  const [feedback, setFeedback] = useState<{ type: "success" | "error" | "info"; text: string } | null>(
    null,
  );

  const [periodCode, setPeriodCode] = useState("2026-12");
  const [title, setTitle] = useState("Bảng lương Tháng 12/2026");
  const [startDate, setStartDate] = useState("2026-12-01");
  const [endDate, setEndDate] = useState("2026-12-31");

  // Branch rules (3 khối)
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
  const approveConfirmRef = useRef<HTMLDialogElement>(null);
  const lockConfirmRef = useRef<HTMLDialogElement>(null);
  const deleteConfirmRef = useRef<HTMLDialogElement>(null);

  const [adjustTarget, setAdjustTarget] = useState<AdminPayrollItem | null>(null);
  const [bonus, setBonus] = useState("0");
  const [deduction, setDeduction] = useState("0");
  const [adjustNote, setAdjustNote] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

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
      setFeedback({ type: "error", text: json.error || "Không thể tải chi tiết kỳ lương." });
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
        setFeedback({ type: "error", text: json.error || "Không thể tải chi tiết kỳ lương." });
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
    setActionBusy(true);
    try {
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
        setFeedback({ type: "error", text: json.error || "Không thể khởi tạo kỳ lương." });
        return;
      }
      setFeedback({
        type: "success",
        text: `Đã tạo bảng lương nháp (${json.itemCount ?? 0} nhân viên).`,
      });
      await loadPeriods(json.period.id);
      await loadPeriodDetail(json.period.id);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSaveAdjustment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!adjustTarget) return;
    setActionBusy(true);
    try {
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
        setFeedback({ type: "success", text: "Đã cập nhật điều chỉnh lương." });
      }
    } finally {
      setActionBusy(false);
    }
  }

  async function handleApprove() {
    if (!selectedId) return;
    setActionBusy(true);
    try {
      const res = await fetch(`/api/v1/payroll/periods/${selectedId}/approve`, {
        method: "POST",
      });
      approveConfirmRef.current?.close();
      if (res.ok) {
        setFeedback({
          type: "success",
          text: "Đã duyệt & phát hành bảng lương kèm thông báo tới nhân viên.",
        });
        await loadPeriods(selectedId);
        await loadPeriodDetail(selectedId);
      }
    } finally {
      setActionBusy(false);
    }
  }

  async function handleLock() {
    if (!selectedId) return;
    setActionBusy(true);
    try {
      const res = await fetch(`/api/v1/payroll/periods/${selectedId}/lock`, {
        method: "POST",
      });
      lockConfirmRef.current?.close();
      if (res.ok) {
        setFeedback({
          type: "success",
          text: "Đã chốt thanh toán và khóa sổ kỳ lương.",
        });
        await loadPeriods(selectedId);
        await loadPeriodDetail(selectedId);
      }
    } finally {
      setActionBusy(false);
    }
  }

  async function handleRecalculateDraft() {
    if (!selectedPeriod || selectedPeriod.status !== "draft") return;
    setFeedback(null);
    setActionBusy(true);
    try {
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
        setFeedback({ type: "error", text: json.error || "Không thể tính lại bảng lương." });
        return;
      }
      setFeedback({
        type: "success",
        text: `Đã tính lại công & lương nháp (${json.itemCount ?? 0} nhân viên).`,
      });
      await loadPeriods(selectedPeriod.id);
      await loadPeriodDetail(selectedPeriod.id);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleDeleteDraft() {
    if (!selectedPeriod || selectedPeriod.status !== "draft") return;
    setActionBusy(true);
    try {
      const res = await fetch(`/api/v1/payroll/periods/${selectedPeriod.id}`, {
        method: "DELETE",
      });
      deleteConfirmRef.current?.close();
      if (res.ok) {
        setFeedback({ type: "success", text: "Đã xóa kỳ lương bản nháp." });
        setSelectedId("");
        setSelectedPeriod(null);
        setItems([]);
        await loadPeriods("");
      }
    } finally {
      setActionBusy(false);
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
        setFeedback({ type: "error", text: json.error || "Không thể lưu định mức chi nhánh." });
        return;
      }
      if (json.item) {
        setBranches((prev) => prev.map((b) => (b.id === json.item!.id ? json.item! : b)));
      }
      setFeedback({
        type: "success",
        text: `Đã lưu định mức chi nhánh ${targetBranch.name} (áp dụng cho ${
          json.syncedEmployeesCount ?? 0
        } nhân sự). Bấm "Tính lại công" nếu đang mở kỳ Bản nháp.`,
      });
    } finally {
      setSavingBranchRules(false);
    }
  }

  const activePeriod =
    selectedPeriod ?? periods.find((p) => p.id === selectedId) ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vận hành Kỳ lương & Xuất Báo cáo"
        subtitle="Bản nháp (Draft) → Duyệt & Phát hành (Approved) → Khóa sổ (Paid/Locked)"
      />

      {feedback && <AlertBanner tone={feedback.type} message={feedback.text} />}

      {/* Cấu hình 3 khối phẳng */}
      {branches.length > 0 && (
        <Surface padding="md">
          <form onSubmit={handleSaveBranchRules} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                Cấu hình Cách tính Lương &amp; Phụ cấp Tăng ca (OT) theo Chi nhánh
              </h3>
              <Button type="submit" variant="primary" loading={savingBranchRules}>
                {savingBranchRules ? "Đang lưu..." : "Lưu định mức chi nhánh"}
              </Button>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              {/* Khối 1 */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">Lương chính &amp; Ngày công</span>
                  <StatusBadge
                    tone="neutral"
                    label={ruleCalcMode === "hourly" ? "Theo giờ" : "Theo ngày"}
                  />
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <FormField htmlFor="br-calc-mode" label="Chế độ tính">
                    <Select
                      id="br-calc-mode"
                      value={ruleCalcMode}
                      onChange={(e) => setRuleCalcMode(e.target.value as "daily" | "hourly")}
                    >
                      <option value="daily">Tính hoàn toàn theo ngày công</option>
                      <option value="hourly">Tính hoàn toàn theo giờ làm</option>
                    </Select>
                  </FormField>

                  {ruleCalcMode === "hourly" ? (
                    <FormField htmlFor="br-hourly-rate" label="Đơn giá giờ (0 = từ Lương CB)">
                      <Input
                        id="br-hourly-rate"
                        type="number"
                        min={0}
                        value={ruleHourlyRate}
                        onChange={(e) => setRuleHourlyRate(e.target.value)}
                        placeholder="VD: 40000"
                      />
                    </FormField>
                  ) : (
                    <FormField htmlFor="br-full-hrs" label="Số giờ = 1 công (VD: 8h)">
                      <Input
                        id="br-full-hrs"
                        type="number"
                        step="0.5"
                        min={0.5}
                        max={24}
                        value={ruleFullHours}
                        onChange={(e) => setRuleFullHours(e.target.value)}
                        placeholder="VD: 8"
                      />
                    </FormField>
                  )}
                </div>

                {ruleCalcMode === "daily" && (
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 text-[11px] font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={ruleAutoFullDay}
                        onChange={(e) => setRuleAutoFullDay(e.target.checked)}
                        className="accent-[#dc2626]"
                      />
                      Ngày thường (trừ Chủ nhật/Lễ) chấm công hợp lệ = đủ 1 công
                    </label>
                    {!ruleAutoFullDay && (
                      <FormField htmlFor="br-half-hrs" label="Giờ tối thiểu = 0.5 công">
                        <Input
                          id="br-half-hrs"
                          type="number"
                          step="0.5"
                          min={0}
                          max={24}
                          value={ruleHalfHours}
                          onChange={(e) => setRuleHalfHours(e.target.value)}
                          placeholder="VD: 4"
                        />
                      </FormField>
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

              {/* Khối 2 */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">Phụ cấp Tăng ca (OT)</span>
                  <StatusBadge tone="danger" label="Chỉ tính khi duyệt phiếu" />
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <FormField htmlFor="br-ot-mode" label="Cách tính OT">
                    <Select
                      id="br-ot-mode"
                      value={ruleOtMode}
                      onChange={(e) =>
                        setRuleOtMode(e.target.value as "hourly" | "daily" | "off")
                      }
                    >
                      <option value="hourly">Tính OT theo giờ (đ / giờ)</option>
                      <option value="daily">Quy đổi OT thành ngày công</option>
                      <option value="off">Tắt phụ cấp OT (0 đ)</option>
                    </Select>
                  </FormField>

                  {ruleOtMode === "hourly" ? (
                    <FormField htmlFor="br-ot-rate" label="Đơn giá OT (đ / giờ)">
                      <Input
                        id="br-ot-rate"
                        type="number"
                        min={0}
                        value={ruleOtRate}
                        onChange={(e) => setRuleOtRate(e.target.value)}
                        placeholder="VD: 50000"
                      />
                    </FormField>
                  ) : ruleOtMode === "daily" ? (
                    <FormField htmlFor="br-ot-day-hrs" label="Số giờ OT = 1 ngày công">
                      <Input
                        id="br-ot-day-hrs"
                        type="number"
                        step="0.5"
                        min={0.5}
                        max={24}
                        value={ruleFullHours}
                        onChange={(e) => setRuleFullHours(e.target.value)}
                        placeholder="Mặc định 8h"
                      />
                    </FormField>
                  ) : null}
                </div>

                <p className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px] text-slate-600">
                  <strong>Công thức:</strong>{" "}
                  {ruleOtMode === "hourly"
                    ? `Tiền OT = Tổng giờ trên các phiếu OT ĐÃ DUYỆT × ${formatVnd(Number(ruleOtRate) || 0)}/giờ.`
                    : ruleOtMode === "daily"
                      ? `Tiền OT = (Tổng giờ trên các phiếu OT ĐÃ DUYỆT / ${ruleFullHours.trim() || "8"} giờ) × (Lương CB / Công chuẩn).`
                      : "Chi nhánh đang tắt phụ cấp OT (cộng 0 đ vào bảng lương)."}
                </p>
              </div>

              {/* Khối 3 */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">Phụ cấp hiện trường</span>
                </div>
                <FormField htmlFor="br-fa-rate" label="Số tiền phụ cấp (đ / ngày)">
                  <Input
                    id="br-fa-rate"
                    type="number"
                    min={0}
                    value={ruleFieldRate}
                    onChange={(e) => setRuleFieldRate(e.target.value)}
                    placeholder="VD: 100000 (nhập 0 nếu không áp dụng)"
                  />
                </FormField>
                <p className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px] text-slate-600">
                  <strong>Công thức:</strong>{" "}
                  {Number(ruleFieldRate) > 0
                    ? `Số ngày check-in Hiện trường × ${formatVnd(Number(ruleFieldRate))}/ngày.`
                    : "Nhập 0 nếu chi nhánh không tính phụ cấp hiện trường."}
                </p>
              </div>
            </div>
          </form>
        </Surface>
      )}

      {/* Khởi tạo kỳ lương */}
      <Surface padding="md">
        <form onSubmit={handleGenerate} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <FormField htmlFor="gen-branch" label="Chi nhánh">
            <Select
              id="gen-branch"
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
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} · {b.name}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField htmlFor="gen-code" label="Mã kỳ">
            <Input
              id="gen-code"
              required
              value={periodCode}
              onChange={(e) => setPeriodCode(e.target.value)}
              placeholder="2026-12"
            />
          </FormField>

          <FormField htmlFor="gen-title" label="Tên kỳ lương">
            <Input
              id="gen-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Bảng lương Tháng 12/2026"
            />
          </FormField>

          <FormField htmlFor="gen-start" label="Từ ngày">
            <Input
              id="gen-start"
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </FormField>

          <FormField htmlFor="gen-end" label="Đến ngày">
            <Input
              id="gen-end"
              type="date"
              required
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </FormField>

          <div className="flex items-end">
            <Button type="submit" variant="dark" loading={actionBusy} className="w-full">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Tổng hợp kỳ mới
            </Button>
          </div>
        </form>
      </Surface>

      {/* Chi tiết kỳ lương */}
      <Surface padding="md" className="space-y-4">
        {periods.length === 0 ? (
          <EmptyState
            icon={<FileSpreadsheet className="h-7 w-7" aria-hidden="true" />}
            title="Chưa có kỳ lương nào"
            description="Nhập thông tin kỳ lương ở biểu mẫu phía trên và bấm Tổng hợp kỳ mới."
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  aria-label="Chọn kỳ lương"
                  value={selectedId}
                  onChange={(e) => setSelectedId(e.target.value)}
                  className="min-w-64"
                >
                  {periods.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.branches?.code ? `[${p.branches.code}] ` : ""}
                      {p.title} ({p.period_code})
                    </option>
                  ))}
                </Select>
                {activePeriod && <RequestStatusBadge status={activePeriod.status} />}
              </div>

              {activePeriod && (
                <div className="flex flex-wrap gap-2">
                  {activePeriod.status === "draft" && (
                    <>
                      <Button
                        variant="secondary"
                        loading={actionBusy}
                        onClick={handleRecalculateDraft}
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Tính lại công
                      </Button>
                      <Button
                        variant="danger"
                        loading={actionBusy}
                        onClick={() => deleteConfirmRef.current?.showModal()}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Xóa nháp
                      </Button>
                      <Button
                        variant="success"
                        loading={actionBusy}
                        onClick={() => approveConfirmRef.current?.showModal()}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Duyệt &amp; Phát hành
                      </Button>
                    </>
                  )}
                  {activePeriod.status === "approved" && (
                    <Button
                      variant="primary"
                      loading={actionBusy}
                      onClick={() => lockConfirmRef.current?.showModal()}
                    >
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      Khóa sổ kỳ lương
                    </Button>
                  )}

                  <a
                    href={`/api/v1/payroll/periods/${activePeriod.id}/export?format=pdf`}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Xuất PDF
                  </a>
                  <a
                    href={`/api/v1/payroll/periods/${activePeriod.id}/export?format=xlsx`}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                    Xuất Excel
                  </a>
                  <a
                    href={`/api/v1/payroll/periods/${activePeriod.id}/export?format=csv`}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Xuất CSV
                  </a>
                </div>
              )}
            </div>

            {items.length === 0 ? (
              <EmptyState title="Kỳ lương chưa có dòng nhân viên nào" />
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-label="Chi tiết bảng lương"
                className="overflow-x-auto"
              >
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th scope="col" className="px-3 py-2.5 font-semibold">
                        Nhân viên
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">
                        Công ghi nhận
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">
                        Lương CB + Phụ cấp
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">
                        OT / Thưởng / Trừ
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">
                        Thực lĩnh
                      </th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                        Thao tác
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {items.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5">
                          <p className="font-semibold text-slate-900">
                            {item.employees?.full_name}
                          </p>
                          <p className="font-mono-tabular text-[11px] text-slate-500">
                            {item.employees?.employee_code}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">
                          Chuẩn {item.standard_workdays} · Đủ {item.full_days} · Nửa{" "}
                          {item.half_days} · Phép {item.paid_leave_days}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">
                          {formatVnd(item.base_salary)} (+
                          {formatVnd(
                            item.fixed_allowance +
                              item.field_allowance +
                              Number(item.hourly_allowance ?? 0),
                          )}
                          )
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">
                          OT {formatVnd(item.overtime_pay)} · +{formatVnd(item.manual_bonus)} · -
                          {formatVnd(item.manual_deduction)}
                        </td>
                        <td className="px-3 py-2.5 font-bold text-[#dc2626]">
                          {formatVnd(item.net_pay)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="inline-flex items-center gap-3">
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
            )}
          </>
        )}
      </Surface>

      <Modal
        dialogRef={adjustRef}
        titleId="adj-payroll-title"
        title={`Điều chỉnh lương · ${adjustTarget?.employees?.full_name ?? ""}`}
        subtitle="Chỉ điều chỉnh được khi kỳ lương đang ở trạng thái Bản nháp."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveAdjustment} className="space-y-4">
          <FormField htmlFor="p-bonus" label="Thưởng / Cộng thêm (VND)">
            <Input
              id="p-bonus"
              type="number"
              min={0}
              value={bonus}
              onChange={(e) => setBonus(e.target.value)}
            />
          </FormField>
          <FormField htmlFor="p-ded" label="Khấu trừ (VND)">
            <Input
              id="p-ded"
              type="number"
              min={0}
              value={deduction}
              onChange={(e) => setDeduction(e.target.value)}
            />
          </FormField>
          <FormField htmlFor="p-note" label="Ghi chú điều chỉnh" required>
            <Textarea
              id="p-note"
              required
              minLength={3}
              rows={2}
              value={adjustNote}
              onChange={(e) => setAdjustNote(e.target.value)}
              placeholder="Ghi rõ lý do thưởng hoặc khấu trừ..."
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={() => adjustRef.current?.close()}>
              Hủy
            </Button>
            <Button type="submit" variant="primary" loading={actionBusy}>
              Lưu điều chỉnh
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        dialogRef={approveConfirmRef}
        titleId="payroll-approve-confirm"
        title="Duyệt & Phát hành bảng lương"
        description={`Sau khi phát hành "${activePeriod?.title ?? ""}", toàn bộ nhân viên trong kỳ sẽ nhận được thông báo và có thể tải phiếu lương cá nhân.`}
        confirmLabel="Duyệt & Phát hành"
        loading={actionBusy}
        onConfirm={handleApprove}
      />

      <ConfirmDialog
        dialogRef={lockConfirmRef}
        titleId="payroll-lock-confirm"
        title="Khóa sổ kỳ lương"
        description={`Khóa sổ "${activePeriod?.title ?? ""}" sẽ niêm phong toàn bộ chấm công, đơn nghỉ phép và phiếu tăng ca thuộc kỳ này để không thể chỉnh sửa thêm.`}
        confirmLabel="Xác nhận khóa sổ"
        danger
        loading={actionBusy}
        onConfirm={handleLock}
      />

      <ConfirmDialog
        dialogRef={deleteConfirmRef}
        titleId="payroll-delete-confirm"
        title="Xóa kỳ lương bản nháp"
        description={`Xóa vĩnh viễn bản nháp "${activePeriod?.title ?? ""}"? Bạn có thể tổng hợp lại sau.`}
        confirmLabel="Xóa nháp"
        danger
        loading={actionBusy}
        onConfirm={handleDeleteDraft}
      />
    </div>
  );
}
