"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  formatVietnamDateTime,
  formatWorkDate,
  isWithinGeofence,
  type AttendanceRecord,
  type Branch,
  type CheckInMode,
  type CompanySettings,
} from "@chamcong/shared";
import {
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  History,
  LogIn,
  LogOut,
  MapPin,
  RefreshCw,
  RotateCcw,
  SwitchCamera,
  UploadCloud,
} from "lucide-react";
import { MobileShell } from "@/components/mobile/mobile-shell";
import {
  AlertBanner,
  Button,
  ConfirmDialog,
  FormField,
  Input,
  LoadingState,
  PunctualityBadge,
  StatusBadge,
  Surface,
} from "@/components/ui";
import {
  enqueueOfflineCheckIn,
  listOfflineCheckIns,
  syncOfflineCheckIns,
  uploadAttendancePhoto,
} from "@/lib/mobile/offline-queue";
import { useMobileSession } from "@/lib/mobile/use-mobile-session";
import {
  captureWatermarkedPhoto,
  type WatermarkedPhotoResult,
} from "@/lib/mobile/watermark";

interface GpsReading {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  address: string;
}

const MODE_LABELS: Record<CheckInMode, string> = {
  branch: "Tại chi nhánh",
  field: "Hiện trường",
  wfh: "WFH",
};

export default function MobileAttendancePage() {
  const session = useMobileSession();

  const [settings, setSettings] = useState<CompanySettings | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [todayRecord, setTodayRecord] = useState<AttendanceRecord | null>(null);
  const [dataLoading, setDataLoading] = useState(true);

  const [mode, setMode] = useState<CheckInMode>("branch");
  const [fieldNote, setFieldNote] = useState("");
  const [workSummary, setWorkSummary] = useState("");
  const [gps, setGps] = useState<GpsReading | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const checkOutConfirmRef = useRef<HTMLDialogElement>(null);

  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedPhoto, setCapturedPhoto] = useState<WatermarkedPhotoResult | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  const [offlineCount, setOfflineCount] = useState(0);
  const [elapsedLabel, setElapsedLabel] = useState("00:00:00");

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    return () => {
      if (capturedPhoto?.previewUrl) {
        URL.revokeObjectURL(capturedPhoto.previewUrl);
      }
    };
  }, [capturedPhoto]);

  const loadWorkspaceData = useCallback(async () => {
    if (!session.employee) return;
    try {
      const today = formatWorkDate(new Date());
      const [settingsRes, branchesRes, histRes, offlineItems] = await Promise.all([
        fetch("/api/v1/admin/settings"),
        fetch("/api/v1/admin/branches"),
        fetch(`/api/v1/attendance/history?from=${today}&to=${today}&page=1&pageSize=5`),
        listOfflineCheckIns(),
      ]);

      if (settingsRes.ok) {
        const sJson = (await settingsRes.json()) as { settings?: CompanySettings };
        if (sJson.settings) setSettings(sJson.settings);
      }
      if (branchesRes.ok) {
        const bJson = (await branchesRes.json()) as { items?: Branch[] };
        setBranches((bJson.items ?? []).filter((b) => b.is_active));
      }
      if (histRes.ok) {
        const hJson = (await histRes.json()) as { items?: AttendanceRecord[] };
        setTodayRecord(hJson.items?.[0] ?? null);
      }
      setOfflineCount(offlineItems.length);
    } catch {
      // Offline fallback
    } finally {
      setDataLoading(false);
    }
  }, [session.employee]);

  useEffect(() => {
    let active = true;
    async function init() {
      if (!session.employee) return;
      try {
        const today = formatWorkDate(new Date());
        const [settingsRes, branchesRes, histRes, offlineItems] = await Promise.all([
          fetch("/api/v1/admin/settings"),
          fetch("/api/v1/admin/branches"),
          fetch(`/api/v1/attendance/history?from=${today}&to=${today}&page=1&pageSize=5`),
          listOfflineCheckIns(),
        ]);
        if (!active) return;
        if (settingsRes.ok) {
          const sJson = (await settingsRes.json()) as { settings?: CompanySettings };
          if (sJson.settings) setSettings(sJson.settings);
        }
        if (branchesRes.ok) {
          const bJson = (await branchesRes.json()) as { items?: Branch[] };
          setBranches((bJson.items ?? []).filter((b) => b.is_active));
        }
        if (histRes.ok) {
          const hJson = (await histRes.json()) as { items?: AttendanceRecord[] };
          setTodayRecord(hJson.items?.[0] ?? null);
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
  }, [session.employee]);

  useEffect(() => {
    if (!todayRecord || todayRecord.check_out_at) return;
    const startMs = new Date(todayRecord.check_in_at).getTime();

    const updateTimer = () => {
      const diff = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
      const h = String(Math.floor(diff / 3600)).padStart(2, "0");
      const m = String(Math.floor((diff % 3600) / 60)).padStart(2, "0");
      const s = String(diff % 60).padStart(2, "0");
      setElapsedLabel(`${h}:${m}:${s}`);
    };

    const initTimer = window.setTimeout(updateTimer, 0);
    const timer = window.setInterval(updateTimer, 1000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(timer);
    };
  }, [todayRecord]);

  const nearestBranch = useMemo(() => {
    if (!gps || branches.length === 0) return null;
    const allowedSet = new Set(session.allowedBranchIds);
    const pool =
      allowedSet.size > 0
        ? branches.filter((b) => allowedSet.has(b.id))
        : branches;
    const candidates = pool.length > 0 ? pool : branches;

    let best: {
      branch: Branch;
      distanceMeters: number;
      within: boolean;
      allowed: boolean;
    } | null = null;
    for (const b of candidates) {
      const check = isWithinGeofence(
        { latitude: gps.latitude, longitude: gps.longitude },
        { latitude: b.latitude, longitude: b.longitude },
        b.geofence_radius_meters,
      );
      if (!best || check.distanceMeters < best.distanceMeters) {
        best = {
          branch: b,
          ...check,
          allowed: allowedSet.size === 0 || allowedSet.has(b.id),
        };
      }
    }
    return best;
  }, [gps, branches, session.allowedBranchIds]);

  async function requestGps() {
    setGpsError(null);
    if (!("geolocation" in navigator)) {
      setGpsError("Thiết bị không hỗ trợ định vị GPS.");
      return;
    }

    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const acc = pos.coords.accuracy;
        let address = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;

        try {
          const geoRes = await fetch("/api/v1/geo/reverse-geocode", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ latitude: lat, longitude: lng }),
          });
          if (geoRes.ok) {
            const geoJson = (await geoRes.json()) as { address?: string };
            if (geoJson.address) address = geoJson.address;
          }
        } catch {
          // Fallback to coordinates when weak signal
        }

        setGps({ latitude: lat, longitude: lng, accuracyMeters: acc, address });
        setGpsLoading(false);
      },
      (err) => {
        setGpsLoading(false);
        setGpsError(
          err.code === 1
            ? "Vui lòng cấp quyền Vị trí (GPS) trên trình duyệt để tiếp tục chấm công."
            : "Không thể xác định tọa độ GPS. Hãy thử lại ở nơi thoáng sóng.",
        );
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 0 },
    );
  }

  async function startCamera(nextFacing: "user" | "environment" = facingMode) {
    setCameraError(null);
    stopCamera();

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "Trình duyệt không hỗ trợ Camera trực tiếp (yêu cầu HTTPS hoặc localhost).",
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setFacingMode(nextFacing);
      setCameraActive(true);
    } catch {
      setCameraError("Không mở được camera. Vui lòng cấp quyền Camera cho trang web.");
    }
  }

  async function handleCapturePhoto() {
    if (!videoRef.current || !session.employee) return;
    if (!gps) {
      setStatusBanner({
        type: "error",
        text: "Vui lòng bấm Lấy vị trí GPS trước khi chụp ảnh chấm công.",
      });
      return;
    }

    try {
      const result = await captureWatermarkedPhoto(videoRef.current, {
        mode,
        employeeName: session.employee.full_name,
        employeeCode: session.employee.employee_code,
        latitude: gps.latitude,
        longitude: gps.longitude,
        accuracyMeters: gps.accuracyMeters,
        address: gps.address,
        fieldNote: mode === "field" ? fieldNote.trim() : undefined,
      });
      setCapturedPhoto(result);
      stopCamera();
    } catch {
      setStatusBanner({ type: "error", text: "Chụp ảnh thất bại. Vui lòng thử lại." });
    }
  }

  async function handleSubmitCheckIn() {
    if (!session.employee || !gps || !capturedPhoto) {
      setStatusBanner({
        type: "error",
        text: "Cần lấy vị trí GPS và chụp ảnh xác thực trước khi Check-in.",
      });
      return;
    }

    const idempotencyKey = crypto.randomUUID();
    const payload = {
      mode,
      channel: "mobile_web" as const,
      latitude: gps.latitude,
      longitude: gps.longitude,
      accuracyMeters: gps.accuracyMeters,
      branchId: nearestBranch?.within ? nearestBranch.branch.id : undefined,
      fieldNote: mode === "field" ? fieldNote.trim() : undefined,
      resolvedAddress: gps.address,
      clientIdempotencyKey: idempotencyKey,
      capturedAt: new Date().toISOString(),
    };

    setSubmitting(true);
    setStatusBanner(null);

    try {
      if (!navigator.onLine) {
        throw new Error("OFFLINE");
      }

      const photoPath = await uploadAttendancePhoto(capturedPhoto.blob);
      const res = await fetch("/api/v1/attendance/check-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, photoPath }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        record?: AttendanceRecord;
      };

      if (!res.ok || !data.ok) {
        setStatusBanner({
          type: "error",
          text: data.error || "Check-in không thành công.",
        });
        return;
      }

      setTodayRecord(data.record ?? null);
      setCapturedPhoto(null);
      setStatusBanner({
        type: "success",
        text: "Đã Check-in vào ca thành công.",
      });
    } catch (err) {
      if (mode === "field" || (err instanceof Error && err.message === "OFFLINE")) {
        await enqueueOfflineCheckIn({
          id: idempotencyKey,
          payload,
          photoBlob: capturedPhoto.blob,
          createdAt: new Date().toISOString(),
        });
        setOfflineCount((c) => c + 1);
        setCapturedPhoto(null);
        setStatusBanner({
          type: "info",
          text: "Mất kết nối mạng: Đã lưu bản ghi tạm để đồng bộ khi có mạng.",
        });
      } else {
        setStatusBanner({
          type: "error",
          text: err instanceof Error ? err.message : "Lỗi gửi Check-in.",
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmCheckOut() {
    if (!todayRecord) return;
    setSubmitting(true);
    setStatusBanner(null);

    try {
      let photoPath: string | undefined;
      if (capturedPhoto) {
        photoPath = await uploadAttendancePhoto(capturedPhoto.blob);
      }

      const res = await fetch("/api/v1/attendance/check-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: "mobile_web",
          latitude: gps?.latitude,
          longitude: gps?.longitude,
          accuracyMeters: gps?.accuracyMeters,
          resolvedAddress: gps?.address,
          photoPath,
          workSummary: workSummary.trim() || undefined,
          clientIdempotencyKey: crypto.randomUUID(),
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        record?: AttendanceRecord;
      };
      if (!res.ok || !data.ok) {
        setStatusBanner({ type: "error", text: data.error || "Check-out thất bại." });
        return;
      }

      setTodayRecord(data.record ?? null);
      setCapturedPhoto(null);
      setWorkSummary("");
      checkOutConfirmRef.current?.close();
      setStatusBanner({
        type: "success",
        text: "Đã Check-out kết thúc ca làm việc hôm nay.",
      });
    } catch {
      setStatusBanner({ type: "error", text: "Lỗi kết nối khi Check-out." });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRecordFieldVisit() {
    if (!gps || !capturedPhoto || fieldNote.trim().length < 3) {
      setStatusBanner({
        type: "error",
        text: "Cần lấy GPS, chụp ảnh và nhập ghi chú điểm ghé thăm (>= 3 ký tự).",
      });
      return;
    }

    setSubmitting(true);
    try {
      const photoPath = await uploadAttendancePhoto(capturedPhoto.blob);
      const res = await fetch("/api/v1/attendance/field-visits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          latitude: gps.latitude,
          longitude: gps.longitude,
          accuracyMeters: gps.accuracyMeters,
          resolvedAddress: gps.address,
          photoPath,
          note: fieldNote.trim(),
          clientIdempotencyKey: crypto.randomUUID(),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setStatusBanner({ type: "error", text: data.error || "Không thể lưu chặng." });
        return;
      }
      setCapturedPhoto(null);
      setFieldNote("");
      setStatusBanner({ type: "success", text: "Đã lưu điểm ghé thăm hiện trường." });
    } catch {
      setStatusBanner({ type: "error", text: "Lỗi kết nối khi lưu chặng." });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSyncOffline() {
    setSubmitting(true);
    const result = await syncOfflineCheckIns();
    const remaining = await listOfflineCheckIns();
    setOfflineCount(remaining.length);
    await loadWorkspaceData();
    setSubmitting(false);
    setStatusBanner({
      type: result.failed === 0 ? "success" : "info",
      text: `Đã đồng bộ ${result.synced} bản ghi ngoại tuyến${
        result.failed > 0 ? `, còn ${result.failed} bản ghi lỗi` : ""
      }.`,
    });
  }

  if (session.loading || dataLoading) {
    return (
      <MobileShell>
        <LoadingState label="Đang tải bảng chấm công hôm nay..." />
      </MobileShell>
    );
  }

  if (session.error || !session.employee) {
    return (
      <MobileShell>
        <AlertBanner
          tone="error"
          message={session.error || "Tài khoản chưa liên kết hồ sơ nhân sự."}
        />
      </MobileShell>
    );
  }

  const isSessionOpen = Boolean(todayRecord && !todayRecord.check_out_at);
  const isCompletedToday = Boolean(todayRecord && todayRecord.check_out_at);

  return (
    <MobileShell
      employeeName={session.employee.full_name}
      employeeCode={session.employee.employee_code}
    >
      <div className="space-y-4">
        {offlineCount > 0 && (
          <AlertBanner
            tone="warning"
            message={`Có ${offlineCount} lượt chấm công chờ đồng bộ khi có mạng.`}
            action={
              <Button size="sm" variant="dark" loading={submitting} onClick={handleSyncOffline}>
                <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
                Đồng bộ
              </Button>
            }
          />
        )}

        {statusBanner && <AlertBanner tone={statusBanner.type} message={statusBanner.text} />}

        {/* Dashboard cá nhân - Trạng thái ca hôm nay */}
        <Surface padding="md">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-slate-500">
                {session.employeeOrg?.branchName || "Chi nhánh mặc định"}
                {session.employeeOrg?.shiftWindow
                  ? ` · Ca ${session.employeeOrg.shiftWindow}`
                  : ""}
              </p>
              <h1 className="mt-0.5 text-base font-bold text-slate-900">
                Trạng thái hôm nay
              </h1>
            </div>
            {isSessionOpen ? (
              <StatusBadge tone="info" icon={Clock} label="Đang trong ca" />
            ) : isCompletedToday ? (
              <StatusBadge tone="success" label="Đã hoàn tất ca" />
            ) : (
              <StatusBadge tone="neutral" label="Chưa Check-in" />
            )}
          </div>

          {todayRecord ? (
            <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Giờ vào ca</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono-tabular font-semibold text-slate-900">
                    {formatVietnamDateTime(new Date(todayRecord.check_in_at))}
                  </span>
                  <PunctualityBadge
                    lateMinutes={todayRecord.late_minutes}
                    dayStatus={todayRecord.day_status}
                  />
                </div>
              </div>

              {isSessionOpen ? (
                <div className="flex items-center justify-between rounded-lg bg-slate-900 px-3.5 py-2.5 text-white">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <Clock className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                    Thời gian đang làm việc
                  </span>
                  <span className="font-mono-tabular text-base font-bold tracking-tight">
                    {elapsedLabel}
                  </span>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Giờ ra ca</span>
                  <span className="font-mono-tabular font-semibold text-slate-900">
                    {todayRecord.check_out_at
                      ? formatVietnamDateTime(new Date(todayRecord.check_out_at))
                      : "—"}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Hình thức chấm công</span>
                <span className="font-semibold text-slate-900">
                  {MODE_LABELS[todayRecord.check_in_mode] ?? todayRecord.check_in_mode}
                </span>
              </div>
            </div>
          ) : (
            <p className="mt-3 border-t border-slate-100 pt-3 text-xs leading-5 text-slate-500">
              Hoàn tất 3 bước bên dưới (Chọn hình thức, Định vị GPS, Chụp ảnh trực tiếp) để
              bắt đầu ca làm việc.
            </p>
          )}
        </Surface>

        {/* Lối tắt chức năng nhân viên */}
        <div className="grid grid-cols-3 gap-2">
          <Link
            href="/m/history"
            className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-2 text-center text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
          >
            <History className="h-4 w-4 text-slate-600" aria-hidden="true" />
            <span>Thống kê công</span>
          </Link>
          <Link
            href="/m/leaves"
            className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-2 text-center text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
          >
            <CalendarDays className="h-4 w-4 text-slate-600" aria-hidden="true" />
            <span>Xin nghỉ / OT</span>
          </Link>
          <Link
            href="/m/payroll"
            className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-2 text-center text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileText className="h-4 w-4 text-slate-600" aria-hidden="true" />
            <span>Phiếu lương</span>
          </Link>
        </div>

        {/* Luồng Check-in hoặc Check-out */}
        {!isCompletedToday ? (
          <>
            {!isSessionOpen && (
              <Surface padding="md">
                <h2 className="text-xs font-bold text-slate-900">
                  Bước 1 · Chọn hình thức Check-in
                </h2>
                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  {[
                    { id: "branch" as const, label: "Chi nhánh", enabled: true },
                    {
                      id: "field" as const,
                      label: "Hiện trường",
                      enabled:
                        session.employee.can_field_check_in &&
                        settings?.mobile_web_policy !== "branch_only",
                    },
                    {
                      id: "wfh" as const,
                      label: "WFH",
                      enabled:
                        session.employee.can_wfh_check_in ||
                        settings?.mobile_web_policy !== "branch_only",
                    },
                  ].map((item) => {
                    const selected = mode === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={!item.enabled}
                        aria-pressed={selected}
                        onClick={() => setMode(item.id)}
                        className={`min-h-11 rounded-lg border px-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                          selected
                            ? "border-[#dc2626] bg-red-50 text-[#dc2626]"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>

                {mode === "field" && (
                  <div className="mt-3">
                    <FormField
                      htmlFor="field-note"
                      label="Nhiệm vụ / Khách hàng hiện trường"
                      required
                    >
                      <Input
                        id="field-note"
                        touch
                        value={fieldNote}
                        onChange={(e) => setFieldNote(e.target.value)}
                        placeholder="VD: Kiểm tra công trình tại khách hàng A"
                      />
                    </FormField>
                  </div>
                )}
              </Surface>
            )}

            {/* Bước GPS */}
            <Surface padding="md">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold text-slate-900">
                  {isSessionOpen ? "Vị trí Check-out (tùy chọn)" : "Bước 2 · Định vị GPS"}
                </h2>
                <Button
                  size="sm"
                  variant={gps ? "secondary" : "dark"}
                  loading={gpsLoading}
                  onClick={requestGps}
                  className="min-h-10"
                >
                  {!gpsLoading && <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                  {gps ? "Cập nhật GPS" : "Lấy vị trí GPS"}
                </Button>
              </div>

              {gpsError && (
                <div className="mt-3">
                  <AlertBanner tone="error" message={gpsError} />
                </div>
              )}

              {gps ? (
                <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
                  <p className="flex items-start gap-1.5 font-semibold text-slate-900">
                    <MapPin
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#dc2626]"
                      aria-hidden="true"
                    />
                    <span>{gps.address}</span>
                  </p>
                  <p className="font-mono-tabular text-[11px] text-slate-500">
                    {gps.latitude.toFixed(6)}, {gps.longitude.toFixed(6)} · Sai số ±
                    {Math.round(gps.accuracyMeters)}m
                  </p>
                  {!isSessionOpen && mode === "branch" && nearestBranch && (
                    <div className="pt-1">
                      {!nearestBranch.allowed ? (
                        <StatusBadge
                          tone="warning"
                          label={`Ngoài quyền chi nhánh ${nearestBranch.branch.name}`}
                        />
                      ) : nearestBranch.within ? (
                        <StatusBadge
                          tone="success"
                          label={`Hợp lệ: ${nearestBranch.branch.name} (${Math.round(nearestBranch.distanceMeters)}m / ${nearestBranch.branch.geofence_radius_meters}m)`}
                        />
                      ) : (
                        <StatusBadge
                          tone="danger"
                          label={`Ngoài bán kính ${nearestBranch.branch.name} (${Math.round(nearestBranch.distanceMeters)}m > ${nearestBranch.branch.geofence_radius_meters}m)`}
                        />
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <p className="mt-2.5 text-xs leading-5 text-slate-500">
                  Nhấn &ldquo;Lấy vị trí GPS&rdquo; để hệ thống xác nhận địa chỉ thực tế.
                </p>
              )}
            </Surface>

            {/* Bước Camera & Xem trước ảnh */}
            <Surface padding="md">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold text-slate-900">
                  {isSessionOpen
                    ? "Ảnh Check-out / Điểm ghé thăm (tùy chọn)"
                    : "Bước 3 · Camera & Xác nhận ảnh"}
                </h2>
                {cameraActive && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      startCamera(facingMode === "user" ? "environment" : "user")
                    }
                  >
                    <SwitchCamera className="h-3.5 w-3.5" aria-hidden="true" />
                    Đổi góc
                  </Button>
                )}
              </div>

              {cameraError && (
                <div className="mt-3">
                  <AlertBanner tone="error" message={cameraError} />
                </div>
              )}

              <div className="mt-3 overflow-hidden rounded-lg border border-slate-200 bg-slate-950">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={`aspect-[4/3] w-full object-cover ${cameraActive ? "block" : "hidden"}`}
                />

                {!cameraActive && capturedPhoto && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={capturedPhoto.previewUrl}
                    alt="Xem trước ảnh chấm công đã đóng dấu GPS và thời gian"
                    className="w-full object-contain"
                  />
                )}

                {!cameraActive && !capturedPhoto && (
                  <div className="flex aspect-[4/3] flex-col items-center justify-center p-6 text-center text-slate-400">
                    <Camera className="h-9 w-9 text-slate-500" aria-hidden="true" />
                    <p className="mt-2 text-xs leading-5">
                      Chụp ảnh trực tiếp từ camera để tự động gắn tọa độ GPS và thời gian thực.
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-3 flex gap-2">
                {!cameraActive ? (
                  <Button
                    variant={capturedPhoto ? "secondary" : "dark"}
                    size="lg"
                    className="w-full"
                    onClick={() => startCamera(facingMode)}
                  >
                    {capturedPhoto ? (
                      <>
                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        Chụp lại ảnh khác
                      </>
                    ) : (
                      <>
                        <Camera className="h-4 w-4" aria-hidden="true" />
                        Mở Camera trực tiếp
                      </>
                    )}
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="lg"
                    className="w-full"
                    onClick={handleCapturePhoto}
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    Chụp &amp; Đóng dấu ảnh
                  </Button>
                )}
              </div>

              {capturedPhoto && (
                <div className="mt-3 flex items-center justify-between gap-2">
                  <StatusBadge tone="success" label="Ảnh đã sẵn sàng" />
                  <span className="font-mono-tabular text-[11px] text-slate-500">
                    {Math.round(capturedPhoto.sizeBytes / 1024)} KB
                  </span>
                </div>
              )}
            </Surface>

            {/* Hành động Check-in vs Check-out tách biệt hoàn toàn */}
            {!isSessionOpen ? (
              <Button
                variant="primary"
                size="touch"
                loading={submitting}
                disabled={!gps || !capturedPhoto}
                onClick={handleSubmitCheckIn}
                className="w-full shadow-xs"
              >
                <LogIn className="h-5 w-5" aria-hidden="true" />
                {submitting ? "Đang gửi Check-in..." : "Xác nhận Check-in (Vào ca)"}
              </Button>
            ) : (
              <Surface padding="md" className="space-y-4">
                {todayRecord?.check_in_mode === "field" && (
                  <div className="space-y-2.5 border-b border-slate-100 pb-4">
                    <FormField
                      htmlFor="visit-note"
                      label="Ghi nhận điểm ghé thăm hiện trường bổ sung"
                    >
                      <Input
                        id="visit-note"
                        touch
                        value={fieldNote}
                        onChange={(e) => setFieldNote(e.target.value)}
                        placeholder="VD: Bàn giao hồ sơ điểm B"
                      />
                    </FormField>
                    <Button
                      variant="secondary"
                      size="lg"
                      loading={submitting}
                      onClick={handleRecordFieldVisit}
                      className="w-full"
                    >
                      Lưu điểm ghé thăm bổ sung
                    </Button>
                  </div>
                )}

                <FormField
                  htmlFor="work-summary"
                  label="Ghi chú công việc trong ca (tùy chọn)"
                >
                  <Input
                    id="work-summary"
                    touch
                    value={workSummary}
                    onChange={(e) => setWorkSummary(e.target.value)}
                    placeholder="Tóm tắt ngắn gọn kết quả ca làm việc"
                  />
                </FormField>

                <Button
                  variant="dark"
                  size="touch"
                  disabled={submitting}
                  onClick={() => checkOutConfirmRef.current?.showModal()}
                  className="w-full"
                >
                  <LogOut className="h-5 w-5" aria-hidden="true" />
                  Kết thúc ca (Check-out)
                </Button>
              </Surface>
            )}
          </>
        ) : (
          <Surface padding="md" className="text-center">
            <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600" aria-hidden="true" />
            <h2 className="mt-2 text-base font-bold text-slate-900">
              Đã hoàn tất chấm công hôm nay
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Thời gian làm việc: <strong>{todayRecord?.actual_work_minutes ?? 0} phút</strong> ·
              Công ghi nhận: <strong>{todayRecord?.day_credit ?? 0}</strong>
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <Link
                href="/m/history"
                className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                Xem lịch sử chấm công
              </Link>
              <Link
                href="/m/leaves"
                className="inline-flex min-h-11 items-center rounded-lg bg-[#dc2626] px-4 text-xs font-semibold text-white hover:bg-[#b91c1c]"
              >
                Đăng ký Tăng ca (OT)
              </Link>
            </div>
          </Surface>
        )}

        <ConfirmDialog
          dialogRef={checkOutConfirmRef}
          titleId="checkout-confirm-title"
          title="Xác nhận Check-out kết thúc ca"
          description={`Ca hôm nay của bạn đã chạy được ${elapsedLabel}. Sau khi Check-out, bạn không thể tiếp tục Check-in lại trong ngày hôm nay.`}
          confirmLabel="Xác nhận Check-out"
          loading={submitting}
          onConfirm={handleConfirmCheckOut}
        />
      </div>
    </MobileShell>
  );
}
