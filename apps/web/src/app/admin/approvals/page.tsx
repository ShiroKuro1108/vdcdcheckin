"use client";

import { useEffect, useRef, useState } from "react";
import type { LeaveRequestRecord, OvertimeRequestRecord } from "@chamcong/shared";
import { CalendarDays, Clock, FileCheck2, Laptop } from "lucide-react";
import {
  AlertBanner,
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  LoadingState,
  PageHeader,
  PastelKpiCard,
  RequestStatusBadge,
  Select,
  Surface,
} from "@/components/ui";
import { getCachedValue, setCachedValue } from "@/lib/client-cache";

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

const ADJ_LABELS: Record<string, string> = {
  forgot_check_in: "Quên Check-in",
  forgot_check_out: "Quên Check-out",
  location_issue: "Sai lệch GPS",
  other: "Khác",
};

interface ApprovalsSnapshot {
  leaves: LeaveRow[];
  overtimes: OvertimeRow[];
  adjustments: AdjustmentRow[];
  wfhRows: WfhRow[];
}

export default function AdminApprovalsPage() {
  const initialCached = getCachedValue<ApprovalsSnapshot>("admin:approvals", 120_000);
  const [tab, setTab] = useState<"leaves" | "overtime" | "adjustments" | "wfh">("leaves");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending">("all");
  const [loading, setLoading] = useState(!initialCached);

  const [leaves, setLeaves] = useState<LeaveRow[]>(initialCached?.leaves ?? []);
  const [overtimes, setOvertimes] = useState<OvertimeRow[]>(initialCached?.overtimes ?? []);
  const [approvedHoursById, setApprovedHoursById] = useState<Record<string, string>>({});
  const [adjustments, setAdjustments] = useState<AdjustmentRow[]>(
    initialCached?.adjustments ?? [],
  );
  const [wfhRows, setWfhRows] = useState<WfhRow[]>(initialCached?.wfhRows ?? []);
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  const cancelLeaveRef = useRef<HTMLDialogElement>(null);
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);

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
      try {
        const [lRes, otRes, aRes, wRes] = await Promise.all([
          fetch("/api/v1/leaves"),
          fetch("/api/v1/overtime"),
          fetch("/api/v1/attendance/adjustments"),
          fetch("/api/v1/wfh"),
        ]);
        if (!active) return;
        let nextLeaves: LeaveRow[] = [];
        let nextOvertimes: OvertimeRow[] = [];
        let nextAdjustments: AdjustmentRow[] = [];
        let nextWfh: WfhRow[] = [];
        if (lRes.ok) {
          const lj = (await lRes.json()) as { items?: LeaveRow[] };
          nextLeaves = lj.items ?? [];
          setLeaves(nextLeaves);
        }
        if (otRes.ok) {
          const otj = (await otRes.json()) as { items?: OvertimeRow[] };
          nextOvertimes = otj.items ?? [];
          setOvertimes(nextOvertimes);
        }
        if (aRes.ok) {
          const aj = (await aRes.json()) as { items?: AdjustmentRow[] };
          nextAdjustments = aj.items ?? [];
          setAdjustments(nextAdjustments);
        }
        if (wRes.ok) {
          const wj = (await wRes.json()) as { items?: WfhRow[] };
          nextWfh = wj.items ?? [];
          setWfhRows(nextWfh);
        }
        if (lRes.ok && otRes.ok && aRes.ok && wRes.ok) {
          setCachedValue<ApprovalsSnapshot>("admin:approvals", {
            leaves: nextLeaves,
            overtimes: nextOvertimes,
            adjustments: nextAdjustments,
            wfhRows: nextWfh,
          });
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

  async function handleLeaveDecision(id: string, decision: "approved" | "rejected") {
    const note = (noteById[id] || "").trim();
    if (decision === "rejected" && note.length < 3) {
      setFeedback({ type: "error", text: "Vui lòng nhập lý do từ chối đơn nghỉ phép." });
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
      setFeedback({ type: "error", text: json.error || "Xử lý đơn thất bại." });
      return;
    }
    setFeedback({ type: "success", text: "Đã cập nhật trạng thái đơn nghỉ phép." });
    await reloadAll();
  }

  async function handleConfirmLeaveCancel() {
    if (!cancelTargetId) return;
    setBusyId(cancelTargetId);
    const res = await fetch(`/api/v1/leaves/${cancelTargetId}/withdraw`, {
      method: "POST",
    });
    setBusyId(null);
    cancelLeaveRef.current?.close();
    setCancelTargetId(null);
    if (res.ok) {
      setFeedback({ type: "success", text: "Đã hủy đơn nghỉ phép và hoàn lại số dư phép." });
      await reloadAll();
    }
  }

  async function handleAdjustmentDecision(id: string, decision: "approved" | "rejected") {
    const note = (noteById[id] || "").trim() || (decision === "approved" ? "Đã duyệt" : "");
    if (note.length < 2) {
      setFeedback({ type: "error", text: "Vui lòng nhập ghi chú phản hồi giải trình." });
      return;
    }
    setBusyId(id);
    setFeedback(null);
    const res = await fetch(`/api/v1/attendance/adjustments/${id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, reviewNote: note }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: string };
    setBusyId(null);
    if (!res.ok || !json.ok) {
      setFeedback({ type: "error", text: json.error || "Lỗi xử lý giải trình." });
      return;
    }
    setFeedback({ type: "success", text: "Đã xử lý yêu cầu giải trình công." });
    await reloadAll();
  }

  async function handleWfhDecision(id: string, decision: "approved" | "rejected") {
    const note = (noteById[id] || "").trim() || (decision === "approved" ? "Đồng ý WFH" : "");
    if (note.length < 2) {
      setFeedback({ type: "error", text: "Vui lòng nhập ghi chú duyệt WFH." });
      return;
    }
    setBusyId(id);
    setFeedback(null);
    const res = await fetch(`/api/v1/wfh/${id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, reviewNote: note }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: string };
    setBusyId(null);
    if (!res.ok || !json.ok) {
      setFeedback({ type: "error", text: json.error || "Lỗi xử lý đơn WFH." });
      return;
    }
    setFeedback({ type: "success", text: "Đã cập nhật trạng thái đăng ký WFH." });
    await reloadAll();
  }

  async function handleOvertimeDecision(
    id: string,
    decision: "approved" | "rejected",
    defaultHours: number,
  ) {
    const note = (noteById[id] || "").trim();
    if (decision === "rejected" && note.length < 2) {
      setFeedback({ type: "error", text: "Vui lòng nhập lý do từ chối phiếu tăng ca." });
      return;
    }
    const rawHours = approvedHoursById[id];
    const approvedHours =
      rawHours !== undefined && rawHours.trim() !== "" ? Number(rawHours) : defaultHours;
    if (
      decision === "approved" &&
      (Number.isNaN(approvedHours) || approvedHours <= 0 || approvedHours > 24)
    ) {
      setFeedback({
        type: "error",
        text: "Số giờ tăng ca duyệt phải nằm trong khoảng 0.25 – 24 giờ.",
      });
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
      setFeedback({ type: "error", text: json.error || "Xử lý phiếu tăng ca thất bại." });
      return;
    }
    setFeedback({ type: "success", text: "Đã cập nhật trạng thái phiếu tăng ca (OT)." });
    await reloadAll();
  }

  const filteredLeaves =
    statusFilter === "pending" ? leaves.filter((l) => l.status === "pending") : leaves;
  const filteredOvertimes =
    statusFilter === "pending" ? overtimes.filter((o) => o.status === "pending") : overtimes;
  const filteredAdjustments =
    statusFilter === "pending"
      ? adjustments.filter((a) => a.status === "pending")
      : adjustments;
  const filteredWfh =
    statusFilter === "pending" ? wfhRows.filter((w) => w.status === "pending") : wfhRows;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Phê duyệt Nghỉ phép, Tăng ca (OT), Giải trình & WFH"
        actions={
          <Select
            aria-label="Lọc trạng thái đơn"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | "pending")}
            className="w-44"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="pending">Chỉ đơn chờ duyệt</option>
          </Select>
        }
      />

      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <PastelKpiCard
          eyebrow="NGHỈ PHÉP"
          label="Chờ phê duyệt"
          value={leaves.filter((l) => l.status === "pending").length}
          color="violet"
          watermarkIcon={CalendarDays}
        />
        <PastelKpiCard
          eyebrow="TĂNG CA (OT)"
          label="Chờ phê duyệt"
          value={overtimes.filter((o) => o.status === "pending").length}
          color="amber"
          watermarkIcon={Clock}
        />
        <PastelKpiCard
          eyebrow="GIẢI TRÌNH"
          label="Chờ phê duyệt"
          value={adjustments.filter((a) => a.status === "pending").length}
          color="blue"
          watermarkIcon={FileCheck2}
        />
        <PastelKpiCard
          eyebrow="LÀM ONLINE (WFH)"
          label="Chờ phê duyệt"
          value={wfhRows.filter((w) => w.status === "pending").length}
          color="emerald"
          watermarkIcon={Laptop}
        />
      </div>

      <div
        role="tablist"
        aria-label="Loại yêu cầu phê duyệt"
        className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-1.5"
      >
        {[
          {
            id: "leaves" as const,
            label: `Nghỉ phép (${leaves.filter((l) => l.status === "pending").length})`,
            icon: CalendarDays,
          },
          {
            id: "overtime" as const,
            label: `Tăng ca OT (${overtimes.filter((o) => o.status === "pending").length})`,
            icon: Clock,
          },
          {
            id: "adjustments" as const,
            label: `Giải trình (${adjustments.filter((a) => a.status === "pending").length})`,
            icon: FileCheck2,
          },
          {
            id: "wfh" as const,
            label: `WFH (${wfhRows.filter((w) => w.status === "pending").length})`,
            icon: Laptop,
          },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                active
                  ? "bg-[#d71920] text-white"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {feedback && <AlertBanner tone={feedback.type} message={feedback.text} />}

      {loading ? (
        <LoadingState label="Đang tải danh sách yêu cầu..." />
      ) : (
        <>
          {tab === "leaves" && (
            <div className="space-y-3">
              {filteredLeaves.length === 0 ? (
                <EmptyState title="Không có đơn nghỉ phép nào phù hợp" />
              ) : (
                filteredLeaves.map((l) => (
                  <Surface key={l.id} padding="md" className="space-y-3 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {l.employees?.full_name}{" "}
                          <span className="font-mono-tabular text-xs font-normal text-slate-500">
                            ({l.employees?.employee_code})
                          </span>
                        </p>
                        <p className="mt-0.5 text-slate-500">
                          Loại: <strong className="text-slate-800">{l.leave_type}</strong> ·{" "}
                          <span className="font-mono-tabular">
                            {l.start_date} → {l.end_date}
                          </span>{" "}
                          ({l.deducted_days} ngày)
                          {l.is_system_generated && " · [Sandwich Rule]"}
                        </p>
                      </div>
                      <RequestStatusBadge status={l.status} />
                    </div>

                    <p className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-slate-700">
                      {l.reason}
                    </p>

                    {l.status === "pending" && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          type="text"
                          placeholder="Lý do nếu từ chối..."
                          value={noteById[l.id] || ""}
                          onChange={(e) =>
                            setNoteById((prev) => ({ ...prev, [l.id]: e.target.value }))
                          }
                          className="min-w-52 flex-1"
                        />
                        <Button
                          variant="success"
                          loading={busyId === l.id}
                          onClick={() => void handleLeaveDecision(l.id, "approved")}
                        >
                          Phê duyệt
                        </Button>
                        <Button
                          variant="primary"
                          loading={busyId === l.id}
                          onClick={() => void handleLeaveDecision(l.id, "rejected")}
                        >
                          Từ chối
                        </Button>
                      </div>
                    )}

                    {(l.status === "approved" || l.status === "cancel_requested") &&
                      !l.is_system_generated && (
                        <div>
                          <button
                            type="button"
                            disabled={busyId === l.id}
                            onClick={() => {
                              setCancelTargetId(l.id);
                              cancelLeaveRef.current?.showModal();
                            }}
                            className="text-xs font-semibold text-[#dc2626] hover:underline"
                          >
                            Hủy đơn đã duyệt &amp; hoàn phép
                          </button>
                        </div>
                      )}
                  </Surface>
                ))
              )}
            </div>
          )}

          {tab === "overtime" && (
            <div className="space-y-3">
              {filteredOvertimes.length === 0 ? (
                <EmptyState title="Không có phiếu tăng ca (OT) nào" />
              ) : (
                filteredOvertimes.map((ot) => (
                  <Surface key={ot.id} padding="md" className="space-y-3 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {ot.employees?.full_name}{" "}
                          <span className="font-mono-tabular text-xs font-normal text-slate-500">
                            ({ot.employees?.employee_code})
                          </span>
                        </p>
                        <p className="mt-0.5 text-slate-500">
                          Ngày <strong className="font-mono-tabular text-slate-800">{ot.work_date}</strong> ·{" "}
                          <span className="font-mono-tabular">
                            {String(ot.start_time).slice(0, 5)} → {String(ot.end_time).slice(0, 5)}
                          </span>{" "}
                          · Đề nghị <strong className="tabular-nums">{ot.requested_hours} giờ</strong>
                          {ot.approved_hours !== null && ot.status === "approved" && (
                            <>
                              {" "}
                              · Đã duyệt:{" "}
                              <strong className="tabular-nums text-emerald-700">
                                {ot.approved_hours} giờ
                              </strong>
                            </>
                          )}
                        </p>
                      </div>
                      <RequestStatusBadge status={ot.status} />
                    </div>

                    <p className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-slate-700">
                      {ot.reason}
                    </p>
                    {ot.review_note && (
                      <p className="text-[11px] text-slate-500">Ghi chú HR: {ot.review_note}</p>
                    )}

                    {ot.status === "pending" && (
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                          Giờ duyệt:
                          <Input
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
                            className="w-24"
                          />
                        </label>
                        <Input
                          type="text"
                          placeholder="Ghi chú duyệt / lý do từ chối..."
                          value={noteById[ot.id] || ""}
                          onChange={(e) =>
                            setNoteById((prev) => ({ ...prev, [ot.id]: e.target.value }))
                          }
                          className="min-w-48 flex-1"
                        />
                        <Button
                          variant="success"
                          loading={busyId === ot.id}
                          onClick={() =>
                            void handleOvertimeDecision(
                              ot.id,
                              "approved",
                              Number(ot.requested_hours),
                            )
                          }
                        >
                          Duyệt OT
                        </Button>
                        <Button
                          variant="primary"
                          loading={busyId === ot.id}
                          onClick={() =>
                            void handleOvertimeDecision(
                              ot.id,
                              "rejected",
                              Number(ot.requested_hours),
                            )
                          }
                        >
                          Từ chối
                        </Button>
                      </div>
                    )}
                  </Surface>
                ))
              )}
            </div>
          )}

          {tab === "adjustments" && (
            <div className="space-y-3">
              {filteredAdjustments.length === 0 ? (
                <EmptyState title="Không có yêu cầu giải trình công nào" />
              ) : (
                filteredAdjustments.map((a) => (
                  <Surface key={a.id} padding="md" className="space-y-3 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {a.employees?.full_name}{" "}
                          <span className="font-mono-tabular text-xs font-normal text-slate-500">
                            · {a.work_date}
                          </span>
                        </p>
                        <p className="mt-0.5 text-slate-500">
                          Loại: {ADJ_LABELS[a.adjustment_type] ?? a.adjustment_type}
                        </p>
                      </div>
                      <RequestStatusBadge status={a.status} />
                    </div>
                    <p className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-slate-700">
                      {a.reason}
                    </p>
                    {a.status === "pending" && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          type="text"
                          placeholder="Ghi chú duyệt / từ chối..."
                          value={noteById[a.id] || ""}
                          onChange={(e) =>
                            setNoteById((prev) => ({ ...prev, [a.id]: e.target.value }))
                          }
                          className="min-w-48 flex-1"
                        />
                        <Button
                          variant="success"
                          loading={busyId === a.id}
                          onClick={() => void handleAdjustmentDecision(a.id, "approved")}
                        >
                          Duyệt
                        </Button>
                        <Button
                          variant="primary"
                          loading={busyId === a.id}
                          onClick={() => void handleAdjustmentDecision(a.id, "rejected")}
                        >
                          Từ chối
                        </Button>
                      </div>
                    )}
                  </Surface>
                ))
              )}
            </div>
          )}

          {tab === "wfh" && (
            <div className="space-y-3">
              {filteredWfh.length === 0 ? (
                <EmptyState title="Không có đăng ký WFH nào" />
              ) : (
                filteredWfh.map((w) => (
                  <Surface key={w.id} padding="md" className="space-y-3 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="text-sm font-bold text-slate-900">
                        {w.employees?.full_name}{" "}
                        <span className="font-mono-tabular text-xs font-normal text-slate-500">
                          · {w.work_date}
                        </span>
                      </p>
                      <RequestStatusBadge status={w.status} />
                    </div>
                    <p className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-slate-700">
                      {w.reason}
                    </p>
                    {w.status === "pending" && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          type="text"
                          placeholder="Ghi chú duyệt / từ chối..."
                          value={noteById[w.id] || ""}
                          onChange={(e) =>
                            setNoteById((prev) => ({ ...prev, [w.id]: e.target.value }))
                          }
                          className="min-w-48 flex-1"
                        />
                        <Button
                          variant="success"
                          loading={busyId === w.id}
                          onClick={() => void handleWfhDecision(w.id, "approved")}
                        >
                          Duyệt WFH
                        </Button>
                        <Button
                          variant="primary"
                          loading={busyId === w.id}
                          onClick={() => void handleWfhDecision(w.id, "rejected")}
                        >
                          Từ chối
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

      <ConfirmDialog
        dialogRef={cancelLeaveRef}
        titleId="cancel-leave-confirm-title"
        title="Hủy đơn nghỉ phép đã duyệt"
        description="Hệ thống sẽ hủy đơn nghỉ phép này, đồng bộ lại công và hoàn trả ngày phép đã trừ cho nhân viên."
        confirmLabel="Xác nhận hủy đơn"
        danger
        loading={busyId !== null}
        onConfirm={handleConfirmLeaveCancel}
      />
    </div>
  );
}
