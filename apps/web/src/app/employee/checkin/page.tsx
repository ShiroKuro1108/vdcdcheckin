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
  ArrowRight,
  Bell,
  Building2,
  Check,
  ChevronLeft,
  Clock,
  Laptop,
  LogIn,
  LogOut,
  MapPin,
  RefreshCw,
  UploadCloud,
} from "lucide-react";
import { CheckInPanel } from "@/components/mobile/checkin-panel";
import { MobileShell } from "@/components/mobile/mobile-shell";
import {
  AlertBanner,
  Button,
  Input,
  LoadingState,
  Modal,
  PastelKpiCard,
  PunctualityBadge,
  Surface,
} from "@/components/ui";
import { fetchCachedJson, getCachedValue, setCachedValue } from "@/lib/client-cache";
import { listOfflineCheckIns, syncOfflineCheckIns } from "@/lib/mobile/offline-queue";
import { useMobileSession } from "@/lib/mobile/use-mobile-session";

interface HistoryItem extends AttendanceRecord {
  branches?: { id: string; name: string } | null;
}

const MODE_LABELS: Record<string, string> = {
  branch: "Văn phòng",
  field: "Hiện trường",
  wfh: "Online (WFH)",
};

function formatHm(iso: string | null) {
  if (!iso) return "--:--";
  return new Date(iso).toLocaleTimeString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDurationHm(minutes: number | null | undefined) {
  if (!minutes || minutes <= 0) return "0h 00m";
  const h = Math.floor(minutes / 60);
  const m = String(minutes % 60).padStart(2, "0");
  return `${h}h ${m}m`;
}

function formatWeekdayDate(workDate: string) {
  const [y = 2026, m = 1, d = 1] = workDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 5, 0, 0));
  const day = dt.getUTCDay();
  const wd = day === 0 ? "Chủ nhật" : `Thứ ${day + 1}`;
  return `${wd}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;
}

export default function MobileCheckInPage() {
  const session = useMobileSession();
  const checkInModalRef = useRef<HTMLDialogElement>(null);

  const [fromDate, setFromDate] = useState(() => {
    const today = formatWorkDate(new Date());
    return `${today.slice(0, 7)}-01`;
  });
  const [toDate, setToDate] = useState(() => formatWorkDate(new Date()));

  const initialCacheKey = `emp:checkin:${fromDate}:${toDate}`;
  const cachedCheckin = getCachedValue<{
    monthRecords: HistoryItem[];
    rangeRecords: HistoryItem[];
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
  const [todayRecord, setTodayRecord] = useState<HistoryItem | null>(
    cachedCheckin?.todayRecord ?? null,
  );
  const [monthRecords, setMonthRecords] = useState<HistoryItem[]>(
    cachedCheckin?.monthRecords ?? [],
  );
  const [rangeRecords, setRangeRecords] = useState<HistoryItem[]>(
    cachedCheckin?.rangeRecords ?? [],
  );

  const [selectedMode, setSelectedMode] = useState<CheckInMode>("branch");
  const [mobileStep, setMobileStep] = useState<"select" | "detail">("select");

  const [loading, setLoading] = useState(!cachedCheckin);
  const [offlineCount, setOfflineCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error" | "info"; text: string } | null>(
    null,
  );

  async function fetchCheckInSnapshot() {
    if (!session.employee) return;
    const today = formatWorkDate(new Date());
    const monthPrefix = today.slice(0, 7);
    const monthFrom = `${monthPrefix}-01`;
    const sameRange = fromDate === monthFrom && toDate === today;

    const [settingsJson, branchesJson, monthRes, rangeRes, offlineItems] = await Promise.all([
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
        `/api/v1/attendance/history?scope=self&includePhotos=false&from=${monthFrom}&to=${today}&page=1&pageSize=60`,
      ),
      sameRange
        ? Promise.resolve(null)
        : fetch(
            `/api/v1/attendance/history?scope=self&includePhotos=false&from=${fromDate}&to=${toDate}&page=1&pageSize=60`,
          ),
      listOfflineCheckIns(session.employee.id),
    ]);

    if (settingsJson?.settings) setSettings(settingsJson.settings);
    if (branchesJson?.items) {
      setBranches(branchesJson.items.filter((b) => b.is_active));
    }

    let nextMonth: HistoryItem[] = [];
    let nextToday: HistoryItem | null = null;
    let nextRange: HistoryItem[] = [];

    if (monthRes.ok) {
      const mJson = (await monthRes.json()) as { items?: HistoryItem[] };
      nextMonth = mJson.items ?? [];
      nextToday = nextMonth.find((r) => r.work_date === today) ?? null;
      setMonthRecords(nextMonth);
      setTodayRecord(nextToday);
      if (sameRange) {
        nextRange = nextMonth;
        setRangeRecords(nextMonth);
      }
    }
    if (rangeRes && rangeRes.ok) {
      const rJson = (await rangeRes.json()) as { items?: HistoryItem[] };
      nextRange = rJson.items ?? [];
      setRangeRecords(nextRange);
    }

    if (monthRes.ok && (sameRange || rangeRes?.ok)) {
      setCachedValue(`emp:checkin:${fromDate}:${toDate}`, {
        monthRecords: nextMonth,
        rangeRecords: nextRange,
        todayRecord: nextToday,
      });
    }
    setOfflineCount(offlineItems.length);
  }

  async function loadData() {
    const cached = getCachedValue<{
      monthRecords: HistoryItem[];
      rangeRecords: HistoryItem[];
      todayRecord: HistoryItem | null;
    }>(`emp:checkin:${fromDate}:${toDate}`, 120_000);
    if (cached) {
      setMonthRecords(cached.monthRecords);
      setRangeRecords(cached.rangeRecords);
      setTodayRecord(cached.todayRecord);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      await fetchCheckInSnapshot();
    } catch {
      // Offline fallback
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    async function init() {
      if (!session.employee) return;
      const today = formatWorkDate(new Date());
      const monthPrefix = today.slice(0, 7);
      const monthFrom = `${monthPrefix}-01`;
      const sameRange = fromDate === monthFrom && toDate === today;

      try {
        const [settingsJson, branchesJson, monthRes, rangeRes, offlineItems] =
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
              `/api/v1/attendance/history?scope=self&includePhotos=false&from=${monthFrom}&to=${today}&page=1&pageSize=60`,
            ),
            sameRange
              ? Promise.resolve(null)
              : fetch(
                  `/api/v1/attendance/history?scope=self&includePhotos=false&from=${fromDate}&to=${toDate}&page=1&pageSize=60`,
                ),
            listOfflineCheckIns(session.employee.id),
          ]);
        if (!active) return;

        if (settingsJson?.settings) setSettings(settingsJson.settings);
        if (branchesJson?.items) {
          setBranches(branchesJson.items.filter((b) => b.is_active));
        }

        let nextMonth: HistoryItem[] = [];
        let nextToday: HistoryItem | null = null;
        let nextRange: HistoryItem[] = [];

        if (monthRes.ok) {
          const mJson = (await monthRes.json()) as { items?: HistoryItem[] };
          nextMonth = mJson.items ?? [];
          nextToday = nextMonth.find((r) => r.work_date === today) ?? null;
          setMonthRecords(nextMonth);
          setTodayRecord(nextToday);
          if (sameRange) {
            nextRange = nextMonth;
            setRangeRecords(nextMonth);
          }
        }
        if (rangeRes && rangeRes.ok) {
          const rJson = (await rangeRes.json()) as { items?: HistoryItem[] };
          nextRange = rJson.items ?? [];
          setRangeRecords(nextRange);
        }

        if (monthRes.ok && (sameRange || rangeRes?.ok)) {
          setCachedValue(`emp:checkin:${fromDate}:${toDate}`, {
            monthRecords: nextMonth,
            rangeRecords: nextRange,
            todayRecord: nextToday,
          });
        }
        setOfflineCount(offlineItems.length);
      } catch {
        // Offline fallback
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [session.employee, fromDate, toDate]);

  const monthStats = useMemo(() => {
    let dayCredits = 0;
    let lateCount = 0;
    let onTimeCount = 0;
    let totalMinutes = 0;

    for (const r of monthRecords) {
      dayCredits += Number(r.day_credit ?? 0);
      totalMinutes += Number(r.actual_work_minutes ?? 0);
      if ((r.late_minutes ?? 0) > 0 || r.day_status === "late") {
        lateCount += 1;
      } else if (r.check_in_at) {
        onTimeCount += 1;
      }
    }

    return {
      dayCredits: Math.round(dayCredits * 10) / 10,
      lateCount,
      onTimeCount,
      totalHours: Math.round((totalMinutes / 60) * 10) / 10,
    };
  }, [monthRecords]);

  async function handleSyncOffline() {
    setSyncing(true);
    const employeeId = session.employee?.id;
    const result = await syncOfflineCheckIns(employeeId);
    const remaining = await listOfflineCheckIns(employeeId);
    setOfflineCount(remaining.length);
    await loadData();
    setSyncing(false);
    setBanner({
      type: result.failed === 0 ? "success" : "info",
      text: `Đã đồng bộ ${result.synced} bản ghi ngoại tuyến${result.failed > 0 ? `, còn ${result.failed} bản ghi lỗi` : ""}.`,
    });
  }

  function openActionSheet(mode: CheckInMode) {
    setSelectedMode(mode);
    checkInModalRef.current?.showModal();
  }

  if (session.loading || loading) {
    return (
      <MobileShell activeSubTab="checkin" breadcrumb="Chấm công">
        <LoadingState label="Đang tải dữ liệu chấm công..." />
      </MobileShell>
    );
  }

  if (session.error || !session.employee) {
    return (
      <MobileShell activeSubTab="checkin" breadcrumb="Chấm công">
        <AlertBanner
          tone="error"
          message={session.error || "Tài khoản chưa liên kết hồ sơ nhân sự."}
        />
      </MobileShell>
    );
  }

  const isSessionOpen = Boolean(todayRecord && !todayRecord.check_out_at);
  const isCompletedToday = Boolean(todayRecord && todayRecord.check_out_at);
  const currentMonthNum = Number(formatWorkDate(new Date()).split("-")[1]);

  const modeCards: Array<{
    id: CheckInMode;
    title: string;
    desc: string;
    icon: typeof Building2;
    enabled: boolean;
  }> = [
    {
      id: "branch",
      title: "Chấm công văn phòng",
      desc: "Định vị trong bán kính VP, vui lòng chọn đúng văn phòng của bạn.",
      icon: Building2,
      enabled: true,
    },
    {
      id: "field",
      title: "Chấm công hiện trường",
      desc: "Định vị trong bán kính dự án / điểm công tác ngoài văn phòng.",
      icon: MapPin,
      enabled:
        session.employee.can_field_check_in && settings?.mobile_web_policy !== "branch_only",
    },
    {
      id: "wfh",
      title: "Chấm công online",
      desc: "Làm việc từ xa, áp dụng theo quyền WFH hoặc đơn làm online đã duyệt.",
      icon: Laptop,
      enabled:
        session.employee.can_wfh_check_in || settings?.mobile_web_policy !== "branch_only",
    },
  ];

  const activeModeTitle =
    selectedMode === "field"
      ? "Chấm công hiện trường"
      : selectedMode === "wfh"
        ? "Chấm công online"
        : "Chấm công văn phòng";

  return (
    <MobileShell
      employeeName={session.employee.full_name}
      employeeCode={session.employee.employee_code}
      breadcrumb="Chấm công / Thực hiện chấm công"
      activeSubTab="checkin"
      hideMobileDefaultHeader
    >
      {/* ===================== MOBILE STEP 1: CHỌN HÌNH THỨC CHẤM CÔNG ===================== */}
      {mobileStep === "select" && (
        <div className="lg:hidden">
          <div className="relative overflow-hidden rounded-b-[26px] bg-[#d71920] px-4 pt-3.5 pb-7 text-white shadow-sm">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-white/10"
            />
            <div className="relative flex items-center justify-between">
              <span className="w-9" />
              <p className="text-sm font-semibold text-white/95">Chấm công</p>
              <Link
                href="/employee/notifications"
                aria-label="Thông báo"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
              >
                <Bell className="h-4.5 w-4.5" aria-hidden="true" />
              </Link>
            </div>
            <h1 className="relative mt-2.5 text-center text-lg font-bold tracking-tight text-white">
              Chọn hình thức chấm công
            </h1>
            <p className="relative mt-0.5 text-center text-xs text-white/85">
              Chọn nơi bạn đang làm việc để chấm công.
            </p>
          </div>

          <div className="space-y-3 px-3.5 pt-4 pb-36">
            {modeCards.map((card) => {
              const Icon = card.icon;
              const selected = selectedMode === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  disabled={!card.enabled}
                  onClick={() => setSelectedMode(card.id)}
                  className={`flex w-full items-center gap-3.5 rounded-2xl border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                    selected
                      ? "border-[#d71920] bg-[#fef2f2]/80"
                      : "border-slate-200/80 bg-white hover:bg-slate-50"
                  }`}
                >
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                      selected
                        ? "bg-[#d71920] text-white"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-bold ${
                        selected ? "text-[#d71920]" : "text-slate-900"
                      }`}
                    >
                      {card.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-4 text-slate-500">{card.desc}</p>
                    {!card.enabled && (
                      <p className="mt-1 text-[11px] font-medium text-amber-700">
                        Chưa cấp quyền cho hình thức này
                      </p>
                    )}
                  </div>

                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                      selected
                        ? "border-[#d71920] bg-[#d71920] text-white"
                        : "border-slate-300 bg-white"
                    }`}
                  >
                    {selected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="fixed right-0 bottom-16 left-0 z-20 mx-auto max-w-md px-2 lg:hidden">
            <div className="rounded-t-2xl border border-slate-200/80 bg-white/95 px-4 py-3.5 shadow-[0_-6px_24px_-6px_rgba(15,23,42,0.12)] backdrop-blur-md">
              <button
                type="button"
                onClick={() => setMobileStep("detail")}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#d71920] px-5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#b91c1c]"
              >
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
                Tiếp tục
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== MOBILE STEP 2 HEADER: CHẾ ĐỘ ĐÃ CHỌN ===================== */}
      {mobileStep === "detail" && (
        <div className="relative overflow-hidden rounded-b-[26px] bg-[#d71920] px-4 pt-3.5 pb-7 text-white shadow-sm lg:hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-white/10"
          />
          <div className="relative flex items-center justify-between">
            <button
              type="button"
              onClick={() => setMobileStep("select")}
              aria-label="Chọn lại hình thức chấm công"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <p className="text-sm font-semibold text-white/95">Chấm công</p>
            <Link
              href="/employee/notifications"
              aria-label="Thông báo"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
            >
              <Bell className="h-4.5 w-4.5" aria-hidden="true" />
            </Link>
          </div>
          <h1 className="relative mt-2.5 text-center text-lg font-bold tracking-tight text-white">
            {activeModeTitle}
          </h1>
          <p className="relative mt-0.5 text-center text-xs text-white/85">
            {session.employeeOrg?.branchName || "Chi nhánh mặc định"}
            {session.employeeOrg?.shiftWindow ? ` · Ca ${session.employeeOrg.shiftWindow}` : ""}
          </p>
        </div>
      )}

      {/* Content Container (Desktop always visible; Mobile visible in detail step) */}
      <div
        className={`mx-auto max-w-4xl space-y-4 px-3.5 pt-4 pb-44 lg:block lg:px-0 lg:pt-0 lg:pb-6 ${
          mobileStep === "select" ? "hidden" : "block"
        }`}
      >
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

        {/* Desktop header */}
        <div className="hidden lg:flex lg:items-center lg:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Chấm công hôm nay
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Thực hiện Check-in / Check-out với GPS và Camera đóng dấu thời gian thực
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              disabled={isSessionOpen || isCompletedToday}
              onClick={() => openActionSheet("branch")}
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              Check In
            </Button>
            <Button
              variant="primary"
              disabled={!isSessionOpen}
              onClick={() => openActionSheet(todayRecord?.check_in_mode ?? "branch")}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Check Out
            </Button>
          </div>
        </div>

        {/* Desktop Pastel KPIs */}
        <div className="hidden gap-3.5 lg:grid lg:grid-cols-4">
          <PastelKpiCard
            eyebrow="NGÀY CÔNG"
            label="Tổng ngày có mặt"
            value={monthStats.dayCredits}
            unit="công"
            color="violet"
            watermarkIcon={Clock}
          />
          <PastelKpiCard
            eyebrow="ĐÚNG GIỜ"
            label="Số ngày đúng giờ"
            value={monthStats.onTimeCount}
            unit="ngày"
            color="emerald"
            watermarkIcon={Clock}
          />
          <PastelKpiCard
            eyebrow="ĐI MUỘN"
            label="Số lần đi muộn"
            value={monthStats.lateCount}
            unit="lần"
            color="red"
            watermarkIcon={Clock}
          />
          <PastelKpiCard
            eyebrow="TỔNG GIỜ LÀM"
            label="Tổng thời gian tháng"
            value={monthStats.totalHours}
            unit="giờ"
            color="blue"
            watermarkIcon={Clock}
          />
        </div>

        {/* Mobile Overview Card matching Screenshot 11 */}
        <div className="lg:hidden">
          <div className="mb-2 flex items-center justify-between px-0.5">
            <h2 className="text-sm font-bold text-slate-900">Tổng quan tháng này</h2>
            <span className="text-xs font-medium text-slate-400">Tháng {currentMonthNum}</span>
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

        {/* Desktop Direct CheckInPanel */}
        <div className="hidden lg:block">
          <CheckInPanel
            employee={session.employee}
            allowedBranchIds={session.allowedBranchIds}
            settings={settings}
            branches={branches}
            todayRecord={todayRecord}
            initialMode={selectedMode}
            onRecordUpdated={(rec) => {
              setTodayRecord(rec as HistoryItem | null);
              void loadData();
            }}
            onOfflineChanged={setOfflineCount}
          />
        </div>

        {/* History Filter & Daily Cards matching Screenshots 11 & 12 */}
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Lịch sử chấm công</h2>

          <Surface padding="md">
            <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
              <div>
                <label htmlFor="checkin-from" className="block text-[11px] font-medium text-slate-500">
                  Từ ngày
                </label>
                <Input
                  id="checkin-from"
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="mt-1 h-10 text-xs"
                />
              </div>
              <div>
                <label htmlFor="checkin-to" className="block text-[11px] font-medium text-slate-500">
                  Đến ngày
                </label>
                <Input
                  id="checkin-to"
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="mt-1 h-10 text-xs"
                />
              </div>
              <Button
                variant="secondary"
                size="md"
                onClick={loadData}
                aria-label="Làm mới lịch sử"
                className="h-10 w-10 px-0"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </Surface>

          {rangeRecords.length === 0 ? (
            <Surface padding="lg" className="text-center text-xs text-slate-500">
              Không có lượt chấm công nào trong khoảng thời gian đã chọn.
            </Surface>
          ) : (
            <div className="space-y-3">
              {rangeRecords.map((rec) => (
                <Surface key={rec.id} padding="md" className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">
                        {formatWeekdayDate(rec.work_date)}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                        {MODE_LABELS[rec.check_in_mode] ?? rec.check_in_mode}
                      </span>
                    </div>
                    <span className="font-mono-tabular text-xs font-bold text-emerald-700">
                      {formatDurationHm(rec.actual_work_minutes)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="flex items-center gap-2.5 rounded-xl bg-emerald-50/75 px-3 py-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-600 shadow-2xs">
                        <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="text-[11px] text-slate-500">Vào</span>
                          <PunctualityBadge
                            lateMinutes={rec.late_minutes}
                            dayStatus={rec.day_status}
                          />
                        </div>
                        <p className="font-mono-tabular text-sm font-extrabold text-emerald-800">
                          {formatHm(rec.check_in_at)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 rounded-xl bg-emerald-50/75 px-3 py-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-600 shadow-2xs">
                        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <span className="block text-[11px] text-slate-500">Ra</span>
                        <p className="font-mono-tabular text-sm font-extrabold text-emerald-800">
                          {formatHm(rec.check_out_at)}
                        </p>
                      </div>
                    </div>
                  </div>
                </Surface>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Floating Bottom Action Sheet (detail step only) */}
      {mobileStep === "detail" && (
        <div className="fixed right-0 bottom-16 left-0 z-20 mx-auto max-w-md px-2 lg:hidden">
          <div className="rounded-t-2xl border border-slate-200/80 bg-white/95 px-3.5 pt-3 pb-3 shadow-[0_-6px_24px_-6px_rgba(15,23,42,0.12)] backdrop-blur-md">
            {selectedMode === "field" && (
              <button
                type="button"
                disabled={isCompletedToday}
                onClick={() => openActionSheet("field")}
                className="mb-2.5 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#d71920] px-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#b91c1c] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <MapPin className="h-4 w-4" aria-hidden="true" />
                {todayRecord?.check_in_mode === "field" && isSessionOpen
                  ? "Ghi nhận điểm ghé thăm hiện trường"
                  : "Bắt đầu di chuyển"}
              </button>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isSessionOpen || isCompletedToday}
                onClick={() => openActionSheet(selectedMode)}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  !isSessionOpen && !isCompletedToday
                    ? "bg-[#d71920] text-white shadow-xs hover:bg-[#b91c1c]"
                    : "bg-slate-100 text-slate-500"
                }`}
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                Check In
              </button>
              <button
                type="button"
                disabled={!isSessionOpen}
                onClick={() => openActionSheet(todayRecord?.check_in_mode ?? selectedMode)}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  isSessionOpen
                    ? "bg-[#d71920] text-white shadow-xs hover:bg-[#b91c1c]"
                    : "bg-slate-100 text-slate-500"
                }`}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Check Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal for Live GPS + Camera Capture */}
      <Modal
        dialogRef={checkInModalRef}
        titleId="checkin-modal-title"
        title={isSessionOpen ? "Check Out / Ghi nhận hiện trường" : "Thực hiện Check In"}
        subtitle="Lấy vị trí GPS và chụp ảnh đóng dấu xác thực"
        onClose={() => checkInModalRef.current?.close()}
        maxWidth="max-w-lg"
      >
        <CheckInPanel
          key={selectedMode}
          employee={session.employee}
          allowedBranchIds={session.allowedBranchIds}
          settings={settings}
          branches={branches}
          todayRecord={todayRecord}
          initialMode={selectedMode}
          onRecordUpdated={(rec) => {
            setTodayRecord(rec as HistoryItem | null);
            void loadData();
          }}
          onOfflineChanged={setOfflineCount}
          onDone={() => checkInModalRef.current?.close()}
        />
      </Modal>
    </MobileShell>
  );
}
