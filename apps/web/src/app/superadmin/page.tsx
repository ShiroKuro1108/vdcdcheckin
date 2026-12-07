"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Branch } from "@chamcong/shared";
import {
  Activity,
  Building2,
  KeyRound,
  Lock,
  Pencil,
  ShieldCheck,
  Trash2,
  Unlock,
  UserPlus,
  Users,
} from "lucide-react";
import { getCachedValue, setCachedValue } from "@/lib/client-cache";

interface AdminBranchInfo {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
}

interface AdminAccountRow {
  id: string;
  email: string;
  role: "superadmin" | "admin";
  is_active: boolean;
  must_change_password: boolean;
  created_at: string;
  branches: AdminBranchInfo[];
  employee?: {
    id: string;
    employee_code: string;
    full_name: string;
    phone: string | null;
  } | null;
}

interface OverviewResponse {
  today: string;
  metrics: {
    totalBranches: number;
    activeBranches: number;
    totalAdmins: number;
    activeAdmins: number;
    totalEmployees: number;
    activeEmployees: number;
    todayAttendanceTotal: number;
    todayLateTotal: number;
    auditLogsTotal: number;
  };
  branches: Array<{
    id: string;
    code: string;
    name: string;
    address: string;
    is_active: boolean;
    employeeCount: number;
    adminCount: number;
    todayAttendanceCount: number;
    todayLateCount: number;
  }>;
}

export default function SuperadminPage() {
  const cachedSuper = getCachedValue<{
    overview: OverviewResponse | null;
    admins: AdminAccountRow[];
    allBranches: Branch[];
  }>("superadmin:home", 120_000);

  const [overview, setOverview] = useState<OverviewResponse | null>(
    cachedSuper?.overview ?? null,
  );
  const [admins, setAdmins] = useState<AdminAccountRow[]>(cachedSuper?.admins ?? []);
  const [allBranches, setAllBranches] = useState<Branch[]>(cachedSuper?.allBranches ?? []);
  const [loading, setLoading] = useState(!cachedSuper);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null,
  );

  // Create Admin dialog state
  const createDialogRef = useRef<HTMLDialogElement>(null);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [tempPasswordInput, setTempPasswordInput] = useState("");
  const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>([]);
  const [createEmpProfile, setCreateEmpProfile] = useState(false);
  const [empCode, setEmpCode] = useState("");
  const [creating, setCreating] = useState(false);
  const [issuedCredentials, setIssuedCredentials] = useState<string | null>(null);

  // Edit Admin branch scope modal
  const editDialogRef = useRef<HTMLDialogElement>(null);
  const [editingAdmin, setEditingAdmin] = useState<AdminAccountRow | null>(null);
  const [editBranchIds, setEditBranchIds] = useState<string[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  async function reloadAll() {
    const [ovRes, admRes, brRes] = await Promise.all([
      fetch("/api/v1/superadmin/overview"),
      fetch("/api/v1/superadmin/admins"),
      fetch("/api/v1/admin/branches"),
    ]);
    if (ovRes.ok) {
      setOverview((await ovRes.json()) as OverviewResponse);
    }
    if (admRes.ok) {
      setAdmins(((await admRes.json()) as { items?: AdminAccountRow[] }).items ?? []);
    }
    if (brRes.ok) {
      setAllBranches(((await brRes.json()) as { items?: Branch[] }).items ?? []);
    }
  }

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [ovRes, admRes, brRes] = await Promise.all([
          fetch("/api/v1/superadmin/overview"),
          fetch("/api/v1/superadmin/admins"),
          fetch("/api/v1/admin/branches"),
        ]);
        if (!active) return;
        let nextOv: OverviewResponse | null = null;
        let nextAdmins: AdminAccountRow[] = [];
        let nextBranches: Branch[] = [];
        if (ovRes.ok) {
          nextOv = (await ovRes.json()) as OverviewResponse;
          setOverview(nextOv);
        }
        if (admRes.ok) {
          nextAdmins = ((await admRes.json()) as { items?: AdminAccountRow[] }).items ?? [];
          setAdmins(nextAdmins);
        }
        if (brRes.ok) {
          const bList = ((await brRes.json()) as { items?: Branch[] }).items ?? [];
          nextBranches = bList;
          setAllBranches(bList);
          const firstBranchId = bList[0]?.id;
          if (firstBranchId) {
            setSelectedBranchIds((prev) => (prev.length > 0 ? prev : [firstBranchId]));
          }
        }
        if (ovRes.ok && admRes.ok && brRes.ok) {
          setCachedValue("superadmin:home", {
            overview: nextOv,
            admins: nextAdmins,
            allBranches: nextBranches,
          });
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

  function toggleSelection(list: string[], id: string): string[] {
    return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  }

  async function handleCreateAdmin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selectedBranchIds.length === 0) {
      setFeedback({ type: "err", text: "Vui lòng chọn ít nhất 1 chi nhánh / doanh nghiệp." });
      return;
    }
    setCreating(true);
    setFeedback(null);
    setIssuedCredentials(null);

    try {
      const res = await fetch("/api/v1/superadmin/admins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          fullName: fullName.trim(),
          phone: phone.trim() || undefined,
          temporaryPassword: tempPasswordInput.trim() || undefined,
          branchIds: selectedBranchIds,
          createEmployeeProfile: createEmpProfile,
          employeeCode: empCode.trim() || undefined,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        temporaryPassword?: string;
      };
      if (!res.ok || !json.ok) {
        setFeedback({ type: "err", text: json.error || "Không thể cấp tài khoản Admin." });
        return;
      }

      setIssuedCredentials(
        `Email: ${email.trim()} · Mật khẩu tạm: ${json.temporaryPassword}`,
      );
      setEmail("");
      setFullName("");
      setPhone("");
      setTempPasswordInput("");
      setEmpCode("");
      await reloadAll();
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveBranches(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingAdmin || editBranchIds.length === 0) return;
    setSavingEdit(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/v1/superadmin/admins", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: editingAdmin.id,
          branchIds: editBranchIds,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback({ type: "err", text: json.error || "Không thể cập nhật phân quyền." });
        return;
      }
      editDialogRef.current?.close();
      setEditingAdmin(null);
      setFeedback({ type: "ok", text: "Đã cập nhật chi nhánh quản lý cho Admin." });
      await reloadAll();
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleToggleActive(row: AdminAccountRow) {
    setFeedback(null);
    const res = await fetch("/api/v1/superadmin/admins", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: row.id,
        isActive: !row.is_active,
      }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !json.ok) {
      setFeedback({ type: "err", text: json.error || "Không thể đổi trạng thái." });
      return;
    }
    setFeedback({
      type: "ok",
      text: row.is_active
        ? `Đã khóa tài khoản ${row.email}.`
        : `Đã mở khóa tài khoản ${row.email}.`,
    });
    await reloadAll();
  }

  async function handleResetPassword(row: AdminAccountRow) {
    if (!window.confirm(`Cấp lại mật khẩu tạm mới cho Admin ${row.email}?`)) return;
    setFeedback(null);
    const res = await fetch("/api/v1/superadmin/admins", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: row.id,
        generateNewTempPassword: true,
      }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      temporaryPassword?: string;
    };
    if (!res.ok || !json.ok) {
      setFeedback({ type: "err", text: json.error || "Không thể đặt lại mật khẩu." });
      return;
    }
    setFeedback({
      type: "ok",
      text: `Mật khẩu tạm mới của ${row.email}: ${json.temporaryPassword}`,
    });
    await reloadAll();
  }

  async function handleDeleteAdmin(row: AdminAccountRow) {
    if (
      !window.confirm(
        `Xóa vĩnh viễn tài khoản Admin "${row.email}"? (Lưu ý: nếu Admin có lịch sử chấm công/lương, hãy dùng nút Khóa thay thế.)`,
      )
    ) {
      return;
    }
    setFeedback(null);
    const res = await fetch(`/api/v1/superadmin/admins?userId=${row.id}`, {
      method: "DELETE",
    });
    const json = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !json.ok) {
      setFeedback({ type: "err", text: json.error || "Không thể xóa tài khoản Admin." });
      return;
    }
    setFeedback({ type: "ok", text: `Đã xóa tài khoản Admin ${row.email}.` });
    await reloadAll();
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-[#E11D2E]"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* KPI Hệ thống */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Chi nhánh / Doanh nghiệp</span>
            <Building2 className="h-4 w-4 text-sky-700" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">
            {overview?.metrics.activeBranches ?? "—"}
            <span className="ml-1 text-sm font-medium text-slate-400">
              / {overview?.metrics.totalBranches ?? "—"}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500">Đang hoạt động trên hệ thống</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Tài khoản Admin Chi nhánh</span>
            <ShieldCheck className="h-4 w-4 text-[#E11D2E]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-[#E11D2E]">
            {overview?.metrics.activeAdmins ?? "—"}
            <span className="ml-1 text-sm font-medium text-slate-400">
              / {overview?.metrics.totalAdmins ?? "—"}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500">Do Superadmin cấp &amp; phân quyền</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Tổng nhân sự toàn hệ thống</span>
            <Users className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">
            {overview?.metrics.activeEmployees ?? "—"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {overview?.metrics.todayAttendanceTotal ?? 0} điểm danh hôm nay (
            {overview?.metrics.todayLateTotal ?? 0} đi muộn)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Nhật ký hệ thống</span>
            <Activity className="h-4 w-4 text-indigo-700" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">
            {overview?.metrics.auditLogsTotal ?? "—"}
          </p>
          <Link
            href="/superadmin/logs"
            className="mt-1 inline-block text-xs font-semibold text-indigo-700 hover:underline"
          >
            Xem log bảo trì →
          </Link>
        </div>
      </div>

      {/* Bảng tổng hợp theo từng Chi nhánh */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Trạng thái từng Chi nhánh / Doanh nghiệp
            </h2>
            <p className="text-xs text-slate-500">
              Dữ liệu vận hành tách biệt độc lập theo từng chi nhánh
            </p>
          </div>
          <Link
            href="/superadmin/organization"
            className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            Thêm / Sửa Chi nhánh &amp; Cấu hình chung →
          </Link>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th scope="col" className="px-3 py-2.5 font-semibold">Mã / Tên Chi nhánh</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Admin phụ trách</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Nhân sự</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Điểm danh hôm nay</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(overview?.branches ?? []).map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/70">
                  <td className="px-3 py-2.5">
                    <p className="font-bold text-slate-900">
                      {b.code} · {b.name}
                    </p>
                    <p className="text-[11px] text-slate-500">{b.address}</p>
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-slate-800">
                    {b.adminCount} Admin
                  </td>
                  <td className="px-3 py-2.5">{b.employeeCount} người</td>
                  <td className="px-3 py-2.5">
                    {b.todayAttendanceCount} lượt
                    {b.todayLateCount > 0 && (
                      <span className="ml-1.5 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-[#E11D2E]">
                        {b.todayLateCount} đi muộn
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        b.is_active
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {b.is_active ? "Đang hoạt động" : "Tạm ngưng"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Quản lý tài khoản Admin chi nhánh */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Quản lý Tài khoản Admin Chi nhánh / Doanh nghiệp
            </h2>
            <p className="text-xs text-slate-500">
              Chỉ Superadmin mới có quyền cấp tài khoản Admin mới, phân chi nhánh, khóa hoặc
              đặt lại mật khẩu Admin.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setIssuedCredentials(null);
              setFeedback(null);
              createDialogRef.current?.showModal();
            }}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#E11D2E] px-4 text-xs font-semibold text-white shadow-xs hover:bg-[#be123c]"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Cấp tài khoản Admin mới
          </button>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th scope="col" className="px-3 py-2.5 font-semibold">Tài khoản</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Vai trò</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Chi nhánh được phân công</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Trạng thái</th>
                <th scope="col" className="px-3 py-2.5 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-slate-400">
                    Đang tải danh sách tài khoản quản trị...
                  </td>
                </tr>
              ) : (
                admins.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2.5">
                      <p className="font-bold text-slate-900">{row.email}</p>
                      <p className="text-[11px] text-slate-500">
                        {row.employee
                          ? `${row.employee.full_name} (${row.employee.employee_code})`
                          : "Tài khoản quản trị độc lập"}
                      </p>
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${
                          row.role === "superadmin"
                            ? "bg-slate-900 text-white"
                            : "bg-sky-50 text-sky-800"
                        }`}
                      >
                        {row.role}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      {row.role === "superadmin" ? (
                        <span className="text-slate-600">Toàn bộ hệ thống</span>
                      ) : row.branches.length === 0 ? (
                        <span className="font-semibold text-amber-700">
                          Chưa phân chi nhánh
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {row.branches.map((b) => (
                            <span
                              key={b.id}
                              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700"
                            >
                              {b.code} · {b.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`font-semibold ${
                          row.is_active ? "text-emerald-700" : "text-[#E11D2E]"
                        }`}
                      >
                        {row.is_active ? "Hoạt động" : "Đã khóa"}
                      </span>
                      {row.must_change_password && (
                        <span className="ml-1.5 text-[10px] text-amber-700">
                          (Chờ đổi MK)
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {row.role === "admin" ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAdmin(row);
                              setEditBranchIds(row.branches.map((b) => b.id));
                              editDialogRef.current?.showModal();
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            Phân chi nhánh
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleResetPassword(row)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            title="Cấp lại mật khẩu tạm"
                          >
                            <KeyRound className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleActive(row)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            title={row.is_active ? "Khóa tài khoản" : "Mở khóa"}
                          >
                            {row.is_active ? (
                              <Lock className="h-3 w-3 text-amber-700" aria-hidden="true" />
                            ) : (
                              <Unlock className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteAdmin(row)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-1 text-xs font-semibold text-[#E11D2E] hover:bg-red-50"
                            title="Xóa Admin"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Tài khoản gốc</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Dialog: Cấp tài khoản Admin chi nhánh mới */}
      <dialog
        ref={createDialogRef}
        aria-labelledby="create-admin-title"
        className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 id="create-admin-title" className="text-base font-bold text-slate-900">
            Cấp tài khoản Admin Chi nhánh / Doanh nghiệp
          </h3>
          <button
            type="button"
            onClick={() => createDialogRef.current?.close()}
            className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold"
          >
            Đóng
          </button>
        </div>

        <form onSubmit={handleCreateAdmin} className="mt-4 space-y-3 text-xs">
          {issuedCredentials && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 font-semibold text-emerald-900">
              Đã cấp tài khoản thành công! {issuedCredentials}
            </div>
          )}

          <div>
            <label htmlFor="adm-email" className="block font-semibold text-slate-700">
              Email đăng nhập Admin <span className="text-[#E11D2E]">*</span>
            </label>
            <input
              id="adm-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin.gialai@vdcd.vn"
              className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="adm-name" className="block font-semibold text-slate-700">
                Họ và tên <span className="text-[#E11D2E]">*</span>
              </label>
              <input
                id="adm-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nguyễn Quản Trị"
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3"
              />
            </div>
            <div>
              <label htmlFor="adm-pass" className="block font-semibold text-slate-700">
                Mật khẩu tạm (bỏ trống để tự sinh)
              </label>
              <input
                id="adm-pass"
                type="text"
                value={tempPasswordInput}
                onChange={(e) => setTempPasswordInput(e.target.value)}
                placeholder="Tự động sinh 12 ký tự"
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3"
              />
            </div>
          </div>

          <div>
            <span className="block font-semibold text-slate-700">
              Chi nhánh / Doanh nghiệp được quản lý <span className="text-[#E11D2E]">*</span>
            </span>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
              {allBranches.map((b) => (
                <label
                  key={b.id}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={selectedBranchIds.includes(b.id)}
                    onChange={() =>
                      setSelectedBranchIds((prev) => toggleSelection(prev, b.id))
                    }
                  />
                  <span>
                    <strong>{b.code}</strong> · {b.name}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-slate-700">
            <input
              type="checkbox"
              checked={createEmpProfile}
              onChange={(e) => setCreateEmpProfile(e.target.checked)}
            />
            <span>Tạo kèm hồ sơ nhân sự (để Admin này tự Check-in trên Mobile Web)</span>
          </label>

          {createEmpProfile && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="adm-code" className="block font-semibold text-slate-700">
                  Mã nhân viên (tùy chọn)
                </label>
                <input
                  id="adm-code"
                  type="text"
                  value={empCode}
                  onChange={(e) => setEmpCode(e.target.value)}
                  placeholder="VD: ADM-GL01"
                  className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3"
                />
              </div>
              <div>
                <label htmlFor="adm-phone" className="block font-semibold text-slate-700">
                  Số điện thoại
                </label>
                <input
                  id="adm-phone"
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={creating}
            className="min-h-11 w-full rounded-xl bg-[#E11D2E] font-semibold text-white hover:bg-[#be123c] disabled:opacity-50"
          >
            {creating ? "Đang khởi tạo..." : "Cấp tài khoản Admin Chi nhánh"}
          </button>
        </form>
      </dialog>

      {/* Dialog: Phân lại chi nhánh cho Admin */}
      <dialog
        ref={editDialogRef}
        aria-labelledby="edit-admin-branches-title"
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 id="edit-admin-branches-title" className="text-base font-bold text-slate-900">
            Phân quyền Chi nhánh cho Admin
          </h3>
          <button
            type="button"
            onClick={() => editDialogRef.current?.close()}
            className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold"
          >
            Đóng
          </button>
        </div>

        {editingAdmin && (
          <form onSubmit={handleSaveBranches} className="mt-4 space-y-3 text-xs">
            <p className="text-slate-600">
              Tài khoản: <strong className="text-slate-900">{editingAdmin.email}</strong>
            </p>
            <div className="space-y-2">
              {allBranches.map((b) => (
                <label
                  key={b.id}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={editBranchIds.includes(b.id)}
                    onChange={() =>
                      setEditBranchIds((prev) => toggleSelection(prev, b.id))
                    }
                  />
                  <span>
                    <strong>{b.code}</strong> · {b.name}
                  </span>
                </label>
              ))}
            </div>
            <button
              type="submit"
              disabled={savingEdit || editBranchIds.length === 0}
              className="min-h-10 w-full rounded-xl bg-slate-900 font-semibold text-white disabled:opacity-50"
            >
              {savingEdit ? "Đang lưu..." : "Lưu phân quyền chi nhánh"}
            </button>
          </form>
        )}
      </dialog>
    </div>
  );
}
