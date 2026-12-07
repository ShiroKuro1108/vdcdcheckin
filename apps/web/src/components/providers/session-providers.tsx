"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { EmployeeSummary, UserProfile } from "@chamcong/shared";
import type { AuthMePayload } from "@/lib/auth/session-payload";
import { syncCacheUser } from "@/lib/client-cache";

export interface BranchBadge {
  id: string;
  code: string;
  name: string;
}

export interface AdminSessionState {
  loading: boolean;
  profile: UserProfile | null;
  employee: EmployeeSummary | null;
  adminBranchIds: string[];
  adminBranches: BranchBadge[];
  forbidden: boolean;
  error: string | null;
}

export const AdminSessionContext = createContext<AdminSessionState | null>(null);

export function AdminSessionProvider({
  initialAuth,
  initialError = null,
  children,
}: {
  initialAuth?: AuthMePayload | null;
  initialError?: string | null;
  children: React.ReactNode;
}) {
  const value = useMemo<AdminSessionState>(() => {
    if (initialError) {
      syncCacheUser(null);
      return {
        loading: false,
        profile: null,
        employee: null,
        adminBranchIds: [],
        adminBranches: [],
        forbidden: false,
        error: initialError,
      };
    }

    if (!initialAuth) {
      return {
        loading: true,
        profile: null,
        employee: null,
        adminBranchIds: [],
        adminBranches: [],
        forbidden: false,
        error: null,
      };
    }

    syncCacheUser(initialAuth.profile.id);
    if (initialAuth.profile.role === "employee") {
      return {
        loading: false,
        profile: initialAuth.profile,
        employee: initialAuth.employee ?? null,
        adminBranchIds: [],
        adminBranches: [],
        forbidden: true,
        error: null,
      };
    }

    return {
      loading: false,
      profile: initialAuth.profile,
      employee: initialAuth.employee ?? null,
      adminBranchIds: initialAuth.adminBranchIds ?? [],
      adminBranches: initialAuth.adminBranches ?? [],
      forbidden: false,
      error: null,
    };
  }, [initialAuth, initialError]);

  return (
    <AdminSessionContext.Provider value={value}>
      {children}
    </AdminSessionContext.Provider>
  );
}

export interface EmployeeOrgInfo {
  branchName: string | null;
  departmentName: string | null;
  shiftName: string | null;
  shiftWindow: string | null;
}

export interface SharedNotificationItem {
  id: string;
  event_type: string;
  title: string;
  body: string;
  target_url: string | null;
  is_read: boolean;
  created_at: string;
}

export interface MobileSessionState {
  loading: boolean;
  profile: UserProfile | null;
  employee: EmployeeSummary | null;
  employeeOrg: EmployeeOrgInfo | null;
  allowedBranchIds: string[];
  error: string | null;
}

export interface EmployeePortalContextValue {
  session: MobileSessionState;
  notifications: SharedNotificationItem[];
  unreadCount: number;
  notificationsLoading: boolean;
  refreshNotifications: () => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
}

export const EmployeePortalContext =
  createContext<EmployeePortalContextValue | null>(null);

export function EmployeeSessionProvider({
  initialAuth,
  initialError = null,
  children,
}: {
  initialAuth?: AuthMePayload | null;
  initialError?: string | null;
  children: React.ReactNode;
}) {
  const session = useMemo<MobileSessionState>(() => {
    if (initialError) {
      syncCacheUser(null);
      return {
        loading: false,
        profile: null,
        employee: null,
        employeeOrg: null,
        allowedBranchIds: [],
        error: initialError,
      };
    }

    if (!initialAuth) {
      return {
        loading: true,
        profile: null,
        employee: null,
        employeeOrg: null,
        allowedBranchIds: [],
        error: null,
      };
    }

    syncCacheUser(initialAuth.profile.id);
    return {
      loading: false,
      profile: initialAuth.profile,
      employee: initialAuth.employee ?? null,
      employeeOrg: initialAuth.employeeOrg ?? null,
      allowedBranchIds: initialAuth.allowedBranchIds ?? [],
      error: null,
    };
  }, [initialAuth, initialError]);

  const [notifications, setNotifications] = useState<SharedNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsLoading, setNotificationsLoading] = useState(Boolean(initialAuth));

  const refreshNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/notifications");
      if (!res.ok) return;
      const data = (await res.json()) as {
        items?: SharedNotificationItem[];
        unreadCount?: number;
      };
      setNotifications(data.items ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } catch {
      // Offline fallback
    } finally {
      setNotificationsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!initialAuth) return;
    let active = true;
    fetch("/api/v1/notifications")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: { items?: SharedNotificationItem[]; unreadCount?: number } | null,
        ) => {
          if (!active || !data) return;
          setNotifications(data.items ?? []);
          setUnreadCount(data.unreadCount ?? 0);
        },
      )
      .catch(() => {
        // Offline fallback
      })
      .finally(() => {
        if (active) setNotificationsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [initialAuth]);

  const markAllNotificationsRead = useCallback(async () => {
    const res = await fetch("/api/v1/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    if (res.ok) {
      setNotifications((prev) => prev.map((it) => ({ ...it, is_read: true })));
      setUnreadCount(0);
    }
  }, []);

  const markNotificationRead = useCallback(async (id: string) => {
    const res = await fetch("/api/v1/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      setNotifications((prev) =>
        prev.map((it) => (it.id === id ? { ...it, is_read: true } : it)),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    }
  }, []);

  const ctxValue = useMemo<EmployeePortalContextValue>(
    () => ({
      session,
      notifications,
      unreadCount,
      notificationsLoading,
      refreshNotifications,
      markAllNotificationsRead,
      markNotificationRead,
    }),
    [
      session,
      notifications,
      unreadCount,
      notificationsLoading,
      refreshNotifications,
      markAllNotificationsRead,
      markNotificationRead,
    ],
  );

  return (
    <EmployeePortalContext.Provider value={ctxValue}>
      {children}
    </EmployeePortalContext.Provider>
  );
}

export function useOptionalEmployeePortal() {
  return useContext(EmployeePortalContext);
}
