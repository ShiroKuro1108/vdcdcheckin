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
  PunctualityBadge,
  RequestStatusBadge,
  StatTile,
  Surface,
} from "@/components/ui";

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

export default function AdminDashboardPage() {
  const [todayRecords, setTodayRecords] = useState<DashboardAttendance[]>([]);
  const [totalEmployees, setTotalEmployees] = useState(0);
  const [pendingLeaves, setPendingLeaves] = useState(0);
  const [pendingOvertimes, setPendingOvertimes] = useState(0);
  const [pendingAdjustments, setPendingAdjustments] = useState(0);
  const [loading, setLoading] = useState(true);

  async function fetchSnapshot() {
    const today = formatWorkDate(new Date());
    try {
      const [attRes, empRes, leaveRes, otRes, adjRes] = await Promise.all([
        fetch(`/api/v1/attendance/history?from=${today}&to=${today}&page=1&pageSize=100`),
        fetch("/api/v1/admin/employees"),
        fetch("/api/v1/leaves"),
        fetch("/api/v1/overtime"),
        fetch("/api/v1/attendance/adjustments"),
      ]);

      if (attRes.ok) {
        const aJson = (await attRes.json()) as { items?: DashboardAttendance[] };
        setTodayRecords(aJson.items ?? []);
      }
      if (empRes.ok) {
        const eJson = (await empRes.json()) as { items?: Array<{ employment_status: string }> };
        setTotalEmployees(
          (eJson.items ?? []).filter((e) => e.employment_status === "active").length,
        );
      }
      if (leaveRes.ok) {
        const lJson = (await leaveRes.json()) as { items?: Array<{ status: string }> };
        setPendingLeaves(
          (lJson.items ?? []).filter((l) => l.status === "pending").length,
        );
      }
      if (otRes.ok) {
        const oJson = (await otRes.json()) as { items?: Array<{ status: string }> };
        setPendingOvertimes(
          (oJson.items ?? []).filter((o) => o.status === "pending").length,
        );
      }
      if (adjRes.ok) {
        const jJson = (await adjRes.json()) as { items?: Array<{ status: string }> };
        setPendingAdjustments(
          (jJson.items ?? []).filter((j) => j.status === "pending").length,
        );
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    async function init() {
      const today = formatWorkDate(new Date());
      try {
        const [attRes, empRes, leaveRes, otRes, adjRes] = await Promise.all([
          fetch(`/api/v1/attendance/history?from=${today}&to=${today}&page=1&pageSize=100`),
          fetch("/api/v1/admin/employees"),
          fetch("/api/v1/leaves"),
          fetch("/api/v1/overtime"),
          fetch("/api/v1/attendance/adjustments"),
        ]);
        if (!active) return;
        if (attRes.ok) {
          const aJson = (await attRes.json()) as { items?: DashboardAttendance[] };
          setTodayRecords(aJson.items ?? []);
        }
        if (empRes.ok) {
          const eJson = (await empRes.json()) as { items?: Array<{ employment_status: string }> };
          setTotalEmployees(
            (eJson.items ?? []).filter((e) => e.employment_status === "active").length,
          );
        }
        if (leaveRes.ok) {
          const lJson = (await leaveRes.json()) as { items?: Array<{ status: string }> };
          setPendingLeaves(
            (lJson.items ?? []).filter((l) => l.status === "pending").length,
          );
        }
        if (otRes.ok) {
          const oJson = (await otRes.json()) as { items?: Array<{ status: string }> };
          setPendingOvertimes(
            (oJson.items ?? []).filter((o) => o.status === "pending").length,
          );
        }
        if (adjRes.ok) {
          const jJson = (await adjRes.json()) as { items?: Array<{ status: string }> };
          setPendingAdjustments(
            (jJson.items ?? []).filter((j) => j.status === "pending").length,
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    const timer = window.setInterval(() => void init(), 30_000);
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
        <StatTile
          label="Nhân sự đang hoạt động"
          value={totalEmployees}
          subtext={`${todayRecords.length} người đã điểm danh hôm nay`}
          icon={<Users className="h-4 w-4" aria-hidden="true" />}
        />
        <StatTile
          label="Tại chi nhánh"
          value={branchCount}
          subtext="Chấm công hợp lệ trong bán kính"
          tone="success"
          icon={<Building2 className="h-4 w-4" aria-hidden="true" />}
        />
        <StatTile
          label="Tác nghiệp hiện trường"
          value={fieldCount}
          subtext="Kèm tọa độ GPS và ảnh thực địa"
          tone="info"
          icon={<Compass className="h-4 w-4" aria-hidden="true" />}
        />
        <StatTile
          label="Làm việc từ xa (WFH)"
          value={wfhCount}
          subtext="Làm việc trực tuyến ngoài văn phòng"
          icon={<Laptop className="h-4 w-4" aria-hidden="true" />}
        />
        <StatTile
          label="Đi muộn hôm nay"
          value={lateCount}
          tone={lateCount > 0 ? "danger" : "default"}
          subtext="Vượt thời gian ân hạn của ca"
          icon={<ClockAlert className="h-4 w-4" aria-hidden="true" />}
        />
        <StatTile
          label="Yêu cầu chờ phê duyệt"
          value={totalPending}
          tone={totalPending > 0 ? "warning" : "default"}
          subtext={`${pendingLeaves} nghỉ phép · ${pendingOvertimes} OT · ${pendingAdjustments} giải trình`}
          icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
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
