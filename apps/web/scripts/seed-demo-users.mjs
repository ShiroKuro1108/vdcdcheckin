import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocalIfPresent() {
  const envPath = path.resolve(import.meta.dirname, "../.env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const val = trimmed.slice(eqIndex + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocalIfPresent();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const DEMO_PASSWORD = process.env.DEMO_SEED_PASSWORD;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY || SUPABASE_URL.includes("your-project-ref")) {
  console.error("Thiếu NEXT_PUBLIC_SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY hợp lệ.");
  process.exit(1);
}

if (!DEMO_PASSWORD || DEMO_PASSWORD.length < 8) {
  console.error(
    "Vui lòng truyền biến môi trường DEMO_SEED_PASSWORD (>= 8 ký tự) khi chạy script seed demo.",
  );
  process.exit(1);
}

const supabase = createClient(new URL(SUPABASE_URL).origin, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const DEMO_USERS = [
  {
    email: "superadmin@vdcd.vn",
    role: "superadmin",
    employeeCode: "VDCD-000",
    fullName: "Superadmin Hệ thống VDCD",
    deptCode: "HCNS",
    canField: true,
    canWfh: true,
    baseSalary: 0,
    fixedAllowance: 0,
  },
  {
    email: "admin@vdcd.vn",
    role: "admin",
    employeeCode: "VDCD-001",
    fullName: "Quản trị viên VDCD",
    deptCode: "HCNS",
    canField: true,
    canWfh: true,
    baseSalary: 25_000_000,
    fixedAllowance: 2_000_000,
  },
  {
    email: "quanly@vdcd.vn",
    role: "manager",
    employeeCode: "VDCD-002",
    fullName: "Trưởng bộ phận Kỹ thuật",
    deptCode: "KT",
    canField: true,
    canWfh: true,
    baseSalary: 20_000_000,
    fixedAllowance: 1_500_000,
  },
  {
    email: "nhanvien@vdcd.vn",
    role: "employee",
    employeeCode: "VDCD-003",
    fullName: "Nguyễn Văn An",
    deptCode: "KT",
    canField: true,
    canWfh: true,
    baseSalary: 14_000_000,
    fixedAllowance: 1_000_000,
  },
];

async function main() {
  const { data: branch, error: branchErr } = await supabase
    .from("branches")
    .select("id")
    .eq("code", "HCM-HQ")
    .maybeSingle();

  const { data: departments, error: deptErr } = await supabase
    .from("departments")
    .select("id, code");
  const deptMap = new Map((departments ?? []).map((d) => [d.code, d.id]));

  const { data: shift, error: shiftErr } = await supabase
    .from("shifts")
    .select("id")
    .eq("code", "CA_HC")
    .maybeSingle();

  if (branchErr || deptErr || shiftErr) {
    console.error("Lỗi truy vấn Supabase:", {
      branchErr: branchErr?.message,
      deptErr: deptErr?.message,
      shiftErr: shiftErr?.message,
    });
    process.exit(1);
  }

  if (!branch || deptMap.size === 0 || !shift) {
    console.error("Vui lòng chạy supabase/migrations và supabase/seed.sql trước khi seed tài khoản demo.");
    process.exit(1);
  }

  const { data: existingAuthUsers } = await supabase.auth.admin.listUsers();
  const authByEmail = new Map(
    (existingAuthUsers?.users ?? []).map((u) => [u.email?.toLowerCase(), u]),
  );

  let managerEmployeeId = null;

  for (const spec of DEMO_USERS) {
    let authUser = authByEmail.get(spec.email);
    if (!authUser) {
      const { data, error } = await supabase.auth.admin.createUser({
        email: spec.email,
        password: DEMO_PASSWORD,
        email_confirm: true,
      });
      if (error || !data.user) {
        throw new Error(`Không thể tạo Auth user ${spec.email}: ${error?.message}`);
      }
      authUser = data.user;
    }

    await supabase.from("user_profiles").upsert({
      id: authUser.id,
      email: spec.email,
      role: spec.role,
      is_active: true,
      must_change_password: false,
    });

    const deptId = deptMap.get(spec.deptCode) ?? Array.from(deptMap.values())[0];

    const { data: emp, error: empErr } = await supabase
      .from("employees")
      .upsert(
        {
          user_id: authUser.id,
          employee_code: spec.employeeCode,
          full_name: spec.fullName,
          work_email: spec.email,
          primary_branch_id: branch.id,
          department_id: deptId,
          default_shift_id: shift.id,
          can_field_check_in: spec.canField,
          can_wfh_check_in: spec.canWfh,
          employment_status: "active",
        },
        { onConflict: "employee_code" },
      )
      .select("id")
      .single();

    if (empErr || !emp) {
      throw new Error(`Lỗi upsert employee ${spec.employeeCode}: ${empErr?.message}`);
    }

    if (spec.role === "admin") {
      await supabase
        .from("admin_branch_scopes")
        .upsert(
          { user_id: authUser.id, branch_id: branch.id },
          { onConflict: "user_id,branch_id" },
        );
    }

    if (spec.role === "manager") {
      managerEmployeeId = emp.id;
      const { data: existingScope } = await supabase
        .from("manager_scopes")
        .select("id")
        .eq("employee_id", emp.id)
        .eq("branch_id", branch.id)
        .is("department_id", null)
        .maybeSingle();

      if (existingScope) {
        await supabase
          .from("manager_scopes")
          .update({ can_view_payroll: true })
          .eq("id", existingScope.id);
      } else {
        await supabase.from("manager_scopes").insert({
          employee_id: emp.id,
          branch_id: branch.id,
          department_id: null,
          can_view_payroll: true,
        });
      }
    }

    await supabase.from("employee_compensation").upsert({
      employee_id: emp.id,
      base_salary: spec.baseSalary,
      fixed_allowance: spec.fixedAllowance,
      field_allowance_per_day: 100_000,
      overtime_hourly_rate: 150_000,
    });

    await supabase.from("leave_balances").upsert(
      {
        employee_id: emp.id,
        year: new Date().getUTCFullYear(),
        leave_type: "annual",
        entitled_days: 12,
        carried_over_days: 0,
        used_days: 0,
        pending_days: 0,
      },
      { onConflict: "employee_id,year,leave_type" },
    );

    console.log(`✓ Đã đồng bộ tài khoản demo: ${spec.email} (${spec.role})`);
  }

  if (managerEmployeeId) {
    await supabase
      .from("employees")
      .update({ direct_manager_id: managerEmployeeId })
      .eq("employee_code", "VDCD-003");
  }

  console.log("Hoàn tất khởi tạo 4 tài khoản demo (Superadmin + Admin + Manager + Employee).");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
