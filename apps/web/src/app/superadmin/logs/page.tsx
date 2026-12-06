"use client";

import { Fragment, useEffect, useState } from "react";
import { formatVietnamDateTime, type Branch } from "@chamcong/shared";
import { Activity, CheckCircle2, RefreshCw, Search } from "lucide-react";
import {
  Button,
  EmptyState,
  FormField,
  Input,
  LoadingState,
  PageHeader,
  Select,
  Surface,
} from "@/components/ui";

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
      <PageHeader
        title="Nhật ký hoạt động & Bảo trì hệ thống"
        subtitle="Theo dõi thao tác cấp tài khoản, chỉnh sửa cấu hình, chấm công và bảng lương"
        actions={
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            <span>{healthText}</span>
            <button
              type="button"
              aria-label="Kiểm tra lại trạng thái hệ thống"
              onClick={() => void checkSystemHealth()}
              className="ml-1 rounded-md border border-emerald-300 bg-white p-1 text-emerald-800 hover:bg-emerald-100"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        }
      />

      <Surface padding="md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            void loadLogs(1);
          }}
          className="grid gap-3 sm:grid-cols-4"
        >
          <FormField htmlFor="log-branch" label="Chi nhánh">
            <Select
              id="log-branch"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
            >
              <option value="">Tất cả chi nhánh</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} · {b.name}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField htmlFor="log-role" label="Vai trò thực hiện">
            <Select
              id="log-role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
            >
              <option value="">Tất cả</option>
              <option value="superadmin">Superadmin</option>
              <option value="admin">Admin chi nhánh</option>
              <option value="manager">Manager</option>
              <option value="employee">Employee</option>
              <option value="system_cron">System Cron</option>
            </Select>
          </FormField>

          <FormField htmlFor="log-action" label="Mã hành động">
            <Input
              id="log-action"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              placeholder="VD: PAYROLL_APPROVE"
            />
          </FormField>

          <div className="flex items-end gap-2">
            <Button type="submit" variant="primary" className="flex-1">
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              Lọc log
            </Button>
            <Button
              variant="secondary"
              aria-label="Tải lại nhật ký"
              onClick={() => void loadLogs(page)}
            >
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        </form>
      </Surface>

      <Surface padding="md">
        {loading ? (
          <LoadingState label="Đang tải nhật ký hệ thống..." />
        ) : items.length === 0 ? (
          <EmptyState title="Không có bản ghi nhật ký phù hợp bộ lọc" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Thời điểm
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Hành động
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Vai trò
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Chi nhánh
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Đối tượng
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                    Dữ liệu
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((row) => (
                  <Fragment key={row.id}>
                    <tr className="hover:bg-slate-50">
                      <td className="font-mono-tabular whitespace-nowrap px-3 py-2.5 text-slate-700">
                        {formatVietnamDateTime(new Date(row.created_at))}
                      </td>
                      <td className="font-mono-tabular px-3 py-2.5 font-semibold text-slate-900">
                        {row.action}
                      </td>
                      <td className="px-3 py-2.5 uppercase text-slate-600">
                        {row.actor_role || "—"}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        {row.branch_id
                          ? branchNameById.get(row.branch_id) || row.branch_id
                          : "Toàn hệ thống"}
                      </td>
                      <td className="font-mono-tabular px-3 py-2.5 text-slate-700">
                        {row.entity_type} {row.entity_id ? `(${row.entity_id.slice(0, 8)}…)` : ""}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            setExpandedId((prev) => (prev === row.id ? null : row.id))
                          }
                        >
                          {expandedId === row.id ? "Ẩn JSON" : "Xem JSON"}
                        </Button>
                      </td>
                    </tr>
                    {expandedId === row.id && (
                      <tr className="bg-slate-50">
                        <td
                          colSpan={6}
                          className="font-mono-tabular px-4 py-3 text-[11px] text-slate-700"
                        >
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
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
          <span className="tabular-nums">
            Tổng {total} bản ghi · Trang {page}/{totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => {
                const next = page - 1;
                setPage(next);
                void loadLogs(next);
              }}
            >
              Trước
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={page >= totalPages}
              onClick={() => {
                const next = page + 1;
                setPage(next);
                void loadLogs(next);
              }}
            >
              Sau
            </Button>
          </div>
        </div>
      </Surface>
    </div>
  );
}
