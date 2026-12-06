"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Building2,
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
  Button,
  ConfirmDialog,
  LoadingState,
  StatusBadge,
  Surface,
} from "@/components/ui";
import { useMobileSession } from "@/lib/mobile/use-mobile-session";
import { enableBrowserWebPush } from "@/lib/mobile/web-push";

export default function MobileProfilePage() {
  const router = useRouter();
  const session = useMobileSession();
  const logoutDialogRef = useRef<HTMLDialogElement>(null);

  const [pushFeedback, setPushFeedback] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleEnablePush() {
    const res = await enableBrowserWebPush();
    setPushFeedback(res.message);
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/v1/auth/logout", { method: "POST" });
      router.replace("/m/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  if (session.loading) {
    return (
      <MobileShell>
        <LoadingState label="Đang tải thông tin cá nhân..." />
      </MobileShell>
    );
  }

  if (session.error || !session.employee) {
    return (
      <MobileShell>
        <AlertBanner
          tone="error"
          message={session.error || "Không tìm thấy hồ sơ nhân sự."}
        />
      </MobileShell>
    );
  }

  const emp = session.employee;

  return (
    <MobileShell employeeName={emp.full_name} employeeCode={emp.employee_code}>
      <div className="space-y-4">
        <div>
          <h1 className="text-base font-bold text-slate-900">Thông tin cá nhân</h1>
          <p className="text-xs text-slate-500">Hồ sơ nhân sự, ca làm việc và bảo mật</p>
        </div>

        {/* Thẻ hồ sơ nhân viên */}
        <Surface padding="md" className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
                <UserRound className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-base font-bold text-slate-900">
                  {emp.full_name}
                </p>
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

          <dl className="space-y-2.5 border-t border-slate-100 pt-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="inline-flex items-center gap-1.5 text-slate-500">
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                Email công việc
              </dt>
              <dd className="font-medium text-slate-900">{emp.work_email}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="inline-flex items-center gap-1.5 text-slate-500">
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                Số điện thoại
              </dt>
              <dd className="font-mono-tabular font-medium text-slate-900">
                {emp.phone || "Chưa cập nhật"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="inline-flex items-center gap-1.5 text-slate-500">
                <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                Chi nhánh / Phòng ban
              </dt>
              <dd className="text-right font-medium text-slate-900">
                {session.employeeOrg?.branchName || "—"} ·{" "}
                {session.employeeOrg?.departmentName || "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="inline-flex items-center gap-1.5 text-slate-500">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Ca làm việc mặc định
              </dt>
              <dd className="font-medium text-slate-900">
                {session.employeeOrg?.shiftName || "Ca hành chính"}
                {session.employeeOrg?.shiftWindow
                  ? ` (${session.employeeOrg.shiftWindow})`
                  : ""}
              </dd>
            </div>
          </dl>
        </Surface>

        {/* Quyền chấm công được cấp */}
        <Surface padding="md" className="space-y-2.5">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-slate-600" aria-hidden="true" />
            <h2 className="text-xs font-bold text-slate-900">Quyền chấm công được cấp</h2>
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

        {/* Cài đặt & Bảo mật */}
        <Surface padding="md" className="space-y-2.5">
          <h2 className="text-xs font-bold text-slate-900">Tài khoản &amp; Thông báo</h2>

          <Button
            variant="secondary"
            size="lg"
            className="w-full justify-start"
            onClick={handleEnablePush}
          >
            <Bell className="h-4 w-4 text-slate-600" aria-hidden="true" />
            Kích hoạt thông báo đẩy trên thiết bị
          </Button>
          {pushFeedback && <AlertBanner tone="info" message={pushFeedback} />}

          <Link
            href="/m/change-password"
            className="inline-flex min-h-11 w-full items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            <KeyRound className="h-4 w-4 text-slate-600" aria-hidden="true" />
            Đổi mật khẩu đăng nhập
          </Link>

          <Button
            variant="danger"
            size="lg"
            className="w-full justify-start"
            onClick={() => logoutDialogRef.current?.showModal()}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Đăng xuất tài khoản
          </Button>
        </Surface>
      </div>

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
