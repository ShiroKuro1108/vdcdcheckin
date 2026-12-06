import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Building2, Crown, MapPin, Smartphone } from "lucide-react";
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

function getVietnameseTodayLabel(): string {
  const parts = new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(new Date());
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const year = parts.find((p) => p.type === "year")?.value ?? "";
  const cap = weekday.charAt(0).toUpperCase() + weekday.slice(1);
  return `${cap}, ${day}/${month}/${year}`;
}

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
      title: "Chấm công",
      description:
        "Chấm công của bạn và các đơn từ gửi: nghỉ, tăng ca, giải trình, phiếu lương.",
      tags: ["Chấm công", "Đơn nghỉ", "Đơn OT", "Đơn giải trình"],
      icon: Smartphone,
      iconStyle: "bg-emerald-50 text-emerald-700",
      ctaColor: "text-emerald-700",
    },
    {
      href: "/admin",
      roles: ["manager", "admin", "superadmin"],
      title: "Quản trị Chi nhánh",
      description:
        "Kiểm tra chấm công, duyệt yêu cầu, hồ sơ nhân sự, ca làm và bảng lương chi nhánh.",
      tags: ["Bảng công", "Duyệt đơn", "Nhân sự", "Bảng lương"],
      icon: Building2,
      iconStyle: "bg-sky-50 text-sky-700",
      ctaColor: "text-sky-700",
    },
    {
      href: "/superadmin",
      roles: ["superadmin"],
      title: "Quản trị Hệ thống",
      description:
        "Tạo & cấp tài khoản Admin chi nhánh, danh mục chung và xem nhật ký hệ thống.",
      tags: ["Tài khoản Admin", "Chi nhánh", "Nhật ký"],
      icon: Crown,
      iconStyle: "bg-red-50 text-[#d71920]",
      ctaColor: "text-[#d71920]",
    },
  ];

  const visiblePortals = allPortals.filter((p) => p.roles.includes(profile.role));
  const gridColsClass =
    visiblePortals.length === 1
      ? "sm:grid-cols-1 max-w-sm mx-auto"
      : visiblePortals.length === 2
        ? "sm:grid-cols-2 max-w-2xl mx-auto"
        : "sm:grid-cols-3 max-w-4xl mx-auto";

  const displayName = employee?.full_name || profile.email;
  const initialChar = displayName.trim().charAt(0).toUpperCase();
  const todayLabel = getVietnameseTodayLabel();

  return (
    <div className="flex min-h-dvh flex-col bg-[#f8f9fb]">
      {/* TOP BAR giống VDCD HRIS #/vi/home */}
      <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#d71920]" aria-hidden="true" />
          <span className="text-sm font-extrabold tracking-tight text-slate-900">
            Hệ thống Chấm công
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-1.5 text-xs text-slate-600 sm:inline-flex">
            <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {todayLabel}
          </span>

          <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pr-3 pl-1.5 text-xs">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-sky-100 font-bold text-sky-700">
              {initialChar}
            </span>
            <div className="hidden leading-tight sm:block">
              <p className="font-semibold text-slate-900">{displayName}</p>
              <p className="text-[10px] text-slate-500">
                {ROLE_LABELS[profile.role] ?? profile.role}
              </p>
            </div>
          </div>

          <HomeLogoutButton />
        </div>
      </header>

      {/* CENTERED PORTAL CHOOSER (VDCD HRIS STYLE) */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-4 py-12">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1 text-xs font-medium text-slate-600 shadow-2xs">
          <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          Hệ thống chấm công hiện trường
        </span>

        <h1 className="mt-4 text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Chọn nhóm chức năng
        </h1>
        <p className="mt-2 max-w-md text-center text-xs leading-5 text-slate-500 sm:text-sm">
          Mỗi nhóm gom các chức năng cùng nghiệp vụ, chỉ hiện nhóm mà vai trò của bạn vào được
        </p>

        <div className={`mt-8 grid w-full gap-4 ${gridColsClass}`}>
          {visiblePortals.map((portal) => {
            const Icon = portal.icon;
            return (
              <Link
                key={portal.href}
                href={portal.href}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:border-slate-300 hover:shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-xl ${portal.iconStyle}`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <h2 className="text-base font-bold text-slate-900">
                        {portal.title}
                      </h2>
                    </div>
                    <span className="text-slate-400 transition-transform group-hover:translate-x-0.5">
                      ›
                    </span>
                  </div>

                  <p className="mt-3 text-xs leading-5 text-slate-600">
                    {portal.description}
                  </p>

                  <div className="mt-3.5 flex flex-wrap gap-1.5">
                    {portal.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <span
                  className={`mt-5 inline-flex items-center gap-1 text-xs font-bold ${portal.ctaColor}`}
                >
                  Vào portal
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>
      </main>
    </div>
  );
}
