"use client";

import { useEffect, useRef, useState } from "react";
import type { Branch, Department, Shift, UserRole } from "@chamcong/shared";
import { UserPlus } from "lucide-react";

interface EmployeeRow {
  id: string;
  employee_code: string;
  full_name: string;
  work_email: string;
  phone: string | null;
  employment_status: string;
  can_field_check_in: boolean;
  can_wfh_check_in: boolean;
  user_profiles?: {
    role: UserRole;
    is_active: boolean;
    must_change_password: boolean;
  } | null;
  branches?: { name: string } | null;
  departments?: { name: string } | null;
  compensation?: {
    base_salary: number;
    fixed_allowance: number;
  } | null;
}

export default function AdminEmployeesPage() {
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);

  const createDialogRef = useRef<HTMLDialogElement>(null);
  const [email, setEmail] = useState("");
  const [employeeCode, setEmployeeCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<UserRole>("employee");
  const [branchId, setBranchId] = useState("");
  const [deptId, setDeptId] = useState("");
  const [shiftId, setShiftId] = useState("");
  const [baseSalary, setBaseSalary] = useState("12000000");
  const [canField, setCanField] = useState(false);
  const [canWfh, setCanWfh] = useState(false);

  const [creating, setCreating] = useState(false);
  const [createdPasswordInfo, setCreatedPasswordInfo] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function reload() {
    const res = await fetch("/api/v1/admin/employees");
    if (res.ok) {
      const json = (await res.json()) as { items?: EmployeeRow[] };
      setEmployees(json.items ?? []);
    }
  }

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [eRes, bRes, dRes, sRes] = await Promise.all([
          fetch("/api/v1/admin/employees"),
          fetch("/api/v1/admin/branches"),
          fetch("/api/v1/admin/departments"),
          fetch("/api/v1/admin/shifts"),
        ]);
        if (!active) return;
        if (eRes.ok) {
          setEmployees(((await eRes.json()) as { items?: EmployeeRow[] }).items ?? []);
        }
        if (bRes.ok) {
          const bList = ((await bRes.json()) as { items?: Branch[] }).items ?? [];
          setBranches(bList);
          if (bList[0]) setBranchId(bList[0].id);
        }
        if (dRes.ok) {
          const dList = ((await dRes.json()) as { items?: Department[] }).items ?? [];
          setDepartments(dList);
          if (dList[0]) setDeptId(dList[0].id);
        }
        if (sRes.ok) {
          const sList = ((await sRes.json()) as { items?: Shift[] }).items ?? [];
          setShifts(sList);
          if (sList[0]) setShiftId(sList[0].id);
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
          departmentId: deptId,
          defaultShiftId: shiftId || undefined,
          canFieldCheckIn: canField,
          canWfhCheckIn: canWfh,
          baseSalary: Number(baseSalary) || 0,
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
      await reload();
    } finally {
      setCreating(false);
    }
  }

  async function togglePermission(
    emp: EmployeeRow,
    field: "canFieldCheckIn" | "canWfhCheckIn" | "isActiveAccount",
    nextVal: boolean,
  ) {
    await fetch("/api/v1/admin/employees", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: emp.id, [field]: nextVal }),
    });
    await reload();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Hồ sơ Nhân sự &amp; Cấp phát Tài khoản
          </h2>
          <p className="text-xs text-slate-500">
            Cấp tài khoản nội bộ kèm yêu cầu đổi mật khẩu lần đầu và phân quyền hiện
            trường / WFH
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

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div tabIndex={0} role="region" aria-label="Danh sách nhân sự" className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th scope="col" className="px-3 py-2.5 font-semibold">Mã NV</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Họ tên &amp; Email</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Chi nhánh / Phòng ban</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Vai trò</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Quyền Chấm công</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Lương CB (VND)</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Tài khoản</th>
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
                employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2.5 font-bold text-slate-900">
                      {emp.employee_code}
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-slate-900">{emp.full_name}</p>
                      <p className="text-[11px] text-slate-500">{emp.work_email}</p>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">
                      {emp.branches?.name} · {emp.departments?.name}
                    </td>
                    <td className="px-3 py-2.5 font-semibold uppercase text-slate-800">
                      {emp.user_profiles?.role ?? "—"}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void togglePermission(
                              emp,
                              "canFieldCheckIn",
                              !emp.can_field_check_in,
                            )
                          }
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                            emp.can_field_check_in
                              ? "bg-sky-100 text-sky-900"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          Hiện trường: {emp.can_field_check_in ? "Bật" : "Tắt"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void togglePermission(
                              emp,
                              "canWfhCheckIn",
                              !emp.can_wfh_check_in,
                            )
                          }
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                            emp.can_wfh_check_in
                              ? "bg-indigo-100 text-indigo-900"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          WFH: {emp.can_wfh_check_in ? "Bật" : "Tắt"}
                        </button>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-slate-900">
                      {emp.compensation
                        ? new Intl.NumberFormat("vi-VN").format(emp.compensation.base_salary)
                        : "Ẩn"}
                    </td>
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          void togglePermission(
                            emp,
                            "isActiveAccount",
                            !(emp.user_profiles?.is_active ?? true),
                          )
                        }
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                          emp.user_profiles?.is_active
                            ? "bg-emerald-50 text-emerald-800"
                            : "bg-red-50 text-red-800"
                        }`}
                      >
                        {emp.user_profiles?.is_active ? "Hoạt động" : "Đang khóa"}
                      </button>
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
                <option value="admin">Quản trị viên (Admin)</option>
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
    </div>
  );
}
