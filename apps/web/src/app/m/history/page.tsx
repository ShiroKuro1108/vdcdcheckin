"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatVietnamDateTime, type AttendanceRecord } from "@chamcong/shared";
import { Clock, FileEdit, Image as ImageIcon, MapPin, Pencil } from "lucide-react";
import { MobileShell } from "@/components/mobile/mobile-shell";
import {
  AlertBanner,
  Button,
  EmptyState,
  FormField,
  Input,
  LoadingState,
  Modal,
  PunctualityBadge,
  RequestStatusBadge,
  Select,
  StatTile,
  Surface,
  Textarea,
} from "@/components/ui";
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

function monthDateBounds(monthStr: string): { from: string; to: string } {
  const [yStr = "2026", mStr = "12"] = monthStr.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    from: `${monthStr}-01`,
    to: `${monthStr}-${String(lastDay).padStart(2, "0")}`,
  };
}

export default function MobileHistoryPage() {
  const session = useMobileSession();
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [records, setRecords] = useState<HistoryRecord[]>([]);
  const [adjustments, setAdjustments] = useState<AdjustmentItem[]>([]);
  const [loading, setLoading] = useState(true);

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

  const loadData = useCallback(async (targetMonth: string = month) => {
    setLoading(true);
    try {
      const { from, to } = monthDateBounds(targetMonth);
      const [hRes, aRes] = await Promise.all([
        fetch(`/api/v1/attendance/history?from=${from}&to=${to}&page=1&pageSize=100`),
        fetch("/api/v1/attendance/adjustments"),
      ]);
      if (hRes.ok) {
        const hJson = (await hRes.json()) as { items?: HistoryRecord[] };
        setRecords(hJson.items ?? []);
      }
      if (aRes.ok) {
        const aJson = (await aRes.json()) as { items?: AdjustmentItem[] };
        setAdjustments(aJson.items ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    let active = true;
    async function init() {
      if (!session.employee) return;
      try {
        const { from, to } = monthDateBounds(month);
        const [hRes, aRes] = await Promise.all([
          fetch(`/api/v1/attendance/history?from=${from}&to=${to}&page=1&pageSize=100`),
          fetch("/api/v1/attendance/adjustments"),
        ]);
        if (!active) return;
        if (hRes.ok) {
          const hJson = (await hRes.json()) as { items?: HistoryRecord[] };
          setRecords(hJson.items ?? []);
        }
        if (aRes.ok) {
          const aJson = (await aRes.json()) as { items?: AdjustmentItem[] };
          setAdjustments(aJson.items ?? []);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [session.employee, month]);

  const monthlyStats = useMemo(() => {
    const valid = records.filter((r) => r.approval_status !== "rejected");
    const totalCredits = valid.reduce((sum, r) => sum + Number(r.day_credit ?? 0), 0);
    const fullDays = valid.filter((r) => Number(r.day_credit ?? 0) >= 1).length;
    const lateDays = valid.filter(
      (r) => r.late_minutes > 0 || r.day_status === "late",
    ).length;
    const totalLateMins = valid.reduce((sum, r) => sum + Number(r.late_minutes ?? 0), 0);
    return { totalCredits, fullDays, lateDays, totalLateMins };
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
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-base font-bold text-slate-900">
              Thống kê &amp; Lịch sử công
            </h1>
            <p className="text-xs text-slate-500">Tổng hợp công tháng và giải trình</p>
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
            Bổ sung / Giải trình
          </Button>
        </div>

        {/* Bộ lọc tháng */}
        <Surface padding="sm" className="flex items-center justify-between gap-3">
          <label htmlFor="hist-month" className="text-xs font-semibold text-slate-700">
            Tháng thống kê
          </label>
          <Input
            id="hist-month"
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="max-w-44"
          />
        </Surface>

        {/* Thống kê công theo tháng */}
        <div className="grid grid-cols-2 gap-2.5">
          <StatTile label="Tổng ngày công" value={monthlyStats.totalCredits} />
          <StatTile label="Ngày đủ công" value={monthlyStats.fullDays} tone="success" />
          <StatTile
            label="Số lần đi muộn"
            value={monthlyStats.lateDays}
            tone={monthlyStats.lateDays > 0 ? "danger" : "default"}
          />
          <StatTile
            label="Tổng phút đi muộn"
            value={`${monthlyStats.totalLateMins}p`}
            tone={monthlyStats.totalLateMins > 0 ? "warning" : "default"}
          />
        </div>

        {loading || session.loading ? (
          <LoadingState label="Đang tải dữ liệu công tháng..." />
        ) : (
          <>
            <section className="space-y-2.5">
              <h2 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Nhật ký chấm công ({records.length})
              </h2>

              {records.length === 0 ? (
                <EmptyState
                  icon={<Clock className="h-7 w-7" aria-hidden="true" />}
                  title="Chưa có dữ liệu chấm công trong tháng"
                  description="Các lượt Check-in và Check-out trong tháng sẽ hiển thị tại đây."
                />
              ) : (
                records.map((rec) => (
                  <Surface key={rec.id} padding="sm" className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tabular text-sm font-bold text-slate-900">
                        {rec.work_date}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                          {MODE_LABELS[rec.check_in_mode] ?? rec.check_in_mode}
                        </span>
                        <RequestStatusBadge status={rec.approval_status} />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
                      <div>
                        <span className="text-[11px] text-slate-400">Vào ca</span>
                        <p
                          className={`font-mono-tabular font-semibold ${
                            rec.late_minutes > 0 || rec.day_status === "late"
                              ? "text-[#dc2626]"
                              : "text-slate-900"
                          }`}
                        >
                          {formatVietnamDateTime(new Date(rec.check_in_at)).slice(11)}
                        </p>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-400">Ra ca</span>
                        <p className="font-mono-tabular font-semibold text-slate-900">
                          {rec.check_out_at
                            ? formatVietnamDateTime(new Date(rec.check_out_at)).slice(11)
                            : "Chưa Check-out"}
                        </p>
                      </div>
                    </div>

                    {rec.check_in_address && (
                      <p className="flex items-start gap-1.5 text-[11px] text-slate-500">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                        <span>{rec.check_in_address}</span>
                      </p>
                    )}

                    <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="text-slate-600">
                          Công: <strong className="tabular-nums text-slate-900">{rec.day_credit}</strong>
                        </span>
                        <PunctualityBadge
                          lateMinutes={rec.late_minutes}
                          dayStatus={rec.day_status}
                        />
                      </div>

                      {rec.check_in_photo_url && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRecord(rec);
                            photoDialogRef.current?.showModal();
                          }}
                          className="inline-flex min-h-9 items-center gap-1 font-semibold text-slate-700 hover:text-[#dc2626] hover:underline"
                        >
                          <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          Xem ảnh
                        </button>
                      )}
                    </div>
                  </Surface>
                ))
              )}
            </section>

            {/* Yêu cầu giải trình / bổ sung công */}
            <section className="space-y-2.5">
              <h2 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Yêu cầu bổ sung / Giải trình ({adjustments.length})
              </h2>
              {adjustments.length === 0 ? (
                <EmptyState
                  title="Chưa có yêu cầu bổ sung công"
                  description="Nếu quên Check-in/Check-out hoặc lệch GPS, nhấn nút Bổ sung / Giải trình ở trên."
                />
              ) : (
                adjustments.map((adj) => (
                  <Surface key={adj.id} padding="sm" className="space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tabular font-bold text-slate-900">
                        {adj.work_date} · {ADJ_TYPE_LABELS[adj.adjustment_type] ?? adj.adjustment_type}
                      </span>
                      <RequestStatusBadge status={adj.status} />
                    </div>
                    <p className="text-slate-600">{adj.reason}</p>
                    {adj.review_note && (
                      <p className="text-[11px] text-slate-500">Phản hồi HR: {adj.review_note}</p>
                    )}
                    {adj.status === "pending" && (
                      <div className="pt-1">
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
                          className="inline-flex min-h-9 items-center gap-1 font-semibold text-sky-700 hover:underline"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Chỉnh sửa yêu cầu
                        </button>
                      </div>
                    )}
                  </Surface>
                ))
              )}
            </section>
          </>
        )}
      </div>

      <Modal
        dialogRef={photoDialogRef}
        titleId="photo-dialog-title"
        title={`Ảnh chấm công · ${selectedRecord?.work_date ?? ""}`}
        maxWidth="max-w-sm"
      >
        {selectedRecord?.check_in_photo_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={selectedRecord.check_in_photo_url}
            alt="Ảnh chấm công có đóng dấu GPS"
            className="w-full rounded-lg border border-slate-200 object-contain"
          />
        )}
        {selectedRecord && (
          <div className="mt-3 space-y-1 text-xs text-slate-600">
            <p className="font-mono-tabular">
              GPS: {selectedRecord.check_in_lat.toFixed(6)},{" "}
              {selectedRecord.check_in_lng.toFixed(6)}
            </p>
            <div className="pt-1">
              <RequestStatusBadge status={selectedRecord.approval_status} />
            </div>
          </div>
        )}
      </Modal>

      <Modal
        dialogRef={adjDialogRef}
        titleId="adj-dialog-title"
        title={editingAdjId ? "Chỉnh sửa yêu cầu bổ sung công" : "Gửi yêu cầu bổ sung công"}
        subtitle="Yêu cầu sẽ được gửi tới quản lý và HR phê duyệt."
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleSubmitAdjustment} className="space-y-4">
          <FormField htmlFor="adj-date" label="Ngày làm việc" required>
            <Input
              id="adj-date"
              type="date"
              touch
              required
              value={workDate}
              onChange={(e) => setWorkDate(e.target.value)}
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
              required
              minLength={5}
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ghi rõ giờ vào/ra thực tế hoặc lý do phát sinh..."
            />
          </FormField>

          {message && <AlertBanner tone="error" message={message} />}

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={() => adjDialogRef.current?.close()}>
              Hủy
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              {submitting
                ? "Đang lưu..."
                : editingAdjId
                  ? "Lưu cập nhật"
                  : "Gửi yêu cầu"}
            </Button>
          </div>
        </form>
      </Modal>
    </MobileShell>
  );
}
