"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Building2,
  Crown,
  LogOut,
  Settings2,
  ShieldAlert,
  Smartphone,
  Users,
} from "lucide-react";
import { VdcdLogo } from "@/components/vdcd-logo";
import { useAdminSession } from "@/lib/admin/use-admin-session";

const SUPERADMIN_NAV = [
  { href: "/superadmin", label: "Tổng quan & Tài khoản Admin", icon: Users },
  {
    href: "/superadmin/organization",
    label: "Chi nhánh & Cấu hình chung",
    icon: Settings2,
  },
  { href: "/superadmin/logs", label: "Log hệ thống & Bảo trì", icon: Activity },
];

export function SuperadminShell({ children }: { children: React.ReactNode }) {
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
        Đang tải cổng Superadmin hệ thống...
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

  if (session.profile?.role !== "superadmin") {
    const isBranchAdminOrMgr =
      session.profile?.role === "admin" || session.profile?.role === "manager";
    return (
      <div className="vdcd-tech-surface flex min-h-dvh items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <VdcdLogo compact />
          <div className="mx-auto mt-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-[#E11D2E]">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-3 text-lg font-bold text-slate-900">
            Khu vực dành riêng cho Superadmin
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Chỉ tài khoản Superadmin mới có quyền cấp tài khoản Admin chi nhánh, chỉnh sửa
            cấu hình toàn hệ thống và xem nhật ký bảo trì.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {isBranchAdminOrMgr ? (
              <Link
                href="/admin"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white"
              >
                <Building2 className="h-4 w-4" aria-hidden="true" />
                Về Cổng Chi nhánh (/admin)
              </Link>
            ) : (
              <Link
                href="/m"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#E11D2E] px-5 text-sm font-semibold text-white"
              >
                <Smartphone className="h-4 w-4" aria-hidden="true" />
                Về Mobile Web (/m)
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh bg-[#f4f7fb]">
      <aside className="hidden w-72 shrink-0 flex-col border-r border-slate-200 bg-slate-950 text-slate-100 lg:flex">
        <div className="border-b border-slate-800 px-5 py-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E11D2E] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
              <Crown className="h-3 w-3" aria-hidden="true" />
              Superadmin
            </span>
            <span className="text-[11px] font-semibold text-slate-400">Multi-Branch</span>
          </div>
          <p className="mt-2.5 text-sm font-bold text-white">
            Điều hành Hệ thống Chấm công
          </p>
          <p className="text-xs text-slate-400">
            Cấp Admin chi nhánh · Danh mục chung · Bảo trì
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
                className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  active
                    ? "bg-[#E11D2E] text-white"
                    : "text-slate-300 hover:bg-slate-900 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <div className="pt-4">
            <p className="px-3.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Vận hành đa chi nhánh
            </p>
            <Link
              href="/admin"
              className="mt-1.5 flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-sky-300 hover:bg-slate-900"
            >
              <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Xem cổng Chi nhánh (/admin)</span>
            </Link>
          </div>
        </nav>

        <div className="space-y-2 border-t border-slate-800 p-4">
          <div className="rounded-xl bg-slate-900 px-3 py-2 text-xs">
            <p className="font-bold text-white">
              {session.employee?.full_name || session.profile.email}
            </p>
            <p className="text-[11px] uppercase text-red-400">
              Vai trò: SUPERADMIN
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/m"
              className="flex-1 rounded-lg border border-slate-700 px-3 py-2 text-center text-xs font-semibold text-slate-300 hover:bg-slate-900"
            >
              Mobile Web
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center justify-center rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-900"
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
                Trung tâm Quản trị Hệ thống (Superadmin Console)
              </h1>
              <p className="text-xs text-slate-500">
                Quản lý tập trung nhiều chi nhánh / doanh nghiệp · Chỉ Superadmin mới cấp được tài khoản Admin
              </p>
            </div>
            <div className="flex items-center gap-2 lg:hidden">
              <Link
                href="/admin"
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
              >
                Cổng Admin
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

          <nav
            aria-label="Điều hướng Superadmin thu gọn"
            className="mt-3 flex gap-1.5 overflow-x-auto pb-1 lg:hidden"
          >
            {SUPERADMIN_NAV.map((item) => {
              const active =
                item.href === "/superadmin"
                  ? pathname === "/superadmin"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    active ? "bg-[#E11D2E] text-white" : "bg-slate-100 text-slate-700"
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
