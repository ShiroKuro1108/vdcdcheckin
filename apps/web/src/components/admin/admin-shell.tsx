"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  CalendarCheck2,
  ClipboardList,
  Crown,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldAlert,
  Smartphone,
  Users,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui";
import { useAdminSession } from "@/lib/admin/use-admin-session";
import { clearClientCache } from "@/lib/client-cache";

const ADMIN_NAV = [
  { href: "/admin", label: "Tổng quan", icon: LayoutDashboard },
  { href: "/admin/attendance", label: "Bảng chấm công", icon: ClipboardList },
  { href: "/admin/approvals", label: "Duyệt yêu cầu", icon: CalendarCheck2 },
  { href: "/admin/employees", label: "Nhân sự", icon: Users },
  { href: "/admin/organization", label: "Ca & Chi nhánh", icon: Building2 },
  { href: "/admin/payroll", label: "Bảng lương & Xuất tệp", icon: FileSpreadsheet },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const session = useAdminSession();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const logoutConfirmRef = useRef<HTMLDialogElement>(null);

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
      <div className="flex min-h-dvh items-center justify-center bg-[#f8fafc] text-sm font-medium text-slate-600">
        Đang tải không gian quản trị...
      </div>
    );
  }

  if (session.forbidden) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#f8fafc] p-6">
        <div className="max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-[#dc2626]">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-3 text-lg font-bold text-slate-900">
            Không có quyền truy cập Quản trị
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Tài khoản nhân viên chỉ sử dụng cổng Mobile Web để chấm công, theo dõi lịch sử,
            gửi đơn từ và xem bảng lương cá nhân.
          </p>
          <Link
            href="/employee"
            className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#dc2626] px-5 text-sm font-semibold text-white hover:bg-[#b91c1c]"
          >
            <Smartphone className="h-4 w-4" aria-hidden="true" />
            Về cổng Nhân viên
          </Link>
        </div>
      </div>
    );
  }

  if (session.error) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#f8fafc] p-6">
        <div className="rounded-xl border border-red-200 bg-white p-6 text-sm text-red-800 shadow-xs">
          {session.error}
        </div>
      </div>
    );
  }

  const visibleNav = ADMIN_NAV.filter((item) => {
    if (
      session.profile?.role === "manager" &&
      item.href === "/admin/organization"
    ) {
      return false;
    }
    return true;
  });

  const branchLabel =
    session.profile?.role === "superadmin"
      ? "Toàn hệ thống (Superadmin)"
      : session.adminBranches.length > 0
        ? session.adminBranches.map((b) => b.name).join(", ")
        : "Phạm vi quản lý";

  return (
    <div className="flex min-h-dvh bg-[#f8f9fb]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200/80 bg-white lg:flex">
        <div className="border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#d71920]" aria-hidden="true" />
            <p className="text-sm font-bold tracking-tight text-slate-900">
              Quản trị Chấm công
            </p>
          </div>
          <p className="mt-1 truncate text-xs text-slate-500">{branchLabel}</p>
        </div>

        <nav aria-label="Điều hướng quản trị" className="flex-1 space-y-1 p-3">
          {session.profile?.role === "superadmin" && (
            <Link
              href="/superadmin"
              className="mb-3 flex min-h-10 items-center gap-2.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Crown className="h-4 w-4 shrink-0 text-[#d71920]" aria-hidden="true" />
              <span>Quay lại Superadmin</span>
            </Link>
          )}
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-10 items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors ${
                  active
                    ? "bg-[#fef2f2] font-semibold text-[#d71920]"
                    : "font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="space-y-2.5 border-t border-slate-100 p-4">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-900">
              {session.employee?.full_name || session.profile?.email}
            </p>
            <p className="mt-0.5 text-[11px] uppercase text-slate-500">
              {session.profile?.role}
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/employee"
              className="inline-flex min-h-9 flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cổng Nhân viên
            </Link>
            <button
              type="button"
              onClick={() => logoutConfirmRef.current?.showModal()}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
              aria-label="Đăng xuất"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <Link
            href="/"
            className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#d71920] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#b91c1c]"
          >
            ← Quay lại
          </Link>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                aria-label={mobileMenuOpen ? "Đóng menu" : "Mở menu điều hướng"}
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden"
              >
                {mobileMenuOpen ? (
                  <X className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Menu className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                  {session.profile?.role === "admin" && session.adminBranches.length > 0
                    ? `Chi nhánh: ${session.adminBranches.map((b) => b.name).join(" · ")}`
                    : "Cổng Quản trị Chấm công & Nhân sự"}
                </h1>
                <p className="truncate text-[11px] text-slate-500">
                  Múi giờ Asia/Ho_Chi_Minh · Đơn vị VND
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <Link
                href="/employee"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 lg:hidden"
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mobile</span>
              </Link>
              <button
                type="button"
                onClick={() => logoutConfirmRef.current?.showModal()}
                className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 lg:hidden"
              >
                Thoát
              </button>
            </div>
          </div>

          {/* Mobile / Tablet Collapsible Menu */}
          {mobileMenuOpen && (
            <nav
              aria-label="Menu quản trị di động"
              className="mt-3 grid gap-1 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:hidden"
            >
              {session.profile?.role === "superadmin" && (
                <Link
                  href="/superadmin"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white"
                >
                  <Crown className="h-4 w-4 text-[#dc2626]" aria-hidden="true" />
                  Cổng Superadmin
                </Link>
              )}
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/admin"
                    ? pathname === "/admin"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-xs font-semibold ${
                      active
                        ? "bg-red-50 text-[#dc2626]"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          )}
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</main>
      </div>

      <ConfirmDialog
        dialogRef={logoutConfirmRef}
        titleId="admin-logout-title"
        title="Xác nhận đăng xuất"
        description="Phiên quản trị hiện tại sẽ kết thúc và chuyển về trang đăng nhập."
        confirmLabel="Đăng xuất"
        danger
        loading={loggingOut}
        onConfirm={handleLogout}
      />
    </div>
  );
}
