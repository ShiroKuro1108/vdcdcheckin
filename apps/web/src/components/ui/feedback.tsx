import { isValidElement, type ComponentType, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info, Loader2, X } from "lucide-react";
import { Button } from "./button";

export function Modal({
  dialogRef,
  titleId,
  title,
  subtitle,
  onClose,
  maxWidth = "max-w-md",
  children,
}: {
  dialogRef: React.RefObject<HTMLDialogElement | null>;
  titleId: string;
  title: string;
  subtitle?: string;
  onClose?: () => void;
  maxWidth?: "max-w-sm" | "max-w-md" | "max-w-lg" | "max-w-2xl";
  children: ReactNode;
}) {
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={`m-auto w-[calc(100%-2rem)] ${maxWidth} rounded-xl border border-slate-200 bg-white p-5 shadow-xl`}
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="min-w-0">
          <h3 id={titleId} className="text-base font-bold text-slate-900">
            {title}
          </h3>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
        <button
          type="button"
          onClick={() => {
            dialogRef.current?.close();
            onClose?.();
          }}
          aria-label="Đóng hộp thoại"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="mt-4">{children}</div>
    </dialog>
  );
}

export function ConfirmDialog({
  dialogRef,
  titleId,
  title,
  description,
  confirmLabel = "Xác nhận",
  cancelLabel = "Hủy",
  danger = false,
  loading = false,
  onConfirm,
}: {
  dialogRef: React.RefObject<HTMLDialogElement | null>;
  titleId: string;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
}) {
  return (
    <Modal dialogRef={dialogRef} titleId={titleId} title={title} maxWidth="max-w-sm">
      <p className="text-sm leading-6 text-slate-600">{description}</p>
      <div className="mt-5 flex justify-end gap-2">
        <Button
          variant="secondary"
          onClick={() => dialogRef.current?.close()}
          disabled={loading}
        >
          {cancelLabel}
        </Button>
        <Button
          variant={danger ? "primary" : "dark"}
          loading={loading}
          onClick={() => void onConfirm()}
        >
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

export function LoadingState({ label = "Đang tải dữ liệu..." }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-12 text-center"
    >
      <Loader2 className="h-6 w-6 animate-spin text-[#d71920]" aria-hidden="true" />
      <p className="mt-2.5 text-sm font-medium text-slate-600">{label}</p>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode | ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  const IconComp = typeof icon === "function" ? icon : null;
  const iconNode =
    IconComp !== null ? (
      <IconComp className="mx-auto h-7 w-7" aria-hidden />
    ) : isValidElement(icon) ? (
      icon
    ) : null;
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
      {iconNode && <div className="mb-3 text-slate-400">{iconNode}</div>}
      <p className="text-sm font-semibold text-slate-800">{title}</p>
      {description && (
        <p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function AlertBanner({
  tone = "info",
  message,
  action,
}: {
  tone?: "success" | "error" | "info" | "warning";
  message: string;
  action?: ReactNode;
}) {
  const styles =
    tone === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
      : tone === "error"
        ? "border-red-200 bg-red-50 text-red-900"
        : tone === "warning"
          ? "border-amber-200 bg-amber-50 text-amber-900"
          : "border-sky-200 bg-sky-50 text-sky-900";
  const Icon =
    tone === "success"
      ? CheckCircle2
      : tone === "error" || tone === "warning"
        ? AlertCircle
        : Info;

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      aria-live="polite"
      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium sm:text-sm ${styles}`}
    >
      <div className="flex items-start gap-2">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </div>
      {action}
    </div>
  );
}
