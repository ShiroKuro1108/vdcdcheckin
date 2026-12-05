import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocalIfPresent() {
  const envPath = path.resolve(import.meta.dirname, "../.env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const val = trimmed.slice(eqIndex + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocalIfPresent();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY || SUPABASE_URL.includes("your-project-ref")) {
  console.error("Thiếu NEXT_PUBLIC_SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

const supabase = createClient(new URL(SUPABASE_URL).origin, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

/**
 * Sinh ảnh PNG hợp lệ kích thước 320x240 màu xanh-xám VDCD để hiển thị thật khi kiểm tra ảnh GPS.
 */
function createSamplePngBuffer(r = 15, g = 23, b = 42) {
  const width = 320;
  const height = 240;
  const raw = Buffer.alloc((width * 4 + 1) * height);

  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter none
    const inBanner = y >= height - 48;
    const inRedStripe = y >= height - 52 && y < height - 48;
    for (let x = 0; x < width; x++) {
      const idx = rowStart + 1 + x * 4;
      if (inRedStripe) {
        raw[idx] = 225;
        raw[idx + 1] = 29;
        raw[idx + 2] = 46;
        raw[idx + 3] = 255;
      } else if (inBanner) {
        raw[idx] = 15;
        raw[idx + 1] = 23;
        raw[idx + 2] = 42;
        raw[idx + 3] = 255;
      } else {
        raw[idx] = r;
        raw[idx + 1] = g;
        raw[idx + 2] = b;
        raw[idx + 3] = 255;
      }
    }
  }

  function crc32(buf) {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      crc ^= buf[i];
      for (let j = 0; j < 8; j++) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function chunk(type, data) {
    const typeBuf = Buffer.from(type, "ascii");
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA

  const compressed = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", compressed),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function ensureSamplePhoto(employeeId, workDate, filename, rgb) {
  const storagePath = `${employeeId}/${workDate}/${filename}`;
  const png = createSamplePngBuffer(rgb[0], rgb[1], rgb[2]);
  await supabase.storage
    .from("attendance-photos")
    .upload(storagePath, png, { contentType: "image/png", upsert: true });
  return storagePath;
}

async function main() {
  const { data: employees } = await supabase
    .from("employees")
    .select("id, employee_code, full_name, user_id, primary_branch_id, default_shift_id");
  const { data: branches } = await supabase
    .from("branches")
    .select("id, code, name, latitude, longitude")
    .eq("is_active", true);
  const { data: shifts } = await supabase.from("shifts").select("id, code");

  if (!employees?.length || !branches?.length || !shifts?.length) {
    console.error("Chưa có dữ liệu nhân sự/chi nhánh/ca làm. Chạy seed:demo trước.");
    process.exit(1);
  }

  const empByCode = new Map(employees.map((e) => [e.employee_code, e]));
  const branchByCode = new Map(branches.map((b) => [b.code, b]));
  const defaultShift = shifts.find((s) => s.code === "CA_HC") ?? shifts[0];
  const hcmBranch = branchByCode.get("HCM-HQ") ?? branches[0];
  const giaLaiBranch = branchByCode.get("GL1") ?? hcmBranch;

  const adminEmp = empByCode.get("VDCD-001");
  const mgrEmp = empByCode.get("VDCD-002");
  const staffEmp = empByCode.get("VDCD-003");

  // 1. Cấp quyền chấm công Gia Lai cho toàn bộ nhân viên mẫu để dễ test
  for (const emp of employees) {
    if (giaLaiBranch.id !== emp.primary_branch_id) {
      await supabase.from("employee_allowed_branches").upsert(
        { employee_id: emp.id, branch_id: giaLaiBranch.id },
        { onConflict: "employee_id,branch_id" },
      );
    }
  }

  // 2. Tạo ảnh mẫu + bản ghi chấm công đa dạng cho tháng 12/2026
  const sampleAttendance = [];

  if (adminEmp) {
    for (const day of ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]) {
      const photoPath = await ensureSamplePhoto(
        adminEmp.id,
        day,
        "demo-branch.png",
        [218, 232, 245],
      );
      sampleAttendance.push({
        employee_id: adminEmp.id,
        work_date: day,
        shift_id: adminEmp.default_shift_id ?? defaultShift.id,
        branch_id: giaLaiBranch.id,
        check_in_mode: "branch",
        check_in_channel: "mobile_web",
        check_out_channel: "mobile_web",
        check_in_at: `${day}T01:00:00.000Z`, // 08:00 +07:00
        check_out_at: `${day}T10:30:00.000Z`, // 17:30 +07:00 (9.5h -> 1 công)
        check_in_lat: giaLaiBranch.latitude,
        check_in_lng: giaLaiBranch.longitude,
        check_in_accuracy_meters: 18,
        check_in_address: giaLaiBranch.name,
        check_in_photo_path: photoPath,
        approval_status: "auto_approved",
        actual_work_minutes: 570,
        late_minutes: 0,
        early_leave_minutes: 0,
        overtime_minutes: 0,
        day_credit: 1,
        day_status: "full_day",
        client_idempotency_key: `seed-att-${adminEmp.employee_code}-${day}`,
      });
    }
  }

  if (mgrEmp) {
    const specs = [
      {
        day: "2026-12-01",
        mode: "branch",
        branch: hcmBranch,
        inIso: "2026-12-01T01:02:00.000Z",
        outIso: "2026-12-01T10:35:00.000Z",
        mins: 573,
        late: 0,
        ot: 5,
        credit: 1,
        status: "full_day",
        approval: "auto_approved",
        note: null,
      },
      {
        day: "2026-12-02",
        mode: "field",
        branch: null,
        inIso: "2026-12-02T01:05:00.000Z",
        outIso: "2026-12-02T11:00:00.000Z",
        mins: 595,
        late: 0,
        ot: 30,
        credit: 1,
        status: "full_day",
        approval: "auto_approved",
        note: "Nghiệm thu trạm kỹ thuật Gia Lai",
      },
      {
        day: "2026-12-03",
        mode: "branch",
        branch: hcmBranch,
        inIso: "2026-12-03T01:25:00.000Z", // 08:25 -> muộn 15p
        outIso: "2026-12-03T10:30:00.000Z",
        mins: 545,
        late: 15,
        ot: 0,
        credit: 1,
        status: "late",
        approval: "auto_approved",
        note: null,
      },
      {
        day: "2026-12-04",
        mode: "wfh",
        branch: null,
        inIso: "2026-12-04T01:00:00.000Z",
        outIso: "2026-12-04T10:30:00.000Z",
        mins: 570,
        late: 0,
        ot: 0,
        credit: 1,
        status: "full_day",
        approval: "auto_approved",
        note: null,
      },
      {
        day: "2026-12-05",
        mode: "field",
        branch: null,
        inIso: "2026-12-05T01:10:00.000Z",
        outIso: null,
        mins: 0,
        late: 0,
        ot: 0,
        credit: 0,
        status: "working",
        approval: "auto_approved",
        note: "Khảo sát điểm lắp đặt thiết bị - Khách hàng A",
      },
    ];

    for (const sp of specs) {
      const photoPath = await ensureSamplePhoto(
        mgrEmp.id,
        sp.day,
        `demo-${sp.mode}.png`,
        sp.mode === "field" ? [224, 242, 254] : [226, 232, 240],
      );
      sampleAttendance.push({
        employee_id: mgrEmp.id,
        work_date: sp.day,
        shift_id: mgrEmp.default_shift_id ?? defaultShift.id,
        branch_id: sp.branch?.id ?? null,
        check_in_mode: sp.mode,
        check_in_channel: "mobile_web",
        check_out_channel: sp.outIso ? "mobile_web" : null,
        check_in_at: sp.inIso,
        check_out_at: sp.outIso,
        check_in_lat: sp.branch?.latitude ?? giaLaiBranch.latitude,
        check_in_lng: sp.branch?.longitude ?? giaLaiBranch.longitude,
        check_in_accuracy_meters: 24,
        check_in_address:
          sp.mode === "field"
            ? "Phạm Ngũ Lão, Quy Nhơn Nam, Gia Lai, Việt Nam"
            : sp.branch?.name ?? "Làm việc từ xa (WFH)",
        check_in_photo_path: photoPath,
        field_note: sp.note,
        approval_status: sp.approval,
        actual_work_minutes: sp.mins,
        late_minutes: sp.late,
        early_leave_minutes: 0,
        overtime_minutes: sp.ot,
        day_credit: sp.credit,
        day_status: sp.status,
        client_idempotency_key: `seed-att-${mgrEmp.employee_code}-${sp.day}`,
      });
    }
  }

  if (staffEmp) {
    const specs = [
      {
        day: "2026-12-01",
        mode: "branch",
        branch: giaLaiBranch,
        inIso: "2026-12-01T01:00:00.000Z",
        outIso: "2026-12-01T10:30:00.000Z",
        mins: 570,
        late: 0,
        ot: 0,
        credit: 1,
        status: "full_day",
        approval: "auto_approved",
        note: null,
      },
      {
        day: "2026-12-02",
        mode: "field",
        branch: null,
        inIso: "2026-12-02T01:00:00.000Z",
        outIso: "2026-12-02T11:30:00.000Z",
        mins: 630,
        late: 0,
        ot: 60,
        credit: 1,
        status: "full_day",
        approval: "auto_approved",
        note: "Kiểm tra tuyến hiện trường Pleiku",
      },
      {
        day: "2026-12-03",
        mode: "branch",
        branch: giaLaiBranch,
        inIso: "2026-12-03T01:35:00.000Z", // 08:35 -> muộn 25p
        outIso: "2026-12-03T10:30:00.000Z",
        mins: 535,
        late: 25,
        ot: 0,
        credit: 1,
        status: "late",
        approval: "auto_approved",
        note: null,
      },
      {
        day: "2026-12-04",
        mode: "branch",
        branch: giaLaiBranch,
        inIso: "2026-12-04T06:00:00.000Z", // 13:00 -> 17:30 (4.5h -> 0.5 công)
        outIso: "2026-12-04T10:30:00.000Z",
        mins: 270,
        late: 0,
        ot: 0,
        credit: 0.5,
        status: "half_day",
        approval: "auto_approved",
        note: null,
      },
      {
        day: "2026-12-05",
        mode: "wfh",
        branch: null,
        inIso: "2026-12-05T01:22:00.000Z", // 08:22 -> muộn 12p
        outIso: null,
        mins: 0,
        late: 12,
        ot: 0,
        credit: 0,
        status: "late",
        approval: "auto_approved",
        note: null,
      },
    ];

    for (const sp of specs) {
      const photoPath = await ensureSamplePhoto(
        staffEmp.id,
        sp.day,
        `demo-${sp.mode}.png`,
        sp.mode === "field" ? [254, 226, 226] : [224, 242, 254],
      );
      sampleAttendance.push({
        employee_id: staffEmp.id,
        work_date: sp.day,
        shift_id: staffEmp.default_shift_id ?? defaultShift.id,
        branch_id: sp.branch?.id ?? null,
        check_in_mode: sp.mode,
        check_in_channel: "mobile_web",
        check_out_channel: sp.outIso ? "mobile_web" : null,
        check_in_at: sp.inIso,
        check_out_at: sp.outIso,
        check_in_lat: sp.branch?.latitude ?? giaLaiBranch.latitude,
        check_in_lng: sp.branch?.longitude ?? giaLaiBranch.longitude,
        check_in_accuracy_meters: 15,
        check_in_address:
          sp.mode === "field"
            ? "Đường Hùng Vương, Pleiku, Gia Lai, Việt Nam"
            : sp.branch?.name ?? "Làm việc từ xa (WFH)",
        check_in_photo_path: photoPath,
        field_note: sp.note,
        approval_status: sp.approval,
        actual_work_minutes: sp.mins,
        late_minutes: sp.late,
        early_leave_minutes: 0,
        overtime_minutes: sp.ot,
        day_credit: sp.credit,
        day_status: sp.status,
        client_idempotency_key: `seed-att-${staffEmp.employee_code}-${sp.day}`,
      });
    }
  }

  for (const row of sampleAttendance) {
    const { data: exists } = await supabase
      .from("attendance_records")
      .select("id")
      .eq("employee_id", row.employee_id)
      .eq("work_date", row.work_date)
      .maybeSingle();

    if (!exists) {
      await supabase.from("attendance_records").insert(row);
    }
  }

  // 3. Tạo đơn nghỉ phép mẫu (đã duyệt & chờ duyệt)
  if (staffEmp) {
    const { data: existingLeaves } = await supabase
      .from("leave_requests")
      .select("id")
      .eq("employee_id", staffEmp.id);

    if (!existingLeaves || existingLeaves.length === 0) {
      await supabase.from("leave_requests").insert([
        {
          employee_id: staffEmp.id,
          leave_type: "annual",
          duration_type: "half_morning",
          start_date: "2026-12-04",
          end_date: "2026-12-04",
          deducted_days: 0.5,
          reason: "Giải quyết việc gia đình buổi sáng",
          status: "approved",
          reviewed_by: adminEmp?.user_id ?? null,
          reviewed_at: "2026-12-03T08:00:00.000Z",
        },
        {
          employee_id: staffEmp.id,
          leave_type: "annual",
          duration_type: "full_day",
          start_date: "2026-12-14",
          end_date: "2026-12-15",
          deducted_days: 2,
          reason: "Nghỉ phép năm về quê",
          status: "pending",
        },
      ]);

      await supabase
        .from("leave_balances")
        .update({ used_days: 0.5, pending_days: 2 })
        .eq("employee_id", staffEmp.id)
        .eq("year", 2026)
        .eq("leave_type", "annual");
    }
  }

  if (mgrEmp) {
    const { data: existingMgrLeaves } = await supabase
      .from("leave_requests")
      .select("id")
      .eq("employee_id", mgrEmp.id);

    if (!existingMgrLeaves || existingMgrLeaves.length === 0) {
      await supabase.from("leave_requests").insert({
        employee_id: mgrEmp.id,
        leave_type: "personal",
        duration_type: "full_day",
        start_date: "2026-12-10",
        end_date: "2026-12-10",
        deducted_days: 1,
        reason: "Khám sức khỏe định kỳ",
        status: "pending",
      });
    }
  }

  // 4. Tạo đơn WFH & Giải trình công mẫu
  if (staffEmp) {
    const { data: existingWfh } = await supabase
      .from("wfh_requests")
      .select("id")
      .eq("employee_id", staffEmp.id);
    if (!existingWfh || existingWfh.length === 0) {
      await supabase.from("wfh_requests").insert([
        {
          employee_id: staffEmp.id,
          work_date: "2026-12-05",
          reason: "Tổng hợp báo cáo kỹ thuật cuối tuần",
          status: "approved",
          reviewed_by: adminEmp?.user_id ?? null,
          reviewed_at: "2026-12-04T10:00:00.000Z",
          review_note: "Đồng ý WFH",
        },
        {
          employee_id: staffEmp.id,
          work_date: "2026-12-08",
          reason: "Làm việc từ xa hoàn thiện tài liệu nghiệm thu",
          status: "pending",
        },
      ]);
    }

    const { data: existingAdj } = await supabase
      .from("attendance_adjustments")
      .select("id")
      .eq("employee_id", staffEmp.id);
    if (!existingAdj || existingAdj.length === 0) {
      await supabase.from("attendance_adjustments").insert({
        employee_id: staffEmp.id,
        work_date: "2026-12-02",
        adjustment_type: "location_issue",
        reason: "Khu vực công trình Pleiku sóng GPS yếu khi Check-in hiện trường",
        status: "pending",
      });
    }
  }

  // 5. Tạo thông báo & audit log mẫu
  if (adminEmp?.user_id) {
    const { data: notif } = await supabase
      .from("notifications")
      .select("id")
      .eq("recipient_user_id", adminEmp.user_id)
      .limit(1);
    if (!notif || notif.length === 0) {
      await supabase.from("notifications").insert([
        {
          recipient_user_id: adminEmp.user_id,
          event_type: "ATTENDANCE_LATE_ALERT",
          title: "Có nhân sự đi muộn giờ hành chính",
          body: "Nguyễn Văn An (VDCD-003) Check-in lúc 08:22 (muộn 12 phút).",
          target_url: "/admin/attendance?punctuality=late",
        },
        {
          recipient_user_id: adminEmp.user_id,
          event_type: "LEAVE_REQUEST_PENDING",
          title: "Có đơn nghỉ phép mới cần duyệt",
          body: "Nguyễn Văn An xin nghỉ phép năm từ 2026-12-14 đến 2026-12-15.",
          target_url: "/admin/approvals",
        },
      ]);
    }
  }

  await supabase.from("audit_logs").insert({
    actor_user_id: adminEmp?.user_id ?? null,
    actor_role: "admin",
    action: "DEMO_ACTIVITY_SEEDED",
    entity_type: "system",
    metadata: { attendanceCount: sampleAttendance.length },
  });

  console.log(`✓ Đã seed thành công dữ liệu mẫu cho ${employees.length} nhân sự (chấm công, ảnh GPS, nghỉ phép, WFH, giải trình, thông báo).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
