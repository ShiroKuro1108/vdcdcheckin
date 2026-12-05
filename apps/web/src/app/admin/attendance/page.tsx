"use client";

import { useEffect, useRef, useState } from "react";
import {
  formatVietnamDateTime,
  type AttendanceRecord,
  type Branch,
} from "@chamcong/shared";
import { ClockAlert, Eye, MapPin, Search, Trash2 } from "lucide-react";

function isLateRecord(row: Pick<AttendanceRecord, "late_minutes" | "day_status">) {
  return row.late_minutes > 0 || row.day_status === "late";
}

function formatApprovalLabel(status: AttendanceRecord["approval_status"]) {
  switch (status) {
    case "auto_approved":
      return "Tự động duyệt";
    case "approved":
      return "Đã duyệt";
    case "pending_review":
      return "Chờ rà soát";
    case "rejected":
      return "Từ chối";
    default:
      return status;
  }
}

interface AdminAttendanceRow extends AttendanceRecord {
  check_in_photo_url?: string | null;
  check_out_photo_url?: string | null;
  employees?: {
    id: string;
    employee_code: string;
    full_name: string;
  };
}

export default function AdminAttendancePage() {
  const [items, setItems] = useState<AdminAttendanceRow[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [branchId, setBranchId] = useState("");
  const [mode, setMode] = useState("");
  const [channel, setChannel] = useState("");
  const [approvalStatus, setApprovalStatus] = useState("");
  const [punctuality, setPunctuality] = useState("");

  const inspectorRef = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<AdminAttendanceRow | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function loadAttendance(
    targetPage = page,
    overrides?: { punctuality?: string },
  ) {
    setLoading(true);
    try {
      const effectivePunctuality =
        overrides?.punctuality !== undefined ? overrides.punctuality : punctuality;
      const params = new URLSearchParams({
        page: String(targetPage),
        pageSize: "20",
      });
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      if (branchId) params.set("branchId", branchId);
      if (mode) params.set("mode", mode);
      if (channel) params.set("channel", channel);
      if (approvalStatus) params.set("approvalStatus", approvalStatus);
      if (effectivePunctuality) params.set("punctuality", effectivePunctuality);

      const res = await fetch(`/api/v1/attendance/history?${params.toString()}`);
      if (res.ok) {
        const json = (await res.json()) as {
          items?: AdminAttendanceRow[];
          total?: number;
        };
        setItems(json.items ?? []);
        setTotal(json.total ?? 0);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;

    async function init() {
      const urlPunctuality =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("punctuality") || ""
          : "";
      try {
        const initParams = new URLSearchParams({ page: "1", pageSize: "20" });
        if (urlPunctuality) initParams.set("punctuality", urlPunctuality);
        const [attRes, brRes] = await Promise.all([
          fetch(`/api/v1/attendance/history?${initParams.toString()}`),
          fetch("/api/v1/admin/branches"),
        ]);
        if (!active) return;
        if (urlPunctuality) {
          setPunctuality(urlPunctuality);
        }
        if (attRes.ok) {
          const json = (await attRes.json()) as {
            items?: AdminAttendanceRow[];
            total?: number;
          };
          setItems(json.items ?? []);
          setTotal(json.total ?? 0);
        }
        if (brRes.ok) {
          const brJson = (await brRes.json()) as { items?: Branch[] };
          setBranches(brJson.items ?? []);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  async function handleReview(decision: "approved" | "rejected") {
    if (!selected) return;
    if (reviewNote.trim().length < 2) {
      setFeedback("Vui lòng nhập ghi chú rà soát (tối thiểu 2 ký tự).");
      return;
    }

    setReviewing(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/attendance/${selected.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reviewNote: reviewNote.trim() }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback(json.error || "Không thể lưu kết quả rà soát.");
        return;
      }
      inspectorRef.current?.close();
      await loadAttendance(page);
    } finally {
      setReviewing(false);
    }
  }

  async function handleDeleteRecord() {
    if (!selected) return;
    if (
      !window.confirm(
        `Xóa bản ghi chấm công ngày ${selected.work_date} của ${selected.employees?.full_name}?`,
      )
    ) {
      return;
    }
    setReviewing(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/attendance/${selected.id}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback(json.error || "Không thể xóa bản ghi chấm công.");
        return;
      }
      inspectorRef.current?.close();
      await loadAttendance(page);
    } finally {
      setReviewing(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / 20));

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">
          Trung tâm Kiểm tra Chấm công &amp; Ảnh Đóng dấu GPS
        </h2>
        <p className="text-xs text-slate-500">
          Tất cả Check-in hợp lệ được tự động duyệt (auto-approve); HR lọc danh sách{" "}
          <strong className="text-[#E11D2E]">Đi muộn</strong> và đối chiếu ảnh GPS khi cần
        </p>
      </div>

      {/* Bộ lọc server-side */}
      <search>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            void loadAttendance(1);
          }}
          className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-3 lg:grid-cols-7"
        >
          <div>
            <label htmlFor="f-from" className="block text-[11px] font-semibold text-slate-600">
              Từ ngày
            </label>
            <input
              id="f-from"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
            />
          </div>
          <div>
            <label htmlFor="f-to" className="block text-[11px] font-semibold text-slate-600">
              Đến ngày
            </label>
            <input
              id="f-to"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
            />
          </div>
          <div>
            <label htmlFor="f-branch" className="block text-[11px] font-semibold text-slate-600">
              Chi nhánh
            </label>
            <select
              id="f-branch"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
            >
              <option value="">Tất cả</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="f-mode" className="block text-[11px] font-semibold text-slate-600">
              Hình thức
            </label>
            <select
              id="f-mode"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
            >
              <option value="">Tất cả</option>
              <option value="branch">Tại chi nhánh</option>
              <option value="field">Hiện trường</option>
              <option value="wfh">WFH</option>
            </select>
          </div>
          <div>
            <label htmlFor="f-status" className="block text-[11px] font-semibold text-slate-600">
              Trạng thái duyệt
            </label>
            <select
              id="f-status"
              value={approvalStatus}
              onChange={(e) => setApprovalStatus(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
            >
              <option value="">Tất cả</option>
              <option value="pending_review">Chờ rà soát</option>
              <option value="auto_approved">Tự động duyệt</option>
              <option value="approved">Đã duyệt</option>
              <option value="rejected">Từ chối</option>
            </select>
          </div>
          <div>
            <label htmlFor="f-punctuality" className="block text-[11px] font-semibold text-slate-600">
              Giờ vào (Đi muộn)
            </label>
            <select
              id="f-punctuality"
              value={punctuality}
              onChange={(e) => setPunctuality(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
            >
              <option value="">Tất cả</option>
              <option value="late">Đi muộn</option>
              <option value="on_time">Đúng giờ</option>
            </select>
          </div>
          <div className="flex items-end gap-2">
            <select
              aria-label="Kênh chấm công"
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
            >
              <option value="">Mọi kênh</option>
              <option value="mobile_web">Mobile Web</option>
              <option value="mobile_app">Mobile App</option>
            </select>
            <button
              type="submit"
              className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg bg-[#E11D2E] px-3.5 text-xs font-semibold text-white"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              Lọc
            </button>
          </div>
        </form>
      </search>

      {/* Thanh lọc nhanh đi muộn cho HR */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = punctuality === "late" ? "" : "late";
              setPunctuality(next);
              setPage(1);
              void loadAttendance(1, { punctuality: next });
            }}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition ${
              punctuality === "late"
                ? "border-[#E11D2E] bg-[#E11D2E] text-white shadow-xs"
                : "border-red-200 bg-red-50 text-[#E11D2E] hover:bg-red-100"
            }`}
          >
            <ClockAlert className="h-3.5 w-3.5" aria-hidden="true" />
            {punctuality === "late" ? "Đang lọc: Đi muộn (Bấm để bỏ)" : "Lọc nhân viên đi muộn"}
          </button>
          {punctuality === "on_time" && (
            <button
              type="button"
              onClick={() => {
                setPunctuality("");
                setPage(1);
                void loadAttendance(1, { punctuality: "" });
              }}
              className="inline-flex min-h-9 items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700"
            >
              Đang lọc: Đúng giờ ✕
            </button>
          )}
        </div>
        <span className="text-xs text-slate-500">
          Hiển thị {items.length} / {total} bản ghi
        </span>
      </div>

      {/* Bảng dữ liệu */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div
          tabIndex={0}
          role="region"
          aria-label="Bảng dữ liệu chấm công"
          className="overflow-x-auto"
        >
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th scope="col" className="px-3 py-2.5 font-semibold">Ngày</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Nhân viên</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Chế độ / Kênh</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Vào – Ra</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Công / Muộn</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Duyệt</th>
                <th scope="col" className="px-3 py-2.5 font-semibold text-right">
                  Đối soát
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-slate-400">
                    Đang tải dữ liệu...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-slate-400">
                    Không có bản ghi nào khớp điều kiện lọc.
                  </td>
                </tr>
              ) : (
                items.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2.5 font-semibold text-slate-900">
                      {row.work_date}
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-slate-900">
                        {row.employees?.full_name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {row.employees?.employee_code}
                      </p>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="rounded bg-sky-50 px-1.5 py-0.5 font-semibold uppercase text-sky-800">
                        {row.check_in_mode}
                      </span>{" "}
                      <span className="text-[11px] text-slate-500">
                        {row.check_in_channel}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={
                          isLateRecord(row) ? "font-semibold text-[#E11D2E]" : undefined
                        }
                      >
                        {formatVietnamDateTime(new Date(row.check_in_at)).slice(11)}
                      </span>{" "}
                      →{" "}
                      {row.check_out_at
                        ? formatVietnamDateTime(new Date(row.check_out_at)).slice(11)
                        : "Mở"}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span>
                          Công: <strong>{row.day_credit}</strong>
                        </span>
                        {isLateRecord(row) ? (
                          <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-[#E11D2E]">
                            Đi muộn (+{row.late_minutes}p)
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                            Đúng giờ
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-semibold">
                      <span
                        className={
                          row.approval_status === "pending_review"
                            ? "text-amber-700"
                            : row.approval_status === "rejected"
                              ? "text-[#E11D2E]"
                              : "text-emerald-700"
                        }
                      >
                        {formatApprovalLabel(row.approval_status)}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelected(row);
                          setReviewNote("");
                          setFeedback(null);
                          inspectorRef.current?.showModal();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Kiểm tra
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex items-center justify-between text-xs text-slate-600">
          <span>
            Tổng {total} bản ghi · Trang {page}/{totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => {
                const next = page - 1;
                setPage(next);
                void loadAttendance(next);
              }}
              className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40"
            >
              Trước
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => {
                const next = page + 1;
                setPage(next);
                void loadAttendance(next);
              }}
              className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40"
            >
              Sau
            </button>
          </div>
        </div>
      </div>

      {/* Hộp thoại kiểm tra ảnh đóng dấu song song GPS gốc */}
      <dialog
        ref={inspectorRef}
        aria-labelledby="inspector-title"
        className="m-auto w-[calc(100%-2rem)] max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 id="inspector-title" className="text-base font-bold text-slate-900">
              Đối soát Ảnh Đóng dấu GPS &amp; Dữ liệu Máy chủ
            </h3>
            <p className="text-xs text-slate-500">
              {selected?.employees?.full_name} ({selected?.employees?.employee_code}) ·{" "}
              {selected?.work_date}
            </p>
          </div>
          <button
            type="button"
            onClick={() => inspectorRef.current?.close()}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
          >
            Đóng
          </button>
        </div>

        {selected && (
          <div className="mt-4 grid gap-5 md:grid-cols-2">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
              {selected.check_in_photo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={selected.check_in_photo_url}
                  alt="Ảnh thực địa đóng dấu địa điểm GPS"
                  className="max-h-96 w-full object-contain"
                />
              ) : (
                <p className="p-8 text-center text-xs text-slate-400">
                  Không có ảnh khả dụng.
                </p>
              )}
            </div>

            <div className="space-y-3 text-xs">
              <div className="rounded-xl bg-slate-50 p-3.5">
                <p className="flex items-start gap-1.5 font-semibold text-slate-900">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E11D2E]" aria-hidden="true" />
                  <span>{selected.check_in_address || "Chưa có địa chỉ quy đổi"}</span>
                </p>
                <dl className="mt-2.5 space-y-1 text-slate-600">
                  <div className="flex justify-between">
                    <dt>Tọa độ GPS gốc:</dt>
                    <dd className="font-mono font-semibold text-slate-900">
                      {selected.check_in_lat.toFixed(6)}, {selected.check_in_lng.toFixed(6)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Sai số GPS:</dt>
                    <dd>
                      {selected.check_in_accuracy_meters !== null
                        ? `±${Math.round(selected.check_in_accuracy_meters)}m`
                        : "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Kênh / Chế độ:</dt>
                    <dd className="font-semibold">
                      {selected.check_in_channel} / {selected.check_in_mode}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Giờ vào máy chủ:</dt>
                    <dd className={isLateRecord(selected) ? "font-semibold text-[#E11D2E]" : undefined}>
                      {formatVietnamDateTime(new Date(selected.check_in_at))}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Tình trạng giờ vào:</dt>
                    <dd>
                      {isLateRecord(selected) ? (
                        <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-[#E11D2E]">
                          Đi muộn (+{selected.late_minutes}p)
                        </span>
                      ) : (
                        <span className="font-semibold text-emerald-700">Đúng giờ</span>
                      )}
                    </dd>
                  </div>
                </dl>
                {selected.field_note && (
                  <p className="mt-2 rounded-lg bg-white p-2 text-slate-700 ring-1 ring-slate-200">
                    Ghi chú hiện trường: <strong>{selected.field_note}</strong>
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="review-note-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Ghi chú phê duyệt / Từ chối (bắt buộc)
                </label>
                <textarea
                  id="review-note-input"
                  rows={2}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Nhập nhận xét kiểm tra ảnh & GPS..."
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-xs"
                />
              </div>

              {feedback && <p className="text-xs font-medium text-red-700">{feedback}</p>}

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={reviewing}
                  onClick={() => void handleReview("approved")}
                  className="min-h-10 flex-1 rounded-xl bg-emerald-700 px-3 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  Duyệt hợp lệ
                </button>
                <button
                  type="button"
                  disabled={reviewing}
                  onClick={() => void handleReview("rejected")}
                  className="min-h-10 flex-1 rounded-xl bg-[#E11D2E] px-3 font-semibold text-white hover:bg-[#be123c] disabled:opacity-50"
                >
                  Từ chối (0 công)
                </button>
              </div>
              <button
                type="button"
                disabled={reviewing}
                onClick={() => void handleDeleteRecord()}
                className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 px-3 text-xs font-semibold text-[#E11D2E] hover:bg-red-50 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Xóa bản ghi chấm công (Admin)
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
