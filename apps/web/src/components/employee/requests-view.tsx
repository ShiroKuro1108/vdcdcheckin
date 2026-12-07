"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  LeaveDurationType,
  LeaveRequestRecord,
  LeaveType,
  OvertimeRequestRecord,
} from "@chamcong/shared";
import {
  CalendarCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  FileText,
  Filter,
  Laptop,
  MessageSquareText,
  Pencil,
  Plus,
  Timer,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { MobileShell } from "@/components/mobile/mobile-shell";
import {
  AlertBanner,
  Button,
  ConfirmDialog,
  EmptyState,
  FormField,
  Input,
  LoadingState,
  Modal,
  PastelKpiCard,
  RequestStatusBadge,
  Select,
  Surface,
  Textarea,
} from "@/components/ui";
import { getCachedValue, setCachedValue } from "@/lib/client-cache";
import { useMobileSession } from "@/lib/mobile/use-mobile-session";

export type RequestTab = "leave" | "overtime" | "wfh" | "explanation";

const TAB_ROUTE: Record<RequestTab, string> = {
  leave: "/employee/leave-requests",
  wfh: "/employee/online-requests",
  overtime: "/employee/overtimes",
  explanation: "/employee/explanations",
};

interface LeaveView extends LeaveRequestRecord {
  created_at?: string;
  review_note?: string | null;
}

interface OvertimeView extends OvertimeRequestRecord {
  created_at?: string;
}

interface WfhItem {
  id: string;
  work_date: string;
  reason: string;
  status: string;
  created_at?: string;
}

interface ExplanationItem {
  id: string;
  work_date: string;
  adjustment_type: string;
  reason: string;
  status: string;
  review_note: string | null;
  created_at?: string;
}

const TAB_CONFIG: Record<
  RequestTab,
  {
    title: string;
    breadcrumb: string;
    ctaLabel: string;
    totalSubtitle: string;
    emptyText: string;
  }
> = {
  leave: {
    title: "Đơn xin nghỉ",
    breadcrumb: "Chấm công / Đơn xin nghỉ",
    ctaLabel: "Tạo đơn xin nghỉ",
    totalSubtitle: "Tổng số đơn xin nghỉ",
    emptyText: "Không có đơn xin nghỉ nào phù hợp bộ lọc",
  },
  wfh: {
    title: "Đơn đăng ký làm online",
    breadcrumb: "Chấm công / Đơn đăng ký làm online",
    ctaLabel: "Đăng ký làm online",
    totalSubtitle: "Tổng số đơn làm online",
    emptyText: "Không có đơn đăng ký làm online nào phù hợp bộ lọc",
  },
  overtime: {
    title: "Đơn đăng ký tăng ca",
    breadcrumb: "Chấm công / Đơn đăng ký tăng ca",
    ctaLabel: "Đăng ký tăng ca",
    totalSubtitle: "Tổng số đăng ký OT",
    emptyText: "Không có đơn đăng ký tăng ca nào phù hợp bộ lọc",
  },
  explanation: {
    title: "Đơn giải trình",
    breadcrumb: "Chấm công / Đơn giải trình",
    ctaLabel: "Tạo giải trình",
    totalSubtitle: "Tổng số đơn giải trình",
    emptyText: "Không có đơn giải trình nào phù hợp bộ lọc",
  },
};

const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  annual: "Phép năm",
  sick: "Nghỉ ốm",
  personal: "Việc riêng",
  unpaid: "Không lương",
  compensatory: "Nghỉ bù",
  statutory: "Chế độ",
};

const ADJ_TYPE_LABELS: Record<string, string> = {
  forgot_check_in: "Quên Check-in",
  forgot_check_out: "Quên Check-out",
  location_issue: "Sai lệch tọa độ GPS",
  other: "Lý do khác",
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

function formatViDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const parts = iso.slice(0, 10).split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatCreatedAt(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.toLocaleDateString("vi-VN")} ${d.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

export function EmployeeRequestsView({
  initialTab,
  showMobileMenu = false,
}: {
  initialTab: RequestTab;
  showMobileMenu?: boolean;
}) {
  const router = useRouter();
  const session = useMobileSession();
  const activeTab: RequestTab = initialTab;
  const mobileMenuOpen = showMobileMenu;
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [showFilters, setShowFilters] = useState(false);

  const cachedRequests = getCachedValue<{
    leaves: LeaveView[];
    overtimes: OvertimeView[];
    wfhList: WfhItem[];
    explanations: ExplanationItem[];
  }>("emp:requests", 120_000);

  const [leaves, setLeaves] = useState<LeaveView[]>(cachedRequests?.leaves ?? []);
  const [overtimes, setOvertimes] = useState<OvertimeView[]>(
    cachedRequests?.overtimes ?? [],
  );
  const [wfhList, setWfhList] = useState<WfhItem[]>(cachedRequests?.wfhList ?? []);
  const [explanations, setExplanations] = useState<ExplanationItem[]>(
    cachedRequests?.explanations ?? [],
  );
  const [loading, setLoading] = useState(!cachedRequests);

  const formDialogRef = useRef<HTMLDialogElement>(null);
  const detailDialogRef = useRef<HTMLDialogElement>(null);
  const withdrawConfirmRef = useRef<HTMLDialogElement>(null);

  const [detailPayload, setDetailPayload] = useState<{
    title: string;
    status: string;
    rows: Array<{ label: string; value: string }>;
  } | null>(null);
  const [withdrawTarget, setWithdrawTarget] = useState<LeaveRequestRecord | null>(null);

  // Form states
  const [editingLeaveId, setEditingLeaveId] = useState<string | null>(null);
  const [leaveType, setLeaveType] = useState<LeaveType>("annual");
  const [durationType, setDurationType] = useState<LeaveDurationType>("full_day");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState("");

  const [editingOtId, setEditingOtId] = useState<string | null>(null);
  const [otDate, setOtDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [otStartTime, setOtStartTime] = useState("17:30");
  const [otEndTime, setOtEndTime] = useState("19:30");
  const [otHours, setOtHours] = useState("2");
  const [otReason, setOtReason] = useState("");

  const [editingWfhId, setEditingWfhId] = useState<string | null>(null);
  const [wfhDate, setWfhDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [wfhReason, setWfhReason] = useState("");

  const [editingExpId, setEditingExpId] = useState<string | null>(null);
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expType, setExpType] = useState<
    "forgot_check_in" | "forgot_check_out" | "location_issue" | "other"
  >("forgot_check_out");
  const [expReason, setExpReason] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  const loadData = useCallback(async () => {
    try {
      const [lRes, otRes, wRes, eRes] = await Promise.all([
        fetch("/api/v1/leaves?scope=self"),
        fetch("/api/v1/overtime?scope=self"),
        fetch("/api/v1/wfh?scope=self"),
        fetch("/api/v1/attendance/adjustments?scope=self"),
      ]);
      let nextLeaves = leaves;
      let nextOvertimes = overtimes;
      let nextWfh = wfhList;
      let nextExp = explanations;
      if (lRes.ok) {
        const lJson = (await lRes.json()) as { items?: LeaveRequestRecord[] };
        nextLeaves = lJson.items ?? [];
        setLeaves(nextLeaves);
      }
      if (otRes.ok) {
        const otJson = (await otRes.json()) as { items?: OvertimeRequestRecord[] };
        nextOvertimes = otJson.items ?? [];
        setOvertimes(nextOvertimes);
      }
      if (wRes.ok) {
        const wJson = (await wRes.json()) as { items?: WfhItem[] };
        nextWfh = wJson.items ?? [];
        setWfhList(nextWfh);
      }
      if (eRes.ok) {
        const eJson = (await eRes.json()) as { items?: ExplanationItem[] };
        nextExp = eJson.items ?? [];
        setExplanations(nextExp);
      }
      setCachedValue("emp:requests", {
        leaves: nextLeaves,
        overtimes: nextOvertimes,
        wfhList: nextWfh,
        explanations: nextExp,
      });
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!session.employee) return;
    void loadData();
  }, [session.employee, loadData]);

  function openCreateModal() {
    setFeedback(null);
    const today = new Date().toISOString().slice(0, 10);
    setEditingLeaveId(null);
    setLeaveType("annual");
    setDurationType("full_day");
    setStartDate(today);
    setEndDate(today);
    setReason("");

    setEditingOtId(null);
    setOtDate(today);
    setOtStartTime("17:30");
    setOtEndTime("19:30");
    setOtHours("2");
    setOtReason("");

    setEditingWfhId(null);
    setWfhDate(today);
    setWfhReason("");

    setEditingExpId(null);
    setExpDate(today);
    setExpType("forgot_check_out");
    setExpReason("");

    formDialogRef.current?.showModal();
  }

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
        sandwichPreview?: Array<{ deductedDays: number }>;
      };
      if (!res.ok || !data.ok) {
        setFeedback({ type: "error", text: data.error || "Lưu đơn nghỉ phép thất bại." });
        return;
      }
      const sandwichNote =
        data.sandwichPreview && data.sandwichPreview.length > 0
          ? ` (Lưu ý Sandwich Rule: +${data.sandwichPreview.reduce((s, i) => s + i.deductedDays, 0)} ngày xen kẽ).`
          : "";
      formDialogRef.current?.close();
      setFeedback({
        type: "success",
        text: isEditing ? "Đã cập nhật đơn xin nghỉ." : `Đã gửi đơn xin nghỉ.${sandwichNote}`,
      });
      await loadData();
    } finally {
      setSubmitting(false);
    }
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
        setFeedback({ type: "error", text: data.error || "Lưu đơn tăng ca thất bại." });
        return;
      }
      formDialogRef.current?.close();
      setFeedback({
        type: "success",
        text: isEditing
          ? "Đã cập nhật đơn đăng ký tăng ca."
          : "Đã gửi đơn đăng ký tăng ca (OT) chờ duyệt.",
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
        setFeedback({ type: "error", text: data.error || "Lưu đơn làm online thất bại." });
        return;
      }
      formDialogRef.current?.close();
      setFeedback({
        type: "success",
        text: isEditing ? "Đã cập nhật đơn làm online." : "Đã gửi đơn đăng ký làm online.",
      });
      await loadData();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitExplanation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const isEditing = Boolean(editingExpId);
      const res = await fetch("/api/v1/attendance/adjustments", {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEditing ? { id: editingExpId } : {}),
          workDate: expDate,
          adjustmentType: expType,
          reason: expReason.trim(),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setFeedback({ type: "error", text: data.error || "Lưu đơn giải trình thất bại." });
        return;
      }
      formDialogRef.current?.close();
      setFeedback({
        type: "success",
        text: isEditing ? "Đã cập nhật đơn giải trình." : "Đã gửi đơn giải trình.",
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
      setFeedback({ type: "error", text: data.error || "Không thể rút đơn." });
      return;
    }
    setFeedback({ type: "success", text: "Đã hủy/rút đơn nghỉ phép." });
    await loadData();
  }

  const currentItems = useMemo(() => {
    if (activeTab === "leave") return leaves;
    if (activeTab === "overtime") return overtimes;
    if (activeTab === "wfh") return wfhList;
    return explanations;
  }, [activeTab, leaves, overtimes, wfhList, explanations]);

  const counts = useMemo(() => {
    const total = currentItems.length;
    const pending = currentItems.filter((i) => i.status === "pending").length;
    const approved = currentItems.filter((i) => i.status === "approved").length;
    const rejected = currentItems.filter((i) => i.status === "rejected").length;
    return { total, pending, approved, rejected };
  }, [currentItems]);

  const filteredLeaves = useMemo(
    () => leaves.filter((i) => statusFilter === "all" || i.status === statusFilter),
    [leaves, statusFilter],
  );
  const filteredOvertimes = useMemo(
    () => overtimes.filter((i) => statusFilter === "all" || i.status === statusFilter),
    [overtimes, statusFilter],
  );
  const filteredWfh = useMemo(
    () => wfhList.filter((i) => statusFilter === "all" || i.status === statusFilter),
    [wfhList, statusFilter],
  );
  const filteredExplanations = useMemo(
    () => explanations.filter((i) => statusFilter === "all" || i.status === statusFilter),
    [explanations, statusFilter],
  );

  const cfg = TAB_CONFIG[activeTab];

  if (session.loading || loading) {
    return (
      <MobileShell activeSubTab={activeTab} breadcrumb={cfg.breadcrumb}>
        <LoadingState label="Đang tải danh sách đơn từ..." />
      </MobileShell>
    );
  }

  if (session.error || !session.employee) {
    return (
      <MobileShell activeSubTab={activeTab} breadcrumb={cfg.breadcrumb}>
        <AlertBanner
          tone="error"
          message={session.error || "Tài khoản chưa liên kết hồ sơ nhân sự."}
        />
      </MobileShell>
    );
  }

  return (
    <MobileShell
      employeeName={session.employee.full_name}
      employeeCode={session.employee.employee_code}
      breadcrumb={cfg.breadcrumb}
      activeSubTab={activeTab}
      hideMobileDefaultHeader
    >
      {/* ===================== MOBILE REQUEST MENU (Screenshot 10) ===================== */}
      {mobileMenuOpen && (
        <div className="lg:hidden">
          <div className="relative overflow-hidden rounded-b-[26px] bg-[#d71920] px-4 pt-3.5 pb-7 text-center text-white shadow-sm">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 -right-10 h-36 w-36 rounded-full bg-white/10"
            />
            <p className="relative text-sm font-medium text-white/90">Đơn từ</p>
            <h1 className="relative mt-2.5 text-lg font-bold text-white">Chọn loại đơn</h1>
            <p className="relative mt-0.5 text-xs text-white/85">Bạn cần tạo loại đơn nào?</p>
          </div>

          <div className="space-y-3 px-3.5 pt-4 pb-6">
            <button
              type="button"
              onClick={() => router.push(TAB_ROUTE.explanation)}
              className="flex w-full items-center justify-between rounded-2xl border border-slate-100 bg-white px-4 py-4 text-left shadow-xs transition-colors hover:bg-slate-50"
            >
              <div className="flex items-center gap-3.5">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-[#d71920]">
                  <MessageSquareText className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-bold text-slate-900">Đơn giải trình</p>
                  <p className="text-xs text-slate-500">{explanations.length} đơn đã gửi</p>
                </div>
              </div>
              <ChevronRight className="h-4.5 w-4.5 text-slate-400" aria-hidden="true" />
            </button>

            <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-xs">
              {[
                {
                  tab: "leave" as const,
                  label: "Đơn xin nghỉ",
                  count: leaves.length,
                  icon: CalendarCheck,
                  iconBg: "bg-blue-50 text-blue-600",
                },
                {
                  tab: "overtime" as const,
                  label: "Đơn đăng ký tăng ca",
                  count: overtimes.length,
                  icon: Timer,
                  iconBg: "bg-emerald-50 text-emerald-600",
                },
                {
                  tab: "wfh" as const,
                  label: "Đơn đăng ký làm online",
                  count: wfhList.length,
                  icon: Laptop,
                  iconBg: "bg-amber-50 text-amber-600",
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.tab}
                    type="button"
                    onClick={() => router.push(TAB_ROUTE[item.tab])}
                    className="flex w-full items-center justify-between px-4 py-4 text-left transition-colors hover:bg-slate-50"
                  >
                    <div className="flex items-center gap-3.5">
                      <span
                        className={`flex h-11 w-11 items-center justify-center rounded-xl ${item.iconBg}`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-sm font-bold text-slate-900">{item.label}</p>
                        <p className="text-xs text-slate-500">{item.count} đơn đã gửi</p>
                      </div>
                    </div>
                    <ChevronRight className="h-4.5 w-4.5 text-slate-400" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ===================== MOBILE DETAIL LIST HEADER ===================== */}
      {!mobileMenuOpen && (
        <div className="relative overflow-hidden rounded-b-[24px] bg-[#d71920] px-4 py-4 text-white shadow-sm lg:hidden">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => router.push("/employee/requests")}
              className="inline-flex h-9 items-center gap-1 rounded-xl bg-white/15 px-2.5 text-xs font-semibold text-white"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Loại đơn
            </button>
            <h1 className="truncate text-sm font-bold text-white">{cfg.title}</h1>
            <button
              type="button"
              onClick={openCreateModal}
              aria-label={cfg.ctaLabel}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#d71920] shadow-xs"
            >
              <Plus className="h-4.5 w-4.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* ===================== MAIN CONTENT (DESKTOP + SELECTED MOBILE TAB) ===================== */}
      <div
        className={`${
          mobileMenuOpen ? "hidden lg:block" : "block"
        } space-y-5 px-3.5 pt-4 pb-6 lg:px-0 lg:pt-0`}
      >
        {/* Desktop Page Header matching Screenshots 4-8 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 lg:text-2xl">
              {cfg.title}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFilters((s) => !s)}
              className="relative inline-flex h-10 items-center gap-2 rounded-xl border border-red-300 bg-white px-4 text-xs font-semibold text-[#d71920] transition-colors hover:bg-[#fef2f2]"
            >
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              Bộ lọc
              {statusFilter !== "all" && (
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#d71920] text-[10px] font-bold text-white">
                  1
                </span>
              )}
            </button>
            <Button variant="primary" size="md" onClick={openCreateModal}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {cfg.ctaLabel}
            </Button>
          </div>
        </div>

        {/* Tab switcher on smaller desktop / quick switch */}
        <div className="flex flex-wrap gap-1.5 lg:hidden">
          {(["leave", "overtime", "wfh", "explanation"] as RequestTab[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => router.push(TAB_ROUTE[tab])}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                activeTab === tab
                  ? "bg-[#fef2f2] text-[#d71920]"
                  : "border border-slate-200 bg-white text-slate-600"
              }`}
            >
              {TAB_CONFIG[tab].title}
            </button>
          ))}
        </div>

        {feedback && <AlertBanner tone={feedback.type} message={feedback.text} />}

        {/* 4 Pastel KPI Cards matching Screenshots 4-8 */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <PastelKpiCard
            eyebrow="TẤT CẢ ĐƠN"
            label={cfg.totalSubtitle}
            value={counts.total}
            color="violet"
            watermarkIcon={FileText}
          />
          <PastelKpiCard
            eyebrow="ĐANG CHỜ XỬ LÝ"
            label="Đơn chờ duyệt"
            value={counts.pending}
            color="amber"
            watermarkIcon={Clock}
          />
          <PastelKpiCard
            eyebrow="ĐÃ CHẤP THUẬN"
            label="Đơn đã duyệt"
            value={counts.approved}
            color="emerald"
            watermarkIcon={CheckCircle2}
          />
          <PastelKpiCard
            eyebrow="KHÔNG CHẤP THUẬN"
            label="Đơn bị từ chối"
            value={counts.rejected}
            color="red"
            watermarkIcon={XCircle}
          />
        </div>

        {/* Filter Chips */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex h-9 items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 text-xs text-slate-600">
              <span>
                Trạng thái:{" "}
                <strong className="text-slate-900">
                  {statusFilter === "all"
                    ? "Tất cả"
                    : statusFilter === "pending"
                      ? "Chờ duyệt"
                      : statusFilter === "approved"
                        ? "Đã duyệt"
                        : "Từ chối"}
                </strong>
              </span>
              {statusFilter !== "all" && (
                <button
                  type="button"
                  onClick={() => setStatusFilter("all")}
                  className="rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          {showFilters && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
              {[
                { id: "all" as const, label: "Tất cả" },
                { id: "pending" as const, label: "Chờ duyệt" },
                { id: "approved" as const, label: "Đã duyệt" },
                { id: "rejected" as const, label: "Từ chối" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    statusFilter === opt.id
                      ? "bg-[#fef2f2] text-[#d71920]"
                      : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Request List Cards matching Screenshot 7 */}
        {activeTab === "leave" &&
          (filteredLeaves.length === 0 ? (
            <div className="py-12">
              <EmptyState icon={Clock} title={cfg.emptyText} />
            </div>
          ) : (
            <div className="space-y-3">
              {filteredLeaves.map((item) => (
                <Surface key={item.id} padding="md" className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono-tabular text-sm font-bold text-slate-900">
                        {formatViDate(item.start_date)} → {formatViDate(item.end_date)}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-slate-700">
                        {LEAVE_TYPE_LABELS[item.leave_type]} · {item.deducted_days} ngày
                      </p>
                      <p className="mt-1 text-xs text-slate-500">{item.reason}</p>
                    </div>
                    <RequestStatusBadge status={item.status} />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                    <span className="text-[11px] text-slate-400">
                      Gửi: {formatCreatedAt(item.created_at)}
                    </span>
                    <div className="flex items-center gap-3">
                      {item.status === "pending" && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLeaveId(item.id);
                            setLeaveType(item.leave_type);
                            setDurationType(item.duration_type);
                            setStartDate(item.start_date);
                            setEndDate(item.end_date);
                            setReason(item.reason);
                            formDialogRef.current?.showModal();
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-slate-900"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Sửa
                        </button>
                      )}
                      {(item.status === "pending" || item.status === "approved") && (
                        <button
                          type="button"
                          onClick={() => {
                            setWithdrawTarget(item);
                            withdrawConfirmRef.current?.showModal();
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-[#d71920]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Rút đơn
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setDetailPayload({
                            title: `Đơn xin nghỉ (${LEAVE_TYPE_LABELS[item.leave_type]})`,
                            status: item.status,
                            rows: [
                              {
                                label: "Thời gian",
                                value: `${formatViDate(item.start_date)} → ${formatViDate(item.end_date)} (${item.deducted_days} ngày)`,
                              },
                              { label: "Lý do", value: item.reason },
                              { label: "Phản hồi HR", value: item.review_note || "Chưa có" },
                            ],
                          });
                          detailDialogRef.current?.showModal();
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-[#d71920]"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Xem chi tiết
                      </button>
                    </div>
                  </div>
                </Surface>
              ))}
            </div>
          ))}

        {activeTab === "overtime" &&
          (filteredOvertimes.length === 0 ? (
            <div className="py-12">
              <EmptyState icon={Clock} title={cfg.emptyText} />
            </div>
          ) : (
            <div className="space-y-3">
              {filteredOvertimes.map((ot) => (
                <Surface key={ot.id} padding="md" className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono-tabular text-sm font-bold text-slate-900">
                        {formatViDate(ot.work_date)}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-slate-800">
                        {ot.start_time.slice(0, 5)} → {ot.end_time.slice(0, 5)}{" "}
                        <span className="font-normal text-slate-500">
                          {ot.requested_hours} giờ
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-slate-500">{ot.reason}</p>
                    </div>
                    <RequestStatusBadge status={ot.status} />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                    <span className="text-[11px] text-slate-400">
                      Gửi: {formatCreatedAt(ot.created_at)}
                    </span>
                    <div className="flex items-center gap-3">
                      {ot.status === "pending" && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingOtId(ot.id);
                            setOtDate(ot.work_date);
                            setOtStartTime(ot.start_time.slice(0, 5));
                            setOtEndTime(ot.end_time.slice(0, 5));
                            setOtHours(String(ot.requested_hours));
                            setOtReason(ot.reason);
                            formDialogRef.current?.showModal();
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-slate-900"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Sửa
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setDetailPayload({
                            title: "Đơn đăng ký tăng ca (OT)",
                            status: ot.status,
                            rows: [
                              { label: "Ngày tăng ca", value: formatViDate(ot.work_date) },
                              {
                                label: "Khung giờ",
                                value: `${ot.start_time.slice(0, 5)} → ${ot.end_time.slice(0, 5)} (${ot.requested_hours} giờ)`,
                              },
                              { label: "Nội dung công việc", value: ot.reason },
                              { label: "Phản hồi HR", value: ot.review_note || "Chưa có" },
                            ],
                          });
                          detailDialogRef.current?.showModal();
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-[#d71920]"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Xem chi tiết
                      </button>
                    </div>
                  </div>
                </Surface>
              ))}
            </div>
          ))}

        {activeTab === "wfh" &&
          (filteredWfh.length === 0 ? (
            <div className="py-12">
              <EmptyState icon={Clock} title={cfg.emptyText} />
            </div>
          ) : (
            <div className="space-y-3">
              {filteredWfh.map((w) => (
                <Surface key={w.id} padding="md" className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono-tabular text-sm font-bold text-slate-900">
                        {formatViDate(w.work_date)}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">{w.reason}</p>
                    </div>
                    <RequestStatusBadge status={w.status} />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                    <span className="text-[11px] text-slate-400">
                      Gửi: {formatCreatedAt(w.created_at)}
                    </span>
                    <div className="flex items-center gap-3">
                      {w.status === "pending" && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingWfhId(w.id);
                            setWfhDate(w.work_date);
                            setWfhReason(w.reason);
                            formDialogRef.current?.showModal();
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-slate-900"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Sửa
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setDetailPayload({
                            title: "Đơn đăng ký làm online (WFH)",
                            status: w.status,
                            rows: [
                              { label: "Ngày làm online", value: formatViDate(w.work_date) },
                              { label: "Kế hoạch công việc", value: w.reason },
                            ],
                          });
                          detailDialogRef.current?.showModal();
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-[#d71920]"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Xem chi tiết
                      </button>
                    </div>
                  </div>
                </Surface>
              ))}
            </div>
          ))}

        {activeTab === "explanation" &&
          (filteredExplanations.length === 0 ? (
            <div className="py-12">
              <EmptyState icon={Clock} title={cfg.emptyText} />
            </div>
          ) : (
            <div className="space-y-3">
              {filteredExplanations.map((exp) => (
                <Surface key={exp.id} padding="md" className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono-tabular text-sm font-bold text-slate-900">
                        {formatViDate(exp.work_date)}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-slate-800">
                        {ADJ_TYPE_LABELS[exp.adjustment_type] ?? exp.adjustment_type}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">{exp.reason}</p>
                    </div>
                    <RequestStatusBadge status={exp.status} />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                    <span className="text-[11px] text-slate-400">
                      Gửi: {formatCreatedAt(exp.created_at)}
                    </span>
                    <div className="flex items-center gap-3">
                      {exp.status === "pending" && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingExpId(exp.id);
                            setExpDate(exp.work_date);
                            setExpType(
                              exp.adjustment_type as
                                | "forgot_check_in"
                                | "forgot_check_out"
                                | "location_issue"
                                | "other",
                            );
                            setExpReason(exp.reason);
                            formDialogRef.current?.showModal();
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-slate-900"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Sửa
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setDetailPayload({
                            title: "Đơn giải trình chấm công",
                            status: exp.status,
                            rows: [
                              { label: "Ngày giải trình", value: formatViDate(exp.work_date) },
                              {
                                label: "Loại giải trình",
                                value:
                                  ADJ_TYPE_LABELS[exp.adjustment_type] ?? exp.adjustment_type,
                              },
                              { label: "Nội dung", value: exp.reason },
                              { label: "Phản hồi HR", value: exp.review_note || "Chưa có" },
                            ],
                          });
                          detailDialogRef.current?.showModal();
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-[#d71920]"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Xem chi tiết
                      </button>
                    </div>
                  </div>
                </Surface>
              ))}
            </div>
          ))}
      </div>

      {/* Create / Edit Modal */}
      <Modal
        dialogRef={formDialogRef}
        titleId="request-form-modal-title"
        title={cfg.ctaLabel}
        onClose={() => formDialogRef.current?.close()}
      >
        {activeTab === "leave" && (
          <form onSubmit={handleSubmitLeave} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <FormField htmlFor="leave-type" label="Loại nghỉ" required>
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
                  <option value="half_day_morning">Nửa ngày (Sáng)</option>
                  <option value="half_day_afternoon">Nửa ngày (Chiều)</option>
                </Select>
              </FormField>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <FormField htmlFor="leave-start" label="Từ ngày" required>
                <Input
                  id="leave-start"
                  type="date"
                  touch
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
              </FormField>
              {durationType === "full_day" && (
                <FormField htmlFor="leave-end" label="Đến ngày" required>
                  <Input
                    id="leave-end"
                    type="date"
                    touch
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    required
                  />
                </FormField>
              )}
            </div>

            <FormField htmlFor="leave-reason" label="Lý do xin nghỉ" required>
              <Textarea
                id="leave-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Nhập lý do chi tiết..."
                required
              />
            </FormField>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => formDialogRef.current?.close()}>
                Hủy
              </Button>
              <Button type="submit" variant="primary" loading={submitting}>
                {editingLeaveId ? "Lưu thay đổi" : "Gửi đơn xin nghỉ"}
              </Button>
            </div>
          </form>
        )}

        {activeTab === "overtime" && (
          <form onSubmit={handleSubmitOvertime} className="space-y-3.5">
            <FormField htmlFor="ot-date" label="Ngày làm tăng ca (OT)" required>
              <Input
                id="ot-date"
                type="date"
                touch
                value={otDate}
                onChange={(e) => setOtDate(e.target.value)}
                required
              />
            </FormField>

            <div className="grid grid-cols-3 gap-2">
              <FormField htmlFor="ot-start" label="Từ giờ" required>
                <Input
                  id="ot-start"
                  type="time"
                  touch
                  value={otStartTime}
                  onChange={(e) => {
                    setOtStartTime(e.target.value);
                    setOtHours(calculateHoursDiff(e.target.value, otEndTime));
                  }}
                  required
                />
              </FormField>
              <FormField htmlFor="ot-end" label="Đến giờ" required>
                <Input
                  id="ot-end"
                  type="time"
                  touch
                  value={otEndTime}
                  onChange={(e) => {
                    setOtEndTime(e.target.value);
                    setOtHours(calculateHoursDiff(otStartTime, e.target.value));
                  }}
                  required
                />
              </FormField>
              <FormField htmlFor="ot-hours" label="Số giờ OT" required>
                <Input
                  id="ot-hours"
                  type="number"
                  step="0.25"
                  min="0.25"
                  max="16"
                  touch
                  value={otHours}
                  onChange={(e) => setOtHours(e.target.value)}
                  required
                />
              </FormField>
            </div>

            <FormField htmlFor="ot-reason" label="Công việc cần thực hiện ngoài giờ" required>
              <Textarea
                id="ot-reason"
                rows={3}
                value={otReason}
                onChange={(e) => setOtReason(e.target.value)}
                placeholder="VD: Hoàn thiện hồ sơ đấu thầu dự án A"
                required
              />
            </FormField>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => formDialogRef.current?.close()}>
                Hủy
              </Button>
              <Button type="submit" variant="primary" loading={submitting}>
                {editingOtId ? "Lưu thay đổi" : "Gửi đơn tăng ca"}
              </Button>
            </div>
          </form>
        )}

        {activeTab === "wfh" && (
          <form onSubmit={handleSubmitWfh} className="space-y-3.5">
            <FormField htmlFor="wfh-date" label="Ngày làm online (WFH)" required>
              <Input
                id="wfh-date"
                type="date"
                touch
                value={wfhDate}
                onChange={(e) => setWfhDate(e.target.value)}
                required
              />
            </FormField>

            <FormField htmlFor="wfh-reason" label="Lý do / Kế hoạch công việc" required>
              <Textarea
                id="wfh-reason"
                rows={3}
                value={wfhReason}
                onChange={(e) => setWfhReason(e.target.value)}
                placeholder="Mô tả nội dung công việc..."
                required
              />
            </FormField>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => formDialogRef.current?.close()}>
                Hủy
              </Button>
              <Button type="submit" variant="primary" loading={submitting}>
                {editingWfhId ? "Lưu thay đổi" : "Gửi đăng ký làm online"}
              </Button>
            </div>
          </form>
        )}

        {activeTab === "explanation" && (
          <form onSubmit={handleSubmitExplanation} className="space-y-3.5">
            <FormField htmlFor="exp-date" label="Ngày chấm công cần giải trình" required>
              <Input
                id="exp-date"
                type="date"
                touch
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                required
              />
            </FormField>

            <FormField htmlFor="exp-type" label="Loại giải trình" required>
              <Select
                id="exp-type"
                touch
                value={expType}
                onChange={(e) =>
                  setExpType(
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

            <FormField htmlFor="exp-reason" label="Nội dung giải trình" required>
              <Textarea
                id="exp-reason"
                rows={3}
                value={expReason}
                onChange={(e) => setExpReason(e.target.value)}
                placeholder="Mô tả rõ thời gian và lý do..."
                required
              />
            </FormField>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => formDialogRef.current?.close()}>
                Hủy
              </Button>
              <Button type="submit" variant="primary" loading={submitting}>
                {editingExpId ? "Lưu thay đổi" : "Gửi đơn giải trình"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* View Detail Modal */}
      <Modal
        dialogRef={detailDialogRef}
        titleId="request-detail-modal"
        title={detailPayload?.title ?? "Chi tiết đơn"}
        onClose={() => detailDialogRef.current?.close()}
      >
        {detailPayload && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Trạng thái</span>
              <RequestStatusBadge status={detailPayload.status} />
            </div>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/50 px-3.5 py-2 text-xs">
              {detailPayload.rows.map((r) => (
                <div key={r.label} className="flex justify-between gap-4 py-2">
                  <span className="text-slate-500">{r.label}</span>
                  <span className="text-right font-semibold text-slate-900">{r.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        dialogRef={withdrawConfirmRef}
        titleId="leave-withdraw-confirm"
        title="Rút / hủy đơn nghỉ phép"
        description={`Bạn chắc chắn muốn rút đơn nghỉ từ ${withdrawTarget?.start_date ?? ""} đến ${withdrawTarget?.end_date ?? ""}?`}
        confirmLabel="Xác nhận rút đơn"
        danger
        loading={submitting}
        onConfirm={handleConfirmWithdrawLeave}
      />
    </MobileShell>
  );
}
