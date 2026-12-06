import { forwardRef, type ButtonHTMLAttributes } from "react";
import { Loader2 } from "lucide-react";

type ButtonVariant = "primary" | "secondary" | "dark" | "ghost" | "danger" | "success";
type ButtonSize = "sm" | "md" | "lg" | "touch";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[#dc2626] text-white border border-transparent hover:bg-[#b91c1c] active:bg-[#991b1b]",
  secondary:
    "bg-white text-slate-800 border border-slate-300 hover:bg-slate-50 active:bg-slate-100",
  dark:
    "bg-slate-900 text-white border border-transparent hover:bg-slate-800 active:bg-slate-950",
  ghost:
    "bg-transparent text-slate-700 border border-transparent hover:bg-slate-100 active:bg-slate-200",
  danger:
    "bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 active:bg-red-200",
  success:
    "bg-emerald-700 text-white border border-transparent hover:bg-emerald-800 active:bg-emerald-900",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-9 px-3 text-xs rounded-lg gap-1.5",
  md: "min-h-10 px-4 text-xs sm:text-sm rounded-lg gap-2",
  lg: "min-h-11 px-5 text-sm rounded-xl gap-2",
  touch: "min-h-12 px-5 text-base rounded-xl gap-2",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      loading = false,
      disabled,
      className = "",
      type = "button",
      children,
      ...props
    },
    ref,
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        className={`inline-flex items-center justify-center font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
        {...props}
      >
        {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />}
        {children}
      </button>
    );
  },
);

Button.displayName = "Button";
