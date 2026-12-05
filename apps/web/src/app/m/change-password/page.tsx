"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import { VdcdLogo } from "@/components/vdcd-logo";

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

      router.replace("/m");
      router.refresh();
    } catch {
      setErrorMsg("Lỗi kết nối máy chủ.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-dvh flex-col justify-center px-5 py-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <VdcdLogo compact />
        <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Yêu cầu bảo mật lần đầu đăng nhập
        </div>
        <h1 className="mt-2 text-xl font-bold text-slate-900">
          Thiết lập mật khẩu mới
        </h1>
        <p className="mt-1 text-xs leading-5 text-slate-600">
          Vui lòng đặt mật khẩu cá nhân mới (tối thiểu 8 ký tự, gồm chữ hoa, chữ thường
          và chữ số) trước khi chấm công.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="new-password"
              className="block text-sm font-medium text-slate-800"
            >
              Mật khẩu mới
            </label>
            <div className="relative mt-1.5">
              <input
                id="new-password"
                name="newPassword"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                autoComplete="new-password"
                enterKeyHint="done"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                aria-describedby="pw-rules"
                className="min-h-12 w-full rounded-xl border border-slate-300 bg-white py-3 pr-12 pl-3.5 text-base text-slate-900 outline-none focus:border-[#E11D2E] focus:ring-2 focus:ring-red-200"
              />
              <button
                type="button"
                aria-pressed={showPassword}
                aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
            <p id="pw-rules" className="mt-1.5 text-xs text-slate-500">
              Ít nhất 8 ký tự, có chữ hoa (A-Z), chữ thường (a-z) và số (0-9).
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
            >
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="min-h-12 w-full rounded-xl bg-[#E11D2E] px-4 py-3 text-base font-semibold text-white hover:bg-[#be123c] disabled:opacity-60"
          >
            {submitting ? "Đang cập nhật..." : "Xác nhận đổi mật khẩu"}
          </button>
        </form>
      </div>
    </main>
  );
}
