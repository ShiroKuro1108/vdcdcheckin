"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileCheck2,
  FilePlus2,
  FileSpreadsheet,
  Home,
  Laptop,
  LogOut,
  MapPin,
  PanelLeft,
  UserRound,
} from "lucide-react";
import { AlertBanner, Button, ConfirmDialog, EmptyState, Modal } from "@/components/ui";
import { useOptionalEmployeePortal } from "@/components/providers/session-providers";
import { clearClientCache } from "@/lib/client-cache";
import { enableBrowserWebPush } from "@/lib/mobile/web-push";

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

interface MobileShellProps {
  employeeName?: string;
  employeeCode?: string;
  breadcrumb?: string;
  activeSubTab?: string;
  hideMobileDefaultHeader?: boolean;
  children: React.ReactNode;
}

function getVietnameseTodayLabel(): string {
  const parts = new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(new Date());
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const year = parts.find((p) => p.type === "year")?.value ?? "";
  const cap = weekday.charAt(0).toUpperCase() + weekday.slice(1);
  return `${cap}, ${day}/${month}/${year}`;
}

export function MobileShell({
  employeeName,
  employeeCode,
  breadcrumb = "Chấm công",
  activeSubTab,
  hideMobileDefaultHeader = false,
  children,
}: MobileShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const logoutConfirmRef = useRef<HTMLDialogElement>(null);

  const portal = useOptionalEmployeePortal();
  const [localNotifications, setLocalNotifications] = useState<NotificationItem[]>([]);
  const [localUnreadCount, setLocalUnreadCount] = useState(0);
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [sidebarGroupOpen, setSidebarGroupOpen] = useState(true);

  const notifications = portal ? portal.notifications : localNotifications;
  const unreadCount = portal ? portal.unreadCount : localUnreadCount;

  const todayLabel = useMemo(() => getVietnameseTodayLabel(), []);
  const initialChar = (employeeName || "N").trim().charAt(0).toUpperCase();

  async function loadNotifications() {
    if (portal) {
      await portal.refreshNotifications();
      return;
    }
    try {
      const res = await fetch("/api/v1/notifications");
      if (!res.ok) return;
      const data = (await res.json()) as {
        items?: NotificationItem[];
        unreadCount?: number;
      };
      setLocalNotifications(data.items ?? []);
      setLocalUnreadCount(data.unreadCount ?? 0);
    } catch {
      // Offline fallback
    }
  }

  useEffect(() => {
    if (portal) return;
    let active = true;
    async function init() {
      try {
        const res = await fetch("/api/v1/notifications");
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          items?: NotificationItem[];
          unreadCount?: number;
        };
        if (active) {
          setLocalNotifications(data.items ?? []);
          setLocalUnreadCount(data.unreadCount ?? 0);
        }
      } catch {
        // Offline fallback
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [portal]);

  async function handleMarkAllRead() {
    if (portal) {
      await portal.markAllNotificationsRead();
      return;
    }
    await fetch("/api/v1/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    await loadNotifications();
  }

  async function handleEnablePush() {
    const res = await enableBrowserWebPush();
    setPushMessage(res.message);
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

  const desktopNavItems = [
    {
      href: "/employee",
      label: "Chấm công",
      icon: Home,
      active: pathname === "/employee" || pathname.startsWith("/employee/checkin"),
    },
    {
      href: "/employee/schedule",
      label: "Lịch làm việc",
      icon: CalendarDays,
      active: pathname.startsWith("/employee/schedule"),
    },
    {
      href: "/employee/leave-requests",
      label: "Đơn xin nghỉ",
      icon: FilePlus2,
      active:
        pathname.startsWith("/employee/leave-requests") ||
        (pathname.startsWith("/employee/requests") && (!activeSubTab || activeSubTab === "leave")),
    },
    {
      href: "/employee/online-requests",
      label: "Đơn đăng ký làm online",
      icon: Laptop,
      active: pathname.startsWith("/employee/online-requests"),
    },
    {
      href: "/employee/overtimes",
      label: "Đơn đăng ký tăng ca",
      icon: Clock,
      active: pathname.startsWith("/employee/overtimes"),
    },
    {
      href: "/employee/explanations",
      label: "Đơn giải trình",
      icon: FileCheck2,
      active: pathname.startsWith("/employee/explanations"),
    },
    {
      href: "/employee/payroll",
      label: "Phiếu lương",
      icon: FileSpreadsheet,
      active: pathname.startsWith("/employee/payroll"),
    },
    {
      href: "/employee/profile",
      label: "Tài khoản cá nhân",
      icon: UserRound,
      active: pathname.startsWith("/employee/profile"),
    },
  ];

  const mobileTabs = [
    {
      href: "/employee",
      label: "Trang chủ",
      icon: Home,
      active: pathname === "/employee",
      center: false,
    },
    {
      href: "/employee/requests",
      label: "Đơn từ",
      icon: FilePlus2,
      active:
        pathname.startsWith("/employee/requests") ||
        pathname.startsWith("/employee/leave-requests") ||
        pathname.startsWith("/employee/online-requests") ||
        pathname.startsWith("/employee/overtimes") ||
        pathname.startsWith("/employee/explanations"),
      center: false,
    },
    {
      href: "/employee/checkin",
      label: "Chấm công",
      icon: CheckCircle2,
      active: pathname.startsWith("/employee/checkin"),
      center: true,
    },
    {
      href: "/employee/notifications",
      label: "Thông báo",
      icon: Bell,
      active: pathname.startsWith("/employee/notifications"),
      center: false,
    },
    {
      href: "/employee/profile",
      label: "Tài khoản",
      icon: UserRound,
      active: pathname.startsWith("/employee/profile"),
      center: false,
    },
  ];

  return (
    <div className="flex min-h-dvh w-full bg-[#f8f9fb]">
      {/* DESKTOP SIDEBAR (VDCD HRIS STYLE) */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-14 items-center gap-2 border-b border-slate-100 px-5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#d71920]" aria-hidden="true" />
          <span className="text-sm font-extrabold tracking-tight text-slate-900">
            Cổng Nhân sự
          </span>
        </div>

        <nav aria-label="Menu nhân viên" className="flex-1 overflow-y-auto px-3 py-3">
          <button
            type="button"
            onClick={() => setSidebarGroupOpen((v) => !v)}
            className="flex w-full items-center justify-between px-2.5 py-2 text-xs font-bold text-[#d71920]"
          >
            <span>Chấm công</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${
                sidebarGroupOpen ? "" : "-rotate-90"
              }`}
              aria-hidden="true"
            />
          </button>

          {sidebarGroupOpen && (
            <div className="mt-1 space-y-1">
              {desktopNavItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={item.active ? "page" : undefined}
                    className={`flex min-h-10 items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] transition-colors ${
                      item.active
                        ? "bg-[#fef2f2] font-semibold text-[#d71920]"
                        : "font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </nav>

        <div className="border-t border-slate-100 p-3">
          <Link
            href="/"
            className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#d71920] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#b91c1c]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Quay lại
          </Link>
        </div>
      </aside>

      {/* RIGHT SHELL */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* DESKTOP TOPBAR (VDCD HRIS STYLE) */}
        <header className="hidden h-14 items-center justify-between border-b border-slate-200 bg-white px-6 lg:flex">
          <div className="flex items-center gap-3 text-xs">
            <PanelLeft className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <div className="flex items-center gap-1.5 text-slate-500">
              <Link href="/employee" className="hover:text-slate-900">
                Chấm công
              </Link>
              <span>/</span>
              <span className="font-semibold text-slate-800">{breadcrumb}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
              <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              {todayLabel}
            </span>

            <button
              type="button"
              aria-label="Mở thông báo"
              onClick={() => {
                void loadNotifications();
                dialogRef.current?.showModal();
              }}
              className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-[#d71920]" />
              )}
            </button>

            <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 py-1 pr-3 pl-1.5 text-xs">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-sky-100 font-bold text-sky-700">
                {initialChar}
              </span>
              <div className="leading-tight">
                <p className="font-semibold text-slate-900">
                  {employeeName || "Nhân viên"}
                </p>
                {employeeCode && (
                  <p className="font-mono-tabular text-[10px] text-slate-500">
                    {employeeCode}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => logoutConfirmRef.current?.showModal()}
              aria-label="Đăng xuất"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* MOBILE DEFAULT HEADER (khi trang con không tự render header cong đỏ) */}
        {!hideMobileDefaultHeader && (
          <header className="sticky top-0 z-20 mx-auto flex w-full max-w-md items-center justify-between bg-[#d71920] px-4 py-3.5 text-white rounded-b-[20px] lg:hidden">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-red-100">{todayLabel}</p>
              <h1 className="truncate text-base font-bold text-white">{breadcrumb}</h1>
            </div>
            <Link
              href="/employee/notifications"
              aria-label="Thông báo"
              className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full border-2 border-[#d71920] bg-white" />
              )}
            </Link>
          </header>
        )}

        {/* MAIN CONTENT AREA */}
        <main className="mx-auto w-full max-w-md flex-1 pb-24 lg:mx-0 lg:max-w-7xl lg:px-6 lg:py-6">
          {children}
        </main>
      </div>

      {/* MOBILE FLOATING-CENTER BOTTOM TAB BAR (VDCD HRIS MOBILE STYLE) */}
      <nav
        aria-label="Điều hướng nhân viên"
        className="fixed bottom-0 left-1/2 z-30 grid w-full max-w-md -translate-x-1/2 grid-cols-5 items-end border-t border-slate-200 bg-white px-1 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-2px_10px_rgba(15,23,42,0.06)] lg:hidden"
      >
        {mobileTabs.map((tab) => {
          const Icon = tab.icon;
          if (tab.center) {
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={tab.active ? "page" : undefined}
                className="flex flex-col items-center justify-end gap-1 pb-0.5 text-[11px] font-semibold text-[#d71920]"
              >
                <span className="-mt-6 flex h-13 w-13 items-center justify-center rounded-full bg-[#d71920] text-white shadow-md ring-4 ring-white transition-transform active:scale-95">
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <span>{tab.label}</span>
              </Link>
            );
          }

          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={tab.active ? "page" : undefined}
              className={`relative flex min-h-11 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                tab.active ? "text-[#d71920]" : "text-slate-500 hover:text-slate-900"
              }`}
            >
              <div className="relative">
                <Icon className="h-5 w-5" aria-hidden="true" />
                {tab.href === "/employee/notifications" && unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-[#d71920]" />
                )}
              </div>
              <span className="truncate">{tab.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* DESKTOP NOTIFICATION MODAL */}
      <Modal
        dialogRef={dialogRef}
        titleId="notif-dialog-title"
        title="Thông báo & Nhắc nhở"
        maxWidth="max-w-sm"
      >
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <Button variant="dark" size="sm" className="w-full" onClick={handleEnablePush}>
              Bật thông báo đẩy trên trình duyệt
            </Button>
            {pushMessage && (
              <div className="mt-2">
                <AlertBanner tone="info" message={pushMessage} />
              </div>
            )}
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">
              Thông báo ({notifications.length})
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="text-xs font-semibold text-[#d71920] hover:underline"
              >
                Đánh dấu đã đọc hết
              </button>
            )}
          </div>

          <div className="max-h-64 space-y-2 overflow-y-auto">
            {notifications.length === 0 ? (
              <EmptyState title="Chưa có thông báo mới" />
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-xl border p-3 text-xs ${
                    n.is_read
                      ? "border-slate-200 bg-white text-slate-600"
                      : "border-red-200 bg-red-50/50 text-slate-900"
                  }`}
                >
                  <p className="font-semibold text-slate-900">{n.title}</p>
                  <p className="mt-1 leading-5">{n.body}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        dialogRef={logoutConfirmRef}
        titleId="mobile-logout-title"
        title="Xác nhận đăng xuất"
        description="Bạn có chắc chắn muốn đăng xuất khỏi tài khoản trên thiết bị này?"
        confirmLabel="Đăng xuất"
        danger
        loading={loggingOut}
        onConfirm={handleLogout}
      />
    </div>
  );
}
