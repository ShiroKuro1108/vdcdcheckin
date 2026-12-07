"use client";

import { useEffect, useState } from "react";
import type { PayrollDailyBreakdown, PayrollPeriod } from "@chamcong/shared";
import { Banknote, Clock, Download, FileSpreadsheet, FileText, Wallet } from "lucide-react";
import { MobileShell } from "@/components/mobile/mobile-shell";
import {
  AlertBanner,
  Button,
  EmptyState,
  FormField,
  LoadingState,
  PastelKpiCard,
  RequestStatusBadge,
  Select,
  Surface,
} from "@/components/ui";
import { getCachedValue, setCachedValue } from "@/lib/client-cache";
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
  const cachedPeriods = getCachedValue<PayrollPeriod[]>("emp:payroll:periods", 120_000);
  const initialPeriodId = cachedPeriods?.[0]?.id ?? "";
  const cachedItem = initialPeriodId
    ? getCachedValue<PayrollItemDetail | null>(`emp:payroll:item:${initialPeriodId}`, 120_000)
    : undefined;

  const [periods, setPeriods] = useState<PayrollPeriod[]>(cachedPeriods ?? []);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>(initialPeriodId);
  const [item, setItem] = useState<PayrollItemDetail | null>(cachedItem ?? null);
  const [loading, setLoading] = useState(!cachedPeriods);
  const [downloadingFormat, setDownloadingFormat] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function initPeriods() {
      if (!session.employee) return;
      try {
        const res = await fetch("/api/v1/payroll/periods?scope=self");
        if (!res.ok || !active) return;
        const data = (await res.json()) as { items?: PayrollPeriod[] };
        const list = data.items ?? [];
        setCachedValue("emp:payroll:periods", list);
        setPeriods(list);
        const firstPeriodId = list[0]?.id;
        if (firstPeriodId) {
          setSelectedPeriodId((prev) => prev || firstPeriodId);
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
      const cached = getCachedValue<PayrollItemDetail | null>(
        `emp:payroll:item:${selectedPeriodId}`,
        120_000,
      );
      if (cached !== undefined) {
        await Promise.resolve();
        if (!active) return;
        setItem(cached);
      }

      const res = await fetch(`/api/v1/payroll/periods/${selectedPeriodId}?scope=self`);
      if (!active) return;
      if (!res.ok) {
        setItem(null);
        return;
      }
      const data = (await res.json()) as { items?: PayrollItemDetail[] };
      const first = data.items?.[0] ?? null;
      setCachedValue(`emp:payroll:item:${selectedPeriodId}`, first);
      setItem(first);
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
        `/api/v1/payroll/periods/${selectedPeriodId}/export?format=${format}&scope=self`,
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
      breadcrumb="Chấm công / Phiếu lương cá nhân"
      activeSubTab="home"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 lg:text-2xl">
              Phiếu lương cá nhân
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Đối chiếu công, phụ cấp tăng ca, phụ cấp hiện trường và tải phiếu lương chính thức
            </p>
          </div>
          {item && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                loading={downloadingFormat === "pdf"}
                disabled={downloadingFormat !== null}
                onClick={() => handleExport("pdf")}
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                Xuất PDF
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={downloadingFormat !== null}
                onClick={() => handleExport("xlsx")}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                {downloadingFormat === "xlsx" ? "..." : "Excel"}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={downloadingFormat !== null}
                onClick={() => handleExport("csv")}
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {downloadingFormat === "csv" ? "..." : "CSV"}
              </Button>
            </div>
          )}
        </div>

        {loading || session.loading ? (
          <LoadingState label="Đang tải danh sách kỳ lương..." />
        ) : periods.length === 0 ? (
          <Surface padding="lg">
            <EmptyState
              icon={FileSpreadsheet}
              title="Chưa có kỳ lương được phát hành"
              description="Phiếu lương sẽ hiển thị tại đây sau khi HR phát hành bảng lương."
            />
          </Surface>
        ) : (
          <>
            <Surface padding="md">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="min-w-[220px] flex-1">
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
                  <div className="pb-1">
                    <RequestStatusBadge status={activePeriod.status} />
                  </div>
                )}
              </div>
            </Surface>

            {errorMsg && <AlertBanner tone="error" message={errorMsg} />}

            {item ? (
              <>
                <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-3">
                  <PastelKpiCard
                    eyebrow="THỰC LĨNH KỲ NÀY"
                    label="Tổng thực nhận"
                    value={formatVnd(item.net_pay)}
                    color="emerald"
                    watermarkIcon={Wallet}
                  />
                  <PastelKpiCard
                    eyebrow="LƯƠNG CHÍNH & NGÀY CÔNG"
                    label={`${item.full_days + item.half_days * 0.5} / ${item.standard_workdays} công chuẩn`}
                    value={formatVnd(item.base_salary)}
                    color="blue"
                    watermarkIcon={Banknote}
                  />
                  <PastelKpiCard
                    eyebrow="PHỤ CẤP OT & HIỆN TRƯỜNG"
                    label={`Tăng ca ${item.overtime_minutes} phút · ${item.field_days} ngày CT`}
                    value={formatVnd(item.overtime_pay + item.field_allowance)}
                    color="amber"
                    watermarkIcon={Clock}
                  />
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <Surface padding="md" className="text-xs">
                    <h2 className="text-sm font-bold text-slate-900">Chi tiết công &amp; thu nhập</h2>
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
                        <dt>Phụ cấp cố định</dt>
                        <dd className="font-semibold text-slate-900">
                          {formatVnd(item.fixed_allowance)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt>Phụ cấp hiện trường</dt>
                        <dd className="font-semibold text-slate-900">
                          {formatVnd(item.field_allowance)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt>Phụ cấp Tăng ca OT ({item.overtime_minutes} phút)</dt>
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
                        <dd className="font-semibold text-[#d71920]">
                          -{formatVnd(item.manual_deduction)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2 border-t border-slate-100 pt-2.5 text-sm font-bold text-slate-900">
                        <dt>Thực lĩnh</dt>
                        <dd className="text-emerald-700">{formatVnd(item.net_pay)}</dd>
                      </div>
                    </dl>
                    {item.adjustment_note && (
                      <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                        Ghi chú điều chỉnh: {item.adjustment_note}
                      </p>
                    )}
                  </Surface>

                  {item.daily_breakdown && item.daily_breakdown.length > 0 && (
                    <Surface padding="md" className="text-xs">
                      <h2 className="text-sm font-bold text-slate-900">Đối chiếu từng ngày công</h2>
                      <div className="mt-2.5 max-h-80 divide-y divide-slate-100 overflow-y-auto">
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
                </div>
              </>
            ) : (
              <Surface padding="lg">
                <EmptyState title="Không có dữ liệu phiếu lương cá nhân trong kỳ này" />
              </Surface>
            )}
          </>
        )}
      </div>
    </MobileShell>
  );
}
