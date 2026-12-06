"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { AlertBanner, Button, FormField, Input } from "@/components/ui";

export default function ChangePasswordPage() {
  const router = useRouter();
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/v1/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword }),
      });

      const data = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !data.ok) {
        setErrorMsg(data.error || "Không thể đổi mật khẩu.");
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      setErrorMsg("Lỗi kết nối máy chủ.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleBack() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/employee/profile");
    }
  }

  return (
    <main className="flex min-h-dvh flex-col justify-center bg-[#f8f9fb] px-4 py-8 sm:px-6">
      <div className="mx-auto w-full max-w-md space-y-3">
        <div>
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Quay lại
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <div className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Thiết lập bảo mật tài khoản
          </div>
          <h1 className="mt-3 text-xl font-bold tracking-tight text-slate-900">
            Đặt mật khẩu mới
          </h1>
          <p className="mt-1 text-xs leading-5 text-slate-600">
            Vui lòng đổi mật khẩu cá nhân trước khi bắt đầu chấm công hoặc xem dữ liệu.
          </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <FormField
            htmlFor="new-password"
            label="Mật khẩu mới"
            required
            hint="Tối thiểu 8 ký tự, gồm chữ hoa (A-Z), chữ thường (a-z) và chữ số (0-9)."
          >
            <div className="relative">
              <Input
                id="new-password"
                name="newPassword"
                type={showPassword ? "text" : "password"}
                touch
                required
                minLength={8}
                autoComplete="new-password"
                enterKeyHint="done"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                className="pr-12"
              />
              <button
                type="button"
                aria-pressed={showPassword}
                aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute top-1/2 right-1.5 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </FormField>

          {errorMsg && <AlertBanner tone="error" message={errorMsg} />}

          <Button
            type="submit"
            variant="primary"
            size="touch"
            loading={submitting}
            className="w-full"
          >
            {submitting ? "Đang cập nhật..." : "Lưu mật khẩu mới"}
          </Button>
        </form>
        </div>
      </div>
    </main>
  );
}
