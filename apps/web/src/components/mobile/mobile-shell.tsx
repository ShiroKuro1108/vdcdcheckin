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
} from "lucide-react";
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

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pushMessage, setPushMessage] = useState<string | null>(null);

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
      // Bỏ qua khi ngoại tuyến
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
        // Bỏ qua khi ngoại tuyến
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
    await fetch("/api/v1/auth/logout", { method: "POST" });
    router.replace("/m/login");
    router.refresh();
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
      label: "Nghỉ phép",
      icon: CalendarDays,
      active: pathname.startsWith("/m/leaves"),
    },
    {
      href: "/m/payroll",
      label: "Bảng lương",
      icon: FileSpreadsheet,
      active: pathname.startsWith("/m/payroll"),
    },
  ];

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-slate-200/90 bg-white/95 px-4 py-3 backdrop-blur-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-extrabold tracking-tight text-slate-900">
              Chấm Công Doanh Nghiệp
            </p>
            <p className="mt-0.5 text-xs font-medium text-slate-600">
              {employeeName
                ? `${employeeName}${employeeCode ? ` · ${employeeCode}` : ""}`
                : "Mobile Web Chấm công"}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Mở trung tâm thông báo"
              onClick={() => {
                void loadNotifications();
                dialogRef.current?.showModal();
              }}
              className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E11D2E] px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              aria-label="Đăng xuất"
              onClick={handleLogout}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 p-4 pb-24">{children}</main>

      <nav
        aria-label="Điều hướng nhân viên"
        className="fixed bottom-0 left-1/2 z-20 grid w-full max-w-md -translate-x-1/2 grid-cols-4 border-t border-slate-200 bg-white/95 py-2 backdrop-blur-xs"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`flex flex-col items-center gap-1 text-[11px] font-semibold transition ${
                tab.active ? "text-[#E11D2E]" : "text-slate-500 hover:text-slate-900"
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </nav>

      <dialog
        ref={dialogRef}
        aria-labelledby="notif-dialog-title"
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id="notif-dialog-title" className="text-base font-bold text-slate-900">
            Thông báo &amp; Web Push
          </h2>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600"
          >
            Đóng
          </button>
        </div>

        <div className="mt-3 rounded-xl border border-sky-200 bg-sky-50/70 p-3">
          <button
            type="button"
            onClick={handleEnablePush}
            className="min-h-10 w-full rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Bật thông báo đẩy (Web Push VAPID)
          </button>
          {pushMessage && (
            <p role="status" className="mt-2 text-xs text-sky-900">
              {pushMessage}
            </p>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500">
            Gần đây ({notifications.length})
          </span>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="text-xs font-semibold text-[#E11D2E] hover:underline"
            >
              Đánh dấu đã đọc hết
            </button>
          )}
        </div>

        <div className="mt-2 max-h-64 space-y-2 overflow-y-auto">
          {notifications.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              Chưa có thông báo nào.
            </p>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`rounded-xl border p-3 text-xs ${
                  n.is_read
                    ? "border-slate-200 bg-white text-slate-600"
                    : "border-red-200 bg-red-50/40 text-slate-900"
                }`}
              >
                <p className="font-bold">{n.title}</p>
                <p className="mt-1 leading-4">{n.body}</p>
              </div>
            ))
          )}
        </div>
      </dialog>
    </div>
  );
}
