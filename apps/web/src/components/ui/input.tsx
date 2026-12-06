import {
  forwardRef,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

const BASE_CONTROL_STYLE =
  "w-full rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#dc2626] focus:outline-none disabled:bg-slate-50 disabled:text-slate-500";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  touch?: boolean;
  hasError?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ touch = false, hasError = false, className = "", ...props }, ref) => (
    <input
      ref={ref}
      className={`${BASE_CONTROL_STYLE} ${
        touch ? "min-h-11 px-3.5 text-base" : "min-h-10 px-3 text-sm"
      } ${hasError ? "border-red-500 focus:border-red-600" : ""} ${className}`}
      {...props}
    />
  ),
);
Input.displayName = "Input";

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  touch?: boolean;
  hasError?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ touch = false, hasError = false, className = "", children, ...props }, ref) => (
    <select
      ref={ref}
      className={`${BASE_CONTROL_STYLE} ${
        touch ? "min-h-11 px-3 text-base" : "min-h-10 px-2.5 text-sm"
      } ${hasError ? "border-red-500 focus:border-red-600" : ""} ${className}`}
      {...props}
    >
      {children}
    </select>
  ),
);
Select.displayName = "Select";

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ hasError = false, className = "", ...props }, ref) => (
    <textarea
      ref={ref}
      className={`${BASE_CONTROL_STYLE} p-3 text-base sm:text-sm ${
        hasError ? "border-red-500 focus:border-red-600" : ""
      } ${className}`}
      {...props}
    />
  ),
);
Textarea.displayName = "Textarea";

export function FormField({
  htmlFor,
  label,
  required,
  hint,
  error,
  children,
}: {
  htmlFor?: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="block text-xs font-semibold text-slate-700"
      >
        {label}{" "}
        {required && (
          <span aria-hidden="true" className="text-[#dc2626]">
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs font-medium text-red-700">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[11px] text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}
