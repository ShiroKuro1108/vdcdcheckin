"use client";

import { useEffect, useState } from "react";
import type { PayrollDailyBreakdown, PayrollPeriod } from "@chamcong/shared";
import { Download, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { MobileShell } from "@/components/mobile/mobile-shell";
import { useMobileSession } from "@/lib/mobile/use-mobile-session";

interface PayrollItemDetail {
  id: string;
  standard_workdays: number;
  full_days: number;
  half_days: number;
  field_days: number;
  wfh_days: number;
  paid_leave_days: number;
  unpaid_leave_days: number;
  holiday_days: number;
  absent_days: number;
  late_minutes: number;
  overtime_minutes: number;
  base_salary: number;
  fixed_allowance: number;
  field_allowance: number;
  overtime_pay: number;
  manual_bonus: number;
  manual_deduction: number;
  gross_pay: number;
  net_pay: number;
  adjustment_note: string | null;
  daily_breakdown: PayrollDailyBreakdown[];
}

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(Math.round(amount))} đ`;
}

export default function MobilePayrollPage() {
  const session = useMobileSession();
  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>("");
  const [item, setItem] = useState<PayrollItemDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloadingFormat, setDownloadingFormat] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function initPeriods() {
      if (!session.employee) return;
      try {
        const res = await fetch("/api/v1/payroll/periods");
        if (!res.ok || !active) return;
        const data = (await res.json()) as { items?: PayrollPeriod[] };
        const list = data.items ?? [];
        setPeriods(list);
        if (list[0]) {
          setSelectedPeriodId(list[0].id);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void initPeriods();
    return () => {
      active = false;
    };
  }, [session.employee]);

  useEffect(() => {
    if (!selectedPeriodId) {
      return;
    }

    let active = true;
    async function loadDetail() {
      const res = await fetch(`/api/v1/payroll/periods/${selectedPeriodId}`);
      if (!active) return;
      if (!res.ok) {
        setItem(null);
        return;
      }
      const data = (await res.json()) as { items?: PayrollItemDetail[] };
      setItem(data.items?.[0] ?? null);
    }
    void loadDetail();
    return () => {
      active = false;
    };
  }, [selectedPeriodId]);

  async function handleExport(format: "pdf" | "xlsx" | "csv") {
    if (!selectedPeriodId) return;
    setDownloadingFormat(format);
    setErrorMsg(null);

    try {
      const res = await fetch(
        `/api/v1/payroll/periods/${selectedPeriodId}/export?format=${format}`,
      );
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        setErrorMsg(err.error || "Không thể xuất bảng lương.");
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const period = periods.find((p) => p.id === selectedPeriodId);
      link.href = url;
      link.download = `phieu-luong-${period?.period_code ?? "ky"}.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setErrorMsg("Lỗi kết nối khi tải bảng lương.");
    } finally {
      setDownloadingFormat(null);
    }
  }

  return (
    <MobileShell
      employeeName={session.employee?.full_name}
      employeeCode={session.employee?.employee_code}
    >
      <div className="space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Bảng lương cá nhân</h2>
          <p className="text-xs text-slate-500">
            Đối chiếu công – lương theo kỳ và xuất trực tiếp về điện thoại
          </p>
        </div>

        {loading || session.loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-[#E11D2E]" aria-hidden="true" />
          </div>
        ) : periods.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
            Chưa có kỳ lương nào được phát hành.
          </div>
        ) : (
          <>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <label
                htmlFor="payroll-period-select"
                className="block text-xs font-semibold text-slate-700"
              >
                Chọn kỳ lương
              </label>
              <select
                id="payroll-period-select"
                value={selectedPeriodId}
                onChange={(e) => setSelectedPeriodId(e.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900"
              >
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.period_code}) · {p.status}
                  </option>
                ))}
              </select>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                {errorMsg}
              </div>
            )}

            {item ? (
              <>
                {/* Thẻ Thực lĩnh nổi bật */}
                <section className="rounded-2xl border border-slate-200 bg-slate-900 p-5 text-white shadow-sm">
                  <p className="text-xs font-medium text-slate-300">Thực lĩnh kỳ này</p>
                  <p className="mt-1 text-2xl font-extrabold tracking-tight text-white">
                    {formatVnd(item.net_pay)}
                  </p>
                  <div className="mt-3 h-0.5 w-16 rounded-full bg-[#E11D2E]" />

                  <div className="mt-4 grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={downloadingFormat !== null}
                      onClick={() => handleExport("pdf")}
                      className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl bg-[#E11D2E] px-2 text-xs font-bold text-white hover:bg-[#be123c] disabled:opacity-60"
                    >
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      {downloadingFormat === "pdf" ? "..." : "Xuất PDF"}
                    </button>
                    <button
                      type="button"
                      disabled={downloadingFormat !== null}
                      onClick={() => handleExport("xlsx")}
                      className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl bg-white/15 px-2 text-xs font-bold text-white hover:bg-white/25 disabled:opacity-60"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                      {downloadingFormat === "xlsx" ? "..." : "Excel"}
                    </button>
                    <button
                      type="button"
                      disabled={downloadingFormat !== null}
                      onClick={() => handleExport("csv")}
                      className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl bg-white/15 px-2 text-xs font-bold text-white hover:bg-white/25 disabled:opacity-60"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      {downloadingFormat === "csv" ? "..." : "CSV"}
                    </button>
                  </div>
                </section>

                {/* Chi tiết thu nhập & công */}
                <section className="rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-xs">
                  <h3 className="font-bold text-slate-900">Chi tiết công &amp; thu nhập</h3>
                  <dl className="mt-3 space-y-2 text-slate-600">
                    <div className="flex justify-between">
                      <dt>Công chuẩn / Đủ công / Nửa công</dt>
                      <dd className="font-semibold text-slate-900">
                        {item.standard_workdays} / {item.full_days} / {item.half_days}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Hiện trường / WFH / Phép hưởng lương</dt>
                      <dd className="font-semibold text-slate-900">
                        {item.field_days} / {item.wfh_days} / {item.paid_leave_days}
                      </dd>
                    </div>
                    <div className="flex justify-between border-t border-slate-100 pt-2">
                      <dt>Lương cơ bản (mức kỳ)</dt>
                      <dd className="font-semibold text-slate-900">{formatVnd(item.base_salary)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Phụ cấp cố định + Hiện trường</dt>
                      <dd className="font-semibold text-slate-900">
                        {formatVnd(item.fixed_allowance + item.field_allowance)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Tiền tăng ca ({item.overtime_minutes} phút)</dt>
                      <dd className="font-semibold text-slate-900">{formatVnd(item.overtime_pay)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Thưởng / Cộng bổ sung</dt>
                      <dd className="font-semibold text-emerald-700">
                        +{formatVnd(item.manual_bonus)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Khấu trừ</dt>
                      <dd className="font-semibold text-red-700">
                        -{formatVnd(item.manual_deduction)}
                      </dd>
                    </div>
                  </dl>
                  {item.adjustment_note && (
                    <p className="mt-2 rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600">
                      Ghi chú: {item.adjustment_note}
                    </p>
                  )}
                </section>

                {/* Bảng đối chiếu từng ngày */}
                {item.daily_breakdown && item.daily_breakdown.length > 0 && (
                  <section className="rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-xs">
                    <h3 className="font-bold text-slate-900">Đối chiếu từng ngày công</h3>
                    <div className="mt-2.5 max-h-64 overflow-y-auto divide-y divide-slate-100">
                      {item.daily_breakdown.map((d) => (
                        <div key={d.date} className="flex items-center justify-between py-2">
                          <div>
                            <p className="font-semibold text-slate-900">{d.date}</p>
                            <p className="text-[11px] text-slate-500">
                              {d.classification}
                              {d.mode ? ` (${d.mode})` : ""}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-bold text-slate-900">Công: {d.credit}</p>
                            <p className="text-[11px] text-slate-500">
                              Muộn {d.lateMinutes}p · OT {d.overtimeMinutes}p
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </>
            ) : (
              <p className="rounded-2xl border border-slate-200 bg-white p-5 text-center text-xs text-slate-500">
                Không có dữ liệu phiếu lương cá nhân trong kỳ này.
              </p>
            )}
          </>
        )}
      </div>
    </MobileShell>
  );
}
