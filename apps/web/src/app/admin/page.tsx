"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  formatVietnamDateTime,
  formatWorkDate,
  type AttendanceRecord,
} from "@chamcong/shared";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ClockAlert,
  Compass,
  Laptop,
  RefreshCw,
  Users,
} from "lucide-react";
import {
  Button,
  EmptyState,
  LoadingState,
  PageHeader,
  PastelKpiCard,
  PunctualityBadge,
  RequestStatusBadge,
  Surface,
} from "@/components/ui";
import { getCachedValue, setCachedValue } from "@/lib/client-cache";

interface DashboardAttendance extends AttendanceRecord {
  employees?: {
    employee_code: string;
    full_name: string;
  };
}

const MODE_LABELS: Record<string, string> = {
  branch: "Chi nhánh",
  field: "Hiện trường",
  wfh: "WFH",
};

interface DashboardSnapshot {
  todayRecords: DashboardAttendance[];
  totalEmployees: number;
  pendingLeaves: number;
  pendingOvertimes: number;
  pendingAdjustments: number;
}

const ADMIN_DASHBOARD_CACHE_KEY = "admin:dashboard";

export default function AdminDashboardPage() {
  const initialCached = getCachedValue<DashboardSnapshot>(ADMIN_DASHBOARD_CACHE_KEY, 120_000);
  const [todayRecords, setTodayRecords] = useState<DashboardAttendance[]>(
    initialCached?.todayRecords ?? [],
  );
  const [totalEmployees, setTotalEmployees] = useState(initialCached?.totalEmployees ?? 0);
  const [pendingLeaves, setPendingLeaves] = useState(initialCached?.pendingLeaves ?? 0);
  const [pendingOvertimes, setPendingOvertimes] = useState(
    initialCached?.pendingOvertimes ?? 0,
  );
  const [pendingAdjustments, setPendingAdjustments] = useState(
    initialCached?.pendingAdjustments ?? 0,
  );
  const [loading, setLoading] = useState(!initialCached);

  async function fetchSnapshot() {
    try {
      const res = await fetch("/api/v1/admin/dashboard");
      if (!res.ok) return;
      const json = (await res.json()) as Partial<DashboardSnapshot>;
      const snap: DashboardSnapshot = {
        todayRecords: json.todayRecords ?? [],
        totalEmployees: json.totalEmployees ?? 0,
        pendingLeaves: json.pendingLeaves ?? 0,
        pendingOvertimes: json.pendingOvertimes ?? 0,
        pendingAdjustments: json.pendingAdjustments ?? 0,
      };
      setCachedValue(ADMIN_DASHBOARD_CACHE_KEY, snap);
      setTodayRecords(snap.todayRecords);
      setTotalEmployees(snap.totalEmployees);
      setPendingLeaves(snap.pendingLeaves);
      setPendingOvertimes(snap.pendingOvertimes);
      setPendingAdjustments(snap.pendingAdjustments);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const res = await fetch("/api/v1/admin/dashboard");
        if (!active || !res.ok) return;
        const json = (await res.json()) as Partial<DashboardSnapshot>;
        const snap: DashboardSnapshot = {
          todayRecords: json.todayRecords ?? [],
          totalEmployees: json.totalEmployees ?? 0,
          pendingLeaves: json.pendingLeaves ?? 0,
          pendingOvertimes: json.pendingOvertimes ?? 0,
          pendingAdjustments: json.pendingAdjustments ?? 0,
        };
        setCachedValue(ADMIN_DASHBOARD_CACHE_KEY, snap);
        setTodayRecords(snap.todayRecords);
        setTotalEmployees(snap.totalEmployees);
        setPendingLeaves(snap.pendingLeaves);
        setPendingOvertimes(snap.pendingOvertimes);
        setPendingAdjustments(snap.pendingAdjustments);
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void init();
      }
    }, 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const branchCount = todayRecords.filter((r) => r.check_in_mode === "branch").length;
  const fieldCount = todayRecords.filter((r) => r.check_in_mode === "field").length;
  const wfhCount = todayRecords.filter((r) => r.check_in_mode === "wfh").length;
  const lateCount = todayRecords.filter(
    (r) => r.late_minutes > 0 || r.day_status === "late",
  ).length;
  const totalPending = pendingLeaves + pendingOvertimes + pendingAdjustments;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Tổng quan hôm nay (${formatWorkDate(new Date())})`}
        subtitle="Theo dõi điểm danh thời gian thực và yêu cầu chờ phê duyệt"
        actions={
          <Button variant="secondary" onClick={() => void fetchSnapshot()}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Làm mới
          </Button>
        }
      />

      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
        <PastelKpiCard
          eyebrow="NHÂN SỰ ĐANG LÀM VIỆC"
          label={`${todayRecords.length} người đã điểm danh hôm nay`}
          value={totalEmployees}
          unit="người"
          color="blue"
          watermarkIcon={Users}
        />
        <PastelKpiCard
          eyebrow="TẠI CHI NHÁNH"
          label="Chấm công hợp lệ trong bán kính"
          value={branchCount}
          unit="lượt"
          color="emerald"
          watermarkIcon={Building2}
        />
        <PastelKpiCard
          eyebrow="TÁC NGHIỆP HIỆN TRƯỜNG"
          label="Kèm tọa độ GPS và ảnh thực địa"
          value={fieldCount}
          unit="lượt"
          color="sky"
          watermarkIcon={Compass}
        />
        <PastelKpiCard
          eyebrow="LÀM VIỆC TỪ XA (WFH)"
          label="Làm việc trực tuyến ngoài văn phòng"
          value={wfhCount}
          unit="lượt"
          color="violet"
          watermarkIcon={Laptop}
        />
        <PastelKpiCard
          eyebrow="ĐI MUỘN HÔM NAY"
          label="Vượt thời gian ân hạn của ca"
          value={lateCount}
          unit="lượt"
          color={lateCount > 0 ? "red" : "blue"}
          watermarkIcon={ClockAlert}
        />
        <PastelKpiCard
          eyebrow="CHỜ PHÊ DUYỆT"
          label={`${pendingLeaves} nghỉ phép · ${pendingOvertimes} OT · ${pendingAdjustments} giải trình`}
          value={totalPending}
          unit="đơn"
          color={totalPending > 0 ? "amber" : "emerald"}
          watermarkIcon={CheckCircle2}
        />
      </div>

      {/* Lối tắt nhanh */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Link
          href="/admin/attendance?punctuality=late"
          className="flex min-h-12 items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-semibold text-slate-800 hover:border-slate-300 hover:bg-slate-50"
        >
          <span>Xem danh sách đi muộn hôm nay</span>
          <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
        </Link>
        <Link
          href="/admin/approvals"
          className="flex min-h-12 items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-semibold text-slate-800 hover:border-slate-300 hover:bg-slate-50"
        >
          <span>Phê duyệt đơn từ ({totalPending} chờ xử lý)</span>
          <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
        </Link>
        <Link
          href="/admin/payroll"
          className="flex min-h-12 items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-semibold text-slate-800 hover:border-slate-300 hover:bg-slate-50"
        >
          <span>Tổng hợp &amp; Xuất bảng lương</span>
          <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
        </Link>
      </div>

      <Surface padding="md">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h3 className="text-sm font-bold text-slate-900">Nhật ký điểm danh hôm nay</h3>
          <Link
            href="/admin/attendance"
            className="text-xs font-semibold text-[#dc2626] hover:underline"
          >
            Xem toàn bộ bảng chấm công →
          </Link>
        </div>

        {loading ? (
          <div className="pt-4">
            <LoadingState label="Đang tải dữ liệu điểm danh..." />
          </div>
        ) : todayRecords.length === 0 ? (
          <div className="pt-4">
            <EmptyState
              title="Chưa có lượt điểm danh nào hôm nay"
              description="Dữ liệu Check-in từ nhân viên sẽ tự động cập nhật tại đây."
            />
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-label="Danh sách điểm danh hôm nay"
            className="mt-3 overflow-x-auto"
          >
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Nhân viên
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Hình thức
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Vào ca
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Ra ca
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Địa chỉ ghi nhận
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Trạng thái
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {todayRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-slate-900">
                        {rec.employees?.full_name || rec.employee_id}
                      </p>
                      <p className="font-mono-tabular text-[11px] text-slate-500">
                        {rec.employees?.employee_code}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">
                      {MODE_LABELS[rec.check_in_mode] ?? rec.check_in_mode}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono-tabular text-slate-900">
                          {formatVietnamDateTime(new Date(rec.check_in_at)).slice(11)}
                        </span>
                        <PunctualityBadge
                          lateMinutes={rec.late_minutes}
                          dayStatus={rec.day_status}
                        />
                      </div>
                    </td>
                    <td className="font-mono-tabular px-3 py-2.5 text-slate-700">
                      {rec.check_out_at
                        ? formatVietnamDateTime(new Date(rec.check_out_at)).slice(11)
                        : "Đang làm"}
                    </td>
                    <td className="max-w-xs truncate px-3 py-2.5 text-slate-600">
                      {rec.check_in_address || `${rec.check_in_lat}, ${rec.check_in_lng}`}
                    </td>
                    <td className="px-3 py-2.5">
                      <RequestStatusBadge status={rec.approval_status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Surface>
    </div>
  );
}
