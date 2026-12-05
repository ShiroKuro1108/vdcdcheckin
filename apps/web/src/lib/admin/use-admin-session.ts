"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { EmployeeSummary, UserProfile } from "@chamcong/shared";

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

export function useAdminSession(): AdminSessionState {
  const router = useRouter();
  const [state, setState] = useState<AdminSessionState>({
    loading: true,
    profile: null,
    employee: null,
    adminBranchIds: [],
    adminBranches: [],
    forbidden: false,
    error: null,
  });

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const res = await fetch("/api/v1/auth/me");
        if (res.status === 401) {
          router.replace("/m/login");
          return;
        }

        const data = (await res.json()) as {
          ok?: boolean;
          code?: string;
          error?: string;
          profile?: UserProfile;
          employee?: EmployeeSummary | null;
          adminBranchIds?: string[];
          adminBranches?: BranchBadge[];
        };

        if (data.code === "MUST_CHANGE_PASSWORD" || data.profile?.must_change_password) {
          router.replace("/m/change-password");
          return;
        }

        if (!res.ok || !data.ok || !data.profile) {
          if (active) {
            setState({
              loading: false,
              profile: null,
              employee: null,
              adminBranchIds: [],
              adminBranches: [],
              forbidden: false,
              error: data.error || "Không thể xác thực phiên quản trị.",
            });
          }
          return;
        }

        if (data.profile.role === "employee") {
          if (active) {
            setState({
              loading: false,
              profile: data.profile,
              employee: data.employee ?? null,
              adminBranchIds: [],
              adminBranches: [],
              forbidden: true,
              error: null,
            });
          }
          return;
        }

        if (active) {
          setState({
            loading: false,
            profile: data.profile,
            employee: data.employee ?? null,
            adminBranchIds: data.adminBranchIds ?? [],
            adminBranches: data.adminBranches ?? [],
            forbidden: false,
            error: null,
          });
        }
      } catch {
        if (active) {
          setState({
            loading: false,
            profile: null,
            employee: null,
            adminBranchIds: [],
            adminBranches: [],
            forbidden: false,
            error: "Lỗi kết nối mạng.",
          });
        }
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [router]);

  return state;
}
