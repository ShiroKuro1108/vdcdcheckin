"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, KeyRound, Lock, Mail } from "lucide-react";
import { AlertBanner, Button, FormField, Input, Modal } from "@/components/ui";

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

  useEffect(() => {
    let active = true;
    async function checkExistingSession() {
      try {
        const res = await fetch("/api/v1/auth/me");
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          ok?: boolean;
          code?: string;
          profile?: { must_change_password?: boolean };
        };
        if (data.code === "MUST_CHANGE_PASSWORD" || data.profile?.must_change_password) {
          router.replace("/m/change-password");
          return;
        }
        if (data.ok) {
          router.replace("/");
          router.refresh();
        }
      } catch {
        // Chưa đăng nhập hoặc ngoại tuyến -> giữ ở trang đăng nhập
      }
    }
    void checkExistingSession();
    return () => {
      active = false;
    };
  }, [router]);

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
        setErrorMsg(data.error || "Email hoặc mật khẩu chưa chính xác.");
        return;
      }

      if (data.user?.mustChangePassword) {
        router.replace("/m/change-password");
      } else {
        router.replace("/");
      }
      router.refresh();
    } catch {
      setErrorMsg("Không thể kết nối máy chủ. Vui lòng kiểm tra kết nối mạng.");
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
          "Yêu cầu đặt lại mật khẩu đã được chuyển tới quản trị viên.",
      );
    } catch {
      setForgotMessage("Lỗi kết nối khi gửi yêu cầu.");
    } finally {
      setForgotSending(false);
    }
  }

  return (
    <main className="flex min-h-dvh flex-col justify-between bg-[#f8fafc] px-4 py-8 sm:px-6">
      <div className="my-auto">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#dc2626]" aria-hidden="true" />
            <span className="text-xs font-semibold text-slate-500">
              Hệ thống Chấm công Nội bộ
            </span>
          </div>
          <h1 className="mt-2 text-xl font-bold tracking-tight text-slate-900">
            Đăng nhập tài khoản
          </h1>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Sử dụng tài khoản công việc được cấp để chấm công và theo dõi bảng lương.
          </p>

          <form
            onSubmit={handleLoginSubmit}
            className="mt-6 space-y-4"
            aria-label="Đăng nhập"
          >
            <FormField htmlFor="login-email" label="Email công việc" required>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <Input
                  id="login-email"
                  name="email"
                  type="email"
                  touch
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
                  placeholder="nhanvien@congty.vn"
                  className="pl-10"
                />
              </div>
            </FormField>

            <FormField htmlFor="login-password" label="Mật khẩu" required>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <Input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  touch
                  required
                  autoComplete="current-password"
                  enterKeyHint="done"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Nhập mật khẩu"
                  className="pr-12 pl-10"
                />
                <button
                  type="button"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  onClick={() => setShowPassword((prev) => !prev)}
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
              {submitting ? "Đang xác thực..." : "Đăng nhập"}
            </Button>
          </form>

          <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs">
            <button
              type="button"
              onClick={() => {
                setForgotMessage(null);
                forgotDialogRef.current?.showModal();
              }}
              className="inline-flex min-h-9 items-center gap-1.5 font-semibold text-slate-700 hover:text-[#dc2626] hover:underline"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              Quên mật khẩu?
            </button>
            <span className="text-slate-400">Hỗ trợ PWA</span>
          </div>
        </div>
      </div>

      <p className="mt-6 text-center text-xs text-slate-500">
        Có thể thêm trang vào Màn hình chính điện thoại để mở nhanh như ứng dụng.
      </p>

      <Modal
        dialogRef={forgotDialogRef}
        titleId="forgot-dialog-title"
        title="Yêu cầu cấp lại mật khẩu"
        subtitle="Yêu cầu sẽ được gửi tới quản trị viên chi nhánh để cấp mật khẩu tạm."
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleForgotSubmit} className="space-y-4">
          <FormField htmlFor="forgot-identifier" label="Email hoặc Mã nhân viên" required>
            <Input
              id="forgot-identifier"
              name="identifier"
              type="text"
              touch
              required
              autoCapitalize="none"
              spellCheck={false}
              value={forgotIdentifier}
              onChange={(e) => setForgotIdentifier(e.target.value)}
              placeholder="VD: NV001 hoặc ten@congty.vn"
            />
          </FormField>

          {forgotMessage && <AlertBanner tone="info" message={forgotMessage} />}

          <div className="flex justify-end gap-2 pt-1">
            <Button
              variant="secondary"
              onClick={() => forgotDialogRef.current?.close()}
            >
              Đóng
            </Button>
            <Button type="submit" variant="dark" loading={forgotSending}>
              {forgotSending ? "Đang gửi..." : "Gửi yêu cầu"}
            </Button>
          </div>
        </form>
      </Modal>
    </main>
  );
}
