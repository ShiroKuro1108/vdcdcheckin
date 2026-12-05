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
        if (bList[0]) setBranchId(bList[0].id);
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

      {/* Khởi tạo kỳ lương */}
      <form
        onSubmit={handleGenerate}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-6"
      >
        <select
          aria-label="Chi nhánh tính lương"
          value={branchId}
          onChange={(e) => setBranchId(e.target.value)}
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
                      {formatVnd(item.fixed_allowance + item.field_allowance)})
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
