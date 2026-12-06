import { isValidElement, type ComponentType, type ReactNode } from "react";

export function Surface({
  children,
  className = "",
  padding = "md",
}: {
  children: ReactNode;
  className?: string;
  padding?: "none" | "sm" | "md" | "lg";
}) {
  const padClass =
    padding === "none"
      ? ""
      : padding === "sm"
        ? "p-3.5"
        : padding === "lg"
          ? "p-5 sm:p-6"
          : "p-4 sm:p-5";
  return (
    <div
      className={`rounded-2xl border border-slate-200/80 bg-white shadow-xs ${padClass} ${className}`}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          {title}
        </h2>
        {subtitle && (
          <p className="mt-0.5 text-xs leading-5 text-slate-500 sm:text-sm">
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export type PastelKpiColor = "blue" | "amber" | "red" | "emerald" | "violet" | "sky";

const PASTEL_KPI_STYLES: Record<
  PastelKpiColor,
  {
    bg: string;
    valueColor: string;
    barColor: string;
    watermarkColor: string;
  }
> = {
  blue: {
    bg: "bg-[#eef2ff]",
    valueColor: "text-[#3730a3]",
    barColor: "bg-[#3b82f6]",
    watermarkColor: "text-indigo-200/80",
  },
  sky: {
    bg: "bg-[#eff6ff]",
    valueColor: "text-[#0284c7]",
    barColor: "bg-[#0ea5e9]",
    watermarkColor: "text-sky-200/80",
  },
  amber: {
    bg: "bg-[#fefce8]",
    valueColor: "text-[#d97706]",
    barColor: "bg-[#f59e0b]",
    watermarkColor: "text-amber-200/80",
  },
  red: {
    bg: "bg-[#fef2f2]",
    valueColor: "text-[#dc2626]",
    barColor: "bg-[#ef4444]",
    watermarkColor: "text-red-200/80",
  },
  emerald: {
    bg: "bg-[#ecfdf5]",
    valueColor: "text-[#059669]",
    barColor: "bg-[#10b981]",
    watermarkColor: "text-emerald-200/80",
  },
  violet: {
    bg: "bg-[#f5f3ff]",
    valueColor: "text-[#6d28d9]",
    barColor: "bg-[#7c3aed]",
    watermarkColor: "text-violet-200/80",
  },
};

export function PastelKpiCard({
  eyebrow,
  label,
  value,
  unit,
  color = "blue",
  watermarkIcon,
  progressPercent,
}: {
  eyebrow?: string;
  label: string;
  value: string | number;
  unit?: string;
  color?: PastelKpiColor;
  watermarkIcon?: ReactNode | ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  progressPercent?: number;
}) {
  const s = PASTEL_KPI_STYLES[color];
  const WatermarkComp =
    typeof watermarkIcon === "function" ? watermarkIcon : null;
  const watermarkNode =
    WatermarkComp !== null ? (
      <WatermarkComp className="h-16 w-16" aria-hidden />
    ) : isValidElement(watermarkIcon) ? (
      watermarkIcon
    ) : null;
  return (
    <div
      className={`relative overflow-hidden rounded-2xl ${s.bg} px-4 py-3.5 transition-colors`}
    >
      {watermarkNode && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -right-2 -bottom-2 h-16 w-16 opacity-80 ${s.watermarkColor}`}
        >
          {watermarkNode}
        </div>
      )}
      <div className="relative z-10">
        {eyebrow && (
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            {eyebrow}
          </p>
        )}
        <p className="mt-0.5 text-xs font-medium text-slate-700">{label}</p>
        <div className="mt-2 flex items-baseline gap-1.5">
          <span className={`text-2xl font-extrabold tracking-tight tabular-nums ${s.valueColor}`}>
            {value}
          </span>
          {unit && <span className="text-xs font-medium text-slate-600">{unit}</span>}
        </div>
        {typeof progressPercent === "number" && (
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/70">
            <div
              className={`h-full rounded-full ${s.barColor}`}
              style={{ width: `${Math.max(0, Math.min(100, progressPercent))}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export function StatTile({
  label,
  value,
  subtext,
  icon,
  tone = "default",
}: {
  label: string;
  value: string | number;
  subtext?: string;
  icon?: ReactNode;
  tone?: "default" | "success" | "warning" | "danger" | "info";
}) {
  const colorMap: Record<string, PastelKpiColor> = {
    default: "blue",
    success: "emerald",
    warning: "amber",
    danger: "red",
    info: "sky",
  };
  return (
    <PastelKpiCard
      eyebrow={subtext}
      label={label}
      value={value}
      color={colorMap[tone] ?? "blue"}
      watermarkIcon={icon}
    />
  );
}
