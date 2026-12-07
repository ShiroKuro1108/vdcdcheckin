"use client";

import { useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { EmployeeSummary, UserProfile } from "@chamcong/shared";
import {
  EmployeePortalContext,
  type EmployeeOrgInfo,
  type MobileSessionState,
} from "@/components/providers/session-providers";
import { syncCacheUser } from "@/lib/client-cache";

export type { EmployeeOrgInfo, MobileSessionState };

export function useMobileSession(): MobileSessionState {
  const provided = useContext(EmployeePortalContext);
  const router = useRouter();
  const [state, setState] = useState<MobileSessionState>({
    loading: !provided,
    profile: null,
    employee: null,
    employeeOrg: null,
    allowedBranchIds: [],
    error: null,
  });

  useEffect(() => {
    if (provided) return;
    let active = true;

    async function load() {
      try {
        const res = await fetch("/api/v1/auth/me");
        if (res.status === 401) {
          router.replace("/login");
          return;
        }

        const data = (await res.json()) as {
          ok?: boolean;
          code?: string;
          error?: string;
          profile?: UserProfile;
          employee?: EmployeeSummary | null;
          employeeOrg?: EmployeeOrgInfo | null;
          allowedBranchIds?: string[];
        };

        if (data.code === "MUST_CHANGE_PASSWORD" || data.profile?.must_change_password) {
          router.replace("/change-password");
          return;
        }

        if (!res.ok || !data.ok) {
          if (active) {
            setState({
              loading: false,
              profile: null,
              employee: null,
              employeeOrg: null,
              allowedBranchIds: [],
              error: data.error || "Không thể tải hồ sơ người dùng.",
            });
          }
          return;
        }

        if (data.profile?.id) {
          syncCacheUser(data.profile.id);
        }

        if (active) {
          setState({
            loading: false,
            profile: data.profile ?? null,
            employee: data.employee ?? null,
            employeeOrg: data.employeeOrg ?? null,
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
            employeeOrg: null,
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
  }, [provided, router]);

  return provided ? provided.session : state;
}
