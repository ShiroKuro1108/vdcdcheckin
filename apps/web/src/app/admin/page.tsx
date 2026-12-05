"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  formatVietnamDateTime,
  formatWorkDate,
  type AttendanceRecord,
} from "@chamcong/shared";
import {
  Building2,
  CheckCircle2,
  ClockAlert,
  Compass,
  Laptop,
  RefreshCw,
  Users,
} from "lucide-react";

interface DashboardAttendance extends AttendanceRecord {
  employees?: {
    employee_code: string;
    full_name: string;
  };
}

export default function AdminDashboardPage() {
  const [todayRecords, setTodayRecords] = useState<DashboardAttendance[]>([]);
  const [totalEmployees, setTotalEmployees] = useState(0);
  const [pendingLeaves, setPendingLeaves] = useState(0);
  const [pendingAdjustments, setPendingAdjustments] = useState(0);
  const [loading, setLoading] = useState(true);

  async function fetchSnapshot() {
    const today = formatWorkDate(new Date());
    try {
      const [attRes, empRes, leaveRes, adjRes] = await Promise.all([
        fetch(`/api/v1/attendance/history?from=${today}&to=${today}&page=1&pageSize=100`),
        fetch("/api/v1/admin/employees"),
        fetch("/api/v1/leaves"),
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
        const [attRes, empRes, leaveRes, adjRes] = await Promise.all([
          fetch(`/api/v1/attendance/history?from=${today}&to=${today}&page=1&pageSize=100`),
          fetch("/api/v1/admin/employees"),
          fetch("/api/v1/leaves"),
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
  const pendingFieldCount = todayRecords.filter(
    (r) => r.approval_status === "pending_review",
  ).length;

  const cards = [
    {
      label: "Nhân sự đang hoạt động",
      value: totalEmployees,
      sub: `${todayRecords.length} đã điểm danh hôm nay`,
      icon: Users,
      accent: "text-slate-900",
    },
    {
      label: "Tại chi nhánh",
      value: branchCount,
      sub: "GPS trong hàng rào địa lý",
      icon: Building2,
      accent: "text-emerald-700",
    },
    {
      label: "Tác nghiệp hiện trường",
      value: fieldCount,
      sub:
        pendingFieldCount > 0
          ? `${pendingFieldCount} bản ghi chờ rà soát`
          : "Tự động duyệt · kèm ảnh GPS",
      icon: Compass,
      accent: "text-sky-700",
    },
    {
      label: "Làm việc từ xa (WFH)",
      value: wfhCount,
      sub: "Đã xác thực ảnh & quyền WFH",
      icon: Laptop,
      accent: "text-indigo-700",
    },
    {
      label: "Đi muộn hôm nay",
      value: lateCount,
      sub: "Vượt thời gian ân hạn ca",
      icon: ClockAlert,
      accent: "text-[#E11D2E]",
    },
    {
      label: "Đơn chờ phê duyệt",
      value: pendingLeaves + pendingAdjustments,
      sub: `${pendingLeaves} nghỉ phép · ${pendingAdjustments} giải trình`,
      icon: CheckCircle2,
      accent: "text-amber-700",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Tổng quan Chấm công Hôm nay ({formatWorkDate(new Date())})
          </h2>
          <p className="text-xs text-slate-500">
            Tự động làm mới mỗi 30 giây theo dữ liệu máy chủ
          </p>
        </div>
        <button
          type="button"
          onClick={() => void fetchSnapshot()}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          Làm mới
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">{card.label}</p>
                <Icon className={`h-4 w-4 ${card.accent}`} aria-hidden="true" />
              </div>
              <p className={`mt-2 text-3xl font-extrabold ${card.accent}`}>
                {card.value}
              </p>
              <div className="mt-1 flex items-center justify-between gap-2 text-xs text-slate-500">
                <span>{card.sub}</span>
                {card.label === "Đi muộn hôm nay" && (
                  <Link
                    href="/admin/attendance?punctuality=late"
                    className="font-semibold text-[#E11D2E] hover:underline"
                  >
                    Lọc đi muộn →
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">
            Nhật ký điểm danh hôm nay
          </h3>
          <Link
            href="/admin/attendance"
            className="text-xs font-semibold text-[#E11D2E] hover:underline"
          >
            Mở trung tâm đối soát ảnh GPS →
          </Link>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Danh sách điểm danh hôm nay"
          className="mt-4 overflow-x-auto"
        >
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th scope="col" className="px-3 py-2.5 font-semibold">Nhân viên</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Chế độ / Kênh</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Vào ca</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Ra ca</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Địa chỉ ghi nhận</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {todayRecords.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-slate-400">
                    Chưa có lượt chấm công nào trong ngày hôm nay.
                  </td>
                </tr>
              ) : (
                todayRecords.map((rec) => {
                  const isLate = rec.late_minutes > 0 || rec.day_status === "late";
                  const approvalLabel =
                    rec.approval_status === "auto_approved"
                      ? "Tự động duyệt"
                      : rec.approval_status === "approved"
                        ? "Đã duyệt"
                        : rec.approval_status === "pending_review"
                          ? "Chờ rà soát"
                          : "Từ chối";
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 font-semibold text-slate-900">
                        {rec.employees?.full_name || rec.employee_id}
                        <span className="ml-1.5 text-[11px] font-normal text-slate-500">
                          {rec.employees?.employee_code}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="rounded-md bg-sky-50 px-2 py-0.5 font-semibold uppercase text-sky-800">
                          {rec.check_in_mode}
                        </span>{" "}
                        <span className="text-slate-500">{rec.check_in_channel}</span>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={isLate ? "font-semibold text-[#E11D2E]" : undefined}>
                          {formatVietnamDateTime(new Date(rec.check_in_at)).slice(11)}
                        </span>
                        {isLate && (
                          <span className="ml-1.5 inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-[#E11D2E]">
                            Đi muộn (+{rec.late_minutes}p)
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {rec.check_out_at
                          ? formatVietnamDateTime(new Date(rec.check_out_at)).slice(11)
                          : "Đang làm"}
                      </td>
                      <td className="max-w-xs truncate px-3 py-2.5 text-slate-600">
                        {rec.check_in_address || `${rec.check_in_lat}, ${rec.check_in_lng}`}
                      </td>
                      <td className="px-3 py-2.5 font-semibold">
                        <span
                          className={
                            rec.approval_status === "pending_review"
                              ? "text-amber-700"
                              : rec.approval_status === "rejected"
                                ? "text-[#E11D2E]"
                                : "text-emerald-700"
                          }
                        >
                          {approvalLabel}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
