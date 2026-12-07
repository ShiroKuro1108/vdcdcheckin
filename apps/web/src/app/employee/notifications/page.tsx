"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellRing, CheckCheck } from "lucide-react";
import { MobileShell } from "@/components/mobile/mobile-shell";
import { useOptionalEmployeePortal } from "@/components/providers/session-providers";
import { AlertBanner, Button, EmptyState, LoadingState, Surface } from "@/components/ui";
import { useMobileSession } from "@/lib/mobile/use-mobile-session";
import { enableBrowserWebPush } from "@/lib/mobile/web-push";

interface NotificationRow {
  id: string;
  event_type: string;
  title: string;
  body: string;
  target_url: string | null;
  is_read: boolean;
  created_at: string;
}

function formatRelativeTime(iso: string) {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "Vừa xong";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} phút trước`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} ngày trước`;
  const months = Math.floor(days / 30);
  return `${months} tháng trước`;
}

export default function MobileNotificationsPage() {
  const router = useRouter();
  const session = useMobileSession();
  const portal = useOptionalEmployeePortal();

  const [localItems, setLocalItems] = useState<NotificationRow[]>([]);
  const [localUnreadCount, setLocalUnreadCount] = useState(0);
  const [localLoading, setLocalLoading] = useState(!portal);
  const [markingAll, setMarkingAll] = useState(false);
  const [pushMessage, setPushMessage] = useState<string | null>(null);

  const items = portal ? portal.notifications : localItems;
  const unreadCount = portal ? portal.unreadCount : localUnreadCount;
  const loading = portal ? portal.notificationsLoading : localLoading;

  useEffect(() => {
    if (portal) {
      void portal.refreshNotifications();
      return;
    }
    let active = true;
    async function init() {
      try {
        const res = await fetch("/api/v1/notifications");
        if (!active) return;
        if (res.ok) {
          const json = (await res.json()) as {
            items?: NotificationRow[];
            unreadCount?: number;
          };
          setLocalItems(json.items ?? []);
          setLocalUnreadCount(json.unreadCount ?? 0);
        }
      } finally {
        if (active) setLocalLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleMarkAllRead() {
    setMarkingAll(true);
    try {
      if (portal) {
        await portal.markAllNotificationsRead();
        return;
      }
      const res = await fetch("/api/v1/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
      if (res.ok) {
        setLocalItems((prev) => prev.map((it) => ({ ...it, is_read: true })));
        setLocalUnreadCount(0);
      }
    } finally {
      setMarkingAll(false);
    }
  }

  async function handleOpenNotification(item: NotificationRow) {
    if (!item.is_read) {
      if (portal) {
        await portal.markNotificationRead(item.id);
      } else {
        await fetch("/api/v1/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id }),
        });
        setLocalItems((prev) =>
          prev.map((it) => (it.id === item.id ? { ...it, is_read: true } : it)),
        );
        setLocalUnreadCount((c) => Math.max(0, c - 1));
      }
    }
    if (item.target_url) {
      router.push(item.target_url);
    }
  }

  async function handleEnablePush() {
    const res = await enableBrowserWebPush();
    setPushMessage(res.message);
  }

  if (session.loading || loading) {
    return (
      <MobileShell activeSubTab="notifications" breadcrumb="Thông báo">
        <LoadingState label="Đang tải thông báo..." />
      </MobileShell>
    );
  }

  if (session.error || !session.employee) {
    return (
      <MobileShell activeSubTab="notifications" breadcrumb="Thông báo">
        <AlertBanner
          tone="error"
          message={session.error || "Tài khoản chưa liên kết hồ sơ nhân sự."}
        />
      </MobileShell>
    );
  }

  return (
    <MobileShell
      employeeName={session.employee.full_name}
      employeeCode={session.employee.employee_code}
      breadcrumb="Chấm công / Thông báo"
      activeSubTab="notifications"
      hideMobileDefaultHeader
    >
      {/* Mobile Curved Red Header matching Screenshot 13 */}
      <div className="relative overflow-hidden rounded-b-[24px] bg-[#d71920] px-4 py-4 text-center text-white shadow-sm lg:hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -right-10 h-32 w-32 rounded-full bg-white/10"
        />
        <h1 className="relative text-base font-bold text-white">Thông báo</h1>
        {unreadCount > 0 && (
          <p className="relative mt-0.5 text-xs text-white/85">
            {unreadCount} thông báo chưa đọc
          </p>
        )}
      </div>

      <div className="mx-auto max-w-4xl space-y-3 px-3.5 pt-3.5 pb-6 lg:px-0 lg:pt-0">
        {/* Desktop Header */}
        <div className="hidden lg:flex lg:items-center lg:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Thông báo</h1>
            <p className="mt-1 text-xs text-slate-500">
              Cập nhật duyệt đơn, nhắc nhở chấm công và thông tin từ HR
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={handleEnablePush}>
              <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
              Bật Web Push
            </Button>
            {unreadCount > 0 && (
              <Button variant="primary" size="sm" loading={markingAll} onClick={handleMarkAllRead}>
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Đánh dấu đã đọc hết ({unreadCount})
              </Button>
            )}
          </div>
        </div>

        {/* Mobile Actions Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 lg:hidden">
          <Button variant="secondary" size="sm" onClick={handleEnablePush}>
            <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
            Thông báo đẩy
          </Button>
          {unreadCount > 0 && (
            <Button variant="ghost" size="sm" loading={markingAll} onClick={handleMarkAllRead}>
              <CheckCheck className="h-3.5 w-3.5 text-[#d71920]" aria-hidden="true" />
              <span className="text-[#d71920]">Đọc tất cả</span>
            </Button>
          )}
        </div>

        {pushMessage && <AlertBanner tone="info" message={pushMessage} />}

        {items.length === 0 ? (
          <Surface padding="lg">
            <EmptyState
              icon={Bell}
              title="Chưa có thông báo"
              description="Các thông báo duyệt đơn nghỉ phép, OT, giải trình và nhắc nhở ca làm việc sẽ hiển thị tại đây."
            />
          </Surface>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
            <div className="divide-y divide-slate-100">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleOpenNotification(item)}
                  className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50/80 ${
                    item.is_read ? "bg-white" : "bg-[#fff6f6]"
                  }`}
                >
                  <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100/75 text-[#d71920]">
                    <Bell className="h-4.5 w-4.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold text-slate-900">{item.title}</p>
                      {!item.is_read && (
                        <span
                          aria-label="Chưa đọc"
                          className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#d71920]"
                        />
                      )}
                    </div>
                    <p className="mt-0.5 text-xs leading-5 text-slate-600">{item.body}</p>
                    <p className="mt-1 text-[11px] font-medium text-slate-400">
                      {formatRelativeTime(item.created_at)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </MobileShell>
  );
}
