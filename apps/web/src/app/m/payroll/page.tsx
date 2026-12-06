"use client";

import { useEffect, useState } from "react";
import type { PayrollDailyBreakdown, PayrollPeriod } from "@chamcong/shared";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { MobileShell } from "@/components/mobile/mobile-shell";
import {
  AlertBanner,
  Button,
  EmptyState,
  FormField,
  LoadingState,
  RequestStatusBadge,
  Select,
  Surface,
} from "@/components/ui";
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

const DAY_CLASS_LABELS: Record<string, string> = {
  full_day: "Đủ công",
  half_day: "Nửa công",
  paid_leave: "Phép hưởng lương",
  unpaid_leave: "Nghỉ không lương",
  holiday: "Nghỉ lễ",
  weekly_off: "Nghỉ tuần",
  absent: "Vắng mặt",
};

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
    if (!selectedPeriodId) return;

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
        setErrorMsg(err.error || "Không thể xuất phiếu lương.");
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
      setErrorMsg("Lỗi kết nối khi tải phiếu lương.");
    } finally {
      setDownloadingFormat(null);
    }
  }

  const activePeriod = periods.find((p) => p.id === selectedPeriodId) ?? null;

  return (
    <MobileShell
      employeeName={session.employee?.full_name}
      employeeCode={session.employee?.employee_code}
    >
      <div className="space-y-4">
        <div>
          <h1 className="text-base font-bold text-slate-900">Phiếu lương cá nhân</h1>
          <p className="text-xs text-slate-500">
            Đối chiếu công, phụ cấp tăng ca và tải phiếu lương chính thức
          </p>
        </div>

        {loading || session.loading ? (
          <LoadingState label="Đang tải danh sách kỳ lương..." />
        ) : periods.length === 0 ? (
          <EmptyState
            icon={<FileSpreadsheet className="h-7 w-7" aria-hidden="true" />}
            title="Chưa có kỳ lương được phát hành"
            description="Phiếu lương sẽ hiển thị tại đây sau khi HR phát hành bảng lương."
          />
        ) : (
          <>
            <Surface padding="md">
              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <FormField htmlFor="payroll-period-select" label="Chọn kỳ lương">
                    <Select
                      id="payroll-period-select"
                      touch
                      value={selectedPeriodId}
                      onChange={(e) => setSelectedPeriodId(e.target.value)}
                    >
                      {periods.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title} ({p.period_code})
                        </option>
                      ))}
                    </Select>
                  </FormField>
                </div>
                {activePeriod && (
                  <div className="pb-1.5">
                    <RequestStatusBadge status={activePeriod.status} />
                  </div>
                )}
              </div>
            </Surface>

            {errorMsg && <AlertBanner tone="error" message={errorMsg} />}

            {item ? (
              <>
                <div className="rounded-xl border border-slate-900 bg-slate-900 p-5 text-white shadow-xs">
                  <p className="text-xs font-medium text-slate-300">Thực lĩnh kỳ này</p>
                  <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums text-white">
                    {formatVnd(item.net_pay)}
                  </p>

                  <div className="mt-4 grid grid-cols-3 gap-2">
                    <Button
                      variant="primary"
                      size="md"
                      loading={downloadingFormat === "pdf"}
                      disabled={downloadingFormat !== null}
                      onClick={() => handleExport("pdf")}
                    >
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      PDF
                    </Button>
                    <button
                      type="button"
                      disabled={downloadingFormat !== null}
                      onClick={() => handleExport("xlsx")}
                      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-slate-800 px-2 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                      {downloadingFormat === "xlsx" ? "..." : "Excel"}
                    </button>
                    <button
                      type="button"
                      disabled={downloadingFormat !== null}
                      onClick={() => handleExport("csv")}
                      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-slate-800 px-2 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      {downloadingFormat === "csv" ? "..." : "CSV"}
                    </button>
                  </div>
                </div>

                <Surface padding="md" className="text-xs">
                  <h2 className="text-sm font-bold text-slate-900">
                    Chi tiết công &amp; thu nhập
                  </h2>
                  <dl className="mt-3 space-y-2.5 text-slate-600 tabular-nums">
                    <div className="flex justify-between gap-2">
                      <dt>Công chuẩn / Đủ công / Nửa công</dt>
                      <dd className="font-semibold text-slate-900">
                        {item.standard_workdays} / {item.full_days} / {item.half_days}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>Hiện trường / WFH / Phép hưởng lương</dt>
                      <dd className="font-semibold text-slate-900">
                        {item.field_days} / {item.wfh_days} / {item.paid_leave_days}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2 border-t border-slate-100 pt-2.5">
                      <dt>Lương cơ bản (mức kỳ)</dt>
                      <dd className="font-semibold text-slate-900">{formatVnd(item.base_salary)}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>Phụ cấp cố định &amp; Hiện trường</dt>
                      <dd className="font-semibold text-slate-900">
                        {formatVnd(item.fixed_allowance + item.field_allowance)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>Phụ cấp tăng ca ({item.overtime_minutes} phút)</dt>
                      <dd className="font-semibold text-slate-900">{formatVnd(item.overtime_pay)}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>Thưởng / Cộng bổ sung</dt>
                      <dd className="font-semibold text-emerald-700">
                        +{formatVnd(item.manual_bonus)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>Khấu trừ</dt>
                      <dd className="font-semibold text-red-700">
                        -{formatVnd(item.manual_deduction)}
                      </dd>
                    </div>
                  </dl>
                  {item.adjustment_note && (
                    <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                      Ghi chú điều chỉnh: {item.adjustment_note}
                    </p>
                  )}
                </Surface>

                {item.daily_breakdown && item.daily_breakdown.length > 0 && (
                  <Surface padding="md" className="text-xs">
                    <h2 className="text-sm font-bold text-slate-900">
                      Đối chiếu từng ngày công
                    </h2>
                    <div className="mt-2.5 max-h-64 divide-y divide-slate-100 overflow-y-auto">
                      {item.daily_breakdown.map((d) => (
                        <div key={d.date} className="flex items-center justify-between py-2.5">
                          <div>
                            <p className="font-mono-tabular font-semibold text-slate-900">
                              {d.date}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {DAY_CLASS_LABELS[d.classification] ?? d.classification}
                              {d.mode ? ` · ${d.mode}` : ""}
                            </p>
                          </div>
                          <div className="text-right tabular-nums">
                            <p className="font-bold text-slate-900">Công: {d.credit}</p>
                            <p className="text-[11px] text-slate-500">
                              Muộn {d.lateMinutes}p · OT {d.overtimeMinutes}p
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </Surface>
                )}
              </>
            ) : (
              <EmptyState title="Không có dữ liệu phiếu lương cá nhân trong kỳ này" />
            )}
          </>
        )}
      </div>
    </MobileShell>
  );
}
