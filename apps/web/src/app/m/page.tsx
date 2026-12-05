"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  Camera,
  CheckCircle2,
  Clock,
  CloudOff,
  Loader2,
  MapPin,
  RefreshCw,
  SwitchCamera,
  UploadCloud,
} from "lucide-react";
import { MobileShell } from "@/components/mobile/mobile-shell";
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

  // Đồng hồ đếm thời gian ca làm việc hiện tại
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
          // Giữ fallback tọa độ khi sóng yếu
        }

        setGps({ latitude: lat, longitude: lng, accuracyMeters: acc, address });
        setGpsLoading(false);
      },
      (err) => {
        setGpsLoading(false);
        setGpsError(
          err.code === 1
            ? "Bạn cần cấp quyền Vị trí (GPS) trong trình duyệt để chấm công."
            : "Không lấy được tọa độ GPS. Hãy thử lại ở nơi thoáng sóng.",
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
        "Trình duyệt không hỗ trợ Camera trực tiếp (yêu cầu truy cập qua HTTPS).",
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
        text: "Vui lòng lấy vị trí GPS trước khi chụp ảnh đóng dấu.",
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
        text: "Cần có vị trí GPS và ảnh chụp đóng dấu để Check-in.",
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
        text: "Check-in thành công! Dữ liệu và ảnh đóng dấu GPS đã được lưu an toàn.",
      });
    } catch (err) {
      // Nếu mất sóng khi đang ở hiện trường -> lưu hàng đợi IndexedDB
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
          text: "Mạng yếu/ngoại tuyến: Đã lưu tạm gói Check-in & ảnh vào thiết bị để tự động đồng bộ sau.",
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

  async function handleCheckOut() {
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
      setStatusBanner({
        type: "success",
        text: "Check-out hoàn tất! Hệ thống đã ghi nhận công làm việc hôm nay.",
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
        text: "Cần GPS, ảnh đóng dấu và ghi chú chặng (>= 3 ký tự) để ghi nhận điểm ghé thăm.",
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
      setStatusBanner({ type: "success", text: "Đã ghi nhận chặng hiện trường bổ sung." });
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
      text: `Đã đồng bộ ${result.synced} bản ghi ngoại tuyến${result.failed > 0 ? `, còn ${result.failed} bản ghi lỗi` : ""}.`,
    });
  }

  if (session.loading || dataLoading) {
    return (
      <MobileShell>
        <div className="flex flex-col items-center justify-center py-20 text-slate-500">
          <Loader2 className="h-7 w-7 animate-spin text-[#E11D2E]" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium">Đang tải dữ liệu chấm công...</p>
        </div>
      </MobileShell>
    );
  }

  if (session.error || !session.employee) {
    return (
      <MobileShell>
        <div className="rounded-2xl border border-red-200 bg-white p-5 text-sm text-red-800">
          {session.error || "Tài khoản chưa liên kết hồ sơ nhân sự."}
        </div>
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
          <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <CloudOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Có {offlineCount} bản ghi chấm công lưu tạm ngoại tuyến.</span>
            </div>
            <button
              type="button"
              onClick={handleSyncOffline}
              disabled={submitting}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 font-semibold text-white"
            >
              <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
              Đồng bộ
            </button>
          </div>
        )}

        {statusBanner && (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-xl border px-3.5 py-3 text-xs font-medium ${statusBanner.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : statusBanner.type === "error"
                ? "border-red-200 bg-red-50 text-red-900"
                : "border-sky-200 bg-sky-50 text-sky-900"
              }`}
          >
            {statusBanner.text}
          </div>
        )}

        {/* Trạng thái ca hôm nay */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Phiên làm việc hôm nay
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${isSessionOpen
                ? "bg-sky-100 text-sky-800"
                : isCompletedToday
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-slate-100 text-slate-600"
                }`}
            >
              {isSessionOpen
                ? "Đang làm việc"
                : isCompletedToday
                  ? "Đã hoàn thành ca"
                  : "Chưa Check-in"}
            </span>
          </div>

          {todayRecord ? (
            <div className="mt-3 space-y-2 text-xs text-slate-700">
              <div className="flex items-center justify-between">
                <span>Vào ca:</span>
                <div className="flex items-center gap-1.5">
                  <strong
                    className={
                      todayRecord.late_minutes > 0 || todayRecord.day_status === "late"
                        ? "text-[#E11D2E]"
                        : "text-slate-900"
                    }
                  >
                    {formatVietnamDateTime(new Date(todayRecord.check_in_at))}
                  </strong>
                  {(todayRecord.late_minutes > 0 || todayRecord.day_status === "late") && (
                    <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-[#E11D2E]">
                      Đi muộn (+{todayRecord.late_minutes}p)
                    </span>
                  )}
                </div>
              </div>
              {isSessionOpen ? (
                <div className="flex items-center justify-between rounded-xl bg-slate-900 px-3.5 py-2.5 text-white">
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                    <Clock className="h-4 w-4 text-[#E11D2E]" aria-hidden="true" />
                    Thời gian trong ca
                  </span>
                  <span className="font-mono text-base font-bold">{elapsedLabel}</span>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <span>Ra ca:</span>
                  <strong className="text-slate-900">
                    {todayRecord.check_out_at
                      ? formatVietnamDateTime(new Date(todayRecord.check_out_at))
                      : "—"}
                  </strong>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span>Hình thức:</span>
                <strong className="uppercase">{todayRecord.check_in_mode}</strong>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-xs text-slate-500">
              Chọn chế độ chấm công bên dưới, định vị GPS và chụp ảnh trực tiếp từ camera
              để bắt đầu ca.
            </p>
          )}
        </section>

        {/* Nếu chưa hoàn thành ca thì hiển thị bước GPS + Camera */}
        {!isCompletedToday && (
          <>
            {!isSessionOpen && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                  1. Chọn chế độ Check-in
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
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!item.enabled}
                      onClick={() => setMode(item.id)}
                      className={`min-h-11 rounded-xl border px-2 py-2 text-xs font-semibold transition ${mode === item.id
                        ? "border-[#E11D2E] bg-red-50 text-[#E11D2E]"
                        : "border-slate-200 bg-slate-50 text-slate-700"
                        } disabled:opacity-40`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {mode === "field" && (
                  <div className="mt-3">
                    <label
                      htmlFor="field-note"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Nhiệm vụ / Khách hàng hiện trường{" "}
                      <span className="text-[#E11D2E]">*</span>
                    </label>
                    <input
                      id="field-note"
                      type="text"
                      value={fieldNote}
                      onChange={(e) => setFieldNote(e.target.value)}
                      placeholder="VD: Khảo sát trạm Gia Lai - Khách hàng A"
                      className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base text-slate-900 outline-none focus:border-[#E11D2E]"
                    />
                  </div>
                )}
              </section>
            )}

            {/* Bước GPS */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                  {isSessionOpen ? "Vị trí GPS lúc Check-out" : "2. Định vị GPS thực địa"}
                </h2>
                <button
                  type="button"
                  onClick={requestGps}
                  disabled={gpsLoading}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${gpsLoading ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  {gps ? "Lấy lại GPS" : "Lấy vị trí GPS"}
                </button>
              </div>

              {gpsError && (
                <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                  {gpsError}
                </p>
              )}

              {gps ? (
                <div className="mt-3 space-y-1.5 rounded-xl bg-sky-50/70 p-3 text-xs text-slate-700">
                  <p className="flex items-start gap-1.5 font-semibold text-slate-900">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E11D2E]" aria-hidden="true" />
                    <span>{gps.address}</span>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Tọa độ: {gps.latitude.toFixed(6)}, {gps.longitude.toFixed(6)} · Sai số ±
                    {Math.round(gps.accuracyMeters)}m
                  </p>
                  {!isSessionOpen && mode === "branch" && nearestBranch && (
                    <p
                      className={`text-[11px] font-semibold ${
                        nearestBranch.within && nearestBranch.allowed
                          ? "text-emerald-700"
                          : "text-red-700"
                      }`}
                    >
                      {!nearestBranch.allowed
                        ? `Bạn đang gần ${nearestBranch.branch.name} (${Math.round(nearestBranch.distanceMeters)}m) nhưng tài khoản chưa được cấp quyền chi nhánh này`
                        : nearestBranch.within
                          ? `Trong phạm vi ${nearestBranch.branch.name} (${Math.round(nearestBranch.distanceMeters)}m / ${nearestBranch.branch.geofence_radius_meters}m)`
                          : `Ngoài phạm vi ${nearestBranch.branch.name} (${Math.round(nearestBranch.distanceMeters)}m > ${nearestBranch.branch.geofence_radius_meters}m)`}
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500">
                  Bấm &ldquo;Lấy vị trí GPS&rdquo; để xác định tọa độ và tên địa điểm.
                </p>
              )}
            </section>

            {/* Bước Camera WebRTC + Watermark */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                  {isSessionOpen
                    ? "Ảnh xác thực Check-out / Hiện trường (tùy chọn)"
                    : "3. Chụp ảnh trực tiếp & Đóng dấu GPS"}
                </h2>
                {cameraActive && (
                  <button
                    type="button"
                    onClick={() =>
                      startCamera(facingMode === "user" ? "environment" : "user")
                    }
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-xs font-semibold text-slate-700"
                  >
                    <SwitchCamera className="h-3.5 w-3.5" aria-hidden="true" />
                    Đổi camera
                  </button>
                )}
              </div>

              {cameraError && (
                <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                  {cameraError}
                </p>
              )}

              <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={`aspect-[3/4] w-full object-cover ${cameraActive ? "block" : "hidden"}`}
                />

                {!cameraActive && capturedPhoto && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={capturedPhoto.previewUrl}
                    alt="Ảnh chấm công đã đóng dấu địa điểm GPS"
                    className="w-full object-contain"
                  />
                )}

                {!cameraActive && !capturedPhoto && (
                  <div className="flex aspect-[4/3] flex-col items-center justify-center p-6 text-center text-slate-300">
                    <Camera className="h-9 w-9 text-slate-400" aria-hidden="true" />
                    <p className="mt-2 text-xs">
                      Chỉ cho phép chụp trực tiếp từ camera để đảm bảo tính xác thực.
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-3 flex gap-2">
                {!cameraActive ? (
                  <button
                    type="button"
                    onClick={() => startCamera(facingMode)}
                    className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    {capturedPhoto ? "Chụp lại ảnh khác" : "Mở Camera trực tiếp"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleCapturePhoto}
                    className="min-h-11 flex-1 rounded-xl bg-slate-900 px-3 text-xs font-semibold text-white"
                  >
                    Chụp &amp; Đóng dấu địa điểm
                  </button>
                )}
              </div>

              {capturedPhoto && (
                <p className="mt-2 text-[11px] font-medium text-emerald-700">
                  Đã đóng dấu GPS &amp; thời gian · Dung lượng tối ưu{" "}
                  {Math.round(capturedPhoto.sizeBytes / 1024)} KB
                </p>
              )}
            </section>

            {/* Nút hành động chính */}
            {!isSessionOpen ? (
              <button
                type="button"
                disabled={submitting || !gps || !capturedPhoto}
                onClick={handleSubmitCheckIn}
                className="min-h-13 w-full rounded-2xl bg-[#E11D2E] px-4 py-3.5 text-base font-bold text-white shadow-sm transition hover:bg-[#be123c] disabled:opacity-50"
              >
                {submitting ? "Đang gửi Check-in..." : "Xác nhận Check-in"}
              </button>
            ) : (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                {todayRecord?.check_in_mode === "field" && (
                  <div className="space-y-2 border-b border-slate-100 pb-3">
                    <label
                      htmlFor="visit-note"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Ghi chú chặng ghé thăm hiện trường bổ sung
                    </label>
                    <input
                      id="visit-note"
                      type="text"
                      value={fieldNote}
                      onChange={(e) => setFieldNote(e.target.value)}
                      placeholder="VD: Bàn giao thiết bị điểm số 2"
                      className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base"
                    />
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleRecordFieldVisit}
                      className="min-h-11 w-full rounded-xl border border-sky-300 bg-sky-50 px-3 text-xs font-semibold text-sky-900"
                    >
                      Lưu chặng hiện trường bổ sung
                    </button>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="work-summary"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Ghi chú kết quả công việc (tùy chọn)
                  </label>
                  <input
                    id="work-summary"
                    type="text"
                    value={workSummary}
                    onChange={(e) => setWorkSummary(e.target.value)}
                    placeholder="Tóm tắt công việc trong ca"
                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base"
                  />
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleCheckOut}
                  className="min-h-13 w-full rounded-2xl bg-slate-900 px-4 py-3.5 text-base font-bold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
                >
                  {submitting ? "Đang Check-out..." : "Xác nhận Check-out"}
                </button>
              </div>
            )}
          </>
        )}

        {isCompletedToday && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center text-xs text-emerald-900">
            <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-600" aria-hidden="true" />
            <p className="mt-2 font-bold">Bạn đã hoàn tất chấm công hôm nay.</p>
            <p className="mt-1">
              Tổng thời gian: {todayRecord?.actual_work_minutes ?? 0} phút · Công ghi nhận:{" "}
              {todayRecord?.day_credit ?? 0}
            </p>
          </div>
        )}
      </div>
    </MobileShell>
  );
}
