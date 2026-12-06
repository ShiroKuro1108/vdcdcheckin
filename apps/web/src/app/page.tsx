import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Building2, Crown, ShieldCheck, Smartphone } from "lucide-react";
import { HomeLogoutButton } from "@/components/home-logout-button";
import { getServerEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const ROLE_LABELS: Record<string, string> = {
  superadmin: "Superadmin",
  admin: "Admin chi nhánh",
  manager: "Quản lý",
  employee: "Nhân viên",
};

export default async function HomePage() {
  const env = getServerEnv();
  if (!env.supabaseConfigured || !env.supabaseAdminConfigured) {
    redirect("/m/login");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/m/login");
  }

  const admin = createAdminClient();
  const [{ data: profile }, { data: employee }] = await Promise.all([
    admin
      .from("user_profiles")
      .select("id, email, role, is_active, must_change_password")
      .eq("id", user.id)
      .maybeSingle<{
        id: string;
        email: string;
        role: "superadmin" | "admin" | "manager" | "employee";
        is_active: boolean;
        must_change_password: boolean;
      }>(),
    admin
      .from("employees")
      .select("full_name, employee_code")
      .eq("user_id", user.id)
      .maybeSingle<{ full_name: string; employee_code: string }>(),
  ]);

  if (!profile || !profile.is_active) {
    redirect("/m/login");
  }

  if (profile.must_change_password) {
    redirect("/m/change-password");
  }

  const allPortals = [
    {
      href: "/m",
      roles: ["employee", "manager", "admin", "superadmin"],
      title: "Cổng Nhân viên (Mobile Web)",
      path: "/m",
      description:
        "Chấm công GPS & camera trực tiếp, xem thống kê tháng, gửi đơn OT/nghỉ phép và tải phiếu lương.",
      icon: Smartphone,
      iconBg: "bg-[#dc2626] text-white",
    },
    {
      href: "/admin",
      roles: ["manager", "admin", "superadmin"],
      title: "Cổng Quản trị Chi nhánh",
      path: "/admin",
      description:
        "Theo dõi chấm công, duyệt yêu cầu, quản lý nhân sự, ca làm việc và vận hành bảng lương chi nhánh.",
      icon: Building2,
      iconBg: "bg-slate-900 text-white",
    },
    {
      href: "/superadmin",
      roles: ["superadmin"],
      title: "Cổng Superadmin Hệ thống",
      path: "/superadmin",
      description:
        "Khởi tạo chi nhánh, cấp phát tài khoản Admin và giám sát nhật ký bảo trì toàn hệ thống.",
      icon: Crown,
      iconBg: "bg-slate-800 text-white",
    },
  ];

  const visiblePortals = allPortals.filter((p) => p.roles.includes(profile.role));
  const gridColsClass =
    visiblePortals.length === 1
      ? "sm:grid-cols-1 max-w-md"
      : visiblePortals.length === 2
        ? "sm:grid-cols-2"
        : "sm:grid-cols-3";

  return (
    <main className="flex min-h-dvh flex-col justify-center bg-[#f8fafc] px-4 py-10 sm:px-6">
      <div className="mx-auto w-full max-w-5xl rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-col gap-3 border-b border-slate-200 pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#dc2626]" aria-hidden="true" />
              <span className="text-xs font-semibold text-slate-500">
                Nền tảng Vận hành Nhân sự &amp; Chấm công
              </span>
            </div>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Trang chủ Hệ thống
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
              <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              <span>
                {employee?.full_name || profile.email} ·{" "}
                {ROLE_LABELS[profile.role] ?? profile.role}
              </span>
            </span>
            <HomeLogoutButton />
          </div>
        </div>

        <p className="mt-5 max-w-2xl text-sm leading-6 text-slate-600">
          Các cổng làm việc được hiển thị theo phân quyền tài khoản của bạn.
        </p>

        <div className={`mt-6 grid gap-4 ${gridColsClass}`}>
          {visiblePortals.map((portal) => {
            const Icon = portal.icon;
            return (
              <Link
                key={portal.href}
                href={portal.href}
                className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-400 hover:bg-slate-50"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-lg ${portal.iconBg}`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <span className="font-mono-tabular text-xs font-medium text-slate-400">
                      {portal.path}
                    </span>
                  </div>
                  <h2 className="mt-4 text-base font-bold text-slate-900">
                    {portal.title}
                  </h2>
                  <p className="mt-1.5 text-sm leading-5 text-slate-600">
                    {portal.description}
                  </p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#dc2626] group-hover:underline">
                  Truy cập ngay
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>

        <section
          aria-label="Trạng thái hệ thống"
          className="mt-8 grid gap-3 border-t border-slate-200 pt-6 text-xs sm:grid-cols-3"
        >
          <div>
            <p className="text-slate-500">Cơ sở dữ liệu</p>
            <p className="mt-1 font-semibold text-slate-900">
              {env.supabaseConfigured ? "Đã kết nối Supabase" : "Chưa cấu hình (.env.local)"}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Định vị &amp; Múi giờ</p>
            <p className="mt-1 font-semibold text-slate-900">
              OSM Nominatim · {env.timezone}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Thông báo đẩy</p>
            <p className="mt-1 font-semibold text-slate-900">
              {env.webPushServerConfigured ? "Đã bật Web Push VAPID" : "Service Worker sẵn sàng"}
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
