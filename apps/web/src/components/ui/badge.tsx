import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Info,
  MinusCircle,
  XCircle,
} from "lucide-react";

export type BadgeTone = "neutral" | "success" | "warning" | "danger" | "info";

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "border-slate-200 bg-slate-100 text-slate-700",
  success: "border-emerald-200 bg-emerald-50 text-emerald-800",
  warning: "border-amber-200 bg-amber-50 text-amber-800",
  danger: "border-red-200 bg-red-50 text-red-800",
  info: "border-sky-200 bg-sky-50 text-sky-800",
};

const TONE_ICONS: Record<BadgeTone, typeof CheckCircle2> = {
  neutral: MinusCircle,
  success: CheckCircle2,
  warning: Clock,
  danger: XCircle,
  info: Info,
};

export function StatusBadge({
  tone = "neutral",
  label,
  icon: CustomIcon,
  className = "",
}: {
  tone?: BadgeTone;
  label: string;
  icon?: typeof CheckCircle2;
  className?: string;
}) {
  const Icon = CustomIcon ?? TONE_ICONS[tone];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-4 ${TONE_CLASSES[tone]} ${className}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

const REQUEST_STATUS_MAP: Record<string, { tone: BadgeTone; label: string }> = {
  pending: { tone: "warning", label: "Chờ duyệt" },
  pending_review: { tone: "warning", label: "Chờ rà soát" },
  auto_approved: { tone: "success", label: "Tự động duyệt" },
  approved: { tone: "success", label: "Đã duyệt" },
  rejected: { tone: "danger", label: "Từ chối" },
  withdrawn: { tone: "neutral", label: "Đã rút" },
  cancel_requested: { tone: "warning", label: "Chờ hủy" },
  cancelled: { tone: "neutral", label: "Đã hủy" },
  draft: { tone: "neutral", label: "Bản nháp" },
  paid_locked: { tone: "info", label: "Đã khóa sổ" },
  active: { tone: "success", label: "Đang hoạt động" },
  suspended: { tone: "warning", label: "Tạm ngưng" },
  resigned: { tone: "neutral", label: "Nghỉ việc" },
};

export function RequestStatusBadge({ status }: { status: string }) {
  const cfg = REQUEST_STATUS_MAP[status] ?? { tone: "neutral" as BadgeTone, label: status };
  return <StatusBadge tone={cfg.tone} label={cfg.label} />;
}

export function PunctualityBadge({
  lateMinutes,
  dayStatus,
}: {
  lateMinutes: number;
  dayStatus?: string;
}) {
  if (lateMinutes > 0 || dayStatus === "late") {
    return (
      <StatusBadge
        tone="danger"
        icon={AlertCircle}
        label={`Đi muộn ${lateMinutes > 0 ? `+${lateMinutes}p` : ""}`.trim()}
      />
    );
  }
  return <StatusBadge tone="success" label="Đúng giờ" />;
}
