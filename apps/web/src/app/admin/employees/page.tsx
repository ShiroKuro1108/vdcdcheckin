"use client";

import { useEffect, useRef, useState } from "react";
import type {
  Branch,
  Department,
  EmploymentStatus,
  Shift,
  UserRole,
} from "@chamcong/shared";
import { Pencil, Trash2, UserPlus } from "lucide-react";
import { useAdminSession } from "@/lib/admin/use-admin-session";
import { fetchCachedJson, getCachedValue, setCachedValue } from "@/lib/client-cache";

interface EmployeeRow {
  id: string;
  employee_code: string;
  full_name: string;
  work_email: string;
  phone: string | null;
  primary_branch_id: string;
  department_id: string;
  default_shift_id: string | null;
  employment_status: EmploymentStatus;
  can_field_check_in: boolean;
  can_wfh_check_in: boolean;
  user_profiles?: {
    role: UserRole;
    is_active: boolean;
    must_change_password: boolean;
  } | null;
  branches?: { name: string } | null;
  departments?: { name: string } | null;
  employee_allowed_branches?: Array<{ branch_id: string }>;
  compensation?: {
    base_salary: number;
    fixed_allowance: number;
    field_allowance_per_day?: number;
    overtime_hourly_rate?: number;
  } | null;
}

export default function AdminEmployeesPage() {
  const session = useAdminSession();
  const isSuperadmin = session.profile?.role === "superadmin";
  const initialEmps = getCachedValue<EmployeeRow[]>("admin:employees", 120_000);
  const initialBr = getCachedValue<{ items?: Branch[] }>("ref:branches", 120_000);
  const initialDept = getCachedValue<{ items?: Department[] }>("ref:departments", 120_000);
  const initialShifts = getCachedValue<{ items?: Shift[] }>("ref:shifts", 120_000);

  const [employees, setEmployees] = useState<EmployeeRow[]>(initialEmps ?? []);
  const [branches, setBranches] = useState<Branch[]>(initialBr?.items ?? []);
  const [departments, setDepartments] = useState<Department[]>(initialDept?.items ?? []);
  const [shifts, setShifts] = useState<Shift[]>(initialShifts?.items ?? []);
  const [loading, setLoading] = useState(!initialEmps);
  const [searchQuery, setSearchQuery] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null,
  );

  // Create modal
  const createDialogRef = useRef<HTMLDialogElement>(null);
  const [email, setEmail] = useState("");
  const [employeeCode, setEmployeeCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<UserRole>("employee");
  const [branchId, setBranchId] = useState("");
  const [createAllowedBranches, setCreateAllowedBranches] = useState<string[]>([]);
  const [deptId, setDeptId] = useState("");
  const [shiftId, setShiftId] = useState("");
  const [baseSalary, setBaseSalary] = useState("12000000");
  const [createOtRate, setCreateOtRate] = useState("");
  const [canField, setCanField] = useState(false);
  const [canWfh, setCanWfh] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createdPasswordInfo, setCreatedPasswordInfo] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Edit modal
  const editDialogRef = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState<{
    id: string;
    fullName: string;
    role: UserRole;
    primaryBranchId: string;
    allowedBranchIds: string[];
    departmentId: string;
    defaultShiftId: string;
    employmentStatus: EmploymentStatus;
    baseSalary: string;
    fixedAllowance: string;
    overtimeHourlyRate: string;
    canFieldCheckIn: boolean;
    canWfhCheckIn: boolean;
  } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editErrorMsg, setEditErrorMsg] = useState<string | null>(null);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);

  async function reload() {
    const res = await fetch("/api/v1/admin/employees", { cache: "no-store" });
    if (res.ok) {
      const json = (await res.json()) as { items?: EmployeeRow[] };
      const list = json.items ?? [];
      setCachedValue("admin:employees", list);
      setEmployees(list);
    }
  }

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [eRes, bJson, dJson, sJson] = await Promise.all([
          fetch("/api/v1/admin/employees"),
          fetchCachedJson<{ items?: Branch[] }>("ref:branches", "/api/v1/admin/branches", 60_000),
          fetchCachedJson<{ items?: Department[] }>(
            "ref:departments",
            "/api/v1/admin/departments",
            60_000,
          ),
          fetchCachedJson<{ items?: Shift[] }>("ref:shifts", "/api/v1/admin/shifts", 60_000),
        ]);
        if (!active) return;
        if (eRes.ok) {
          const list = ((await eRes.json()) as { items?: EmployeeRow[] }).items ?? [];
          setCachedValue("admin:employees", list);
          setEmployees(list);
        }
        if (bJson?.items) {
          const bList = bJson.items;
          setBranches(bList);
          const firstBranchId = bList[0]?.id;
          if (firstBranchId) setBranchId((prev) => prev || firstBranchId);
        }
        if (dJson?.items) {
          const dList = dJson.items;
          setDepartments(dList);
          const firstDeptId = dList[0]?.id;
          if (firstDeptId) setDeptId((prev) => prev || firstDeptId);
        }
        if (sJson?.items) {
          const sList = sJson.items;
          setShifts(sList);
          const firstShiftId = sList[0]?.id;
          if (firstShiftId) setShiftId((prev) => prev || firstShiftId);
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

  async function handleCreateEmployee(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    setErrorMsg(null);
    setCreatedPasswordInfo(null);

    try {
      const res = await fetch("/api/v1/admin/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          role,
          employeeCode: employeeCode.trim(),
          fullName: fullName.trim(),
          primaryBranchId: branchId,
          allowedBranchIds: createAllowedBranches,
          departmentId: deptId,
          defaultShiftId: shiftId || undefined,
          canFieldCheckIn: canField,
          canWfhCheckIn: canWfh,
          baseSalary: Number(baseSalary) || 0,
          overtimeHourlyRate: createOtRate.trim() ? Number(createOtRate) : undefined,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        temporaryPassword?: string;
      };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error || "Không thể tạo tài khoản nhân sự.");
        return;
      }

      setCreatedPasswordInfo(
        `Đã cấp tài khoản cho ${email.trim()}. Mật khẩu tạm lần đầu: ${json.temporaryPassword}`,
      );
      setEmail("");
      setEmployeeCode("");
      setFullName("");
      setCreateAllowedBranches([]);
      await reload();
    } finally {
      setCreating(false);
    }
  }

  function openEditModal(emp: EmployeeRow) {
    const visibleBranchSet = new Set(branches.map((b) => b.id));
    const allowedIds = Array.from(
      new Set([
        emp.primary_branch_id,
        ...(emp.employee_allowed_branches ?? [])
          .map((x) => x.branch_id)
          .filter((bid) => visibleBranchSet.size === 0 || visibleBranchSet.has(bid)),
      ]),
    );
    setEditErrorMsg(null);
    setEditing({
      id: emp.id,
      fullName: emp.full_name,
      role: emp.user_profiles?.role ?? "employee",
      primaryBranchId: emp.primary_branch_id,
      allowedBranchIds: allowedIds,
      departmentId: emp.department_id,
      defaultShiftId: emp.default_shift_id ?? "",
      employmentStatus: emp.employment_status,
      baseSalary: String(emp.compensation?.base_salary ?? 0),
      fixedAllowance: String(emp.compensation?.fixed_allowance ?? 0),
      overtimeHourlyRate: String(emp.compensation?.overtime_hourly_rate ?? 0),
      canFieldCheckIn: emp.can_field_check_in,
      canWfhCheckIn: emp.can_wfh_check_in,
    });
    editDialogRef.current?.showModal();
  }

  async function handleSaveEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    setSavingEdit(true);
    setEditErrorMsg(null);
    try {
      const res = await fetch("/api/v1/admin/employees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editing.id,
          fullName: editing.fullName.trim(),
          role: editing.role,
          primaryBranchId: editing.primaryBranchId,
          allowedBranchIds: editing.allowedBranchIds,
          departmentId: editing.departmentId,
          defaultShiftId: editing.defaultShiftId || null,
          employmentStatus: editing.employmentStatus,
          baseSalary: Number(editing.baseSalary) || 0,
          fixedAllowance: Number(editing.fixedAllowance) || 0,
          overtimeHourlyRate: Number(editing.overtimeHourlyRate) || 0,
          canFieldCheckIn: editing.canFieldCheckIn,
          canWfhCheckIn: editing.canWfhCheckIn,
        }),
      });
      const j = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !j.ok) {
        const msg = j.error || "Không thể cập nhật nhân sự.";
        setEditErrorMsg(msg);
        setFeedback({ type: "err", text: msg });
        return;
      }
      editDialogRef.current?.close();
      setFeedback({ type: "ok", text: `Đã cập nhật hồ sơ ${editing.fullName}.` });
      await reload();
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteEmployee(emp: EmployeeRow) {
    if (
      !window.confirm(
        `Xóa vĩnh viễn nhân sự "${emp.full_name}" (${emp.employee_code})? Lưu ý: chỉ xóa được nếu chưa có dữ liệu chấm công/lương.`,
      )
    ) {
      return;
    }
    const res = await fetch(`/api/v1/admin/employees?id=${emp.id}`, {
      method: "DELETE",
    });
    const j = (await res.json()) as { ok?: boolean; error?: string };
    if (res.ok && j.ok) {
      setFeedback({ type: "ok", text: `Đã xóa nhân sự ${emp.full_name}.` });
      await reload();
    } else {
      setFeedback({ type: "err", text: j.error || "Không thể xóa nhân sự." });
    }
  }

  async function togglePermission(
    emp: EmployeeRow,
    field: "canFieldCheckIn" | "canWfhCheckIn" | "isActiveAccount",
    nextVal: boolean,
  ) {
    const lockKey = `${emp.id}:${field}`;
    if (togglingKey === lockKey) return;
    if (field === "isActiveAccount" && nextVal && emp.employment_status !== "active") {
      setFeedback({
        type: "err",
        text: "Nhân sự đang Tạm đình chỉ hoặc Đã nghỉ việc. Hãy bấm Sửa để đổi trạng thái về 'Đang làm việc' trước.",
      });
      return;
    }

    setTogglingKey(lockKey);
    const prevList = employees;
    setEmployees((list) =>
      list.map((row) => {
        if (row.id !== emp.id) return row;
        if (field === "canFieldCheckIn") return { ...row, can_field_check_in: nextVal };
        if (field === "canWfhCheckIn") return { ...row, can_wfh_check_in: nextVal };
        return {
          ...row,
          user_profiles: row.user_profiles
            ? { ...row.user_profiles, is_active: nextVal }
            : row.user_profiles,
        };
      }),
    );

    try {
      const res = await fetch("/api/v1/admin/employees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: emp.id, [field]: nextVal }),
      });
      if (!res.ok) {
        setEmployees(prevList);
        const j = (await res.json()) as { error?: string };
        setFeedback({ type: "err", text: j.error || "Cập nhật thất bại." });
        return;
      }
      await reload();
    } catch {
      setEmployees(prevList);
      setFeedback({ type: "err", text: "Lỗi kết nối mạng khi cập nhật trạng thái." });
    } finally {
      setTogglingKey(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Hồ sơ Nhân sự &amp; Cấp phát Tài khoản
          </h2>
          <p className="text-xs text-slate-500">
            Phân công chi nhánh được phép chấm công, quyền hiện trường/WFH và quản lý
            tài khoản
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setErrorMsg(null);
            setCreatedPasswordInfo(null);
            createDialogRef.current?.showModal();
          }}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#E11D2E] px-4 text-xs font-bold text-white hover:bg-[#be123c]"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          Cấp tài khoản nhân viên
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              aria-label="Tìm nhân viên theo tên, mã hoặc email"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm mã NV, họ tên, email..."
              className="min-h-10 w-64 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400"
            />
            <select
              aria-label="Lọc theo phòng ban"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="min-h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
            >
              <option value="">Tất cả phòng ban</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            {
              employees.filter((emp) => {
                const q = searchQuery.trim().toLowerCase();
                const matchSearch =
                  !q ||
                  emp.full_name.toLowerCase().includes(q) ||
                  emp.employee_code.toLowerCase().includes(q) ||
                  emp.work_email.toLowerCase().includes(q);
                const matchDept = !deptFilter || emp.department_id === deptFilter;
                return matchSearch && matchDept;
              }).length
            }{" "}
            / {employees.length} nhân sự
          </span>
        </div>

        <div tabIndex={0} role="region" aria-label="Danh sách nhân sự" className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th scope="col" className="px-3 py-2.5 font-semibold">Mã NV</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Họ tên &amp; Email</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Chi nhánh / Phòng ban</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Vai trò</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Quyền Chấm công</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Tài khoản</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-slate-400">
                    Đang tải danh sách nhân sự...
                  </td>
                </tr>
              ) : employees.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-slate-400">
                    Chưa có hồ sơ nhân sự nào.
                  </td>
                </tr>
              ) : (
                employees
                  .filter((emp) => {
                    const q = searchQuery.trim().toLowerCase();
                    const matchSearch =
                      !q ||
                      emp.full_name.toLowerCase().includes(q) ||
                      emp.employee_code.toLowerCase().includes(q) ||
                      emp.work_email.toLowerCase().includes(q);
                    const matchDept = !deptFilter || emp.department_id === deptFilter;
                    return matchSearch && matchDept;
                  })
                  .map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2.5 font-bold text-slate-900">
                      {emp.employee_code}
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-slate-900">{emp.full_name}</p>
                      <p className="text-[11px] text-slate-500">{emp.work_email}</p>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">
                      <p>{emp.branches?.name} · {emp.departments?.name}</p>
                      {(emp.employee_allowed_branches?.length ?? 0) > 0 && (
                        <p className="text-[11px] text-sky-700">
                          +{emp.employee_allowed_branches?.length} chi nhánh liên kết
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-semibold uppercase text-slate-800">
                      {emp.user_profiles?.role ?? "—"}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={togglingKey === `${emp.id}:canFieldCheckIn`}
                          onClick={() =>
                            void togglePermission(
                              emp,
                              "canFieldCheckIn",
                              !emp.can_field_check_in,
                            )
                          }
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold disabled:opacity-50 ${
                            emp.can_field_check_in
                              ? "bg-sky-100 text-sky-900"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          Hiện trường: {emp.can_field_check_in ? "Bật" : "Tắt"}
                        </button>
                        <button
                          type="button"
                          disabled={togglingKey === `${emp.id}:canWfhCheckIn`}
                          onClick={() =>
                            void togglePermission(
                              emp,
                              "canWfhCheckIn",
                              !emp.can_wfh_check_in,
                            )
                          }
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold disabled:opacity-50 ${
                            emp.can_wfh_check_in
                              ? "bg-indigo-100 text-indigo-900"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          WFH: {emp.can_wfh_check_in ? "Bật" : "Tắt"}
                        </button>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      {emp.employment_status === "resigned" ? (
                        <span
                          title="Nhân sự đã nghỉ việc — vào mục Sửa để khôi phục trạng thái làm việc"
                          className="inline-flex rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                        >
                          Đã nghỉ việc · Đã khóa
                        </span>
                      ) : emp.employment_status === "suspended" ? (
                        <span
                          title="Nhân sự đang tạm đình chỉ — vào mục Sửa để khôi phục trạng thái làm việc"
                          className="inline-flex rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800"
                        >
                          Tạm đình chỉ · Đã khóa
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={togglingKey === `${emp.id}:isActiveAccount`}
                          onClick={() =>
                            void togglePermission(
                              emp,
                              "isActiveAccount",
                              !(emp.user_profiles?.is_active ?? true),
                            )
                          }
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50 ${
                            emp.user_profiles?.is_active
                              ? "bg-emerald-50 text-emerald-800"
                              : "bg-red-50 text-red-800"
                          }`}
                        >
                          {togglingKey === `${emp.id}:isActiveAccount`
                            ? "Đang lưu..."
                            : emp.user_profiles?.is_active
                              ? "Hoạt động"
                              : "Đang khóa"}
                        </button>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {emp.user_profiles?.role === "admin" && !isSuperadmin ? (
                        <span className="text-[11px] font-medium text-slate-400">
                          Do Superadmin quản lý
                        </span>
                      ) : (
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(emp)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteEmployee(emp)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-1 font-semibold text-[#E11D2E] hover:bg-red-50"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            Xóa
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal cấp tài khoản mới */}
      <dialog
        ref={createDialogRef}
        aria-labelledby="create-emp-title"
        className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 id="create-emp-title" className="text-base font-bold text-slate-900">
            Cấp tài khoản nhân viên mới
          </h3>
          <button
            type="button"
            onClick={() => createDialogRef.current?.close()}
            className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold"
          >
            Đóng
          </button>
        </div>

        <form onSubmit={handleCreateEmployee} className="mt-4 space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="e-code" className="block font-semibold text-slate-700">
                Mã nhân viên *
              </label>
              <input
                id="e-code"
                required
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value)}
                placeholder="VD: NV005"
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3"
              />
            </div>
            <div>
              <label htmlFor="e-name" className="block font-semibold text-slate-700">
                Họ và tên *
              </label>
              <input
                id="e-name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nguyễn Văn A"
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="e-email" className="block font-semibold text-slate-700">
                Email công việc *
              </label>
              <input
                id="e-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ten@vdcd.vn"
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3"
              />
            </div>
            <div>
              <label htmlFor="e-role" className="block font-semibold text-slate-700">
                Vai trò hệ thống
              </label>
              <select
                id="e-role"
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3"
              >
                <option value="employee">Nhân viên (Employee)</option>
                <option value="manager">Quản lý Chi nhánh / Bộ phận</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="e-br" className="block font-semibold text-slate-700">
                Chi nhánh chính
              </label>
              <select
                id="e-br"
                required
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="e-dp" className="block font-semibold text-slate-700">
                Phòng ban
              </label>
              <select
                id="e-dp"
                required
                value={deptId}
                onChange={(e) => setDeptId(e.target.value)}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="e-sh" className="block font-semibold text-slate-700">
                Ca mặc định
              </label>
              <select
                id="e-sh"
                value={shiftId}
                onChange={(e) => setShiftId(e.target.value)}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2"
              >
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <span className="block font-semibold text-slate-700">
              Chi nhánh liên kết được phép chấm công thêm
            </span>
            <div className="mt-1.5 flex flex-wrap gap-3">
              {branches.map((b) => (
                <label key={b.id} className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={b.id === branchId || createAllowedBranches.includes(b.id)}
                    disabled={b.id === branchId}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setCreateAllowedBranches((prev) => [...prev, b.id]);
                      } else {
                        setCreateAllowedBranches((prev) => prev.filter((id) => id !== b.id));
                      }
                    }}
                    className="accent-[#E11D2E]"
                  />
                  <span>{b.name}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="e-sal" className="block font-semibold text-slate-700">
                Lương cơ bản (VND)
              </label>
              <input
                id="e-sal"
                type="number"
                value={baseSalary}
                onChange={(e) => setBaseSalary(e.target.value)}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3"
              />
            </div>
            <div>
              <label htmlFor="e-ot" className="block font-semibold text-slate-700">
                Đơn giá OT (đ/giờ)
              </label>
              <input
                id="e-ot"
                type="number"
                value={createOtRate}
                onChange={(e) => setCreateOtRate(e.target.value)}
                placeholder="Mặc định chi nhánh"
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3"
              />
            </div>
          </div>

          <div className="flex gap-4 pt-1">
            <label className="inline-flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={canField}
                onChange={(e) => setCanField(e.target.checked)}
                className="accent-[#E11D2E]"
              />
              Cho phép chấm công hiện trường
            </label>
            <label className="inline-flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={canWfh}
                onChange={(e) => setCanWfh(e.target.checked)}
                className="accent-[#E11D2E]"
              />
              Cho phép WFH
            </label>
          </div>

          {errorMsg && (
            <p className="rounded-lg bg-red-50 p-2.5 font-medium text-red-800">{errorMsg}</p>
          )}
          {createdPasswordInfo && (
            <p className="rounded-lg bg-emerald-50 p-3 font-mono font-semibold text-emerald-900">
              {createdPasswordInfo}
            </p>
          )}

          <button
            type="submit"
            disabled={creating}
            className="min-h-11 w-full rounded-xl bg-[#E11D2E] font-bold text-white disabled:opacity-60"
          >
            {creating ? "Đang tạo..." : "Tạo hồ sơ & Cấp mật khẩu tạm"}
          </button>
        </form>
      </dialog>

      {/* Modal sửa nhân sự & chi nhánh chấm công */}
      <dialog
        ref={editDialogRef}
        aria-labelledby="edit-emp-title"
        className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 id="edit-emp-title" className="text-base font-bold text-slate-900">
            Cập nhật hồ sơ &amp; Chi nhánh được chấm công
          </h3>
          <button
            type="button"
            onClick={() => editDialogRef.current?.close()}
            className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold"
          >
            Đóng
          </button>
        </div>

        {editing && (
          <form onSubmit={handleSaveEdit} className="mt-4 space-y-3 text-xs">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ed-name" className="block font-semibold text-slate-700">
                  Họ tên
                </label>
                <input
                  id="ed-name"
                  required
                  value={editing.fullName}
                  onChange={(e) => setEditing({ ...editing, fullName: e.target.value })}
                  className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3"
                />
              </div>
              <div>
                <label htmlFor="ed-role" className="block font-semibold text-slate-700">
                  Vai trò
                </label>
                <select
                  id="ed-role"
                  value={editing.role}
                  onChange={(e) =>
                    setEditing({ ...editing, role: e.target.value as UserRole })
                  }
                  className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3"
                >
                  <option value="employee">Nhân viên</option>
                  <option value="manager">Quản lý</option>
                  {isSuperadmin && editing.role === "admin" && (
                    <option value="admin">Admin</option>
                  )}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="ed-br" className="block font-semibold text-slate-700">
                  Chi nhánh chính
                </label>
                <select
                  id="ed-br"
                  value={editing.primaryBranchId}
                  onChange={(e) =>
                    setEditing({ ...editing, primaryBranchId: e.target.value })
                  }
                  className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="ed-dp" className="block font-semibold text-slate-700">
                  Phòng ban
                </label>
                <select
                  id="ed-dp"
                  value={editing.departmentId}
                  onChange={(e) =>
                    setEditing({ ...editing, departmentId: e.target.value })
                  }
                  className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="ed-st" className="block font-semibold text-slate-700">
                  Trạng thái
                </label>
                <select
                  id="ed-st"
                  value={editing.employmentStatus}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      employmentStatus: e.target.value as EmploymentStatus,
                    })
                  }
                  className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2"
                >
                  <option value="active">Đang làm việc</option>
                  <option value="suspended">Tạm đình chỉ</option>
                  <option value="resigned">Đã nghỉ việc</option>
                </select>
              </div>
            </div>

            <div>
              <span className="block font-semibold text-slate-700">
                Danh sách chi nhánh được phép Check-in
              </span>
              <div className="mt-1.5 flex flex-wrap gap-3 rounded-lg bg-slate-50 p-2.5">
                {branches.map((b) => {
                  const isPrimary = b.id === editing.primaryBranchId;
                  const checked = isPrimary || editing.allowedBranchIds.includes(b.id);
                  return (
                    <label key={b.id} className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={isPrimary}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? Array.from(new Set([...editing.allowedBranchIds, b.id]))
                            : editing.allowedBranchIds.filter((x) => x !== b.id);
                          setEditing({ ...editing, allowedBranchIds: next });
                        }}
                        className="accent-[#E11D2E]"
                      />
                      <span>
                        {b.name}
                        {isPrimary ? " (Chính)" : ""}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ed-sal" className="block font-semibold text-slate-700">
                  Lương cơ bản (VND)
                </label>
                <input
                  id="ed-sal"
                  type="number"
                  value={editing.baseSalary}
                  onChange={(e) => setEditing({ ...editing, baseSalary: e.target.value })}
                  className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3"
                />
              </div>
              <div>
                <label htmlFor="ed-all" className="block font-semibold text-slate-700">
                  Phụ cấp cố định (VND)
                </label>
                <input
                  id="ed-all"
                  type="number"
                  value={editing.fixedAllowance}
                  onChange={(e) =>
                    setEditing({ ...editing, fixedAllowance: e.target.value })
                  }
                  className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3"
                />
              </div>
              <div>
                <label htmlFor="ed-ot" className="block font-semibold text-slate-700">
                  Đơn giá OT (đ/giờ)
                </label>
                <input
                  id="ed-ot"
                  type="number"
                  value={editing.overtimeHourlyRate}
                  onChange={(e) =>
                    setEditing({ ...editing, overtimeHourlyRate: e.target.value })
                  }
                  className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3"
                />
              </div>
            </div>

            {editErrorMsg && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {editErrorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={savingEdit}
              className="min-h-11 w-full rounded-xl bg-[#E11D2E] font-bold text-white disabled:opacity-60"
            >
              {savingEdit ? "Đang lưu..." : "Lưu thay đổi"}
            </button>
          </form>
        )}
      </dialog>
    </div>
  );
}
