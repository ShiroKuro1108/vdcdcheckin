"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Building2,
  ChevronRight,
  Clock,
  KeyRound,
  LogOut,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { MobileShell } from "@/components/mobile/mobile-shell";
import {
  AlertBanner,
  ConfirmDialog,
  LoadingState,
  Modal,
  StatusBadge,
  Surface,
} from "@/components/ui";
import { useMobileSession } from "@/lib/mobile/use-mobile-session";
import { clearClientCache } from "@/lib/client-cache";
import { enableBrowserWebPush } from "@/lib/mobile/web-push";

export default function MobileProfilePage() {
  const router = useRouter();
  const session = useMobileSession();
  const logoutDialogRef = useRef<HTMLDialogElement>(null);
  const infoModalRef = useRef<HTMLDialogElement>(null);
  const permModalRef = useRef<HTMLDialogElement>(null);

  const [pushFeedback, setPushFeedback] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleEnablePush() {
    const res = await enableBrowserWebPush();
    setPushFeedback(res.message);
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      clearClientCache();
      await fetch("/api/v1/auth/logout", { method: "POST" });
      router.replace("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  if (session.loading) {
    return (
      <MobileShell activeSubTab="profile" breadcrumb="Chấm công / Tài khoản">
        <LoadingState label="Đang tải thông tin cá nhân..." />
      </MobileShell>
    );
  }

  if (session.error || !session.employee) {
    return (
      <MobileShell activeSubTab="profile" breadcrumb="Chấm công / Tài khoản">
        <AlertBanner
          tone="error"
          message={session.error || "Không tìm thấy hồ sơ nhân sự."}
        />
      </MobileShell>
    );
  }

  const emp = session.employee;
  const initials = emp.full_name
    .trim()
    .split(/\s+/)
    .slice(-1)[0]
    ?.slice(0, 1)
    .toUpperCase() || "N";

  return (
    <MobileShell
      employeeName={emp.full_name}
      employeeCode={emp.employee_code}
      breadcrumb="Chấm công / Tài khoản"
      activeSubTab="profile"
      hideMobileDefaultHeader
    >
      {/* ===================== MOBILE VIEW (Screenshot 14) ===================== */}
      <div className="lg:hidden">
        {/* Red Curved Header with Avatar Circle */}
        <div className="relative overflow-hidden rounded-b-[28px] bg-[#d71920] px-4 pt-3.5 pb-7 text-center text-white shadow-sm">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 -right-12 h-44 w-44 rounded-full bg-white/10"
          />

          <div className="relative flex items-center justify-between">
            <span className="w-9" />
            <p className="text-sm font-semibold text-white/95">Tài khoản</p>
            <Link
              href="/employee/notifications"
              aria-label="Thông báo"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <Bell className="h-4.5 w-4.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="relative mx-auto mt-3 flex h-20 w-20 items-center justify-center rounded-full border-4 border-white bg-slate-900 text-2xl font-extrabold text-white shadow-sm">
            {initials}
          </div>

          <h1 className="relative mt-3 text-base font-bold text-white">{emp.full_name}</h1>
          <p className="font-mono-tabular relative mt-0.5 text-xs text-white/85">
            {emp.phone || emp.employee_code}
          </p>
        </div>

        <div className="space-y-4 px-3.5 pt-4 pb-6">
          {pushFeedback && <AlertBanner tone="info" message={pushFeedback} />}

          {/* Thông tin cá nhân row */}
          <button
            type="button"
            onClick={() => infoModalRef.current?.showModal()}
            className="flex w-full items-center justify-between rounded-2xl border border-slate-100 bg-white px-4 py-3.5 text-left shadow-xs hover:bg-slate-50"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-[#d71920]">
                <UserRound className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-sm font-semibold text-slate-900">Thông tin cá nhân</span>
            </div>
            <ChevronRight className="h-4.5 w-4.5 text-slate-400" aria-hidden="true" />
          </button>

          {/* CÀI ĐẶT */}
          <div>
            <p className="mb-1.5 px-1 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              CÀI ĐẶT
            </p>
            <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-xs">
              <Link
                href="/change-password"
                className="flex items-center justify-between px-4 py-3.5 hover:bg-slate-50"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-[#d71920]">
                    <KeyRound className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-semibold text-slate-900">Tài khoản &amp; bảo mật</span>
                </div>
                <ChevronRight className="h-4.5 w-4.5 text-slate-400" aria-hidden="true" />
              </Link>

              <button
                type="button"
                onClick={handleEnablePush}
                className="flex w-full items-center justify-between px-4 py-3.5 text-left hover:bg-slate-50"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <Bell className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-semibold text-slate-900">Thông báo đẩy thiết bị</span>
                </div>
                <ChevronRight className="h-4.5 w-4.5 text-slate-400" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => permModalRef.current?.showModal()}
                className="flex w-full items-center justify-between px-4 py-3.5 text-left hover:bg-slate-50"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-semibold text-slate-900">Quyền chấm công</span>
                </div>
                <ChevronRight className="h-4.5 w-4.5 text-slate-400" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* ĐĂNG XUẤT */}
          <div>
            <p className="mb-1.5 px-1 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              PHIÊN ĐĂNG NHẬP
            </p>
            <button
              type="button"
              onClick={() => logoutDialogRef.current?.showModal()}
              className="flex w-full items-center justify-between rounded-2xl border border-red-100 bg-white px-4 py-3.5 text-left shadow-xs hover:bg-red-50/40"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-[#d71920]">
                  <LogOut className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-sm font-bold text-[#d71920]">Đăng xuất tài khoản</span>
              </div>
              <ChevronRight className="h-4.5 w-4.5 text-[#d71920]" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* ===================== DESKTOP VIEW (>= 1024px) ===================== */}
      <div className="hidden space-y-5 lg:block">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Thông tin cá nhân &amp; Tài khoản
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Hồ sơ nhân sự, ca làm việc, quyền chấm công và bảo mật
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Surface padding="md" className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-slate-900 text-base font-bold text-white">
                  {initials}
                </div>
                <div>
                  <p className="text-base font-bold text-slate-900">{emp.full_name}</p>
                  <p className="font-mono-tabular text-xs text-slate-500">
                    {emp.employee_code} · {emp.job_title || "Nhân viên"}
                  </p>
                </div>
              </div>
              <StatusBadge
                tone={emp.employment_status === "active" ? "success" : "warning"}
                label={emp.employment_status === "active" ? "Đang làm việc" : "Tạm ngưng"}
              />
            </div>

            <dl className="space-y-3 border-t border-slate-100 pt-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1.5 text-slate-500">
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  Email công việc
                </dt>
                <dd className="font-semibold text-slate-900">{emp.work_email}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1.5 text-slate-500">
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                  Số điện thoại
                </dt>
                <dd className="font-mono-tabular font-semibold text-slate-900">
                  {emp.phone || "Chưa cập nhật"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1.5 text-slate-500">
                  <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Chi nhánh / Phòng ban
                </dt>
                <dd className="text-right font-semibold text-slate-900">
                  {session.employeeOrg?.branchName || "—"} ·{" "}
                  {session.employeeOrg?.departmentName || "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1.5 text-slate-500">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  Ca làm việc mặc định
                </dt>
                <dd className="font-semibold text-slate-900">
                  {session.employeeOrg?.shiftName || "Ca hành chính"}
                  {session.employeeOrg?.shiftWindow
                    ? ` (${session.employeeOrg.shiftWindow})`
                    : ""}
                </dd>
              </div>
            </dl>
          </Surface>

          <div className="space-y-4">
            <Surface padding="md" className="space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-slate-600" aria-hidden="true" />
                <h2 className="text-sm font-bold text-slate-900">Quyền chấm công được cấp</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <StatusBadge tone="success" label="Chấm công tại chi nhánh" />
                <StatusBadge
                  tone={emp.can_field_check_in ? "success" : "neutral"}
                  label={emp.can_field_check_in ? "Đi hiện trường: Có" : "Đi hiện trường: Không"}
                />
                <StatusBadge
                  tone={emp.can_wfh_check_in ? "success" : "neutral"}
                  label={emp.can_wfh_check_in ? "WFH: Tự do" : "WFH: Cần duyệt đơn"}
                />
              </div>
            </Surface>

            <Surface padding="md" className="space-y-2.5">
              <h2 className="text-sm font-bold text-slate-900">Bảo mật &amp; Thiết bị</h2>
              {pushFeedback && <AlertBanner tone="info" message={pushFeedback} />}
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/change-password"
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <KeyRound className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  Đổi mật khẩu
                </Link>
                <button
                  type="button"
                  onClick={handleEnablePush}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Bell className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  Kích hoạt thông báo đẩy
                </button>
                <button
                  type="button"
                  onClick={() => logoutDialogRef.current?.showModal()}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#d71920] px-4 text-xs font-semibold text-white hover:bg-[#b91c1c]"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Đăng xuất
                </button>
              </div>
            </Surface>
          </div>
        </div>
      </div>

      {/* Modal: Mobile Thông tin cá nhân */}
      <Modal
        dialogRef={infoModalRef}
        titleId="profile-info-modal"
        title="Thông tin cá nhân"
        onClose={() => infoModalRef.current?.close()}
      >
        <dl className="space-y-2.5 text-xs">
          <div className="flex justify-between gap-3 py-1">
            <dt className="text-slate-500">Họ và tên</dt>
            <dd className="font-semibold text-slate-900">{emp.full_name}</dd>
          </div>
          <div className="flex justify-between gap-3 py-1">
            <dt className="text-slate-500">Mã nhân viên</dt>
            <dd className="font-mono-tabular font-semibold text-slate-900">{emp.employee_code}</dd>
          </div>
          <div className="flex justify-between gap-3 py-1">
            <dt className="text-slate-500">Email công việc</dt>
            <dd className="font-semibold text-slate-900">{emp.work_email}</dd>
          </div>
          <div className="flex justify-between gap-3 py-1">
            <dt className="text-slate-500">Số điện thoại</dt>
            <dd className="font-mono-tabular font-semibold text-slate-900">
              {emp.phone || "Chưa cập nhật"}
            </dd>
          </div>
          <div className="flex justify-between gap-3 py-1">
            <dt className="text-slate-500">Chi nhánh / Phòng ban</dt>
            <dd className="text-right font-semibold text-slate-900">
              {session.employeeOrg?.branchName || "—"} ·{" "}
              {session.employeeOrg?.departmentName || "—"}
            </dd>
          </div>
          <div className="flex justify-between gap-3 py-1">
            <dt className="text-slate-500">Ca mặc định</dt>
            <dd className="font-semibold text-slate-900">
              {session.employeeOrg?.shiftName || "Ca hành chính"}{" "}
              {session.employeeOrg?.shiftWindow ? `(${session.employeeOrg.shiftWindow})` : ""}
            </dd>
          </div>
        </dl>
      </Modal>

      {/* Modal: Mobile Quyền chấm công */}
      <Modal
        dialogRef={permModalRef}
        titleId="profile-perm-modal"
        title="Quyền chấm công được cấp"
        onClose={() => permModalRef.current?.close()}
      >
        <div className="flex flex-wrap gap-2">
          <StatusBadge tone="success" label="Chấm công tại chi nhánh" />
          <StatusBadge
            tone={emp.can_field_check_in ? "success" : "neutral"}
            label={emp.can_field_check_in ? "Đi hiện trường: Có" : "Đi hiện trường: Không"}
          />
          <StatusBadge
            tone={emp.can_wfh_check_in ? "success" : "neutral"}
            label={emp.can_wfh_check_in ? "WFH: Tự do" : "WFH: Cần duyệt đơn"}
          />
        </div>
      </Modal>

      <ConfirmDialog
        dialogRef={logoutDialogRef}
        titleId="profile-logout-title"
        title="Xác nhận đăng xuất"
        description="Bạn có muốn đăng xuất khỏi tài khoản trên thiết bị này?"
        confirmLabel="Đăng xuất"
        danger
        loading={loggingOut}
        onConfirm={handleLogout}
      />
    </MobileShell>
  );
}
