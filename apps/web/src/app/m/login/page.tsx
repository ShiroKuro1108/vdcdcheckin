"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, KeyRound, Lock, Mail } from "lucide-react";
import { VdcdLogo } from "@/components/vdcd-logo";

export default function MobileLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const forgotDialogRef = useRef<HTMLDialogElement>(null);
  const [forgotIdentifier, setForgotIdentifier] = useState("");
  const [forgotSending, setForgotSending] = useState(false);
  const [forgotMessage, setForgotMessage] = useState<string | null>(null);

  async function handleLoginSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const data = (await response.json()) as {
        ok?: boolean;
        error?: string;
        user?: { role?: string; mustChangePassword?: boolean };
      };

      if (!response.ok || !data.ok) {
        setErrorMsg(data.error || "Đăng nhập không thành công.");
        return;
      }

      if (data.user?.mustChangePassword) {
        router.replace("/m/change-password");
      } else if (data.user?.role === "superadmin") {
        router.replace("/superadmin");
      } else if (data.user?.role === "admin") {
        router.replace("/admin");
      } else {
        router.replace("/m");
      }
      router.refresh();
    } catch {
      setErrorMsg("Không thể kết nối máy chủ. Vui lòng kiểm tra mạng.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setForgotSending(true);
    setForgotMessage(null);

    try {
      const res = await fetch("/api/v1/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: forgotIdentifier.trim() }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      setForgotMessage(
        data.message ||
          data.error ||
          "Yêu cầu đặt lại mật khẩu đã được tiếp nhận.",
      );
    } catch {
      setForgotMessage("Lỗi kết nối khi gửi yêu cầu.");
    } finally {
      setForgotSending(false);
    }
  }

  return (
    <main className="flex min-h-dvh flex-col justify-between px-5 py-8">
      <div>
        <div className="rounded-2xl border border-slate-200/80 bg-white/95 p-6 shadow-xs">
          <VdcdLogo showSubtitle />
          <p className="mt-4 text-xs font-medium text-slate-500">
            Cổng Chấm công Nội bộ · Mobile Web PWA
          </p>
          <h1 className="mt-1 text-xl font-bold text-slate-900">
            Đăng nhập tài khoản nhân sự
          </h1>

          <form
            onSubmit={handleLoginSubmit}
            className="mt-6 space-y-4"
            aria-label="Đăng nhập"
          >
            <div>
              <label
                htmlFor="login-email"
                className="block text-sm font-medium text-slate-800"
              >
                Email công việc <span aria-hidden="true" className="text-[#E11D2E]">*</span>
              </label>
              <div className="relative mt-1.5">
                <Mail
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  required
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="next"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="ten.nhanvien@vdcd.vn"
                  className="min-h-12 w-full rounded-xl border border-slate-300 bg-white py-3 pr-3.5 pl-10 text-base text-slate-900 outline-none focus:border-[#E11D2E] focus:ring-2 focus:ring-red-200"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-sm font-medium text-slate-800"
              >
                Mật khẩu <span aria-hidden="true" className="text-[#E11D2E]">*</span>
              </label>
              <div className="relative mt-1.5">
                <Lock
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  enterKeyHint="done"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Nhập mật khẩu"
                  className="min-h-12 w-full rounded-xl border border-slate-300 bg-white py-3 pr-12 pl-10 text-base text-slate-900 outline-none focus:border-[#E11D2E] focus:ring-2 focus:ring-red-200"
                />
                <button
                  type="button"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                aria-live="polite"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800"
              >
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="min-h-12 w-full rounded-xl bg-[#E11D2E] px-4 py-3 text-base font-semibold text-white shadow-xs transition hover:bg-[#be123c] disabled:opacity-60"
            >
              {submitting ? "Đang xác thực..." : "Đăng nhập"}
            </button>
          </form>

          <div className="mt-4 flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => {
                setForgotMessage(null);
                forgotDialogRef.current?.showModal();
              }}
              className="inline-flex items-center gap-1 font-medium text-sky-700 hover:underline"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              Quên mật khẩu?
            </button>
            <span className="text-slate-400">Tài khoản cấp nội bộ</span>
          </div>
        </div>
      </div>

      <p className="mt-6 text-center text-xs text-slate-500">
        Mẹo: Thêm trang này vào Màn hình chính (Add to Home Screen) để dùng như App
        và nhận thông báo đẩy.
      </p>

      <dialog
        ref={forgotDialogRef}
        aria-labelledby="forgot-dialog-title"
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl"
      >
        <h2 id="forgot-dialog-title" className="text-base font-bold text-slate-900">
          Yêu cầu cấp lại mật khẩu
        </h2>
        <p className="mt-1 text-xs leading-5 text-slate-600">
          Nhập email công việc hoặc mã nhân viên. Yêu cầu sẽ được chuyển tới Quản trị
          viên VDCD Group để xác minh và cấp mật khẩu tạm.
        </p>

        <form onSubmit={handleForgotSubmit} className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="forgot-identifier"
              className="block text-xs font-semibold text-slate-700"
            >
              Email hoặc Mã nhân viên
            </label>
            <input
              id="forgot-identifier"
              name="identifier"
              type="text"
              required
              autoCapitalize="none"
              spellCheck={false}
              value={forgotIdentifier}
              onChange={(e) => setForgotIdentifier(e.target.value)}
              placeholder="VD: NV001 hoặc ten@vdcd.vn"
              className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base text-slate-900 outline-none focus:border-[#E11D2E]"
            />
          </div>

          {forgotMessage && (
            <p
              role="status"
              className="rounded-lg bg-sky-50 px-3 py-2 text-xs font-medium text-sky-900"
            >
              {forgotMessage}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => forgotDialogRef.current?.close()}
              className="min-h-10 rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={forgotSending}
              className="min-h-10 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-60"
            >
              {forgotSending ? "Đang gửi..." : "Gửi yêu cầu"}
            </button>
          </div>
        </form>
      </dialog>
    </main>
  );
}
