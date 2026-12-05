import Link from "next/link";
import { Building2, Crown, ShieldCheck, Smartphone } from "lucide-react";
import { getServerEnv } from "@/lib/env";

export default function HomePage() {
  const env = getServerEnv();

  return (
    <main className="vdcd-tech-surface relative flex min-h-dvh flex-col justify-center overflow-hidden px-6 py-12">
      {/* Sóng công nghệ xanh băng nhẹ phía dưới theo theme VDCD */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 220"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-44 w-full opacity-70"
        preserveAspectRatio="none"
      >
        <path
          d="M0,160 C320,60 560,210 920,120 C1180,55 1320,110 1440,80 L1440,220 L0,220 Z"
          fill="#e0f2fe"
        />
        <path
          d="M0,185 C360,110 680,220 1040,145 C1240,105 1360,140 1440,120 L1440,220 L0,220 Z"
          fill="#bae6fd"
          opacity="0.45"
        />
      </svg>

      <div className="relative mx-auto w-full max-w-5xl rounded-2xl border border-slate-200/80 bg-white/95 p-8 shadow-sm backdrop-blur-xs">
        <div className="flex flex-col gap-4 border-b border-slate-100 pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-lg font-extrabold tracking-tight text-slate-900">
              Hệ thống Chấm công Đa Chi nhánh
            </p>
            <p className="text-xs font-medium text-slate-500">
              Quản trị tập trung · Check-in GPS · Tính công &amp; Bảng lương
            </p>
          </div>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-800">
            <ShieldCheck className="h-3.5 w-3.5 text-[#E11D2E]" aria-hidden="true" />
            Hệ thống Chấm công &amp; Lương Nội bộ
          </span>
        </div>

        <h1 className="mt-6 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Cổng Vận hành Chấm công Đa kênh
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
          Ghi nhận thời gian làm việc tại chi nhánh, hiện trường và WFH với ảnh đóng dấu
          tọa độ GPS – thời gian thực, quản lý nghỉ phép và xuất bảng lương cá nhân trên
          Mobile Web PWA &amp; Web Quản trị.
        </p>

        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          <Link
            href="/m"
            className="group rounded-xl border border-slate-200 bg-slate-50/70 p-5 transition hover:border-[#E11D2E] hover:bg-red-50/30"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E11D2E] text-white shadow-xs">
                <Smartphone className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Mobile Web / PWA Nhân viên
                </h2>
                <p className="text-xs font-medium text-slate-500">Đường dẫn /m</p>
              </div>
            </div>
            <p className="mt-3 text-sm text-slate-600">
              Check-in camera trực tiếp + watermark địa điểm GPS, gửi giải trình, đơn
              nghỉ phép và tải phiếu lương PDF/XLSX/CSV.
            </p>
          </Link>

          <Link
            href="/admin"
            className="group rounded-xl border border-slate-200 bg-slate-50/70 p-5 transition hover:border-slate-900 hover:bg-sky-50/40"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
                <Building2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Cổng Quản trị Chi nhánh (Admin)
                </h2>
                <p className="text-xs font-medium text-slate-500">Đường dẫn /admin</p>
              </div>
            </div>
            <p className="mt-3 text-sm text-slate-600">
              Giám sát nhân sự, đi muộn, đối soát ảnh GPS, duyệt phép và chốt lương độc lập
              trong phạm vi chi nhánh được phân công.
            </p>
          </Link>

          <Link
            href="/superadmin"
            className="group rounded-xl border border-slate-200 bg-slate-50/70 p-5 transition hover:border-[#E11D2E] hover:bg-slate-100/70"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-950 text-white shadow-xs">
                <Crown className="h-5 w-5 text-[#E11D2E]" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Cổng Superadmin Hệ thống
                </h2>
                <p className="text-xs font-medium text-slate-500">Đường dẫn /superadmin</p>
              </div>
            </div>
            <p className="mt-3 text-sm text-slate-600">
              Tạo &amp; cấp tài khoản Admin cho từng chi nhánh/doanh nghiệp, quản lý danh mục
              chung và xem nhật ký bảo trì hệ thống.
            </p>
          </Link>
        </div>

        <section
          aria-label="Trạng thái hạ tầng"
          className="mt-8 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
        >
          <dl className="grid gap-3 text-xs sm:grid-cols-3">
            <div className="rounded-lg bg-white p-3 ring-1 ring-slate-200">
              <dt className="text-slate-500">Cơ sở dữ liệu Supabase</dt>
              <dd className="mt-1 font-semibold text-slate-900">
                {env.supabaseConfigured ? "Đã kết nối" : "Chưa gắn khóa (.env.local)"}
              </dd>
            </div>
            <div className="rounded-lg bg-white p-3 ring-1 ring-slate-200">
              <dt className="text-slate-500">Định vị &amp; Địa chỉ GPS</dt>
              <dd className="mt-1 font-semibold text-slate-900">
                OSM Nominatim (Mặc định) · {env.timezone}
              </dd>
            </div>
            <div className="rounded-lg bg-white p-3 ring-1 ring-slate-200">
              <dt className="text-slate-500">Web Push (VAPID)</dt>
              <dd className="mt-1 font-semibold text-slate-900">
                {env.webPushServerConfigured
                  ? "Đã kích hoạt khóa VAPID"
                  : "Service Worker sẵn sàng"}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </main>
  );
}
