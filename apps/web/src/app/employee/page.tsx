"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  formatWorkDate,
  type AttendanceRecord,
  type Branch,
  type CheckInMode,
  type CompanySettings,
} from "@chamcong/shared";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Filter,
  Laptop,
  LogIn,
  LogOut,
  MapPin,
  MessageSquareText,
  Timer,
  UploadCloud,
  Wallet,
  X,
} from "lucide-react";
import { CheckInPanel } from "@/components/mobile/checkin-panel";
import { MobileShell } from "@/components/mobile/mobile-shell";
import { useOptionalEmployeePortal } from "@/components/providers/session-providers";
import {
  AlertBanner,
  Button,
  LoadingState,
  Modal,
  PastelKpiCard,
  Surface,
} from "@/components/ui";
import { fetchCachedJson, getCachedValue, setCachedValue } from "@/lib/client-cache";
import { listOfflineCheckIns, syncOfflineCheckIns } from "@/lib/mobile/offline-queue";
import { useMobileSession } from "@/lib/mobile/use-mobile-session";

interface HistoryItem extends AttendanceRecord {
  branches?: { id: string; name: string } | null;
}

const MODE_SHORT: Record<string, string> = {
  branch: "Office",
  field: "Hiện trường",
  wfh: "Online",
};

function getVietnamDateParts(date: Date) {
  const vnStr = formatWorkDate(date);
  const [y = 2026, m = 12, d = 1] = vnStr.split("-").map(Number);
  return { y, m, d, iso: vnStr };
}

function getMondayOfWeek(workDateIso: string): string {
  const [y = 2026, m = 12, d = 1] = workDateIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 5, 0, 0));
  const day = dt.getUTCDay(); // 0 Sun .. 6 Sat
  const diff = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return dt.toISOString().slice(0, 10);
}

function addDays(iso: string, delta: number): string {
  const [y = 2026, m = 12, d = 1] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta, 5, 0, 0));
  return dt.toISOString().slice(0, 10);
}

function formatHm(iso: string | null | undefined) {
  if (!iso) return "--:--";
  return new Date(iso).toLocaleTimeString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatCompactHm(minutes: number | null | undefined) {
  const mins = Math.max(0, Math.round(minutes ?? 0));
  const h = Math.floor(mins / 60);
  const m = String(mins % 60).padStart(2, "0");
  return `${h}h${m}`;
}

function formatGreetingHeader(date: Date) {
  const days = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
  const vnTime = new Date(
    date.toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }),
  );
  const hour = vnTime.getHours();
  const greeting =
    hour < 12 ? "Chào buổi sáng" : hour < 18 ? "Chào buổi chiều" : "Chào buổi tối";
  const dd = String(vnTime.getDate()).padStart(2, "0");
  const mm = String(vnTime.getMonth() + 1).padStart(2, "0");
  const yyyy = vnTime.getFullYear();
  return `${days[vnTime.getDay()]}, ${dd}/${mm}/${yyyy} · ${greeting}`;
}

function buildCalendarCells(year: number, month: number) {
  const firstDay = new Date(Date.UTC(year, month - 1, 1, 5, 0, 0));
  const daysInMonth = new Date(Date.UTC(year, month, 0, 5, 0, 0)).getUTCDate();
  const mondayBasedOffset = (firstDay.getUTCDay() + 6) % 7; // 0 for Mon, 6 for Sun

  const cells: Array<{
    dateIso: string;
    dayNum: number;
    inMonth: boolean;
    isSunday: boolean;
  }> = [];

  for (let i = -mondayBasedOffset; i < daysInMonth; i++) {
    const dt = new Date(Date.UTC(year, month - 1, 1 + i, 5, 0, 0));
    const dateIso = dt.toISOString().slice(0, 10);
    const dayNum = dt.getUTCDate();
    const inMonth = i >= 0;
    const isSunday = dt.getUTCDay() === 0;
    cells.push({ dateIso, dayNum, inMonth, isSunday });
  }

  while (cells.length % 7 !== 0) {
    const last = cells[cells.length - 1];
    if (!last) break;
    const nextIso = addDays(last.dateIso, 1);
    const [, , d = 1] = nextIso.split("-").map(Number);
    const dt = new Date(
      Date.UTC(Number(nextIso.slice(0, 4)), Number(nextIso.slice(5, 7)) - 1, d, 5),
    );
    cells.push({
      dateIso: nextIso,
      dayNum: d,
      inMonth: false,
      isSunday: dt.getUTCDay() === 0,
    });
  }

  return cells;
}

export default function EmployeeHomePage() {
  const session = useMobileSession();
  const portal = useOptionalEmployeePortal();
  const checkInModalRef = useRef<HTMLDialogElement>(null);

  const todayParts = useMemo(() => getVietnamDateParts(new Date()), []);
  const [viewYear, setViewYear] = useState(todayParts.y);
  const [viewMonth, setViewMonth] = useState(todayParts.m);
  const [statusFilter, setStatusFilter] = useState<"all" | "on_time" | "late">("all");
  const [showFilterBox, setShowFilterBox] = useState(false);

  const initialCacheKey = `emp:home:${todayParts.y}-${String(todayParts.m).padStart(2, "0")}`;
  const cachedHome = getCachedValue<{
    records: HistoryItem[];
    weekRecords: HistoryItem[];
    todayRecord: HistoryItem | null;
  }>(initialCacheKey, 120_000);
  const cachedSettings = getCachedValue<{ settings?: CompanySettings }>("ref:settings", 120_000);
  const cachedBranches = getCachedValue<{ items?: Branch[] }>("ref:branches", 120_000);

  const [settings, setSettings] = useState<CompanySettings | null>(
    cachedSettings?.settings ?? null,
  );
  const [branches, setBranches] = useState<Branch[]>(
    (cachedBranches?.items ?? []).filter((b) => b.is_active),
  );
  const [records, setRecords] = useState<HistoryItem[]>(cachedHome?.records ?? []);
  const [weekRecords, setWeekRecords] = useState<HistoryItem[]>(
    cachedHome?.weekRecords ?? [],
  );
  const [todayRecord, setTodayRecord] = useState<HistoryItem | null>(
    cachedHome?.todayRecord ?? null,
  );
  const unreadCount = portal?.unreadCount ?? 0;

  const [modalMode, setModalMode] = useState<CheckInMode>("branch");
  const [dataLoading, setDataLoading] = useState(!cachedHome);
  const [offlineCount, setOfflineCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error" | "info"; text: string } | null>(
    null,
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  async function fetchWorkspaceSnapshot() {
    if (!session.employee) return;
    const monthStr = String(viewMonth).padStart(2, "0");
    const lastDay = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
    const monthFrom = `${viewYear}-${monthStr}-01`;
    const monthTo = `${viewYear}-${monthStr}-${String(lastDay).padStart(2, "0")}`;

    const mondayIso = getMondayOfWeek(todayParts.iso);
    const sundayIso = addDays(mondayIso, 6);
    const queryFrom = monthFrom < mondayIso ? monthFrom : mondayIso;
    const queryTo = monthTo > sundayIso ? monthTo : sundayIso;

    const [settingsJson, branchesJson, histRes, offlineItems] =
      await Promise.all([
        fetchCachedJson<{ settings?: CompanySettings }>(
          "ref:settings",
          "/api/v1/admin/settings",
          60_000,
        ),
        fetchCachedJson<{ items?: Branch[] }>(
          "ref:branches",
          "/api/v1/admin/branches",
          60_000,
        ),
        fetch(
          `/api/v1/attendance/history?scope=self&includePhotos=false&from=${queryFrom}&to=${queryTo}&page=1&pageSize=80`,
        ),
        listOfflineCheckIns(session.employee.id),
      ]);

    if (settingsJson?.settings) setSettings(settingsJson.settings);
    if (branchesJson?.items) {
      setBranches(branchesJson.items.filter((b) => b.is_active));
    }
    if (histRes.ok) {
      const hJson = (await histRes.json()) as { items?: HistoryItem[] };
      const allItems = hJson.items ?? [];
      const monthItems = allItems.filter(
        (r) => r.work_date >= monthFrom && r.work_date <= monthTo,
      );
      const wItems = allItems.filter(
        (r) => r.work_date >= mondayIso && r.work_date <= sundayIso,
      );
      const tRecord = wItems.find((r) => r.work_date === todayParts.iso) ?? null;

      setRecords(monthItems);
      setWeekRecords(wItems);
      setTodayRecord(tRecord);
      setCachedValue(`emp:home:${viewYear}-${monthStr}`, {
        records: monthItems,
        weekRecords: wItems,
        todayRecord: tRecord,
      });
    }
    setOfflineCount(offlineItems.length);
  }

  async function loadWorkspaceData() {
    const monthStr = String(viewMonth).padStart(2, "0");
    const cached = getCachedValue<{
      records: HistoryItem[];
      weekRecords: HistoryItem[];
      todayRecord: HistoryItem | null;
    }>(`emp:home:${viewYear}-${monthStr}`, 120_000);
    if (cached) {
      setRecords(cached.records);
      setWeekRecords(cached.weekRecords);
      setTodayRecord(cached.todayRecord);
      setDataLoading(false);
    } else {
      setDataLoading(true);
    }
    try {
      await fetchWorkspaceSnapshot();
    } catch {
      // Offline fallback
    } finally {
      setDataLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    async function init() {
      if (!session.employee) return;
      const monthStr = String(viewMonth).padStart(2, "0");
      const lastDay = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
      const monthFrom = `${viewYear}-${monthStr}-01`;
      const monthTo = `${viewYear}-${monthStr}-${String(lastDay).padStart(2, "0")}`;

      const mondayIso = getMondayOfWeek(todayParts.iso);
      const sundayIso = addDays(mondayIso, 6);
      const queryFrom = monthFrom < mondayIso ? monthFrom : mondayIso;
      const queryTo = monthTo > sundayIso ? monthTo : sundayIso;

      try {
        const [settingsJson, branchesJson, histRes, offlineItems] =
          await Promise.all([
            fetchCachedJson<{ settings?: CompanySettings }>(
              "ref:settings",
              "/api/v1/admin/settings",
              60_000,
            ),
            fetchCachedJson<{ items?: Branch[] }>(
              "ref:branches",
              "/api/v1/admin/branches",
              60_000,
            ),
            fetch(
              `/api/v1/attendance/history?scope=self&includePhotos=false&from=${queryFrom}&to=${queryTo}&page=1&pageSize=80`,
            ),
            listOfflineCheckIns(session.employee.id),
          ]);
        if (!active) return;
        if (settingsJson?.settings) setSettings(settingsJson.settings);
        if (branchesJson?.items) {
          setBranches(branchesJson.items.filter((b) => b.is_active));
        }
        if (histRes.ok) {
          const hJson = (await histRes.json()) as { items?: HistoryItem[] };
          const allItems = hJson.items ?? [];
          const monthItems = allItems.filter(
            (r) => r.work_date >= monthFrom && r.work_date <= monthTo,
          );
          const wItems = allItems.filter(
            (r) => r.work_date >= mondayIso && r.work_date <= sundayIso,
          );
          const tRecord = wItems.find((r) => r.work_date === todayParts.iso) ?? null;

          setRecords(monthItems);
          setWeekRecords(wItems);
          setTodayRecord(tRecord);
          setCachedValue(`emp:home:${viewYear}-${monthStr}`, {
            records: monthItems,
            weekRecords: wItems,
            todayRecord: tRecord,
          });
        }
        setOfflineCount(offlineItems.length);
      } catch {
        // Offline fallback
      } finally {
        if (active) setDataLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [session.employee, viewYear, viewMonth, todayParts.iso]);

  const monthStats = useMemo(() => {
    let totalMinutes = 0;
    let lateCount = 0;
    let onTimeCount = 0;
    let dayCredits = 0;

    for (const r of records) {
      totalMinutes += Number(r.actual_work_minutes ?? 0);
      dayCredits += Number(r.day_credit ?? 0);
      if ((r.late_minutes ?? 0) > 0 || r.day_status === "late") {
        lateCount += 1;
      } else if (r.check_in_at) {
        onTimeCount += 1;
      }
    }

    const totalHours = Math.round((totalMinutes / 60) * 10) / 10;
    const creditsRounded = Math.round(dayCredits * 10) / 10;
    const expectedHours = 208;

    return {
      totalHours,
      lateCount,
      onTimeCount,
      dayCredits: creditsRounded,
      hoursProgress: Math.min(100, Math.round((totalHours / expectedHours) * 100)),
      creditProgress: Math.min(100, Math.round((creditsRounded / 26) * 100)),
    };
  }, [records]);

  const recordMap = useMemo(() => {
    const map = new Map<string, HistoryItem>();
    for (const r of records) {
      if (statusFilter === "late" && (r.late_minutes ?? 0) === 0 && r.day_status !== "late") {
        continue;
      }
      if (statusFilter === "on_time" && ((r.late_minutes ?? 0) > 0 || r.day_status === "late")) {
        continue;
      }
      map.set(r.work_date, r);
    }
    return map;
  }, [records, statusFilter]);

  const weekSummary = useMemo(() => {
    const mondayIso = getMondayOfWeek(todayParts.iso);
    const map = new Map<string, HistoryItem>();
    for (const r of weekRecords) map.set(r.work_date, r);

    const labels = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
    return labels.map((label, idx) => {
      const dateIso = addDays(mondayIso, idx);
      const dayNum = Number(dateIso.slice(8, 10));
      const rec = map.get(dateIso) ?? null;
      const isToday = dateIso === todayParts.iso;
      const isLate = Boolean(rec && ((rec.late_minutes ?? 0) > 0 || rec.day_status === "late"));
      const hours = rec ? Math.round((Number(rec.actual_work_minutes ?? 0) / 60) * 10) / 10 : 0;
      return { label, dateIso, dayNum, rec, isToday, isLate, hours };
    });
  }, [weekRecords, todayParts.iso]);

  const calendarCells = useMemo(() => buildCalendarCells(viewYear, viewMonth), [viewYear, viewMonth]);

  async function handleSyncOffline() {
    setSyncing(true);
    const employeeId = session.employee?.id;
    const result = await syncOfflineCheckIns(employeeId);
    const remaining = await listOfflineCheckIns(employeeId);
    setOfflineCount(remaining.length);
    await loadWorkspaceData();
    setSyncing(false);
    setBanner({
      type: result.failed === 0 ? "success" : "info",
      text: `Đã đồng bộ ${result.synced} lượt chấm công${result.failed > 0 ? `, còn ${result.failed} lỗi` : ""}.`,
    });
  }

  function shiftMonth(delta: number) {
    let nextMonth = viewMonth + delta;
    let nextYear = viewYear;
    if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    } else if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    }
    setViewMonth(nextMonth);
    setViewYear(nextYear);
  }

  function openCheckInModal(mode: CheckInMode) {
    setModalMode(mode);
    checkInModalRef.current?.showModal();
  }

  if (session.loading || dataLoading) {
    return (
      <MobileShell activeSubTab="home" breadcrumb="Chấm công">
        <LoadingState label="Đang tải bảng chấm công..." />
      </MobileShell>
    );
  }

  if (session.error || !session.employee) {
    return (
      <MobileShell activeSubTab="home" breadcrumb="Chấm công">
        <AlertBanner
          tone="error"
          message={session.error || "Tài khoản chưa liên kết hồ sơ nhân sự."}
        />
      </MobileShell>
    );
  }

  const emp = session.employee;
  const isSessionOpen = Boolean(todayRecord && !todayRecord.check_out_at);
  const isCompletedToday = Boolean(todayRecord && todayRecord.check_out_at);

  const liveWorkedMinutes = isSessionOpen && todayRecord
    ? Math.max(0, Math.floor((nowMs - new Date(todayRecord.check_in_at).getTime()) / 60_000))
    : (todayRecord?.actual_work_minutes ?? 0);
  const todayProgressPct = Math.min(100, Math.round((liveWorkedMinutes / 480) * 100));

  const initials = emp.full_name
    .trim()
    .split(/\s+/)
    .slice(-1)[0]
    ?.slice(0, 1)
    .toUpperCase() || "N";

  const shiftWindowParts = (session.employeeOrg?.shiftWindow || "08:00–17:30").split(/[–-]/);
  const expectedOutTime = shiftWindowParts[1]?.trim() || "17:30";

  return (
    <MobileShell
      employeeName={emp.full_name}
      employeeCode={emp.employee_code}
      breadcrumb="Chấm công / Chấm công"
      activeSubTab="home"
      hideMobileDefaultHeader
    >
      {/* ===================== MOBILE VIEW (< 1024px) ===================== */}
      <div className="lg:hidden">
        {/* Signature Red Curved Dashboard Card matching Screenshot 15 */}
        <div className="relative overflow-hidden rounded-b-[28px] bg-[#d71920] px-4 pt-3.5 pb-12 text-white shadow-sm">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 -right-10 h-44 w-44 rounded-full bg-white/10"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-1/3 h-28 w-28 rounded-full bg-white/5"
          />

          <div className="relative flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-white/60 bg-slate-900 text-sm font-bold text-white">
                {initials}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-medium text-white/85">
                  {formatGreetingHeader(new Date())}
                </p>
                <p className="truncate text-sm font-bold text-white">{emp.full_name}</p>
              </div>
            </div>

            <Link
              href="/employee/notifications"
              aria-label="Thông báo"
              className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <Bell className="h-4.5 w-4.5" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-amber-300 ring-2 ring-[#d71920]" />
              )}
            </Link>
          </div>

          <div className="relative mt-4 flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono-tabular text-3xl font-extrabold tracking-tight text-white">
                {formatCompactHm(liveWorkedMinutes)}
              </span>
              <span className="text-xs font-medium text-white/85">/ 8h hôm nay</span>
            </div>

            <Link
              href="/employee/checkin"
              className="rounded-full border border-white/25 bg-white/15 px-3 py-1 text-xs font-semibold text-white backdrop-blur-xs hover:bg-white/25"
            >
              {isSessionOpen
                ? "Đang làm việc"
                : isCompletedToday
                  ? "Đã hoàn tất ca"
                  : "Bắt đầu chấm công"}
            </Link>
          </div>

          <p className="relative mt-2.5 text-[11px] font-medium text-white/80">
            Thời gian làm việc hôm nay
          </p>

          {/* Interactive Progress Track matching Screenshot 15 */}
          <div className="relative mt-2 flex items-center">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/25">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-300 to-white transition-all"
                style={{ width: `${Math.max(4, todayProgressPct)}%` }}
              />
            </div>
            <span
              className="absolute h-3.5 w-3.5 -translate-x-1/2 rounded-full bg-white shadow-sm ring-2 ring-amber-200/70"
              style={{ left: `${Math.max(4, Math.min(96, todayProgressPct))}%` }}
            />
          </div>

          <div className="relative mt-2 flex items-center justify-between text-[11px] text-white/85">
            <span>
              <strong className="font-mono-tabular">
                {todayRecord ? formatHm(todayRecord.check_in_at) : "--:--"}
              </strong>{" "}
              Vào làm
            </span>
            <span>
              <strong className="font-mono-tabular">
                {todayRecord?.check_out_at ? formatHm(todayRecord.check_out_at) : expectedOutTime}
              </strong>{" "}
              {todayRecord?.check_out_at ? "Đã ra" : "Dự kiến ra"}
            </span>
          </div>
        </div>

        {/* Overlapping White Quick Actions Card matching Screenshot 15 */}
        <div className="relative z-10 -mt-7 px-3.5">
          <div className="rounded-2xl border border-slate-100 bg-white px-3 py-4 shadow-sm">
            <div className="grid grid-cols-4 gap-y-4">
              {[
                {
                  href: "/employee/leave-requests",
                  label: "Đơn xin nghỉ",
                  icon: Calendar,
                  bg: "bg-emerald-50 text-emerald-600",
                },
                {
                  href: "/employee/explanations",
                  label: "Giải trình",
                  icon: MessageSquareText,
                  bg: "bg-red-50 text-[#d71920]",
                },
                {
                  href: "/employee/overtimes",
                  label: "Tăng ca",
                  icon: Timer,
                  bg: "bg-amber-50 text-amber-600",
                },
                {
                  href: "/employee/schedule",
                  label: "Lịch",
                  icon: CalendarDays,
                  bg: "bg-rose-50 text-[#d71920]",
                },
                {
                  href: "/employee/online-requests",
                  label: "Làm online",
                  icon: Laptop,
                  bg: "bg-sky-50 text-sky-600",
                },
                {
                  href: "/employee/payroll",
                  label: "Phiếu lương",
                  icon: Wallet,
                  bg: "bg-violet-50 text-violet-600",
                },
                {
                  href: "/employee/checkin",
                  label: "Hiện trường",
                  icon: MapPin,
                  bg: "bg-orange-50 text-orange-600",
                },
                {
                  href: "/employee/profile",
                  label: "Tài khoản",
                  icon: FileText,
                  bg: "bg-slate-100 text-slate-700",
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    className="flex flex-col items-center gap-1.5 text-center"
                  >
                    <span
                      className={`flex h-11 w-11 items-center justify-center rounded-xl ${item.bg}`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="text-[11px] font-medium text-slate-700">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        <div className="space-y-4 px-3.5 pt-4 pb-6">
          {offlineCount > 0 && (
            <AlertBanner
              tone="warning"
              message={`Có ${offlineCount} lượt chấm công chờ đồng bộ.`}
              action={
                <Button size="sm" variant="dark" loading={syncing} onClick={handleSyncOffline}>
                  <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
                  Đồng bộ
                </Button>
              }
            />
          )}

          {banner && <AlertBanner tone={banner.type} message={banner.text} />}

          {/* Tuần này (Screenshot 9) */}
          <div>
            <div className="mb-2 flex items-center justify-between px-0.5">
              <h2 className="text-sm font-bold text-slate-900">Tuần này</h2>
              <Link href="/employee/schedule" className="text-xs font-semibold text-[#d71920]">
                Xem lịch
              </Link>
            </div>
            <Surface padding="md" className="grid grid-cols-7 gap-1 text-center">
              {weekSummary.map((d) => {
                const circleCls = d.rec
                  ? d.isLate
                    ? "bg-[#d71920] text-white"
                    : "bg-[#10b981] text-white"
                  : d.isToday
                    ? "border-2 border-[#d71920] text-[#d71920] bg-white"
                    : "bg-slate-100 text-slate-500";
                return (
                  <div key={d.dateIso} className="flex flex-col items-center gap-1.5">
                    <span
                      className={`text-[11px] font-medium ${d.isToday ? "font-bold text-[#d71920]" : "text-slate-400"}`}
                    >
                      {d.label}
                    </span>
                    <span
                      className={`font-mono-tabular flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${circleCls}`}
                    >
                      {d.dayNum}
                    </span>
                  </div>
                );
              })}
            </Surface>
          </div>

          {/* Tổng quan tháng này (Screenshot 9) */}
          <div>
            <div className="mb-2 flex items-center justify-between px-0.5">
              <h2 className="text-sm font-bold text-slate-900">Tổng quan tháng này</h2>
              <span className="text-xs font-medium text-slate-400">Tháng {viewMonth}</span>
            </div>
            <Surface padding="md" className="grid grid-cols-4 divide-x divide-slate-100 text-center">
              <div className="px-1">
                <p className="font-mono-tabular text-lg font-extrabold text-slate-900">
                  {monthStats.dayCredits}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">Ngày công</p>
              </div>
              <div className="px-1">
                <p className="font-mono-tabular text-lg font-extrabold text-[#d71920]">
                  {monthStats.lateCount}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">Đi muộn</p>
              </div>
              <div className="px-1">
                <p className="font-mono-tabular text-lg font-extrabold text-slate-900">
                  {monthStats.onTimeCount}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">Đúng giờ</p>
              </div>
              <div className="px-1">
                <p className="font-mono-tabular text-lg font-extrabold text-slate-900">
                  {monthStats.totalHours}h
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">Giờ làm</p>
              </div>
            </Surface>
          </div>

          {/* Giờ làm tuần này Vertical Bar Chart (Screenshot 9) - 100% real hours */}
          <div>
            <h2 className="mb-2 px-0.5 text-sm font-bold text-slate-900">Giờ làm tuần này</h2>
            <Surface padding="md">
              <div className="grid h-36 grid-cols-7 items-end gap-2 pt-3">
                {weekSummary.map((d) => {
                  const pct = Math.min(100, Math.round((d.hours / 10) * 100));
                  return (
                    <div key={d.dateIso} className="flex h-full flex-col items-center justify-end gap-1.5">
                      <span className="font-mono-tabular text-[10px] font-semibold text-slate-500">
                        {d.hours > 0 ? `${d.hours}h` : ""}
                      </span>
                      <div className="flex h-22 w-3 items-end justify-center overflow-hidden rounded-full bg-slate-100">
                        {d.hours > 0 && (
                          <div
                            className="w-full rounded-full bg-gradient-to-t from-[#f43f5e] to-[#fb7185] transition-all"
                            style={{ height: `${Math.max(10, pct)}%` }}
                          />
                        )}
                      </div>
                      <span
                        className={`text-[11px] font-medium ${d.isToday ? "font-bold text-[#d71920]" : "text-slate-400"}`}
                      >
                        {d.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </Surface>
          </div>
        </div>
      </div>

      {/* ===================== DESKTOP VIEW (>= 1024px, Screenshot 2) ===================== */}
      <div className="hidden space-y-5 lg:block">
        {offlineCount > 0 && (
          <AlertBanner
            tone="warning"
            message={`Có ${offlineCount} lượt chấm công chờ đồng bộ khi có mạng.`}
            action={
              <Button size="sm" variant="dark" loading={syncing} onClick={handleSyncOffline}>
                <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
                Đồng bộ
              </Button>
            }
          />
        )}

        {banner && <AlertBanner tone={banner.type} message={banner.text} />}

        {/* Page Header + Action Toolbar matching Screenshot 2 */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Chấm công</h1>
            <p className="mt-1 text-xs text-slate-500">
              Chấm công chi nhánh, hiện trường và theo dõi bảng công tháng của bạn
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-500">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              {todayRecord
                ? `Hôm nay: ${MODE_SHORT[todayRecord.check_in_mode] ?? todayRecord.check_in_mode}`
                : "Chưa Check In hôm nay"}
            </span>
            <Button
              variant="secondary"
              disabled={isSessionOpen || isCompletedToday || !emp.can_field_check_in}
              onClick={() => openCheckInModal("field")}
            >
              <MapPin className="h-4 w-4" aria-hidden="true" />
              Di chuyển / Hiện trường
            </Button>
            <Button
              variant="secondary"
              disabled={isSessionOpen || isCompletedToday}
              onClick={() => openCheckInModal("branch")}
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              Check In
            </Button>
            <Button
              variant="secondary"
              disabled={!isSessionOpen}
              onClick={() => openCheckInModal(todayRecord?.check_in_mode ?? "branch")}
              className={
                isSessionOpen
                  ? "border-red-300 text-[#d71920] hover:bg-[#fef2f2]"
                  : "border-red-200 text-red-400"
              }
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Check Out
            </Button>
          </div>
        </div>

        {/* 4 Pastel KPI Cards matching Screenshot 2 */}
        <div className="grid grid-cols-4 gap-4">
          <PastelKpiCard
            eyebrow="TỔNG GIỜ LÀM"
            label="Tổng thời gian làm việc"
            value={monthStats.totalHours}
            unit="giờ"
            color="blue"
            watermarkIcon={Clock}
            progressPercent={monthStats.hoursProgress}
          />
          <PastelKpiCard
            eyebrow="ĐI MUỘN"
            label="Số lần đi muộn"
            value={monthStats.lateCount}
            unit="lần"
            color="red"
            watermarkIcon={AlertTriangle}
          />
          <PastelKpiCard
            eyebrow="ĐÚNG GIỜ"
            label="Số ngày đúng giờ"
            value={monthStats.onTimeCount}
            unit="ngày"
            color="emerald"
            watermarkIcon={Clock}
            progressPercent={100}
          />
          <PastelKpiCard
            eyebrow="NGÀY CÔNG"
            label="Tổng ngày có mặt"
            value={monthStats.dayCredits}
            unit="công"
            color="violet"
            watermarkIcon={Clock}
            progressPercent={monthStats.creditProgress}
          />
        </div>

        {/* Filter Chips Bar matching Screenshot 2 */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFilterBox((s) => !s)}
              className="relative inline-flex h-10 items-center gap-2 rounded-xl border border-red-300 bg-white px-4 text-xs font-semibold text-[#d71920] transition-colors hover:bg-[#fef2f2]"
            >
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              Bộ lọc
              {statusFilter !== "all" && (
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#d71920] text-[10px] font-bold text-white">
                  1
                </span>
              )}
            </button>

            <div className="inline-flex h-9 items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 text-xs text-slate-600 shadow-2xs">
              <span>
                Tháng:{" "}
                <strong className="text-slate-900">
                  {String(viewMonth).padStart(2, "0")}/{viewYear}
                </strong>
              </span>
              {statusFilter !== "all" && (
                <button
                  type="button"
                  onClick={() => setStatusFilter("all")}
                  aria-label="Xóa bộ lọc"
                  className="rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          {showFilterBox && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
              <span className="text-xs font-semibold text-slate-500">Trạng thái:</span>
              {[
                { id: "all" as const, label: "Tất cả" },
                { id: "on_time" as const, label: "Đúng giờ" },
                { id: "late" as const, label: "Đi muộn" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    statusFilter === opt.id
                      ? "bg-[#fef2f2] text-[#d71920]"
                      : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 7-Column Monthly Attendance Calendar matching Screenshot 2 */}
        <Surface padding="md" className="overflow-hidden">
          <div className="mb-4 flex items-center justify-between px-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Tháng trước"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h2 className="text-sm font-bold text-slate-900">
              Tháng {String(viewMonth).padStart(2, "0")} / {viewYear}
            </h2>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Tháng sau"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-2 pb-2 text-center text-xs font-semibold text-slate-500">
            <span>T2</span>
            <span>T3</span>
            <span>T4</span>
            <span>T5</span>
            <span>T6</span>
            <span>T7</span>
            <span className="text-[#d71920]">CN</span>
          </div>

          <div className="grid grid-cols-7 gap-2">
            {calendarCells.map((cell) => {
              const rec = recordMap.get(cell.dateIso);
              if (!cell.inMonth) {
                return (
                  <div
                    key={cell.dateIso}
                    className="min-h-28 rounded-xl border border-slate-100 bg-slate-50/40 p-2 text-xs text-slate-300"
                  >
                    {cell.dayNum}
                  </div>
                );
              }

              const isLate = Boolean(rec && ((rec.late_minutes ?? 0) > 0 || rec.day_status === "late"));
              const isSundayRest = cell.isSunday && !rec;

              const headerCls = rec
                ? isLate
                  ? "bg-[#e11d48] text-white"
                  : "bg-[#10b981] text-white"
                : isSundayRest
                  ? "bg-blue-500 text-white"
                  : "bg-slate-100 text-slate-700";

              const cardBorderCls = rec
                ? isLate
                  ? "border-rose-300 bg-rose-50/30"
                  : "border-emerald-300 bg-emerald-50/25"
                : isSundayRest
                  ? "border-blue-300 bg-[#fefce8]"
                  : "border-slate-200/70 bg-white";

              return (
                <div
                  key={cell.dateIso}
                  className={`flex min-h-32 flex-col overflow-hidden rounded-xl border ${cardBorderCls}`}
                >
                  <div
                    className={`flex items-center justify-between px-2.5 py-1 text-[11px] font-bold ${headerCls}`}
                  >
                    <span>{cell.dayNum}</span>
                    {rec ? (
                      <span>{isLate ? "Đi muộn" : "Đúng giờ"}</span>
                    ) : isSundayRest ? (
                      <span>CN</span>
                    ) : null}
                  </div>

                  {rec ? (
                    <div className="flex flex-1 flex-col justify-between p-2 text-[11px]">
                      <div>
                        <div className="flex items-center justify-between gap-1 font-semibold text-slate-900">
                          <span className="inline-flex items-center gap-0.5">
                            <ArrowRight className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                            {formatHm(rec.check_in_at)}
                          </span>
                          <span className="text-slate-600">{formatHm(rec.check_out_at)}</span>
                        </div>
                        <p className="font-mono-tabular mt-0.5 text-[10px] font-bold text-slate-700">
                          {formatCompactHm(rec.actual_work_minutes)}
                        </p>
                      </div>

                      <div className="mt-1.5 flex flex-wrap gap-1">
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                            isLate
                              ? "bg-rose-100 text-rose-700"
                              : "bg-emerald-100 text-emerald-700"
                          }`}
                        >
                          {isLate ? `Muộn ${rec.late_minutes}p` : "Đúng giờ"}
                        </span>
                        {Number(rec.day_credit ?? 0) >= 1 && (
                          <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700">
                            Đủ công
                          </span>
                        )}
                      </div>

                      <p className="mt-1 truncate text-[10px] text-slate-500">
                        Loại: {MODE_SHORT[rec.check_in_mode] ?? rec.check_in_mode}
                      </p>
                    </div>
                  ) : isSundayRest ? (
                    <div className="flex flex-1 flex-col items-center justify-center p-2 text-center">
                      <p className="text-xs font-semibold text-amber-800">Ngày nghỉ</p>
                      <p className="mt-0.5 text-[10px] text-amber-700">Nghỉ CN theo lịch</p>
                    </div>
                  ) : (
                    <div className="flex flex-1 items-center justify-center p-2 text-[11px] text-slate-400">
                      —
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Surface>
      </div>

      {/* Desktop Modal for Check-In / Check-Out */}
      <Modal
        dialogRef={checkInModalRef}
        titleId="desktop-checkin-modal"
        title={isSessionOpen ? "Check Out / Kết thúc ca" : "Thực hiện Check In"}
        subtitle="Định vị GPS và chụp ảnh đóng dấu thời gian thực"
        onClose={() => checkInModalRef.current?.close()}
        maxWidth="max-w-lg"
      >
        <CheckInPanel
          employee={emp}
          allowedBranchIds={session.allowedBranchIds}
          settings={settings}
          branches={branches}
          todayRecord={todayRecord}
          initialMode={modalMode}
          onRecordUpdated={(rec) => {
            setTodayRecord(rec as HistoryItem | null);
            void loadWorkspaceData();
          }}
          onOfflineChanged={setOfflineCount}
          onDone={() => checkInModalRef.current?.close()}
        />
      </Modal>
    </MobileShell>
  );
}
