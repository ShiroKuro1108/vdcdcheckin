"use client";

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
  ShieldCheck,
  Smartphone,
  Users,
} from "lucide-react";
import { VdcdLogo } from "@/components/vdcd-logo";
import { useAdminSession } from "@/lib/admin/use-admin-session";

const ADMIN_NAV = [
  { href: "/admin", label: "Tổng quan", icon: LayoutDashboard },
  { href: "/admin/attendance", label: "Chấm công & Ảnh GPS", icon: ClipboardList },
  { href: "/admin/approvals", label: "Duyệt Phép & Giải trình", icon: CalendarCheck2 },
  { href: "/admin/organization", label: "Chi nhánh & Chính sách", icon: Building2 },
  { href: "/admin/employees", label: "Hồ sơ Nhân sự", icon: Users },
  { href: "/admin/payroll", label: "Bảng lương & Xuất tệp", icon: FileSpreadsheet },
  { href: "/admin/audit-logs", label: "Nhật ký Kiểm toán", icon: ShieldCheck },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const session = useAdminSession();

  async function handleLogout() {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    router.replace("/m/login");
    router.refresh();
  }

  if (session.loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#f4f7fb] text-sm font-medium text-slate-600">
        Đang tải cổng quản trị VDCD Group...
      </div>
    );
  }

  if (session.forbidden) {
    return (
      <div className="vdcd-tech-surface flex min-h-dvh items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <VdcdLogo compact />
          <h1 className="mt-4 text-lg font-bold text-slate-900">
            Không có quyền truy cập Quản trị
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Tài khoản nhân viên chỉ sử dụng cổng Mobile Web để chấm công, gửi đơn và
            xem bảng lương cá nhân.
          </p>
          <Link
            href="/m"
            className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#E11D2E] px-5 text-sm font-semibold text-white"
          >
            <Smartphone className="h-4 w-4" aria-hidden="true" />
            Chuyển sang Mobile Web
          </Link>
        </div>
      </div>
    );
  }

  if (session.error) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <div className="rounded-2xl border border-red-200 bg-white p-6 text-sm text-red-800">
          {session.error}
        </div>
      </div>
    );
  }

  const visibleNav = ADMIN_NAV.filter((item) => {
    if (
      session.profile?.role === "manager" &&
      (item.href === "/admin/organization" || item.href === "/admin/audit-logs")
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="flex min-h-dvh bg-[#f4f7fb]">
      <aside className="hidden w-68 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="border-b border-slate-200 px-5 py-4">
          <VdcdLogo compact />
          <p className="mt-2 text-xs font-semibold text-slate-700">
            {session.profile?.role === "superadmin"
              ? "Chế độ Superadmin · Toàn hệ thống"
              : session.adminBranches.length > 0
                ? `Chi nhánh: ${session.adminBranches.map((b) => b.name).join(", ")}`
                : "Trung tâm Đổi mới Sáng tạo Gia Lai"}
          </p>
          <div className="mt-2 h-0.5 w-12 rounded-full bg-[#E11D2E]" />
        </div>

        <nav aria-label="Điều hướng quản trị" className="flex-1 space-y-1 p-3">
          {session.profile?.role === "superadmin" && (
            <Link
              href="/superadmin"
              className="mb-2 flex items-center gap-2.5 rounded-xl bg-slate-900 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <Crown className="h-4 w-4 shrink-0 text-[#E11D2E]" aria-hidden="true" />
              <span>← Cổng Superadmin</span>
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
                className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  active
                    ? "bg-red-50 text-[#E11D2E]"
                    : "text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-slate-200 p-4">
          <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs">
            <p className="font-bold text-slate-900">
              {session.employee?.full_name || session.profile?.email}
            </p>
            <p className="uppercase text-slate-500">
              Vai trò: {session.profile?.role}
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/m"
              className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-center text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Mobile Web
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              aria-label="Đăng xuất"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b border-slate-200 bg-white px-5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-base font-bold text-slate-900">
                {session.profile?.role === "admin" && session.adminBranches.length > 0
                  ? `Quản trị Chi nhánh: ${session.adminBranches.map((b) => `${b.code} · ${b.name}`).join(" / ")}`
                  : "Cổng Hành chính – Nhân sự Đa Chi nhánh"}
              </h1>
              <p className="text-xs text-slate-500">
                {session.profile?.role === "admin"
                  ? "Phạm vi thao tác được giới hạn trong chi nhánh được Superadmin phân công"
                  : "Múi giờ chuẩn: Asia/Ho_Chi_Minh · Tiền tệ: VND"}
              </p>
            </div>
            <div className="flex items-center gap-2 lg:hidden">
              <Link
                href="/m"
                className="rounded-lg bg-[#E11D2E] px-3 py-1.5 text-xs font-semibold text-white"
              >
                Mobile Web
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
              >
                Thoát
              </button>
            </div>
          </div>

          {/* Thanh điều hướng nhanh trên Tablet / Mobile */}
          <nav
            aria-label="Điều hướng quản trị thu gọn"
            className="mt-3 flex gap-1.5 overflow-x-auto pb-1 lg:hidden"
          >
            {visibleNav.map((item) => {
              const active =
                item.href === "/admin"
                  ? pathname === "/admin"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    active
                      ? "bg-[#E11D2E] text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </header>

        <main className="flex-1 p-5 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
