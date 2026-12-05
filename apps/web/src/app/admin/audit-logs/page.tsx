"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatVietnamDateTime } from "@chamcong/shared";
import { useAdminSession } from "@/lib/admin/use-admin-session";

interface AuditRow {
  id: number;
  actor_user_id: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  after_data: unknown;
  metadata: unknown;
  created_at: string;
}

export default function AdminAuditLogsPage() {
  const session = useAdminSession();
  const isSuperadmin = session.profile?.role === "superadmin";
  const [items, setItems] = useState<AuditRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  async function loadLogs(targetPage: number) {
    if (!isSuperadmin) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/admin/audit-logs?page=${targetPage}&pageSize=30`);
      if (res.ok) {
        const json = (await res.json()) as { items?: AuditRow[]; total?: number };
        setItems(json.items ?? []);
        setTotal(json.total ?? 0);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (session.loading) return;
    if (!isSuperadmin) {
      return;
    }
    let active = true;
    async function init() {
      try {
        const res = await fetch("/api/v1/admin/audit-logs?page=1&pageSize=30");
        if (res.ok && active) {
          const json = (await res.json()) as { items?: AuditRow[]; total?: number };
          setItems(json.items ?? []);
          setTotal(json.total ?? 0);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [session.loading, isSuperadmin]);

  if (!session.loading && !isSuperadmin) {
    return (
      <div className="rounded-2xl border border-red-200 bg-white p-6 text-center shadow-xs">
        <h2 className="text-base font-bold text-slate-900">
          Không có quyền xem Nhật ký Hệ thống
        </h2>
        <p className="mt-2 text-xs text-slate-600">
          Chức năng đọc logs hệ thống chỉ dành riêng cho tài khoản Superadmin. Admin chi
          nhánh không được xem nhật ký kiểm toán.
        </p>
        <Link
          href="/admin"
          className="mt-4 inline-flex min-h-10 items-center rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white"
        >
          Quay lại Tổng quan
        </Link>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / 30));

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">
          Nhật ký Kiểm toán Bất biến (Audit Logs)
        </h2>
        <p className="text-xs text-slate-500">
          Chỉ đọc — mọi thao tác trọng yếu đều được ghi nhận và bảo vệ ở tầng PostgreSQL
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div tabIndex={0} role="region" aria-label="Bảng nhật ký kiểm toán" className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th scope="col" className="px-3 py-2.5 font-semibold">Thời điểm</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Hành động</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Vai trò</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Đối tượng</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-slate-400">
                    Đang tải nhật ký...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-slate-400">
                    Chưa có bản ghi kiểm toán nào.
                  </td>
                </tr>
              ) : (
                items.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-700">
                      {formatVietnamDateTime(new Date(row.created_at))}
                    </td>
                    <td className="px-3 py-2.5 font-bold text-slate-900">{row.action}</td>
                    <td className="px-3 py-2.5 uppercase text-slate-600">
                      {row.actor_role || "—"}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">
                      {row.entity_type} {row.entity_id ? `(${row.entity_id.slice(0, 8)}…)` : ""}
                    </td>
                    <td className="max-w-md truncate px-3 py-2.5 font-mono text-[11px] text-slate-500">
                      {JSON.stringify(row.after_data ?? row.metadata ?? {})}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex items-center justify-between text-xs text-slate-600">
          <span>
            Tổng {total} bản ghi · Trang {page}/{totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => {
                const next = page - 1;
                setPage(next);
                void loadLogs(next);
              }}
              className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40"
            >
              Trước
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => {
                const next = page + 1;
                setPage(next);
                void loadLogs(next);
              }}
              className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40"
            >
              Sau
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
