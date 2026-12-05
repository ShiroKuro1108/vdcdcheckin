"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { EmployeeSummary, UserProfile } from "@chamcong/shared";

export interface MobileSessionState {
  loading: boolean;
  profile: UserProfile | null;
  employee: EmployeeSummary | null;
  allowedBranchIds: string[];
  error: string | null;
}

export function useMobileSession(): MobileSessionState {
  const router = useRouter();
  const [state, setState] = useState<MobileSessionState>({
    loading: true,
    profile: null,
    employee: null,
    allowedBranchIds: [],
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
          allowedBranchIds?: string[];
        };

        if (data.code === "MUST_CHANGE_PASSWORD" || data.profile?.must_change_password) {
          router.replace("/m/change-password");
          return;
        }

        if (!res.ok || !data.ok) {
          if (active) {
            setState({
              loading: false,
              profile: null,
              employee: null,
              allowedBranchIds: [],
              error: data.error || "Không thể tải hồ sơ người dùng.",
            });
          }
          return;
        }

        if (active) {
          setState({
            loading: false,
            profile: data.profile ?? null,
            employee: data.employee ?? null,
            allowedBranchIds: data.allowedBranchIds ?? [],
            error: null,
          });
        }
      } catch {
        if (active) {
          setState({
            loading: false,
            profile: null,
            employee: null,
            allowedBranchIds: [],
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
