"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Building2,
  Crown,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings2,
  ShieldAlert,
  Smartphone,
  Users,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui";
import { useAdminSession } from "@/lib/admin/use-admin-session";
import { clearClientCache } from "@/lib/client-cache";

const SUPERADMIN_NAV = [
  { href: "/superadmin", label: "Tổng quan & Tài khoản Admin", icon: Users },
  {
    href: "/superadmin/organization",
    label: "Chi nhánh & Cấu hình chung",
    icon: Settings2,
  },
  { href: "/superadmin/logs", label: "Nhật ký hệ thống", icon: Activity },
];

export function SuperadminShell({ children }: { children: React.ReactNode }) {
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
        Đang tải cổng Superadmin hệ thống...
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

  if (session.profile?.role !== "superadmin") {
    const isBranchAdminOrMgr =
      session.profile?.role === "admin" || session.profile?.role === "manager";
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#f8fafc] p-6">
        <div className="max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-[#dc2626]">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-3 text-lg font-bold text-slate-900">
            Khu vực dành riêng cho Superadmin
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Chỉ tài khoản Superadmin mới có quyền cấp tài khoản Admin chi nhánh, chỉnh sửa
            cấu hình toàn hệ thống và xem nhật ký bảo trì.
          </p>
          <div className="mt-5 flex justify-center">
            {isBranchAdminOrMgr ? (
              <Link
                href="/admin"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800"
              >
                <Building2 className="h-4 w-4" aria-hidden="true" />
                Về Cổng Chi nhánh
              </Link>
            ) : (
              <Link
                href="/employee"
                className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-[#dc2626] px-5 text-sm font-semibold text-white hover:bg-[#b91c1c]"
              >
                <Smartphone className="h-4 w-4" aria-hidden="true" />
                Về cổng Nhân viên
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh bg-[#f8f9fb]">
      <aside className="hidden w-68 shrink-0 flex-col border-r border-slate-200 bg-slate-950 text-slate-100 lg:flex">
        <div className="border-b border-slate-800 px-5 py-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#d71920] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
              <Crown className="h-3 w-3" aria-hidden="true" />
              Superadmin
            </span>
            <span className="text-[11px] text-slate-400">Hệ thống</span>
          </div>
          <p className="mt-2.5 text-sm font-bold text-white">
            Điều hành Hệ thống
          </p>
          <p className="mt-0.5 text-xs text-slate-400">
            Cấp Admin · Danh mục · Nhật ký
          </p>
        </div>

        <nav aria-label="Điều hướng Superadmin" className="flex-1 space-y-1 p-3">
          {SUPERADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/superadmin"
                ? pathname === "/superadmin"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-10 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#d71920] font-semibold text-white"
                    : "text-slate-300 hover:bg-slate-900 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}

          <div className="pt-4">
            <p className="px-3 text-[11px] font-semibold text-slate-500">
              Cổng chi nhánh
            </p>
            <Link
              href="/admin"
              className="mt-1.5 flex min-h-10 items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <LayoutDashboard className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <span>Xem Cổng Admin Chi nhánh</span>
            </Link>
          </div>
        </nav>

        <div className="space-y-2.5 border-t border-slate-800 p-4">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white">
              {session.employee?.full_name || session.profile?.email}
            </p>
            <p className="text-[11px] text-slate-400">Quản trị cao nhất</p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/employee"
              className="inline-flex min-h-9 flex-1 items-center justify-center rounded-xl border border-slate-700 px-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-900"
            >
              Cổng Nhân viên
            </Link>
            <button
              type="button"
              onClick={() => logoutConfirmRef.current?.showModal()}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-900"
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

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                aria-label={mobileMenuOpen ? "Đóng menu" : "Mở menu Superadmin"}
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 lg:hidden"
              >
                {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                  Quản trị Hệ thống Đa Chi nhánh
                </h1>
                <p className="truncate text-[11px] text-slate-500">
                  Múi giờ Asia/Ho_Chi_Minh · Toàn hệ thống
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => logoutConfirmRef.current?.showModal()}
              className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 lg:hidden"
            >
              Thoát
            </button>
          </div>

          {mobileMenuOpen && (
            <nav
              aria-label="Menu Superadmin di động"
              className="mt-3 grid gap-1 border-t border-slate-100 pt-3 lg:hidden"
            >
              {SUPERADMIN_NAV.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/superadmin"
                    ? pathname === "/superadmin"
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
        titleId="superadmin-logout-title"
        title="Xác nhận đăng xuất"
        description="Bạn có muốn thoát phiên Superadmin hiện tại?"
        confirmLabel="Đăng xuất"
        danger
        loading={loggingOut}
        onConfirm={handleLogout}
      />
    </div>
  );
}
