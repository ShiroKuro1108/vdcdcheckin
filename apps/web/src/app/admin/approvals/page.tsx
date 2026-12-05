"use client";

import { useEffect, useState } from "react";
import type { LeaveRequestRecord, OvertimeRequestRecord } from "@chamcong/shared";

interface LeaveRow extends LeaveRequestRecord {
  employees?: { employee_code: string; full_name: string };
}

interface OvertimeRow extends OvertimeRequestRecord {
  employees?: { employee_code: string; full_name: string };
}

interface AdjustmentRow {
  id: string;
  work_date: string;
  adjustment_type: string;
  reason: string;
  status: string;
  review_note: string | null;
  employees?: { employee_code: string; full_name: string };
}

interface WfhRow {
  id: string;
  work_date: string;
  reason: string;
  status: string;
  employees?: { employee_code: string; full_name: string };
}

export default function AdminApprovalsPage() {
  const [tab, setTab] = useState<"leaves" | "overtime" | "adjustments" | "wfh">("leaves");
  const [leaves, setLeaves] = useState<LeaveRow[]>([]);
  const [overtimes, setOvertimes] = useState<OvertimeRow[]>([]);
  const [approvedHoursById, setApprovedHoursById] = useState<Record<string, string>>({});
  const [adjustments, setAdjustments] = useState<AdjustmentRow[]>([]);
  const [wfhRows, setWfhRows] = useState<WfhRow[]>([]);
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function reloadAll() {
    const [lRes, otRes, aRes, wRes] = await Promise.all([
      fetch("/api/v1/leaves"),
      fetch("/api/v1/overtime"),
      fetch("/api/v1/attendance/adjustments"),
      fetch("/api/v1/wfh"),
    ]);
    if (lRes.ok) {
      const lj = (await lRes.json()) as { items?: LeaveRow[] };
      setLeaves(lj.items ?? []);
    }
    if (otRes.ok) {
      const otj = (await otRes.json()) as { items?: OvertimeRow[] };
      setOvertimes(otj.items ?? []);
    }
    if (aRes.ok) {
      const aj = (await aRes.json()) as { items?: AdjustmentRow[] };
      setAdjustments(aj.items ?? []);
    }
    if (wRes.ok) {
      const wj = (await wRes.json()) as { items?: WfhRow[] };
      setWfhRows(wj.items ?? []);
    }
  }

  useEffect(() => {
    let active = true;
    async function init() {
      const [lRes, otRes, aRes, wRes] = await Promise.all([
        fetch("/api/v1/leaves"),
        fetch("/api/v1/overtime"),
        fetch("/api/v1/attendance/adjustments"),
        fetch("/api/v1/wfh"),
      ]);
      if (!active) return;
      if (lRes.ok) {
        const lj = (await lRes.json()) as { items?: LeaveRow[] };
        setLeaves(lj.items ?? []);
      }
      if (otRes.ok) {
        const otj = (await otRes.json()) as { items?: OvertimeRow[] };
        setOvertimes(otj.items ?? []);
      }
      if (aRes.ok) {
        const aj = (await aRes.json()) as { items?: AdjustmentRow[] };
        setAdjustments(aj.items ?? []);
      }
      if (wRes.ok) {
        const wj = (await wRes.json()) as { items?: WfhRow[] };
        setWfhRows(wj.items ?? []);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  async function handleLeaveDecision(id: string, decision: "approved" | "rejected") {
    const note = (noteById[id] || "").trim();
    if (decision === "rejected" && note.length < 3) {
      setFeedback("Bắt buộc nhập lý do từ chối đơn nghỉ phép.");
      return;
    }
    setBusyId(id);
    setFeedback(null);
    const res = await fetch(`/api/v1/leaves/${id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, rejectionReason: note || undefined }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: string };
    setBusyId(null);
    if (!res.ok || !json.ok) {
      setFeedback(json.error || "Xử lý đơn thất bại.");
      return;
    }
    setFeedback("Đã cập nhật trạng thái đơn nghỉ phép.");
    await reloadAll();
  }

  async function handleLeaveCancel(id: string) {
    setBusyId(id);
    const res = await fetch(`/api/v1/leaves/${id}/withdraw`, { method: "POST" });
    setBusyId(null);
    if (res.ok) {
      setFeedback("Đã hủy đơn nghỉ phép và đồng bộ lại bảng công/Sandwich Rule.");
      await reloadAll();
    }
  }

  async function handleAdjustmentDecision(id: string, decision: "approved" | "rejected") {
    const note = (noteById[id] || "").trim() || (decision === "approved" ? "Đã duyệt" : "");
    if (note.length < 2) {
      setFeedback("Vui lòng nhập ghi chú phản hồi giải trình.");
      return;
    }
    setBusyId(id);
    const res = await fetch(`/api/v1/attendance/adjustments/${id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, reviewNote: note }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: string };
    setBusyId(null);
    if (!res.ok || !json.ok) {
      setFeedback(json.error || "Lỗi xử lý giải trình.");
      return;
    }
    setFeedback("Đã xử lý yêu cầu giải trình công.");
    await reloadAll();
  }

  async function handleWfhDecision(id: string, decision: "approved" | "rejected") {
    const note = (noteById[id] || "").trim() || (decision === "approved" ? "Đồng ý WFH" : "");
    if (note.length < 2) {
      setFeedback("Vui lòng nhập ghi chú duyệt WFH.");
      return;
    }
    setBusyId(id);
    const res = await fetch(`/api/v1/wfh/${id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, reviewNote: note }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: string };
    setBusyId(null);
    if (!res.ok || !json.ok) {
      setFeedback(json.error || "Lỗi xử lý đơn WFH.");
      return;
    }
    setFeedback("Đã cập nhật trạng thái đăng ký WFH.");
    await reloadAll();
  }

  async function handleOvertimeDecision(id: string, decision: "approved" | "rejected", defaultHours: number) {
    const note = (noteById[id] || "").trim();
    if (decision === "rejected" && note.length < 2) {
      setFeedback("Vui lòng nhập lý do từ chối phiếu tăng ca.");
      return;
    }
    const rawHours = approvedHoursById[id];
    const approvedHours =
      rawHours !== undefined && rawHours.trim() !== "" ? Number(rawHours) : defaultHours;
    if (decision === "approved" && (Number.isNaN(approvedHours) || approvedHours <= 0 || approvedHours > 24)) {
      setFeedback("Số giờ tăng ca duyệt không hợp lệ (0.1 - 24 giờ).");
      return;
    }

    setBusyId(id);
    setFeedback(null);
    const res = await fetch(`/api/v1/overtime/${id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decision,
        approvedHours: decision === "approved" ? approvedHours : undefined,
        reviewNote: note || (decision === "approved" ? "Đã duyệt tăng ca" : ""),
      }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: string };
    setBusyId(null);
    if (!res.ok || !json.ok) {
      setFeedback(json.error || "Xử lý phiếu tăng ca thất bại.");
      return;
    }
    setFeedback("Đã cập nhật trạng thái phiếu tăng ca (OT).");
    await reloadAll();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Phê duyệt Nghỉ phép, Tăng ca (OT), Giải trình &amp; WFH
          </h2>
          <p className="text-xs text-slate-500">
            Tự động kiểm tra số dư phép, chỉ tính OT vào bảng lương khi đã duyệt phiếu tăng ca
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1">
          {[
            { id: "leaves" as const, label: `Nghỉ phép (${leaves.filter((l) => l.status === "pending").length})` },
            { id: "overtime" as const, label: `Tăng ca OT (${overtimes.filter((o) => o.status === "pending").length})` },
            { id: "adjustments" as const, label: `Giải trình (${adjustments.filter((a) => a.status === "pending").length})` },
            { id: "wfh" as const, label: `WFH (${wfhRows.filter((w) => w.status === "pending").length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                tab === item.id
                  ? "bg-[#E11D2E] text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div role="status" className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-medium text-sky-900">
          {feedback}
        </div>
      )}

      {tab === "leaves" && (
        <div className="space-y-3">
          {leaves.length === 0 ? (
            <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              Không có đơn nghỉ phép nào.
            </p>
          ) : (
            leaves.map((l) => (
              <article
                key={l.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong className="text-sm text-slate-900">
                      {l.employees?.full_name} ({l.employees?.employee_code})
                    </strong>
                    <p className="mt-0.5 text-slate-500">
                      Loại: <strong>{l.leave_type}</strong> · {l.start_date} → {l.end_date} (
                      {l.deducted_days} ngày)
                      {l.is_system_generated && " · [Sandwich Rule tự động]"}
                    </p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 font-bold uppercase text-slate-700">
                    {l.status}
                  </span>
                </div>

                <p className="mt-2 rounded-lg bg-slate-50 p-2.5 text-slate-700">{l.reason}</p>

                {l.status === "pending" && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      placeholder="Lý do nếu từ chối..."
                      value={noteById[l.id] || ""}
                      onChange={(e) =>
                        setNoteById((prev) => ({ ...prev, [l.id]: e.target.value }))
                      }
                      className="min-h-9 flex-1 rounded-lg border border-slate-300 px-3 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busyId === l.id}
                      onClick={() => void handleLeaveDecision(l.id, "approved")}
                      className="min-h-9 rounded-lg bg-emerald-700 px-3.5 font-semibold text-white"
                    >
                      Phê duyệt
                    </button>
                    <button
                      type="button"
                      disabled={busyId === l.id}
                      onClick={() => void handleLeaveDecision(l.id, "rejected")}
                      className="min-h-9 rounded-lg bg-[#E11D2E] px-3.5 font-semibold text-white"
                    >
                      Từ chối
                    </button>
                  </div>
                )}

                {(l.status === "approved" || l.status === "cancel_requested") &&
                  !l.is_system_generated && (
                    <button
                      type="button"
                      disabled={busyId === l.id}
                      onClick={() => void handleLeaveCancel(l.id)}
                      className="mt-2 text-xs font-semibold text-[#E11D2E] hover:underline"
                    >
                      Hủy đơn đã duyệt &amp; hoàn phép
                    </button>
                  )}
              </article>
            ))
          )}
        </div>
      )}

      {tab === "overtime" && (
        <div className="space-y-3">
          {overtimes.length === 0 ? (
            <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              Không có phiếu đăng ký tăng ca (OT) nào.
            </p>
          ) : (
            overtimes.map((ot) => (
              <article
                key={ot.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong className="text-sm text-slate-900">
                      {ot.employees?.full_name} ({ot.employees?.employee_code})
                    </strong>
                    <p className="mt-0.5 text-slate-500">
                      Ngày <strong>{ot.work_date}</strong> · {String(ot.start_time).slice(0, 5)} →{" "}
                      {String(ot.end_time).slice(0, 5)} · Đề nghị{" "}
                      <strong>{ot.requested_hours} giờ</strong>
                      {ot.approved_hours !== null && ot.status === "approved" && (
                        <> · Đã duyệt: <strong className="text-emerald-700">{ot.approved_hours} giờ</strong></>
                      )}
                    </p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 font-bold uppercase text-slate-700">
                    {ot.status}
                  </span>
                </div>

                <p className="mt-2 rounded-lg bg-slate-50 p-2.5 text-slate-700">{ot.reason}</p>
                {ot.review_note && (
                  <p className="mt-1 text-[11px] text-slate-500">Ghi chú HR: {ot.review_note}</p>
                )}

                {ot.status === "pending" && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                      Giờ duyệt:
                      <input
                        type="number"
                        step="0.25"
                        min={0.25}
                        max={24}
                        value={approvedHoursById[ot.id] ?? String(ot.requested_hours)}
                        onChange={(e) =>
                          setApprovedHoursById((prev) => ({
                            ...prev,
                            [ot.id]: e.target.value,
                          }))
                        }
                        className="min-h-9 w-20 rounded-lg border border-slate-300 px-2 text-xs"
                      />
                    </label>
                    <input
                      type="text"
                      placeholder="Ghi chú duyệt / lý do từ chối..."
                      value={noteById[ot.id] || ""}
                      onChange={(e) =>
                        setNoteById((prev) => ({ ...prev, [ot.id]: e.target.value }))
                      }
                      className="min-h-9 flex-1 rounded-lg border border-slate-300 px-3 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busyId === ot.id}
                      onClick={() =>
                        void handleOvertimeDecision(
                          ot.id,
                          "approved",
                          Number(ot.requested_hours),
                        )
                      }
                      className="min-h-9 rounded-lg bg-emerald-700 px-3.5 font-semibold text-white"
                    >
                      Duyệt OT
                    </button>
                    <button
                      type="button"
                      disabled={busyId === ot.id}
                      onClick={() =>
                        void handleOvertimeDecision(
                          ot.id,
                          "rejected",
                          Number(ot.requested_hours),
                        )
                      }
                      className="min-h-9 rounded-lg bg-[#E11D2E] px-3.5 font-semibold text-white"
                    >
                      Từ chối
                    </button>
                  </div>
                )}
              </article>
            ))
          )}
        </div>
      )}

      {tab === "adjustments" && (
        <div className="space-y-3">
          {adjustments.length === 0 ? (
            <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              Không có giải trình công nào.
            </p>
          ) : (
            adjustments.map((a) => (
              <article
                key={a.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-xs"
              >
                <div className="flex justify-between">
                  <strong className="text-sm text-slate-900">
                    {a.employees?.full_name} · Ngày {a.work_date} ({a.adjustment_type})
                  </strong>
                  <span className="font-bold uppercase text-sky-800">{a.status}</span>
                </div>
                <p className="mt-2 text-slate-700">{a.reason}</p>
                {a.status === "pending" && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <input
                      type="text"
                      placeholder="Ghi chú duyệt/từ chối..."
                      value={noteById[a.id] || ""}
                      onChange={(e) =>
                        setNoteById((prev) => ({ ...prev, [a.id]: e.target.value }))
                      }
                      className="min-h-9 flex-1 rounded-lg border border-slate-300 px-3 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busyId === a.id}
                      onClick={() => void handleAdjustmentDecision(a.id, "approved")}
                      className="min-h-9 rounded-lg bg-emerald-700 px-3.5 font-semibold text-white"
                    >
                      Duyệt
                    </button>
                    <button
                      type="button"
                      disabled={busyId === a.id}
                      onClick={() => void handleAdjustmentDecision(a.id, "rejected")}
                      className="min-h-9 rounded-lg bg-[#E11D2E] px-3.5 font-semibold text-white"
                    >
                      Từ chối
                    </button>
                  </div>
                )}
              </article>
            ))
          )}
        </div>
      )}

      {tab === "wfh" && (
        <div className="space-y-3">
          {wfhRows.length === 0 ? (
            <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              Không có đăng ký WFH nào.
            </p>
          ) : (
            wfhRows.map((w) => (
              <article
                key={w.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-xs"
              >
                <div className="flex justify-between">
                  <strong className="text-sm text-slate-900">
                    {w.employees?.full_name} · {w.work_date}
                  </strong>
                  <span className="font-bold uppercase text-sky-800">{w.status}</span>
                </div>
                <p className="mt-2 text-slate-700">{w.reason}</p>
                {w.status === "pending" && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <input
                      type="text"
                      placeholder="Ghi chú..."
                      value={noteById[w.id] || ""}
                      onChange={(e) =>
                        setNoteById((prev) => ({ ...prev, [w.id]: e.target.value }))
                      }
                      className="min-h-9 flex-1 rounded-lg border border-slate-300 px-3 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busyId === w.id}
                      onClick={() => void handleWfhDecision(w.id, "approved")}
                      className="min-h-9 rounded-lg bg-emerald-700 px-3.5 font-semibold text-white"
                    >
                      Duyệt WFH
                    </button>
                    <button
                      type="button"
                      disabled={busyId === w.id}
                      onClick={() => void handleWfhDecision(w.id, "rejected")}
                      className="min-h-9 rounded-lg bg-[#E11D2E] px-3.5 font-semibold text-white"
                    >
                      Từ chối
                    </button>
                  </div>
                )}
              </article>
            ))
          )}
        </div>
      )}
    </div>
  );
}
