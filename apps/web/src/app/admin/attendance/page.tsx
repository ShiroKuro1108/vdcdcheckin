"use client";

import { useEffect, useRef, useState } from "react";
import {
  formatVietnamDateTime,
  type AttendanceRecord,
  type Branch,
  type Department,
} from "@chamcong/shared";
import { ClockAlert, Eye, MapPin, Search, Trash2 } from "lucide-react";
import {
  AlertBanner,
  Button,
  ConfirmDialog,
  EmptyState,
  FormField,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  PunctualityBadge,
  RequestStatusBadge,
  Select,
  Surface,
  Textarea,
} from "@/components/ui";
import { fetchCachedJson, getCachedValue, setCachedValue } from "@/lib/client-cache";

interface AdminAttendanceRow extends AttendanceRecord {
  check_in_photo_url?: string | null;
  check_out_photo_url?: string | null;
  employees?: {
    id: string;
    employee_code: string;
    full_name: string;
  };
}

const MODE_LABELS: Record<string, string> = {
  branch: "Tại chi nhánh",
  field: "Hiện trường",
  wfh: "WFH",
};

export default function AdminAttendancePage() {
  const initialAtt = getCachedValue<{ items: AdminAttendanceRow[]; total: number }>(
    "admin:attendance:default",
    120_000,
  );
  const initialBr = getCachedValue<{ items?: Branch[] }>("ref:branches", 120_000);
  const initialDept = getCachedValue<{ items?: Department[] }>("ref:departments", 120_000);

  const [items, setItems] = useState<AdminAttendanceRow[]>(initialAtt?.items ?? []);
  const [branches, setBranches] = useState<Branch[]>(initialBr?.items ?? []);
  const [departments, setDepartments] = useState<Department[]>(initialDept?.items ?? []);
  const [total, setTotal] = useState(initialAtt?.total ?? 0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(!initialAtt);

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [branchId, setBranchId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [mode, setMode] = useState("");
  const [approvalStatus, setApprovalStatus] = useState("");
  const [punctuality, setPunctuality] = useState("");

  const inspectorRef = useRef<HTMLDialogElement>(null);
  const deleteConfirmRef = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<AdminAttendanceRow | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function loadAttendance(
    targetPage = page,
    overrides?: { punctuality?: string },
  ) {
    setLoading(true);
    try {
      const effectivePunctuality =
        overrides?.punctuality !== undefined ? overrides.punctuality : punctuality;
      const params = new URLSearchParams({
        page: String(targetPage),
        pageSize: "20",
      });
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      if (branchId) params.set("branchId", branchId);
      if (departmentId) params.set("departmentId", departmentId);
      if (employeeSearch.trim()) params.set("search", employeeSearch.trim());
      if (mode) params.set("mode", mode);
      if (approvalStatus) params.set("approvalStatus", approvalStatus);
      if (effectivePunctuality) params.set("punctuality", effectivePunctuality);

      const res = await fetch(`/api/v1/attendance/history?${params.toString()}`);
      if (res.ok) {
        const json = (await res.json()) as {
          items?: AdminAttendanceRow[];
          total?: number;
        };
        setItems(json.items ?? []);
        setTotal(json.total ?? 0);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;

    async function init() {
      const urlPunctuality =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("punctuality") || ""
          : "";
      try {
        const initParams = new URLSearchParams({ page: "1", pageSize: "20" });
        if (urlPunctuality) initParams.set("punctuality", urlPunctuality);
        const [attRes, brJson, dJson] = await Promise.all([
          fetch(`/api/v1/attendance/history?${initParams.toString()}`),
          fetchCachedJson<{ items?: Branch[] }>("ref:branches", "/api/v1/admin/branches", 60_000),
          fetchCachedJson<{ items?: Department[] }>(
            "ref:departments",
            "/api/v1/admin/departments",
            60_000,
          ),
        ]);
        if (!active) return;
        if (urlPunctuality) {
          setPunctuality(urlPunctuality);
        }
        if (attRes.ok) {
          const json = (await attRes.json()) as {
            items?: AdminAttendanceRow[];
            total?: number;
          };
          const nextItems = json.items ?? [];
          const nextTotal = json.total ?? 0;
          setItems(nextItems);
          setTotal(nextTotal);
          if (!urlPunctuality) {
            setCachedValue("admin:attendance:default", {
              items: nextItems,
              total: nextTotal,
            });
          }
        }
        if (brJson?.items) setBranches(brJson.items);
        if (dJson?.items) setDepartments(dJson.items);
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  async function handleReview(decision: "approved" | "rejected") {
    if (!selected) return;
    if (reviewNote.trim().length < 2) {
      setFeedback("Vui lòng nhập ghi chú kiểm tra (tối thiểu 2 ký tự).");
      return;
    }

    setReviewing(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/attendance/${selected.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reviewNote: reviewNote.trim() }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback(json.error || "Không thể lưu kết quả rà soát.");
        return;
      }
      inspectorRef.current?.close();
      await loadAttendance(page);
    } finally {
      setReviewing(false);
    }
  }

  async function handleDeleteRecord() {
    if (!selected) return;
    setReviewing(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/attendance/${selected.id}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback(json.error || "Không thể xóa bản ghi chấm công.");
        return;
      }
      deleteConfirmRef.current?.close();
      inspectorRef.current?.close();
      await loadAttendance(page);
    } finally {
      setReviewing(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / 20));

  return (
    <div className="space-y-5">
      <PageHeader title="Kiểm Tra chấm công" />

      {/* Thanh bộ lọc theo phòng ban, nhân viên, ngày & trạng thái */}
      <Surface padding="md">
        <search>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              void loadAttendance(1);
            }}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8"
          >
            <FormField htmlFor="f-search" label="Nhân viên (tên / mã)">
              <Input
                id="f-search"
                value={employeeSearch}
                onChange={(e) => setEmployeeSearch(e.target.value)}
                placeholder="VD: NV001, An..."
              />
            </FormField>

            <FormField htmlFor="f-dept" label="Phòng ban">
              <Select
                id="f-dept"
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
              >
                <option value="">Tất cả</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField htmlFor="f-branch" label="Chi nhánh">
              <Select
                id="f-branch"
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
              >
                <option value="">Tất cả</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField htmlFor="f-from" label="Từ ngày">
              <Input
                id="f-from"
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </FormField>

            <FormField htmlFor="f-to" label="Đến ngày">
              <Input
                id="f-to"
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </FormField>

            <FormField htmlFor="f-mode" label="Hình thức">
              <Select id="f-mode" value={mode} onChange={(e) => setMode(e.target.value)}>
                <option value="">Tất cả</option>
                <option value="branch">Tại chi nhánh</option>
                <option value="field">Hiện trường</option>
                <option value="wfh">WFH</option>
              </Select>
            </FormField>

            <FormField htmlFor="f-status" label="Trạng thái duyệt">
              <Select
                id="f-status"
                value={approvalStatus}
                onChange={(e) => setApprovalStatus(e.target.value)}
              >
                <option value="">Tất cả</option>
                <option value="pending_review">Chờ rà soát</option>
                <option value="auto_approved">Tự động duyệt</option>
                <option value="approved">Đã duyệt</option>
                <option value="rejected">Từ chối</option>
              </Select>
            </FormField>

            <div className="flex items-end">
              <Button type="submit" variant="primary" className="w-full">
                <Search className="h-4 w-4" aria-hidden="true" />
                Lọc
              </Button>
            </div>
          </form>
        </search>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = punctuality === "late" ? "" : "late";
                setPunctuality(next);
                setPage(1);
                void loadAttendance(1, { punctuality: next });
              }}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                punctuality === "late"
                  ? "border-[#dc2626] bg-[#dc2626] text-white"
                  : "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
              }`}
            >
              <ClockAlert className="h-3.5 w-3.5" aria-hidden="true" />
              {punctuality === "late" ? "Đang lọc: Đi muộn (Bấm để bỏ)" : "Lọc nhân viên đi muộn"}
            </button>

            <Select
              aria-label="Lọc đúng giờ / đi muộn"
              value={punctuality}
              onChange={(e) => {
                const next = e.target.value;
                setPunctuality(next);
                setPage(1);
                void loadAttendance(1, { punctuality: next });
              }}
              className="max-w-44"
            >
              <option value="">Mọi giờ vào</option>
              <option value="late">Chỉ người đi muộn</option>
              <option value="on_time">Chỉ người đúng giờ</option>
            </Select>
          </div>

          <span className="text-xs text-slate-500 tabular-nums">
            Hiển thị {items.length} / {total} bản ghi
          </span>
        </div>
      </Surface>

      {/* Bảng chấm công */}
      <Surface padding="md">
        {loading ? (
          <LoadingState label="Đang tải dữ liệu chấm công..." />
        ) : items.length === 0 ? (
          <EmptyState
            title="Không có bản ghi phù hợp"
            description="Thử thay đổi khoảng ngày, phòng ban hoặc điều kiện lọc ở phía trên."
          />
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-label="Bảng dữ liệu chấm công"
            className="overflow-x-auto"
          >
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Ngày
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Nhân viên
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Hình thức
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Vào – Ra
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Công &amp; Giờ vào
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Trạng thái
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                    Chi tiết
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="font-mono-tabular px-3 py-2.5 font-semibold text-slate-900">
                      {row.work_date}
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-slate-900">
                        {row.employees?.full_name}
                      </p>
                      <p className="font-mono-tabular text-[11px] text-slate-500">
                        {row.employees?.employee_code}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">
                      {MODE_LABELS[row.check_in_mode] ?? row.check_in_mode}
                    </td>
                    <td className="font-mono-tabular px-3 py-2.5 text-slate-900">
                      {formatVietnamDateTime(new Date(row.check_in_at)).slice(11)} →{" "}
                      {row.check_out_at
                        ? formatVietnamDateTime(new Date(row.check_out_at)).slice(11)
                        : "Đang mở"}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="tabular-nums text-slate-700">
                          Công: <strong>{row.day_credit}</strong>
                        </span>
                        <PunctualityBadge
                          lateMinutes={row.late_minutes}
                          dayStatus={row.day_status}
                        />
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <RequestStatusBadge status={row.approval_status} />
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setSelected(row);
                          setReviewNote("");
                          setFeedback(null);
                          inspectorRef.current?.showModal();
                        }}
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Kiểm tra
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
          <span className="tabular-nums">
            Tổng {total} bản ghi · Trang {page}/{totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => {
                const next = page - 1;
                setPage(next);
                void loadAttendance(next);
              }}
            >
              Trước
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={page >= totalPages}
              onClick={() => {
                const next = page + 1;
                setPage(next);
                void loadAttendance(next);
              }}
            >
              Sau
            </Button>
          </div>
        </div>
      </Surface>

      {/* Modal chi tiết bản ghi kèm ảnh GPS */}
      <Modal
        dialogRef={inspectorRef}
        titleId="inspector-title"
        title="Chi tiết bản ghi chấm công & Ảnh GPS"
        subtitle={
          selected
            ? `${selected.employees?.full_name} (${selected.employees?.employee_code}) · ${selected.work_date}`
            : undefined
        }
        maxWidth="max-w-2xl"
      >
        {selected && (
          <div className="grid gap-5 md:grid-cols-2">
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-950">
              {selected.check_in_photo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={selected.check_in_photo_url}
                  alt="Ảnh chấm công đóng dấu tọa độ GPS"
                  className="max-h-96 w-full object-contain"
                />
              ) : (
                <div className="flex h-64 items-center justify-center p-6 text-center text-xs text-slate-400">
                  Không có ảnh khả dụng.
                </div>
              )}
            </div>

            <div className="space-y-3.5 text-xs">
              <div className="space-y-2 border-b border-slate-100 pb-3">
                <p className="flex items-start gap-1.5 font-semibold text-slate-900">
                  <MapPin
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#dc2626]"
                    aria-hidden="true"
                  />
                  <span>{selected.check_in_address || "Chưa có địa chỉ quy đổi"}</span>
                </p>
                <dl className="space-y-1.5 text-slate-600">
                  <div className="flex justify-between gap-2">
                    <dt>Tọa độ GPS:</dt>
                    <dd className="font-mono-tabular font-semibold text-slate-900">
                      {selected.check_in_lat.toFixed(6)}, {selected.check_in_lng.toFixed(6)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Sai số GPS:</dt>
                    <dd className="tabular-nums">
                      {selected.check_in_accuracy_meters !== null
                        ? `±${Math.round(selected.check_in_accuracy_meters)}m`
                        : "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Hình thức / Kênh:</dt>
                    <dd className="font-semibold text-slate-900">
                      {MODE_LABELS[selected.check_in_mode] ?? selected.check_in_mode} ·{" "}
                      {selected.check_in_channel}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Giờ vào máy chủ:</dt>
                    <dd className="font-mono-tabular text-slate-900">
                      {formatVietnamDateTime(new Date(selected.check_in_at))}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt>Giờ vào:</dt>
                    <dd>
                      <PunctualityBadge
                        lateMinutes={selected.late_minutes}
                        dayStatus={selected.day_status}
                      />
                    </dd>
                  </div>
                </dl>
                {selected.field_note && (
                  <p className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-700">
                    Ghi chú hiện trường: <strong>{selected.field_note}</strong>
                  </p>
                )}
              </div>

              <FormField
                htmlFor="review-note-input"
                label="Ghi chú kiểm tra / từ chối"
                required
              >
                <Textarea
                  id="review-note-input"
                  rows={2}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Nhập nhận xét kiểm tra ảnh & tọa độ..."
                />
              </FormField>

              {feedback && <AlertBanner tone="error" message={feedback} />}

              <div className="flex gap-2">
                <Button
                  variant="success"
                  loading={reviewing}
                  onClick={() => void handleReview("approved")}
                  className="flex-1"
                >
                  Duyệt hợp lệ
                </Button>
                <Button
                  variant="primary"
                  loading={reviewing}
                  onClick={() => void handleReview("rejected")}
                  className="flex-1"
                >
                  Từ chối (0 công)
                </Button>
              </div>

              <Button
                variant="danger"
                loading={reviewing}
                onClick={() => deleteConfirmRef.current?.showModal()}
                className="w-full"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Xóa bản ghi chấm công
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        dialogRef={deleteConfirmRef}
        titleId="att-delete-confirm-title"
        title="Xác nhận xóa bản ghi chấm công"
        description={`Bạn sắp xóa vĩnh viễn bản ghi ngày ${selected?.work_date ?? ""} của ${
          selected?.employees?.full_name ?? ""
        }. Hành động này không thể hoàn tác.`}
        confirmLabel="Xóa bản ghi"
        danger
        loading={reviewing}
        onConfirm={handleDeleteRecord}
      />
    </div>
  );
}
