"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatVietnamDateTime, type AttendanceRecord } from "@chamcong/shared";
import {
  Calendar,
  CalendarDays,
  Clock,
  Coffee,
  FileEdit,
  Image as ImageIcon,
  List,
  MapPin,
  Pencil,
} from "lucide-react";
import { MobileShell } from "@/components/mobile/mobile-shell";
import {
  AlertBanner,
  Button,
  EmptyState,
  FormField,
  Input,
  LoadingState,
  Modal,
  PastelKpiCard,
  PunctualityBadge,
  RequestStatusBadge,
  Select,
  Surface,
  Textarea,
} from "@/components/ui";
import { getCachedValue, setCachedValue } from "@/lib/client-cache";
import { useMobileSession } from "@/lib/mobile/use-mobile-session";

interface HistoryRecord extends AttendanceRecord {
  check_in_photo_url?: string | null;
  check_out_photo_url?: string | null;
}

interface AdjustmentItem {
  id: string;
  work_date: string;
  adjustment_type: string;
  reason: string;
  status: string;
  review_note: string | null;
}

const ADJ_TYPE_LABELS: Record<string, string> = {
  forgot_check_in: "Quên Check-in",
  forgot_check_out: "Quên Check-out",
  location_issue: "Sai lệch tọa độ GPS",
  other: "Lý do khác",
};

const MODE_LABELS: Record<string, string> = {
  branch: "Chi nhánh",
  field: "Hiện trường",
  wfh: "WFH",
};

function monthDateBounds(monthStr: string): { from: string; to: string; year: number; month: number } {
  const [yStr = "2026", mStr = "12"] = monthStr.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    from: `${monthStr}-01`,
    to: `${monthStr}-${String(lastDay).padStart(2, "0")}`,
    year,
    month,
  };
}

function buildScheduleCells(year: number, month: number) {
  const firstDay = new Date(Date.UTC(year, month - 1, 1, 5, 0, 0));
  const daysInMonth = new Date(Date.UTC(year, month, 0, 5, 0, 0)).getUTCDate();
  const mondayOffset = (firstDay.getUTCDay() + 6) % 7;

  const cells: Array<{
    iso: string;
    dayNum: number;
    inMonth: boolean;
    dayOfWeek: number; // 0 Sun .. 6 Sat
  }> = [];

  for (let i = -mondayOffset; i < daysInMonth; i++) {
    const dt = new Date(Date.UTC(year, month - 1, 1 + i, 5, 0, 0));
    cells.push({
      iso: dt.toISOString().slice(0, 10),
      dayNum: dt.getUTCDate(),
      inMonth: i >= 0,
      dayOfWeek: dt.getUTCDay(),
    });
  }

  while (cells.length % 7 !== 0) {
    const last = cells[cells.length - 1];
    if (!last) break;
    const [y = 2026, m = 1, d = 1] = last.iso.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + 1, 5, 0, 0));
    cells.push({
      iso: dt.toISOString().slice(0, 10),
      dayNum: dt.getUTCDate(),
      inMonth: false,
      dayOfWeek: dt.getUTCDay(),
    });
  }

  return cells;
}

function formatHm(iso: string | null | undefined) {
  if (!iso) return "--:--";
  return new Date(iso).toLocaleTimeString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function MobileHistoryPage() {
  const session = useMobileSession();
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [viewMode, setViewMode] = useState<"calendar" | "list">("calendar");
  const initialCached = getCachedValue<{
    records: HistoryRecord[];
    adjustments: AdjustmentItem[];
  }>(`emp:schedule:${month}`, 120_000);
  const [records, setRecords] = useState<HistoryRecord[]>(initialCached?.records ?? []);
  const [adjustments, setAdjustments] = useState<AdjustmentItem[]>(
    initialCached?.adjustments ?? [],
  );
  const [loading, setLoading] = useState(!initialCached);

  const photoDialogRef = useRef<HTMLDialogElement>(null);
  const [selectedRecord, setSelectedRecord] = useState<HistoryRecord | null>(null);

  const adjDialogRef = useRef<HTMLDialogElement>(null);
  const [editingAdjId, setEditingAdjId] = useState<string | null>(null);
  const [workDate, setWorkDate] = useState(new Date().toISOString().slice(0, 10));
  const [adjType, setAdjType] = useState<
    "forgot_check_in" | "forgot_check_out" | "location_issue" | "other"
  >("forgot_check_out");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const fetchHistorySnapshot = useCallback(async (targetMonth: string) => {
    const { from, to } = monthDateBounds(targetMonth);
    const [hRes, aRes] = await Promise.all([
      fetch(`/api/v1/attendance/history?scope=self&from=${from}&to=${to}&page=1&pageSize=100`),
      fetch("/api/v1/attendance/adjustments?scope=self"),
    ]);
    let nextRecords: HistoryRecord[] = [];
    let nextAdjustments: AdjustmentItem[] = [];
    if (hRes.ok) {
      const hJson = (await hRes.json()) as { items?: HistoryRecord[] };
      nextRecords = hJson.items ?? [];
      setRecords(nextRecords);
    }
    if (aRes.ok) {
      const aJson = (await aRes.json()) as { items?: AdjustmentItem[] };
      nextAdjustments = aJson.items ?? [];
      setAdjustments(nextAdjustments);
    }
    if (hRes.ok && aRes.ok) {
      setCachedValue(`emp:schedule:${targetMonth}`, {
        records: nextRecords,
        adjustments: nextAdjustments,
      });
    }
  }, []);

  const loadData = useCallback(
    async (targetMonth: string = month) => {
      const cached = getCachedValue<{
        records: HistoryRecord[];
        adjustments: AdjustmentItem[];
      }>(`emp:schedule:${targetMonth}`, 120_000);
      if (cached) {
        setRecords(cached.records);
        setAdjustments(cached.adjustments);
        setLoading(false);
      } else {
        setLoading(true);
      }
      try {
        await fetchHistorySnapshot(targetMonth);
      } finally {
        setLoading(false);
      }
    },
    [month, fetchHistorySnapshot],
  );

  useEffect(() => {
    let active = true;
    async function init() {
      if (!session.employee) return;
      try {
        await fetchHistorySnapshot(month);
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [session.employee, month, fetchHistorySnapshot]);

  const { year, month: monthNum } = useMemo(() => monthDateBounds(month), [month]);
  const calendarCells = useMemo(() => buildScheduleCells(year, monthNum), [year, monthNum]);

  const scheduleStats = useMemo(() => {
    const monthCells = calendarCells.filter((c) => c.inMonth);
    const sundayCount = monthCells.filter((c) => c.dayOfWeek === 0).length;
    const workingDaysCount = monthCells.length - sundayCount;
    const valid = records.filter((r) => r.approval_status !== "rejected");
    const totalCredits = valid.reduce((sum, r) => sum + Number(r.day_credit ?? 0), 0);
    return {
      workingDaysCount,
      sundayCount,
      totalCredits: Math.round(totalCredits * 10) / 10,
    };
  }, [calendarCells, records]);

  const recordMap = useMemo(() => {
    const map = new Map<string, HistoryRecord>();
    for (const r of records) map.set(r.work_date, r);
    return map;
  }, [records]);

  async function handleSubmitAdjustment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setMessage(null);
    try {
      const isEditing = Boolean(editingAdjId);
      const res = await fetch("/api/v1/attendance/adjustments", {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEditing ? { id: editingAdjId } : {}),
          workDate,
          adjustmentType: adjType,
          reason: reason.trim(),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setMessage(data.error || "Không thể lưu yêu cầu bổ sung công.");
        return;
      }
      setEditingAdjId(null);
      setReason("");
      adjDialogRef.current?.close();
      await loadData(month);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <MobileShell
      employeeName={session.employee?.full_name}
      employeeCode={session.employee?.employee_code}
      breadcrumb="Chấm công / Lịch làm việc"
      activeSubTab="history"
    >
      <div className="space-y-5">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 lg:text-2xl">
              Lịch làm việc &amp; Thống kê công
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Theo dõi lịch làm việc theo tháng, bản ghi chấm công và yêu cầu bổ sung công
            </p>
          </div>
          <Button
            variant="primary"
            size="md"
            onClick={() => {
              setEditingAdjId(null);
              setWorkDate(new Date().toISOString().slice(0, 10));
              setAdjType("forgot_check_out");
              setReason("");
              setMessage(null);
              adjDialogRef.current?.showModal();
            }}
          >
            <FileEdit className="h-4 w-4" aria-hidden="true" />
            Bổ sung công
          </Button>
        </div>

        {/* 3 Pastel KPI Cards matching Screenshot 3 */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <PastelKpiCard
            eyebrow="TRONG KỲ"
            label="Số ngày làm việc"
            value={scheduleStats.workingDaysCount}
            color="emerald"
            watermarkIcon={CalendarDays}
          />
          <PastelKpiCard
            eyebrow="TRONG KỲ"
            label="Số ngày nghỉ"
            value={scheduleStats.sundayCount}
            color="amber"
            watermarkIcon={Coffee}
          />
          <PastelKpiCard
            eyebrow="CÔNG GHI NHẬN"
            label="Tổng ngày công thực tế"
            value={scheduleStats.totalCredits}
            color="sky"
            watermarkIcon={Clock}
          />
        </div>

        {/* Month & View Mode Controls matching Screenshot 3 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="month-picker" className="text-xs font-semibold text-slate-600">
              Chọn tháng:
            </label>
            <Input
              id="month-picker"
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="h-10 w-40 text-xs"
            />
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setViewMode("calendar")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${viewMode === "calendar"
                ? "border border-[#d71920]/40 bg-[#fef2f2] text-[#d71920]"
                : "text-slate-600 hover:bg-slate-50"
                }`}
            >
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              Lịch tháng
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${viewMode === "list"
                ? "border border-[#d71920]/40 bg-[#fef2f2] text-[#d71920]"
                : "text-slate-600 hover:bg-slate-50"
                }`}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              Danh sách ({records.length})
            </button>
          </div>
        </div>

        {loading || session.loading ? (
          <LoadingState label="Đang tải lịch làm việc..." />
        ) : (
          <>
            {/* Calendar Grid matching Screenshot 3 */}
            {viewMode === "calendar" && (
              <Surface padding="md" className="overflow-x-auto">
                <div className="min-w-[640px]">
                  <div className="grid grid-cols-7 gap-2 pb-2 text-right text-xs font-semibold text-slate-500">
                    <span>T2</span>
                    <span>T3</span>
                    <span>T4</span>
                    <span>T5</span>
                    <span>T6</span>
                    <span>T7</span>
                    <span className="text-[#d71920]">CN</span>
                  </div>

                  <div className="grid grid-cols-7 gap-2">
                    {calendarCells.map((cell) => {
                      const rec = recordMap.get(cell.iso);
                      const isSunday = cell.dayOfWeek === 0;
                      const isSaturday = cell.dayOfWeek === 6;

                      if (!cell.inMonth) {
                        return (
                          <div
                            key={cell.iso}
                            className="min-h-24 rounded-xl border border-slate-100 bg-slate-50/40 p-2 text-right text-xs text-slate-300"
                          >
                            {String(cell.dayNum).padStart(2, "0")}
                          </div>
                        );
                      }

                      return (
                        <button
                          key={cell.iso}
                          type="button"
                          onClick={() => {
                            if (rec) {
                              setSelectedRecord(rec);
                              photoDialogRef.current?.showModal();
                            }
                          }}
                          className={`relative flex min-h-24 flex-col justify-between rounded-xl border p-2.5 text-left transition-colors ${isSunday && !rec
                            ? "border-rose-200 border-l-4 border-l-orange-500 bg-rose-50/60"
                            : "border-slate-200/80 border-l-4 border-l-emerald-500 bg-white hover:bg-slate-50/70"
                            }`}
                        >
                          <div className="flex w-full items-start justify-between gap-1">
                            <div>
                              <p
                                className={`text-xs font-bold ${isSunday && !rec ? "text-[#d71920]" : "text-emerald-700"
                                  }`}
                              >
                                {isSunday && !rec ? "Nghỉ" : "Làm việc"}
                              </p>
                              {isSaturday && !rec && (
                                <p className="mt-0.5 text-[10px] text-emerald-600">Làm T7 theo ca</p>
                              )}
                              {isSunday && !rec && (
                                <p className="mt-0.5 text-[10px] text-[#d71920]">Nghỉ CN theo lịch</p>
                              )}
                            </div>
                            <span className="font-mono-tabular text-xs font-semibold text-slate-400">
                              {String(cell.dayNum).padStart(2, "0")}
                            </span>
                          </div>

                          {rec && (
                            <div className="mt-2 space-y-0.5 border-t border-slate-100 pt-1.5 text-[11px]">
                              <p className="font-mono-tabular font-semibold text-slate-800">
                                {formatHm(rec.check_in_at)} → {formatHm(rec.check_out_at)}
                              </p>
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[10px] text-slate-500">
                                  Công {rec.day_credit}
                                </span>
                                {rec.late_minutes > 0 && (
                                  <span className="text-[10px] font-semibold text-[#d71920]">
                                    Muộn {rec.late_minutes}p
                                  </span>
                                )}
                              </div>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </Surface>
            )}

            {/* List View */}
            {viewMode === "list" && (
              <div className="space-y-2.5">
                {records.length === 0 ? (
                  <Surface padding="lg">
                    <EmptyState
                      icon={Clock}
                      title="Chưa có dữ liệu chấm công"
                      description="Không có lượt chấm công nào trong tháng đã chọn."
                    />
                  </Surface>
                ) : (
                  records.map((rec) => (
                    <Surface key={rec.id} padding="md" className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-tabular text-xs font-bold text-slate-900">
                            {rec.work_date}
                          </span>
                          <PunctualityBadge
                            lateMinutes={rec.late_minutes}
                            dayStatus={rec.day_status}
                          />
                        </div>
                        <span className="text-xs font-semibold text-slate-600">
                          {MODE_LABELS[rec.check_in_mode] ?? rec.check_in_mode}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                        <span>
                          Vào:{" "}
                          <strong className="font-mono-tabular text-slate-900">
                            {formatVietnamDateTime(new Date(rec.check_in_at)).slice(0, 5)}
                          </strong>
                          {" · "}
                          Ra:{" "}
                          <strong className="font-mono-tabular text-slate-900">
                            {rec.check_out_at
                              ? formatVietnamDateTime(new Date(rec.check_out_at)).slice(0, 5)
                              : "Chưa Check-out"}
                          </strong>
                        </span>
                        <span className="font-mono-tabular font-semibold text-slate-900">
                          {rec.day_credit} công
                        </span>
                      </div>

                      {rec.check_in_address && (
                        <p className="flex items-start gap-1.5 text-[11px] text-slate-500">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span>{rec.check_in_address}</span>
                        </p>
                      )}

                      {(rec.check_in_photo_url || rec.check_out_photo_url) && (
                        <div className="pt-1">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setSelectedRecord(rec);
                              photoDialogRef.current?.showModal();
                            }}
                          >
                            <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                            Xem ảnh chấm công
                          </Button>
                        </div>
                      )}
                    </Surface>
                  ))
                )}
              </div>
            )}
          </>
        )}

        {/* Adjustments List */}
        {adjustments.length > 0 && (
          <div className="space-y-2.5 pt-2">
            <h2 className="text-sm font-bold text-slate-900">Yêu cầu bổ sung công gần đây</h2>
            <div className="grid gap-2.5 lg:grid-cols-2">
              {adjustments.map((adj) => (
                <Surface key={adj.id} padding="md" className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      {adj.work_date} · {ADJ_TYPE_LABELS[adj.adjustment_type] ?? adj.adjustment_type}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <RequestStatusBadge status={adj.status} />
                      {adj.status === "pending" && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAdjId(adj.id);
                            setWorkDate(adj.work_date);
                            setAdjType(
                              adj.adjustment_type as
                              | "forgot_check_in"
                              | "forgot_check_out"
                              | "location_issue"
                              | "other",
                            );
                            setReason(adj.reason);
                            setMessage(null);
                            adjDialogRef.current?.showModal();
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                          Sửa
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-slate-600">{adj.reason}</p>
                  {adj.review_note && (
                    <p className="text-[11px] text-slate-500">Ghi chú HR: {adj.review_note}</p>
                  )}
                </Surface>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Modal xem ảnh chấm công */}
      <Modal
        dialogRef={photoDialogRef}
        titleId="history-photo-modal-title"
        title={`Chi tiết ngày ${selectedRecord?.work_date ?? ""}`}
        onClose={() => photoDialogRef.current?.close()}
        maxWidth="max-w-lg"
      >
        {selectedRecord && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
              <span>
                Vào: <strong className="font-mono-tabular">{formatHm(selectedRecord.check_in_at)}</strong>
                {" · "}
                Ra: <strong className="font-mono-tabular">{formatHm(selectedRecord.check_out_at)}</strong>
              </span>
              <PunctualityBadge
                lateMinutes={selectedRecord.late_minutes}
                dayStatus={selectedRecord.day_status}
              />
            </div>
            {selectedRecord.check_in_photo_url ? (
              <div>
                <p className="mb-1.5 text-xs font-semibold text-slate-700">Ảnh Check-in</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selectedRecord.check_in_photo_url}
                  alt="Ảnh Check-in đóng dấu GPS"
                  className="w-full rounded-xl border border-slate-200"
                />
              </div>
            ) : (
              <p className="text-xs text-slate-500">Không có ảnh Check-in.</p>
            )}
            {selectedRecord.check_out_photo_url && (
              <div>
                <p className="mb-1.5 text-xs font-semibold text-slate-700">Ảnh Check-out</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selectedRecord.check_out_photo_url}
                  alt="Ảnh Check-out"
                  className="w-full rounded-xl border border-slate-200"
                />
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal gửi / sửa yêu cầu bổ sung công */}
      <Modal
        dialogRef={adjDialogRef}
        titleId="adj-modal-title"
        title={editingAdjId ? "Chỉnh sửa yêu cầu bổ sung công" : "Yêu cầu bổ sung / chỉnh sửa công"}
        subtitle="HR sẽ xem xét và phản hồi trực tiếp trên yêu cầu của bạn."
        onClose={() => adjDialogRef.current?.close()}
      >
        <form onSubmit={handleSubmitAdjustment} className="space-y-4">
          {message && <AlertBanner tone="error" message={message} />}

          <FormField htmlFor="adj-date" label="Ngày làm việc" required>
            <Input
              id="adj-date"
              type="date"
              touch
              value={workDate}
              onChange={(e) => setWorkDate(e.target.value)}
              required
            />
          </FormField>

          <FormField htmlFor="adj-type" label="Loại yêu cầu" required>
            <Select
              id="adj-type"
              touch
              value={adjType}
              onChange={(e) =>
                setAdjType(
                  e.target.value as
                  | "forgot_check_in"
                  | "forgot_check_out"
                  | "location_issue"
                  | "other",
                )
              }
            >
              <option value="forgot_check_out">Quên Check-out</option>
              <option value="forgot_check_in">Quên Check-in</option>
              <option value="location_issue">Sai lệch tọa độ GPS</option>
              <option value="other">Lý do khác</option>
            </Select>
          </FormField>

          <FormField htmlFor="adj-reason" label="Lý do chi tiết" required>
            <Textarea
              id="adj-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Mô tả lý do cần bổ sung công..."
              required
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => adjDialogRef.current?.close()}
            >
              Hủy
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              {editingAdjId ? "Lưu thay đổi" : "Gửi yêu cầu"}
            </Button>
          </div>
        </form>
      </Modal>
    </MobileShell>
  );
}
