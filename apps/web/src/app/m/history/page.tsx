"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatVietnamDateTime, type AttendanceRecord } from "@chamcong/shared";
import { FileEdit, Image as ImageIcon, Loader2, MapPin, Pencil } from "lucide-react";
import { MobileShell } from "@/components/mobile/mobile-shell";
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

export default function MobileHistoryPage() {
  const session = useMobileSession();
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

  const loadData = useCallback(async () => {
    try {
      const [hRes, aRes] = await Promise.all([
        fetch("/api/v1/attendance/history?page=1&pageSize=30"),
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
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      if (!session.employee) return;
      try {
        const [hRes, aRes] = await Promise.all([
          fetch("/api/v1/attendance/history?page=1&pageSize=30"),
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
  }, [session.employee]);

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
        setMessage(data.error || "Không thể lưu giải trình.");
        return;
      }
      setEditingAdjId(null);
      setReason("");
      adjDialogRef.current?.close();
      await loadData();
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
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Lịch sử chấm công</h2>
            <p className="text-xs text-slate-500">30 ngày công gần nhất &amp; giải trình</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingAdjId(null);
              setWorkDate(new Date().toISOString().slice(0, 10));
              setAdjType("forgot_check_out");
              setReason("");
              setMessage(null);
              adjDialogRef.current?.showModal();
            }}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#E11D2E] px-3 text-xs font-semibold text-white"
          >
            <FileEdit className="h-3.5 w-3.5" aria-hidden="true" />
            Gửi giải trình
          </button>
        </div>

        {loading || session.loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-[#E11D2E]" aria-hidden="true" />
          </div>
        ) : (
          <>
            <div className="space-y-2.5">
              {records.length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-white p-5 text-center text-xs text-slate-500">
                  Chưa có bản ghi chấm công nào.
                </p>
              ) : (
                records.map((rec) => (
                  <article
                    key={rec.id}
                    className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {rec.work_date}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {(rec.late_minutes > 0 || rec.day_status === "late") && (
                          <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-[#E11D2E]">
                            Đi muộn (+{rec.late_minutes}p)
                          </span>
                        )}
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          {rec.check_in_mode.toUpperCase()} · {rec.day_status}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-600">
                      <div>
                        Vào:{" "}
                        <strong
                          className={
                            rec.late_minutes > 0 || rec.day_status === "late"
                              ? "text-[#E11D2E]"
                              : "text-slate-900"
                          }
                        >
                          {formatVietnamDateTime(new Date(rec.check_in_at)).slice(11)}
                        </strong>
                      </div>
                      <div>
                        Ra:{" "}
                        <strong className="text-slate-900">
                          {rec.check_out_at
                            ? formatVietnamDateTime(new Date(rec.check_out_at)).slice(11)
                            : "Chưa đóng"}
                        </strong>
                      </div>
                    </div>

                    {rec.check_in_address && (
                      <p className="mt-1.5 flex items-start gap-1 text-[11px] text-slate-500">
                        <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-[#E11D2E]" aria-hidden="true" />
                        <span className="line-clamp-2">{rec.check_in_address}</span>
                      </p>
                    )}

                    <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px]">
                      <span className="text-slate-500">
                        Công: <strong>{rec.day_credit}</strong> ·{" "}
                        {rec.late_minutes > 0 || rec.day_status === "late" ? (
                          <span className="font-semibold text-[#E11D2E]">
                            Đi muộn {rec.late_minutes}p
                          </span>
                        ) : (
                          <span>Đúng giờ</span>
                        )}
                      </span>
                      {rec.check_in_photo_url && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRecord(rec);
                            photoDialogRef.current?.showModal();
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline"
                        >
                          <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          Xem ảnh GPS
                        </button>
                      )}
                    </div>
                  </article>
                ))
              )}
            </div>

            {adjustments.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                  Giải trình đã gửi
                </h3>
                <div className="mt-2.5 space-y-2">
                  {adjustments.map((adj) => (
                    <div
                      key={adj.id}
                      className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <strong>{adj.work_date}</strong>
                        <span className="font-semibold uppercase text-sky-800">
                          {adj.status}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-600">{adj.reason}</p>
                      {adj.review_note && (
                        <p className="mt-1 text-[11px] text-slate-500">
                          Phản hồi: {adj.review_note}
                        </p>
                      )}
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
                          className="mt-1.5 inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                          Sửa giải trình
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* Modal xem ảnh đã đóng dấu GPS */}
      <dialog
        ref={photoDialogRef}
        aria-labelledby="photo-dialog-title"
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-slate-200 bg-white p-4 shadow-xl"
      >
        <div className="flex items-center justify-between">
          <h2 id="photo-dialog-title" className="text-sm font-bold text-slate-900">
            Ảnh chấm công · {selectedRecord?.work_date}
          </h2>
          <button
            type="button"
            onClick={() => photoDialogRef.current?.close()}
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium"
          >
            Đóng
          </button>
        </div>
        {selectedRecord?.check_in_photo_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={selectedRecord.check_in_photo_url}
            alt="Ảnh chấm công có dấu GPS"
            className="mt-3 w-full rounded-xl object-contain"
          />
        )}
        {selectedRecord && (
          <p className="mt-2 text-[11px] text-slate-600">
            GPS gốc: {selectedRecord.check_in_lat.toFixed(6)},{" "}
            {selectedRecord.check_in_lng.toFixed(6)} · Trạng thái:{" "}
            {selectedRecord.approval_status}
          </p>
        )}
      </dialog>

      {/* Modal gửi giải trình */}
      <dialog
        ref={adjDialogRef}
        aria-labelledby="adj-dialog-title"
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl"
      >
        <h2 id="adj-dialog-title" className="text-base font-bold text-slate-900">
          {editingAdjId ? "Chỉnh sửa giải trình công" : "Gửi giải trình công"}
        </h2>
        <form onSubmit={handleSubmitAdjustment} className="mt-3 space-y-3">
          <div>
            <label htmlFor="adj-date" className="block text-xs font-semibold text-slate-700">
              Ngày làm việc
            </label>
            <input
              id="adj-date"
              type="date"
              required
              value={workDate}
              onChange={(e) => setWorkDate(e.target.value)}
              className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base"
            />
          </div>

          <div>
            <label htmlFor="adj-type" className="block text-xs font-semibold text-slate-700">
              Loại giải trình
            </label>
            <select
              id="adj-type"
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
              className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
            >
              <option value="forgot_check_out">Quên Check-out</option>
              <option value="forgot_check_in">Quên Check-in</option>
              <option value="location_issue">Sai lệch tọa độ GPS</option>
              <option value="other">Lý do khác</option>
            </select>
          </div>

          <div>
            <label htmlFor="adj-reason" className="block text-xs font-semibold text-slate-700">
              Lý do chi tiết
            </label>
            <textarea
              id="adj-reason"
              required
              minLength={5}
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Mô tả rõ thời gian vào/ra thực tế..."
              className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-base"
            />
          </div>

          {message && <p className="text-xs text-red-700">{message}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => adjDialogRef.current?.close()}
              className="min-h-10 rounded-xl border border-slate-300 px-4 text-xs font-semibold"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-10 rounded-xl bg-[#E11D2E] px-4 text-xs font-semibold text-white"
            >
              {submitting ? "Đang lưu..." : editingAdjId ? "Lưu cập nhật" : "Gửi giải trình"}
            </button>
          </div>
        </form>
      </dialog>
    </MobileShell>
  );
}
