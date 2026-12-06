"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CalendarDays,
  Clock,
  FileSpreadsheet,
  LogOut,
  MapPin,
  UserRound,
} from "lucide-react";
import { AlertBanner, Button, EmptyState, Modal } from "@/components/ui";
import { ConfirmDialog } from "@/components/ui";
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
  children: React.ReactNode;
}

export function MobileShell({
  employeeName,
  employeeCode,
  children,
}: MobileShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const logoutConfirmRef = useRef<HTMLDialogElement>(null);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  async function loadNotifications() {
    try {
      const res = await fetch("/api/v1/notifications");
      if (!res.ok) return;
      const data = (await res.json()) as {
        items?: NotificationItem[];
        unreadCount?: number;
      };
      setNotifications(data.items ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } catch {
      // Offline mode
    }
  }

  useEffect(() => {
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
          setNotifications(data.items ?? []);
          setUnreadCount(data.unreadCount ?? 0);
        }
      } catch {
        // Offline mode
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  async function handleMarkAllRead() {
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
      await fetch("/api/v1/auth/logout", { method: "POST" });
      router.replace("/m/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const tabs = [
    { href: "/m", label: "Chấm công", icon: MapPin, active: pathname === "/m" },
    {
      href: "/m/history",
      label: "Lịch sử",
      icon: Clock,
      active: pathname.startsWith("/m/history"),
    },
    {
      href: "/m/leaves",
      label: "Đơn từ",
      icon: CalendarDays,
      active: pathname.startsWith("/m/leaves"),
    },
    {
      href: "/m/payroll",
      label: "Lương",
      icon: FileSpreadsheet,
      active: pathname.startsWith("/m/payroll"),
    },
    {
      href: "/m/profile",
      label: "Cá nhân",
      icon: UserRound,
      active: pathname.startsWith("/m/profile"),
    },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-[#f8fafc]">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-slate-900">
              {employeeName || "Cổng Nhân viên"}
            </p>
            <p className="truncate text-xs text-slate-500">
              {employeeCode ? `Mã NV: ${employeeCode}` : "Chấm công trực tuyến"}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              aria-label={`Mở thông báo${unreadCount > 0 ? ` (${unreadCount} chưa đọc)` : ""}`}
              onClick={() => {
                void loadNotifications();
                dialogRef.current?.showModal();
              }}
              className="relative flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#dc2626] px-1 text-[10px] font-bold text-white tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              aria-label="Đăng xuất tài khoản"
              onClick={() => logoutConfirmRef.current?.showModal()}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 px-4 py-4 pb-24">{children}</main>

      <nav
        aria-label="Điều hướng nhân viên"
        className="fixed bottom-0 left-1/2 z-20 grid w-full max-w-md -translate-x-1/2 grid-cols-5 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={tab.active ? "page" : undefined}
              className={`relative flex min-h-14 flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold transition-colors ${
                tab.active
                  ? "text-[#dc2626]"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              {tab.active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 h-0.5 w-8 -translate-x-1/2 rounded-b-full bg-[#dc2626]"
                />
              )}
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span className="truncate">{tab.label}</span>
            </Link>
          );
        })}
      </nav>

      <Modal
        dialogRef={dialogRef}
        titleId="notif-dialog-title"
        title="Thông báo & Cảnh báo"
        subtitle="Cập nhật duyệt đơn và nhắc nhở ca làm việc"
        maxWidth="max-w-sm"
      >
        <div className="space-y-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <Button
              variant="dark"
              size="sm"
              className="w-full"
              onClick={handleEnablePush}
            >
              Bật thông báo đẩy trên thiết bị
            </Button>
            {pushMessage && (
              <div className="mt-2">
                <AlertBanner tone="info" message={pushMessage} />
              </div>
            )}
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">
              Danh sách thông báo ({notifications.length})
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="min-h-9 px-2 text-xs font-semibold text-[#dc2626] hover:underline"
              >
                Đánh dấu đã đọc hết
              </button>
            )}
          </div>

          <div className="max-h-64 space-y-2 overflow-y-auto">
            {notifications.length === 0 ? (
              <EmptyState
                title="Chưa có thông báo mới"
                description="Mọi phản hồi về đơn từ hoặc chấm công sẽ xuất hiện tại đây."
              />
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-lg border p-3 text-xs ${
                    n.is_read
                      ? "border-slate-200 bg-white text-slate-600"
                      : "border-red-200 bg-red-50 text-slate-900"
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
        description="Bạn có chắc chắn muốn đăng xuất khỏi tài khoản chấm công trên thiết bị này?"
        confirmLabel="Đăng xuất"
        danger
        loading={loggingOut}
        onConfirm={handleLogout}
      />
    </div>
  );
}
