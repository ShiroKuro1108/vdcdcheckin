"use client";

import { Fragment, useEffect, useState } from "react";
import { formatVietnamDateTime, type Branch } from "@chamcong/shared";
import { Activity, CheckCircle2, RefreshCw, Search } from "lucide-react";

interface AuditLogItem {
  id: number;
  actor_user_id: string | null;
  actor_role: string | null;
  branch_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  before_data: unknown;
  after_data: unknown;
  metadata: unknown;
  created_at: string;
}

export default function SuperadminLogsPage() {
  const [items, setItems] = useState<AuditLogItem[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [healthText, setHealthText] = useState<string>("Đang kiểm tra...");

  const [branchId, setBranchId] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  async function loadLogs(targetPage = page) {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        pageSize: "30",
      });
      if (branchId) params.set("branchId", branchId);
      if (roleFilter) params.set("role", roleFilter);
      if (actionFilter.trim()) params.set("action", actionFilter.trim());

      const res = await fetch(`/api/v1/admin/audit-logs?${params.toString()}`);
      if (res.ok) {
        const json = (await res.json()) as { items?: AuditLogItem[]; total?: number };
        setItems(json.items ?? []);
        setTotal(json.total ?? 0);
      }
    } finally {
      setLoading(false);
    }
  }

  async function checkSystemHealth() {
    setHealthText("Đang kiểm tra API & Database...");
    try {
      const res = await fetch("/api/v1/health");
      const json = (await res.json()) as { ok?: boolean; status?: string; db?: string };
      if (res.ok && json.ok) {
        setHealthText(`Hệ thống ổn định (${json.status || "ok"} · DB ${json.db || "connected"})`);
      } else {
        setHealthText("Cảnh báo: Healthcheck phản hồi bất thường");
      }
    } catch {
      setHealthText("Lỗi kết nối /api/v1/health");
    }
  }

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [logRes, brRes, healthRes] = await Promise.all([
          fetch("/api/v1/admin/audit-logs?page=1&pageSize=30"),
          fetch("/api/v1/admin/branches"),
          fetch("/api/v1/health"),
        ]);
        if (!active) return;
        if (logRes.ok) {
          const j = (await logRes.json()) as { items?: AuditLogItem[]; total?: number };
          setItems(j.items ?? []);
          setTotal(j.total ?? 0);
        }
        if (brRes.ok) {
          setBranches(((await brRes.json()) as { items?: Branch[] }).items ?? []);
        }
        if (healthRes.ok) {
          const hj = (await healthRes.json()) as { ok?: boolean; status?: string };
          setHealthText(hj.ok ? `Hệ thống ổn định (${hj.status || "ok"})` : "Cảnh báo healthcheck");
        } else {
          setHealthText("Không thể kiểm tra sức khỏe hệ thống");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  const branchNameById = new Map(branches.map((b) => [b.id, `${b.code} · ${b.name}`]));
  const totalPages = Math.max(1, Math.ceil(total / 30));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Log Hệ thống &amp; Bảo trì (System Audit Logs)
          </h2>
          <p className="text-xs text-slate-500">
            Theo dõi toàn bộ thao tác cấp tài khoản, chỉnh sửa cấu hình, chấm công và bảng lương
            trên tất cả chi nhánh
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          <span>{healthText}</span>
          <button
            type="button"
            onClick={() => void checkSystemHealth()}
            className="ml-2 rounded-lg border border-emerald-300 bg-white px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            <RefreshCw className="inline h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Bộ lọc log bảo trì */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          void loadLogs(1);
        }}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-4"
      >
        <div>
          <label htmlFor="log-branch" className="block text-[11px] font-semibold text-slate-600">
            Chi nhánh
          </label>
          <select
            id="log-branch"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="">Tất cả chi nhánh</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} · {b.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="log-role" className="block text-[11px] font-semibold text-slate-600">
            Vai trò thực hiện
          </label>
          <select
            id="log-role"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="">Tất cả</option>
            <option value="superadmin">Superadmin</option>
            <option value="admin">Admin chi nhánh</option>
            <option value="manager">Manager</option>
            <option value="employee">Employee</option>
            <option value="system_cron">System Cron</option>
          </select>
        </div>

        <div>
          <label htmlFor="log-action" className="block text-[11px] font-semibold text-slate-600">
            Mã hành động (Action)
          </label>
          <input
            id="log-action"
            type="text"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            placeholder="VD: SUPERADMIN_ADMIN_PROVISION"
            className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
          />
        </div>

        <div className="flex items-end gap-2">
          <button
            type="submit"
            className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#E11D2E] px-4 text-xs font-semibold text-white"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            Lọc log
          </button>
          <button
            type="button"
            onClick={() => void loadLogs(page)}
            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </form>

      {/* Bảng log */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th scope="col" className="px-3 py-2.5 font-semibold">Thời điểm</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Hành động</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Vai trò</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Chi nhánh</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Đối tượng</th>
                <th scope="col" className="px-3 py-2.5 font-semibold text-right">Dữ liệu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-slate-400">
                    Đang tải log hệ thống...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-slate-400">
                    Không có bản ghi log phù hợp bộ lọc.
                  </td>
                </tr>
              ) : (
                items.map((row) => (
                  <Fragment key={row.id}>
                    <tr className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-3 py-2.5 text-slate-700">
                        {formatVietnamDateTime(new Date(row.created_at))}
                      </td>
                      <td className="px-3 py-2.5 font-bold text-slate-900">{row.action}</td>
                      <td className="px-3 py-2.5 uppercase text-slate-600">
                        {row.actor_role || "—"}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        {row.branch_id ? branchNameById.get(row.branch_id) || row.branch_id : "Toàn hệ thống"}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">
                        {row.entity_type} {row.entity_id ? `(${row.entity_id.slice(0, 8)}…)` : ""}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedId((prev) => (prev === row.id ? null : row.id))
                          }
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {expandedId === row.id ? "Ẩn JSON" : "Xem JSON"}
                        </button>
                      </td>
                    </tr>
                    {expandedId === row.id && (
                      <tr className="bg-slate-50">
                        <td colSpan={6} className="px-4 py-3 font-mono text-[11px] text-slate-700">
                          <pre className="max-h-60 overflow-auto whitespace-pre-wrap">
                            {JSON.stringify(
                              {
                                actorUserId: row.actor_user_id,
                                entityId: row.entity_id,
                                before: row.before_data,
                                after: row.after_data,
                                metadata: row.metadata,
                              },
                              null,
                              2,
                            )}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </Fragment>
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
