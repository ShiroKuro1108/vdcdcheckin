"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  LeaveDurationType,
  LeaveRequestRecord,
  LeaveType,
  OvertimeRequestRecord,
} from "@chamcong/shared";
import { CalendarDays, Clock, Laptop, Pencil, Trash2 } from "lucide-react";
import { MobileShell } from "@/components/mobile/mobile-shell";
import {
  AlertBanner,
  Button,
  ConfirmDialog,
  EmptyState,
  FormField,
  Input,
  LoadingState,
  RequestStatusBadge,
  Select,
  Surface,
  Textarea,
} from "@/components/ui";
import { useMobileSession } from "@/lib/mobile/use-mobile-session";

interface WfhItem {
  id: string;
  work_date: string;
  reason: string;
  status: string;
}

const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  annual: "Phép năm",
  sick: "Nghỉ ốm",
  personal: "Việc riêng",
  unpaid: "Không lương",
  compensatory: "Nghỉ bù",
  statutory: "Chế độ",
};

function calculateHoursDiff(start: string, end: string): string {
  const [sh = "0", sm = "0"] = start.split(":");
  const [eh = "0", em = "0"] = end.split(":");
  const startMins = Number(sh) * 60 + Number(sm);
  let endMins = Number(eh) * 60 + Number(em);
  if (endMins <= startMins) endMins += 1440;
  const hrs = Math.round(((endMins - startMins) / 60) * 100) / 100;
  return String(Math.max(0.25, hrs));
}

export default function MobileLeavesPage() {
  const session = useMobileSession();
  const [activeTab, setActiveTab] = useState<"leave" | "overtime" | "wfh">("leave");
  const [leaves, setLeaves] = useState<LeaveRequestRecord[]>([]);
  const [overtimes, setOvertimes] = useState<OvertimeRequestRecord[]>([]);
  const [wfhList, setWfhList] = useState<WfhItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [editingLeaveId, setEditingLeaveId] = useState<string | null>(null);
  const [leaveType, setLeaveType] = useState<LeaveType>("annual");
  const [durationType, setDurationType] = useState<LeaveDurationType>("full_day");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState("");

  const [editingOtId, setEditingOtId] = useState<string | null>(null);
  const [otDate, setOtDate] = useState(new Date().toISOString().slice(0, 10));
  const [otStartTime, setOtStartTime] = useState("17:30");
  const [otEndTime, setOtEndTime] = useState("19:30");
  const [otHours, setOtHours] = useState("2");
  const [otReason, setOtReason] = useState("");

  const [editingWfhId, setEditingWfhId] = useState<string | null>(null);
  const [wfhDate, setWfhDate] = useState(new Date().toISOString().slice(0, 10));
  const [wfhReason, setWfhReason] = useState("");

  const withdrawConfirmRef = useRef<HTMLDialogElement>(null);
  const [withdrawTarget, setWithdrawTarget] = useState<LeaveRequestRecord | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  const loadData = useCallback(async () => {
    try {
      const [lRes, otRes, wRes] = await Promise.all([
        fetch("/api/v1/leaves"),
        fetch("/api/v1/overtime"),
        fetch("/api/v1/wfh"),
      ]);
      if (lRes.ok) {
        const lJson = (await lRes.json()) as { items?: LeaveRequestRecord[] };
        setLeaves(lJson.items ?? []);
      }
      if (otRes.ok) {
        const otJson = (await otRes.json()) as { items?: OvertimeRequestRecord[] };
        setOvertimes(otJson.items ?? []);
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
        const [lRes, otRes, wRes] = await Promise.all([
          fetch("/api/v1/leaves"),
          fetch("/api/v1/overtime"),
          fetch("/api/v1/wfh"),
        ]);
        if (!active) return;
        if (lRes.ok) {
          const lJson = (await lRes.json()) as { items?: LeaveRequestRecord[] };
          setLeaves(lJson.items ?? []);
        }
        if (otRes.ok) {
          const otJson = (await otRes.json()) as { items?: OvertimeRequestRecord[] };
          setOvertimes(otJson.items ?? []);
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
      const isEditing = Boolean(editingLeaveId);
      const res = await fetch("/api/v1/leaves", {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEditing ? { id: editingLeaveId } : {}),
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
        setFeedback({ type: "error", text: data.error || "Lưu đơn nghỉ phép thất bại." });
        return;
      }

      const sandwichNote =
        data.sandwichPreview && data.sandwichPreview.length > 0
          ? ` (Lưu ý Sandwich Rule: cộng thêm ${data.sandwichPreview.reduce((s, i) => s + i.deductedDays, 0)} ngày xen kẽ khi duyệt).`
          : "";

      setEditingLeaveId(null);
      setReason("");
      setFeedback({
        type: "success",
        text: isEditing
          ? "Đã cập nhật đơn nghỉ phép đang chờ duyệt."
          : `Đã gửi đơn nghỉ phép thành công.${sandwichNote}`,
      });
      await loadData();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmWithdrawLeave() {
    if (!withdrawTarget) return;
    setSubmitting(true);
    const res = await fetch(`/api/v1/leaves/${withdrawTarget.id}/withdraw`, {
      method: "POST",
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    setSubmitting(false);
    withdrawConfirmRef.current?.close();
    setWithdrawTarget(null);
    if (!res.ok || !data.ok) {
      setFeedback({ type: "error", text: data.error || "Không thể rút/hủy đơn." });
      return;
    }
    setFeedback({ type: "success", text: "Đã cập nhật trạng thái đơn nghỉ phép." });
    await loadData();
  }

  async function handleSubmitOvertime(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFeedback(null);

    try {
      const isEditing = Boolean(editingOtId);
      const res = await fetch("/api/v1/overtime", {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEditing ? { id: editingOtId } : {}),
          workDate: otDate,
          startTime: otStartTime,
          endTime: otEndTime,
          requestedHours: Number(otHours),
          reason: otReason.trim(),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setFeedback({ type: "error", text: data.error || "Lưu phiếu tăng ca thất bại." });
        return;
      }
      setEditingOtId(null);
      setOtReason("");
      setFeedback({
        type: "success",
        text: isEditing
          ? "Đã cập nhật phiếu đăng ký tăng ca."
          : "Đã gửi phiếu đăng ký tăng ca (OT) chờ duyệt.",
      });
      await loadData();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitWfh(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const isEditing = Boolean(editingWfhId);
      const res = await fetch("/api/v1/wfh", {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEditing ? { id: editingWfhId } : {}),
          workDate: wfhDate,
          reason: wfhReason.trim(),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setFeedback({ type: "error", text: data.error || "Lưu đăng ký WFH thất bại." });
        return;
      }
      setEditingWfhId(null);
      setWfhReason("");
      setFeedback({
        type: "success",
        text: isEditing ? "Đã cập nhật đơn WFH." : "Đã gửi đăng ký WFH chờ duyệt.",
      });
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
        <div>
          <h1 className="text-base font-bold text-slate-900">Đơn từ &amp; Tăng ca</h1>
          <p className="text-xs text-slate-500">
            Tạo mới hoặc chỉnh sửa các phiếu khi đang ở trạng thái chờ duyệt
          </p>
        </div>

        {/* Tab chọn loại đơn */}
        <div
          role="tablist"
          aria-label="Phân loại đơn từ"
          className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-white p-1"
        >
          {[
            { id: "leave" as const, label: "Nghỉ phép", icon: CalendarDays },
            { id: "overtime" as const, label: "Tăng ca (OT)", icon: Clock },
            { id: "wfh" as const, label: "WFH", icon: Laptop },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[#dc2626] text-white"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {feedback && <AlertBanner tone={feedback.type} message={feedback.text} />}

        {activeTab === "leave" ? (
          <>
            <Surface padding="md">
              <form onSubmit={handleSubmitLeave} className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900">
                    {editingLeaveId ? "Chỉnh sửa đơn nghỉ phép" : "Tạo đơn nghỉ phép"}
                  </h2>
                  {editingLeaveId && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditingLeaveId(null);
                        setReason("");
                      }}
                    >
                      Hủy sửa
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <FormField htmlFor="leave-type" label="Loại phép" required>
                    <Select
                      id="leave-type"
                      touch
                      value={leaveType}
                      onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                    >
                      <option value="annual">Phép năm</option>
                      <option value="sick">Nghỉ ốm</option>
                      <option value="personal">Việc riêng</option>
                      <option value="unpaid">Không lương</option>
                      <option value="compensatory">Nghỉ bù</option>
                      <option value="statutory">Chế độ</option>
                    </Select>
                  </FormField>

                  <FormField htmlFor="leave-duration" label="Thời lượng" required>
                    <Select
                      id="leave-duration"
                      touch
                      value={durationType}
                      onChange={(e) => setDurationType(e.target.value as LeaveDurationType)}
                    >
                      <option value="full_day">Cả ngày</option>
                      <option value="half_morning">Nửa ngày (Sáng)</option>
                      <option value="half_afternoon">Nửa ngày (Chiều)</option>
                    </Select>
                  </FormField>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <FormField htmlFor="leave-start" label="Từ ngày" required>
                    <Input
                      id="leave-start"
                      type="date"
                      touch
                      required
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                    />
                  </FormField>
                  {durationType === "full_day" && (
                    <FormField htmlFor="leave-end" label="Đến ngày" required>
                      <Input
                        id="leave-end"
                        type="date"
                        touch
                        required
                        min={startDate}
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                      />
                    </FormField>
                  )}
                </div>

                <FormField htmlFor="leave-reason" label="Lý do xin nghỉ" required>
                  <Textarea
                    id="leave-reason"
                    required
                    minLength={3}
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Nhập lý do xin nghỉ phép..."
                  />
                </FormField>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={submitting}
                  className="w-full"
                >
                  {editingLeaveId ? "Lưu cập nhật đơn nghỉ" : "Gửi đơn nghỉ phép"}
                </Button>
              </form>
            </Surface>

            <section className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Đơn nghỉ phép đã gửi ({leaves.length})
              </h3>
              {loading || session.loading ? (
                <LoadingState label="Đang tải danh sách đơn..." />
              ) : leaves.length === 0 ? (
                <EmptyState
                  title="Chưa có đơn nghỉ phép nào"
                  description="Tạo đơn xin nghỉ ở biểu mẫu phía trên khi cần nghỉ phép."
                />
              ) : (
                leaves.map((l) => (
                  <Surface key={l.id} padding="sm" className="space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900">
                          {LEAVE_TYPE_LABELS[l.leave_type] ?? l.leave_type} ·{" "}
                          <span className="tabular-nums">{l.deducted_days} ngày</span>
                        </p>
                        <p className="font-mono-tabular text-[11px] text-slate-500">
                          {l.start_date} → {l.end_date}
                        </p>
                      </div>
                      <RequestStatusBadge status={l.status} />
                    </div>
                    <p className="text-slate-600">{l.reason}</p>
                    {(l.status === "pending" || l.status === "approved") &&
                      !l.is_system_generated && (
                        <div className="flex items-center gap-4 border-t border-slate-100 pt-2">
                          {l.status === "pending" && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingLeaveId(l.id);
                                setLeaveType(l.leave_type);
                                setDurationType(l.duration_type);
                                setStartDate(l.start_date);
                                setEndDate(l.end_date);
                                setReason(l.reason);
                                setFeedback(null);
                              }}
                              disabled={submitting}
                              className="inline-flex min-h-9 items-center gap-1 font-semibold text-sky-700 hover:underline"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              Sửa đơn
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setWithdrawTarget(l);
                              withdrawConfirmRef.current?.showModal();
                            }}
                            disabled={submitting}
                            className="inline-flex min-h-9 items-center gap-1 font-semibold text-[#dc2626] hover:underline"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            {l.status === "pending" ? "Rút đơn" : "Yêu cầu hủy đơn"}
                          </button>
                        </div>
                      )}
                  </Surface>
                ))
              )}
            </section>
          </>
        ) : activeTab === "overtime" ? (
          <>
            <Surface padding="md">
              <form onSubmit={handleSubmitOvertime} className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900">
                    {editingOtId ? "Chỉnh sửa phiếu tăng ca" : "Đăng ký làm thêm giờ (OT)"}
                  </h2>
                  {editingOtId && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditingOtId(null);
                        setOtReason("");
                      }}
                    >
                      Hủy sửa
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <FormField htmlFor="ot-date" label="Ngày tăng ca" required>
                    <Input
                      id="ot-date"
                      type="date"
                      touch
                      required
                      value={otDate}
                      onChange={(e) => setOtDate(e.target.value)}
                    />
                  </FormField>
                  <FormField htmlFor="ot-hours" label="Tổng số giờ OT" required>
                    <Input
                      id="ot-hours"
                      type="number"
                      step="0.25"
                      min={0.25}
                      max={24}
                      touch
                      required
                      value={otHours}
                      onChange={(e) => setOtHours(e.target.value)}
                    />
                  </FormField>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <FormField htmlFor="ot-start" label="Từ giờ" required>
                    <Input
                      id="ot-start"
                      type="time"
                      touch
                      required
                      value={otStartTime}
                      onChange={(e) => {
                        setOtStartTime(e.target.value);
                        setOtHours(calculateHoursDiff(e.target.value, otEndTime));
                      }}
                    />
                  </FormField>
                  <FormField htmlFor="ot-end" label="Đến giờ" required>
                    <Input
                      id="ot-end"
                      type="time"
                      touch
                      required
                      value={otEndTime}
                      onChange={(e) => {
                        setOtEndTime(e.target.value);
                        setOtHours(calculateHoursDiff(otStartTime, e.target.value));
                      }}
                    />
                  </FormField>
                </div>

                <FormField htmlFor="ot-reason" label="Nội dung công việc OT" required>
                  <Textarea
                    id="ot-reason"
                    required
                    minLength={3}
                    rows={2}
                    value={otReason}
                    onChange={(e) => setOtReason(e.target.value)}
                    placeholder="Mô tả hạng mục công việc làm thêm giờ..."
                  />
                </FormField>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={submitting}
                  className="w-full"
                >
                  {editingOtId ? "Lưu cập nhật phiếu OT" : "Gửi phiếu đăng ký OT"}
                </Button>
              </form>
            </Surface>

            <section className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Phiếu tăng ca đã gửi ({overtimes.length})
              </h3>
              {overtimes.length === 0 ? (
                <EmptyState
                  title="Chưa có phiếu tăng ca (OT)"
                  description="Giờ tăng ca chỉ được tính vào bảng lương sau khi HR phê duyệt."
                />
              ) : (
                overtimes.map((ot) => (
                  <Surface key={ot.id} padding="sm" className="space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono-tabular font-bold text-slate-900">
                          {ot.work_date} · {String(ot.start_time).slice(0, 5)}–
                          {String(ot.end_time).slice(0, 5)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Đề nghị: <strong className="tabular-nums">{ot.requested_hours}h</strong>
                          {ot.status === "approved" && ot.approved_hours !== null && (
                            <>
                              {" "}
                              · Đã duyệt:{" "}
                              <strong className="tabular-nums text-emerald-700">
                                {ot.approved_hours}h
                              </strong>
                            </>
                          )}
                        </p>
                      </div>
                      <RequestStatusBadge status={ot.status} />
                    </div>
                    <p className="text-slate-600">{ot.reason}</p>
                    {ot.review_note && (
                      <p className="text-[11px] text-slate-500">Phản hồi HR: {ot.review_note}</p>
                    )}
                    {ot.status === "pending" && (
                      <div className="border-t border-slate-100 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingOtId(ot.id);
                            setOtDate(ot.work_date);
                            setOtStartTime(String(ot.start_time).slice(0, 5));
                            setOtEndTime(String(ot.end_time).slice(0, 5));
                            setOtHours(String(ot.requested_hours));
                            setOtReason(ot.reason);
                            setFeedback(null);
                          }}
                          className="inline-flex min-h-9 items-center gap-1 font-semibold text-sky-700 hover:underline"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Sửa phiếu OT
                        </button>
                      </div>
                    )}
                  </Surface>
                ))
              )}
            </section>
          </>
        ) : (
          <>
            <Surface padding="md">
              <form onSubmit={handleSubmitWfh} className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900">
                    {editingWfhId ? "Chỉnh sửa đăng ký WFH" : "Đăng ký làm việc từ xa (WFH)"}
                  </h2>
                  {editingWfhId && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditingWfhId(null);
                        setWfhReason("");
                      }}
                    >
                      Hủy sửa
                    </Button>
                  )}
                </div>

                <FormField htmlFor="wfh-date" label="Ngày làm việc từ xa" required>
                  <Input
                    id="wfh-date"
                    type="date"
                    touch
                    required
                    value={wfhDate}
                    onChange={(e) => setWfhDate(e.target.value)}
                  />
                </FormField>

                <FormField htmlFor="wfh-reason" label="Lý do / Kế hoạch công việc" required>
                  <Textarea
                    id="wfh-reason"
                    required
                    minLength={3}
                    rows={2}
                    value={wfhReason}
                    onChange={(e) => setWfhReason(e.target.value)}
                    placeholder="Nhập đầu việc sẽ thực hiện từ xa..."
                  />
                </FormField>

                <Button
                  type="submit"
                  variant="dark"
                  size="lg"
                  loading={submitting}
                  className="w-full"
                >
                  {editingWfhId ? "Lưu cập nhật WFH" : "Gửi đăng ký WFH"}
                </Button>
              </form>
            </Surface>

            <section className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Đơn WFH đã gửi ({wfhList.length})
              </h3>
              {wfhList.length === 0 ? (
                <EmptyState title="Chưa có đăng ký WFH nào" />
              ) : (
                wfhList.map((w) => (
                  <Surface key={w.id} padding="sm" className="space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <strong className="font-mono-tabular text-slate-900">{w.work_date}</strong>
                      <RequestStatusBadge status={w.status} />
                    </div>
                    <p className="text-slate-600">{w.reason}</p>
                    {w.status === "pending" && (
                      <div className="border-t border-slate-100 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingWfhId(w.id);
                            setWfhDate(w.work_date);
                            setWfhReason(w.reason);
                            setFeedback(null);
                          }}
                          className="inline-flex min-h-9 items-center gap-1 font-semibold text-sky-700 hover:underline"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Sửa đơn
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

      <ConfirmDialog
        dialogRef={withdrawConfirmRef}
        titleId="withdraw-confirm-title"
        title={withdrawTarget?.status === "pending" ? "Xác nhận rút đơn" : "Yêu cầu hủy đơn đã duyệt"}
        description={
          withdrawTarget?.status === "pending"
            ? "Đơn nghỉ phép này sẽ bị thu hồi và hoàn trả ngày phép tạm giữ."
            : "Đơn đã duyệt sẽ gửi yêu cầu hủy tới HR/Quản lý để rà soát và hoàn lại số dư phép."
        }
        confirmLabel={withdrawTarget?.status === "pending" ? "Rút đơn" : "Gửi yêu cầu hủy"}
        danger
        loading={submitting}
        onConfirm={handleConfirmWithdrawLeave}
      />
    </MobileShell>
  );
}
