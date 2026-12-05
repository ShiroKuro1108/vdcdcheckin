"use client";

import { useEffect, useState } from "react";
import type {
  Branch,
  CompanySettings,
  Department,
  MobileWebPolicy,
  Shift,
} from "@chamcong/shared";

interface HolidayRow {
  id: string;
  holiday_date: string;
  name: string;
  is_national: boolean;
}

export default function AdminOrganizationPage() {
  const [settings, setSettings] = useState<CompanySettings | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [holidays, setHolidays] = useState<HolidayRow[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Branch create form
  const [bCode, setBCode] = useState("");
  const [bName, setBName] = useState("");
  const [bAddr, setBAddr] = useState("");
  const [bLat, setBLat] = useState("13.9833");
  const [bLng, setBLng] = useState("108.0000");
  const [bRadius, setBRadius] = useState("200");

  // Department create form
  const [dCode, setDCode] = useState("");
  const [dName, setDName] = useState("");

  // Shift create form
  const [sCode, setSCode] = useState("");
  const [sName, setSName] = useState("");
  const [sStart, setSStart] = useState("08:00");
  const [sEnd, setSEnd] = useState("17:30");

  // Holiday create form
  const [hDate, setHDate] = useState("");
  const [hName, setHName] = useState("");

  async function reload() {
    const [sRes, bRes, dRes, shRes, hRes] = await Promise.all([
      fetch("/api/v1/admin/settings"),
      fetch("/api/v1/admin/branches"),
      fetch("/api/v1/admin/departments"),
      fetch("/api/v1/admin/shifts"),
      fetch("/api/v1/admin/holidays"),
    ]);
    if (sRes.ok) {
      const sj = (await sRes.json()) as { settings?: CompanySettings };
      if (sj.settings) setSettings(sj.settings);
    }
    if (bRes.ok) setBranches(((await bRes.json()) as { items?: Branch[] }).items ?? []);
    if (dRes.ok) setDepartments(((await dRes.json()) as { items?: Department[] }).items ?? []);
    if (shRes.ok) setShifts(((await shRes.json()) as { items?: Shift[] }).items ?? []);
    if (hRes.ok) setHolidays(((await hRes.json()) as { items?: HolidayRow[] }).items ?? []);
  }

  useEffect(() => {
    let active = true;
    async function init() {
      const [sRes, bRes, dRes, shRes, hRes] = await Promise.all([
        fetch("/api/v1/admin/settings"),
        fetch("/api/v1/admin/branches"),
        fetch("/api/v1/admin/departments"),
        fetch("/api/v1/admin/shifts"),
        fetch("/api/v1/admin/holidays"),
      ]);
      if (!active) return;
      if (sRes.ok) {
        const sj = (await sRes.json()) as { settings?: CompanySettings };
        if (sj.settings) setSettings(sj.settings);
      }
      if (bRes.ok) setBranches(((await bRes.json()) as { items?: Branch[] }).items ?? []);
      if (dRes.ok) setDepartments(((await dRes.json()) as { items?: Department[] }).items ?? []);
      if (shRes.ok) setShifts(((await shRes.json()) as { items?: Shift[] }).items ?? []);
      if (hRes.ok) setHolidays(((await hRes.json()) as { items?: HolidayRow[] }).items ?? []);
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  async function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings) return;
    const res = await fetch("/api/v1/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company_name: settings.company_name,
        allow_mobile_web: settings.allow_mobile_web,
        mobile_web_policy: settings.mobile_web_policy,
        enable_sandwich_rule: settings.enable_sandwich_rule,
        allow_same_day_ot_offset: settings.allow_same_day_ot_offset,
        default_late_grace_minutes: Number(settings.default_late_grace_minutes),
      }),
    });
    if (res.ok) {
      setFeedback("Đã lưu chính sách doanh nghiệp.");
      await reload();
    }
  }

  async function createBranch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const res = await fetch("/api/v1/admin/branches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: bCode.trim(),
        name: bName.trim(),
        address: bAddr.trim(),
        latitude: Number(bLat),
        longitude: Number(bLng),
        geofenceRadiusMeters: Number(bRadius),
      }),
    });
    if (res.ok) {
      setBCode("");
      setBName("");
      setBAddr("");
      setFeedback("Đã thêm chi nhánh mới.");
      await reload();
    }
  }

  async function toggleBranch(branch: Branch) {
    await fetch("/api/v1/admin/branches", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: branch.id, isActive: !branch.is_active }),
    });
    await reload();
  }

  async function createDepartment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const res = await fetch("/api/v1/admin/departments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: dCode.trim(), name: dName.trim() }),
    });
    if (res.ok) {
      setDCode("");
      setDName("");
      setFeedback("Đã thêm phòng ban.");
      await reload();
    }
  }

  async function createShift(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const res = await fetch("/api/v1/admin/shifts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: sCode.trim(),
        name: sName.trim(),
        startTime: sStart,
        endTime: sEnd,
      }),
    });
    if (res.ok) {
      setSCode("");
      setSName("");
      setFeedback("Đã thêm ca làm việc.");
      await reload();
    }
  }

  async function createHoliday(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const res = await fetch("/api/v1/admin/holidays", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ holidayDate: hDate, name: hName.trim() }),
    });
    if (res.ok) {
      setHDate("");
      setHName("");
      setFeedback("Đã thêm ngày nghỉ lễ.");
      await reload();
    }
  }

  async function deleteHoliday(id: string) {
    await fetch(`/api/v1/admin/holidays?id=${id}`, { method: "DELETE" });
    await reload();
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">
          Cơ cấu Tổ chức, Chi nhánh, Ca làm &amp; Chính sách Doanh nghiệp
        </h2>
        <p className="text-xs text-slate-500">
          Thiết lập cho doanh nghiệp duy nhất VDCD Group (Single-Tenant)
        </p>
      </div>

      {feedback && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
          {feedback}
        </div>
      )}

      {/* 1. Chính sách doanh nghiệp */}
      {settings && (
        <form
          onSubmit={saveSettings}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <h3 className="text-sm font-bold text-slate-900">Chính sách vận hành chung</h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="c-name" className="block text-xs font-semibold text-slate-700">
                Tên doanh nghiệp
              </label>
              <input
                id="c-name"
                type="text"
                value={settings.company_name}
                onChange={(e) =>
                  setSettings({ ...settings, company_name: e.target.value })
                }
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-xs"
              />
            </div>

            <div>
              <label htmlFor="c-mw-policy" className="block text-xs font-semibold text-slate-700">
                Chính sách Mobile Web
              </label>
              <select
                id="c-mw-policy"
                value={settings.mobile_web_policy}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    mobile_web_policy: e.target.value as MobileWebPolicy,
                  })
                }
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs"
              >
                <option value="field_requires_review">Hậu kiểm hiện trường trên Mobile Web</option>
                <option value="branch_only">Chỉ cho phép tại chi nhánh</option>
                <option value="all">Cho phép toàn bộ chế độ</option>
              </select>
            </div>

            <div>
              <label htmlFor="c-grace" className="block text-xs font-semibold text-slate-700">
                Ân hạn đi muộn mặc định (phút)
              </label>
              <input
                id="c-grace"
                type="number"
                value={settings.default_late_grace_minutes}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    default_late_grace_minutes: Number(e.target.value),
                  })
                }
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-5 text-xs font-medium text-slate-800">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={settings.allow_mobile_web}
                onChange={(e) =>
                  setSettings({ ...settings, allow_mobile_web: e.target.checked })
                }
                className="accent-[#E11D2E]"
              />
              Cho phép chấm công qua Mobile Web
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={settings.enable_sandwich_rule}
                onChange={(e) =>
                  setSettings({ ...settings, enable_sandwich_rule: e.target.checked })
                }
                className="accent-[#E11D2E]"
              />
              Bật Sandwich Rule (gộp ngày nghỉ xen kẽ)
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={settings.allow_same_day_ot_offset}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    allow_same_day_ot_offset: e.target.checked,
                  })
                }
                className="accent-[#E11D2E]"
              />
              Bù trừ tăng ca cùng ngày cho đi muộn/về sớm
            </label>
          </div>

          <button
            type="submit"
            className="min-h-10 rounded-xl bg-[#E11D2E] px-4 text-xs font-bold text-white hover:bg-[#be123c]"
          >
            Lưu chính sách
          </button>
        </form>
      )}

      {/* 2. Chi nhánh */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900">Chi nhánh &amp; Hàng rào GPS</h3>
        <form onSubmit={createBranch} className="mt-3 grid gap-2.5 sm:grid-cols-6">
          <input
            required
            placeholder="Mã CN (VD: GL-HQ)"
            value={bCode}
            onChange={(e) => setBCode(e.target.value)}
            className="min-h-10 rounded-lg border border-slate-300 px-2.5 text-xs"
          />
          <input
            required
            placeholder="Tên chi nhánh"
            value={bName}
            onChange={(e) => setBName(e.target.value)}
            className="min-h-10 rounded-lg border border-slate-300 px-2.5 text-xs"
          />
          <input
            required
            placeholder="Địa chỉ"
            value={bAddr}
            onChange={(e) => setBAddr(e.target.value)}
            className="min-h-10 rounded-lg border border-slate-300 px-2.5 text-xs"
          />
          <input
            required
            placeholder="Vĩ độ (Lat)"
            value={bLat}
            onChange={(e) => setBLat(e.target.value)}
            className="min-h-10 rounded-lg border border-slate-300 px-2.5 text-xs"
          />
          <input
            required
            placeholder="Kinh độ (Lng)"
            value={bLng}
            onChange={(e) => setBLng(e.target.value)}
            className="min-h-10 rounded-lg border border-slate-300 px-2.5 text-xs"
          />
          <div className="flex gap-1.5">
            <input
              required
              placeholder="Bán kính (m)"
              value={bRadius}
              onChange={(e) => setBRadius(e.target.value)}
              className="min-h-10 w-24 rounded-lg border border-slate-300 px-2 text-xs"
            />
            <button
              type="submit"
              className="min-h-10 flex-1 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white"
            >
              Thêm
            </button>
          </div>
        </form>

        <div className="mt-3 divide-y divide-slate-100 text-xs">
          {branches.map((b) => (
            <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <strong className="text-slate-900">
                  {b.name} ({b.code})
                </strong>
                <p className="text-slate-500">
                  {b.address} · GPS ({b.latitude}, {b.longitude}) · Bán kính{" "}
                  {b.geofence_radius_meters}m
                </p>
              </div>
              <button
                type="button"
                onClick={() => void toggleBranch(b)}
                className={`rounded-lg px-3 py-1 font-semibold ${
                  b.is_active
                    ? "bg-emerald-50 text-emerald-800"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {b.is_active ? "Đang bật" : "Đang tắt"}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Phòng ban & Ca làm & Ngày lễ */}
      <div className="grid gap-5 lg:grid-cols-3">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900">Phòng ban</h3>
          <form onSubmit={createDepartment} className="mt-3 flex gap-2">
            <input
              required
              placeholder="Mã"
              value={dCode}
              onChange={(e) => setDCode(e.target.value)}
              className="min-h-9 w-20 rounded-lg border border-slate-300 px-2 text-xs"
            />
            <input
              required
              placeholder="Tên phòng ban"
              value={dName}
              onChange={(e) => setDName(e.target.value)}
              className="min-h-9 flex-1 rounded-lg border border-slate-300 px-2.5 text-xs"
            />
            <button type="submit" className="rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white">
              Thêm
            </button>
          </form>
          <ul className="mt-3 space-y-1.5 text-xs text-slate-700">
            {departments.map((d) => (
              <li key={d.id} className="rounded-lg bg-slate-50 px-3 py-2">
                <strong>{d.code}</strong> — {d.name}
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900">Ca làm việc</h3>
          <form onSubmit={createShift} className="mt-3 space-y-2">
            <div className="flex gap-2">
              <input
                required
                placeholder="Mã ca"
                value={sCode}
                onChange={(e) => setSCode(e.target.value)}
                className="min-h-9 w-24 rounded-lg border border-slate-300 px-2 text-xs"
              />
              <input
                required
                placeholder="Tên ca"
                value={sName}
                onChange={(e) => setSName(e.target.value)}
                className="min-h-9 flex-1 rounded-lg border border-slate-300 px-2.5 text-xs"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="time"
                value={sStart}
                onChange={(e) => setSStart(e.target.value)}
                className="min-h-9 flex-1 rounded-lg border border-slate-300 px-2 text-xs"
              />
              <input
                type="time"
                value={sEnd}
                onChange={(e) => setSEnd(e.target.value)}
                className="min-h-9 flex-1 rounded-lg border border-slate-300 px-2 text-xs"
              />
              <button type="submit" className="rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white">
                Thêm
              </button>
            </div>
          </form>
          <ul className="mt-3 space-y-1.5 text-xs text-slate-700">
            {shifts.map((s) => (
              <li key={s.id} className="rounded-lg bg-slate-50 px-3 py-2">
                <strong>{s.name}</strong> ({s.start_time.slice(0, 5)} – {s.end_time.slice(0, 5)})
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900">Lịch ngày lễ</h3>
          <form onSubmit={createHoliday} className="mt-3 flex gap-2">
            <input
              type="date"
              required
              value={hDate}
              onChange={(e) => setHDate(e.target.value)}
              className="min-h-9 rounded-lg border border-slate-300 px-2 text-xs"
            />
            <input
              required
              placeholder="Tên ngày lễ"
              value={hName}
              onChange={(e) => setHName(e.target.value)}
              className="min-h-9 flex-1 rounded-lg border border-slate-300 px-2 text-xs"
            />
            <button type="submit" className="rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white">
              Thêm
            </button>
          </form>
          <ul className="mt-3 max-h-56 space-y-1.5 overflow-y-auto text-xs text-slate-700">
            {holidays.map((h) => (
              <li
                key={h.id}
                className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2"
              >
                <span>
                  <strong>{h.holiday_date}</strong> · {h.name}
                </span>
                <button
                  type="button"
                  onClick={() => void deleteHoliday(h.id)}
                  className="text-[11px] font-semibold text-[#E11D2E] hover:underline"
                >
                  Xóa
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
