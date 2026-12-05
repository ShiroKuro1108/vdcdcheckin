"use client";

import { useCallback, useEffect, useState } from "react";
import type { LeaveDurationType, LeaveRequestRecord, LeaveType } from "@chamcong/shared";
import { Loader2 } from "lucide-react";
import { MobileShell } from "@/components/mobile/mobile-shell";
import { useMobileSession } from "@/lib/mobile/use-mobile-session";

interface WfhItem {
  id: string;
  work_date: string;
  reason: string;
  status: string;
}

export default function MobileLeavesPage() {
  const session = useMobileSession();
  const [activeTab, setActiveTab] = useState<"leave" | "wfh">("leave");
  const [leaves, setLeaves] = useState<LeaveRequestRecord[]>([]);
  const [wfhList, setWfhList] = useState<WfhItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [leaveType, setLeaveType] = useState<LeaveType>("annual");
  const [durationType, setDurationType] = useState<LeaveDurationType>("full_day");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState("");

  const [wfhDate, setWfhDate] = useState(new Date().toISOString().slice(0, 10));
  const [wfhReason, setWfhReason] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null,
  );

  const loadData = useCallback(async () => {
    try {
      const [lRes, wRes] = await Promise.all([
        fetch("/api/v1/leaves"),
        fetch("/api/v1/wfh"),
      ]);
      if (lRes.ok) {
        const lJson = (await lRes.json()) as { items?: LeaveRequestRecord[] };
        setLeaves(lJson.items ?? []);
      }
      if (wRes.ok) {
        const wJson = (await wRes.json()) as { items?: WfhItem[] };
        setWfhList(wJson.items ?? []);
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
        const [lRes, wRes] = await Promise.all([
          fetch("/api/v1/leaves"),
          fetch("/api/v1/wfh"),
        ]);
        if (!active) return;
        if (lRes.ok) {
          const lJson = (await lRes.json()) as { items?: LeaveRequestRecord[] };
          setLeaves(lJson.items ?? []);
        }
        if (wRes.ok) {
          const wJson = (await wRes.json()) as { items?: WfhItem[] };
          setWfhList(wJson.items ?? []);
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

  async function handleSubmitLeave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFeedback(null);

    try {
      const effectiveEnd = durationType === "full_day" ? endDate : startDate;
      const res = await fetch("/api/v1/leaves", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leaveType,
          durationType,
          startDate,
          endDate: effectiveEnd,
          reason: reason.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        sandwichPreview?: Array<{ startDate: string; endDate: string; deductedDays: number }>;
      };

      if (!res.ok || !data.ok) {
        setFeedback({ type: "err", text: data.error || "Gửi đơn nghỉ phép thất bại." });
        return;
      }

      const sandwichNote =
        data.sandwichPreview && data.sandwichPreview.length > 0
          ? ` (Lưu ý: chính sách Sandwich Rule có thể áp dụng thêm ${data.sandwichPreview.reduce((s, i) => s + i.deductedDays, 0)} ngày nghỉ xen kẽ khi duyệt).`
          : "";

      setReason("");
      setFeedback({
        type: "ok",
        text: `Đã gửi đơn nghỉ phép thành công.${sandwichNote}`,
      });
      await loadData();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleWithdrawLeave(id: string) {
    setSubmitting(true);
    const res = await fetch(`/api/v1/leaves/${id}/withdraw`, { method: "POST" });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    setSubmitting(false);
    if (!res.ok || !data.ok) {
      setFeedback({ type: "err", text: data.error || "Không thể rút/hủy đơn." });
      return;
    }
    setFeedback({ type: "ok", text: "Đã cập nhật trạng thái đơn nghỉ phép." });
    await loadData();
  }

  async function handleSubmitWfh(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/wfh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workDate: wfhDate, reason: wfhReason.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setFeedback({ type: "err", text: data.error || "Đăng ký WFH thất bại." });
        return;
      }
      setWfhReason("");
      setFeedback({ type: "ok", text: "Đã gửi đăng ký WFH chờ duyệt." });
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
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setActiveTab("leave")}
            className={`min-h-10 rounded-lg text-xs font-bold ${
              activeTab === "leave"
                ? "bg-[#E11D2E] text-white"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            Đơn nghỉ phép
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("wfh")}
            className={`min-h-10 rounded-lg text-xs font-bold ${
              activeTab === "wfh"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            Đăng ký WFH
          </button>
        </div>

        {feedback && (
          <div
            role="status"
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              feedback.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-red-200 bg-red-50 text-red-900"
            }`}
          >
            {feedback.text}
          </div>
        )}

        {activeTab === "leave" ? (
          <>
            <form
              onSubmit={handleSubmitLeave}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <h2 className="text-sm font-bold text-slate-900">Tạo đơn nghỉ phép mới</h2>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="leave-type" className="block text-xs font-semibold text-slate-700">
                    Loại phép
                  </label>
                  <select
                    id="leave-type"
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-2.5 text-sm"
                  >
                    <option value="annual">Phép năm</option>
                    <option value="sick">Nghỉ ốm</option>
                    <option value="personal">Việc riêng</option>
                    <option value="unpaid">Không lương</option>
                    <option value="compensatory">Nghỉ bù</option>
                    <option value="statutory">Chế độ</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="leave-duration" className="block text-xs font-semibold text-slate-700">
                    Hình thức
                  </label>
                  <select
                    id="leave-duration"
                    value={durationType}
                    onChange={(e) => setDurationType(e.target.value as LeaveDurationType)}
                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-2.5 text-sm"
                  >
                    <option value="full_day">Cả ngày</option>
                    <option value="half_morning">Nửa ngày (Sáng)</option>
                    <option value="half_afternoon">Nửa ngày (Chiều)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="leave-start" className="block text-xs font-semibold text-slate-700">
                    Từ ngày
                  </label>
                  <input
                    id="leave-start"
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-2.5 text-sm"
                  />
                </div>
                {durationType === "full_day" && (
                  <div>
                    <label htmlFor="leave-end" className="block text-xs font-semibold text-slate-700">
                      Đến ngày
                    </label>
                    <input
                      id="leave-end"
                      type="date"
                      required
                      min={startDate}
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-2.5 text-sm"
                    />
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="leave-reason" className="block text-xs font-semibold text-slate-700">
                  Lý do nghỉ
                </label>
                <textarea
                  id="leave-reason"
                  required
                  minLength={3}
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Nhập lý do xin nghỉ..."
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-base"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="min-h-11 w-full rounded-xl bg-[#E11D2E] px-4 text-sm font-bold text-white disabled:opacity-60"
              >
                {submitting ? "Đang gửi..." : "Nộp đơn nghỉ phép"}
              </button>
            </form>

            <section className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Danh sách đơn của bạn
              </h3>
              {loading || session.loading ? (
                <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#E11D2E]" aria-hidden="true" />
              ) : leaves.length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-white p-4 text-center text-xs text-slate-500">
                  Chưa có đơn nghỉ phép nào.
                </p>
              ) : (
                leaves.map((l) => (
                  <article
                    key={l.id}
                    className="rounded-2xl border border-slate-200 bg-white p-3.5 text-xs shadow-xs"
                  >
                    <div className="flex items-center justify-between">
                      <strong className="text-slate-900">
                        {l.start_date} → {l.end_date} ({l.deducted_days} ngày)
                      </strong>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold uppercase text-slate-700">
                        {l.status}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-600">{l.reason}</p>
                    {(l.status === "pending" || l.status === "approved") &&
                      !l.is_system_generated && (
                        <button
                          type="button"
                          onClick={() => handleWithdrawLeave(l.id)}
                          disabled={submitting}
                          className="mt-2 font-semibold text-[#E11D2E] hover:underline"
                        >
                          {l.status === "pending" ? "Rút đơn" : "Yêu cầu hủy đơn"}
                        </button>
                      )}
                  </article>
                ))
              )}
            </section>
          </>
        ) : (
          <>
            <form
              onSubmit={handleSubmitWfh}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <h2 className="text-sm font-bold text-slate-900">
                Đăng ký làm việc từ xa (WFH)
              </h2>
              <div>
                <label htmlFor="wfh-date" className="block text-xs font-semibold text-slate-700">
                  Ngày làm việc từ xa
                </label>
                <input
                  id="wfh-date"
                  type="date"
                  required
                  value={wfhDate}
                  onChange={(e) => setWfhDate(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base"
                />
              </div>
              <div>
                <label htmlFor="wfh-reason" className="block text-xs font-semibold text-slate-700">
                  Lý do / Kế hoạch công việc
                </label>
                <textarea
                  id="wfh-reason"
                  required
                  minLength={3}
                  rows={2}
                  value={wfhReason}
                  onChange={(e) => setWfhReason(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-base"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-11 w-full rounded-xl bg-slate-900 px-4 text-sm font-bold text-white"
              >
                {submitting ? "Đang gửi..." : "Gửi đăng ký WFH"}
              </button>
            </form>

            <section className="space-y-2">
              {wfhList.map((w) => (
                <div
                  key={w.id}
                  className="rounded-xl border border-slate-200 bg-white p-3 text-xs"
                >
                  <div className="flex justify-between">
                    <strong>{w.work_date}</strong>
                    <span className="font-semibold uppercase text-sky-800">{w.status}</span>
                  </div>
                  <p className="mt-1 text-slate-600">{w.reason}</p>
                </div>
              ))}
            </section>
          </>
        )}
      </div>
    </MobileShell>
  );
}
