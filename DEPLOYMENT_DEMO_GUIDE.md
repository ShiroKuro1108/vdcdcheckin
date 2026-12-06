# HƯỚNG DẪN TRIỂN KHAI FREE DEMO (VDCD GROUP)

Tài liệu này hướng dẫn đưa toàn bộ hệ thống Chấm công & Tính lương **VDCD GROUP — Trung tâm Đổi mới Sáng tạo Gia Lai** lên môi trường **HTTPS miễn phí 100%** (Supabase Free + Vercel Hobby + GitHub Actions).

---

## Bước 1: Tạo Supabase Project (Miễn phí - Singapore)

1. Đăng nhập [Supabase](https://supabase.com), tạo Project mới tại khu vực **Singapore (`ap-southeast-1`)**.
2. Vào **Authentication → Providers → Email** (hoặc Sign Up settings) và **tắt tính năng tự đăng ký công khai** (`Allow new users to sign up = OFF`).
3. Vào **SQL Editor**, chạy lần lượt 4 file migration trong thư mục `supabase/migrations/`:
   - `0001_core_schema.sql`
   - `0002_attendance_leave_payroll.sql`
   - `0003_rls_and_triggers.sql`
   - `0004_storage_buckets.sql`
4. Tiếp tục chạy file `supabase/seed.sql` để tạo cấu hình doanh nghiệp **VDCD GROUP**, chi nhánh, phòng ban, ca làm việc và lịch ngày lễ Việt Nam.
   5. Lấy thông tin kết nối tại **Project Settings → API**:
      - `NEXT_PUBLIC_SUPABASE_URL`
      - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
      - `SUPABASE_SERVICE_ROLE_KEY` *(chỉ dùng phía server)*

---

## Bước 2: Tạo khóa Web Push (VAPID miễn phí)

Chạy lệnh sau tại thư mục dự án để sinh cặp khóa VAPID:

```powershell
pnpm dlx web-push generate-vapid-keys
```

Lưu lại:
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `VAPID_SUBJECT=mailto:admin@vdcd.vn`

---

## Bước 3: Khởi tạo 3 tài khoản Demo (Admin / Manager / Employee)

1. Sao chép `.env.example` thành `apps/web/.env.local` và điền đủ khóa Supabase ở Bước 1.
2. Chạy script khởi tạo idempotent:

```powershell
$env:DEMO_SEED_PASSWORD="MatKhauDemo@2026"
pnpm seed:demo
```

Script sẽ tạo sẵn 3 tài khoản:
- **Admin:** `admin@vdcd.vn` (`VDCD-001`)
- **Quản lý:** `quanly@vdcd.vn` (`VDCD-002`, phạm vi duyệt & xem lương chi nhánh `HCM-HQ`)
- **Nhân viên:** `nhanvien@vdcd.vn` (`VDCD-003`, có quyền Chi nhánh + Hiện trường + WFH)

---

## Bước 4: Đẩy Git & Deploy Vercel Hobby (HTTPS miễn phí)

1. Đẩy mã nguồn lên GitHub:
   ```powershell
   git add .
   git commit -m "feat: complete phase 0-5 web admin and mobile web pwa"
   git branch -M main
   git remote add origin <URL-repo-GitHub>
   git push -u origin main
   ```
2. Vào [Vercel](https://vercel.com) → **Add New Project** → chọn repo GitHub:
   - **Root Directory:** giữ mặc định gốc monorepo (hoặc cấu hình Build Command `pnpm build` / Install Command `pnpm install`, Output Directory `apps/web/.next`, hoặc đặt Root Directory = `apps/web` nếu dùng monorepo preset của Vercel).
   - Khai báo toàn bộ biến môi trường từ `.env.example` (đặt `NEXT_PUBLIC_APP_URL=https://<ten-mien>.vercel.app`, sinh `CRON_SECRET` ngẫu nhiên dài >= 32 ký tự).

---

## Bước 5: Kích hoạt Cron Auto Check-out & Keep-Alive (`cron-job.org` Free)

1. Đăng ký tài khoản miễn phí tại [cron-job.org](https://cron-job.org).
2. Tạo Cronjob 1 (**Auto Check-out cuối ngày**):
   - **URL:** `https://<ten-mien>.vercel.app/api/v1/cron/auto-checkout`
   - **Method:** `POST`
   - **Headers:** `x-cron-secret: <CRON_SECRET đã đặt trên Vercel>`
   - **Lịch chạy:** `23:55` hằng ngày, Timezone **`Asia/Ho_Chi_Minh`**.
3. Tạo Cronjob 2 (tùy chọn **Keep-Alive Supabase Free**): gọi `GET https://<ten-mien>.vercel.app/api/v1/health` mỗi ngày 1 lần để dự án Supabase Free không tự tạm dừng sau 7 ngày không truy cập.

---

## Checklist kiểm thử Demo thực địa trên điện thoại
- [ ] Mở `https://<domain>.vercel.app/m` trên **Safari (iOS)** hoặc **Chrome (Android)**.
- [ ] Đăng nhập bằng `nhanvien@vdcd.vn`, bấm **Lấy vị trí GPS**, mở **Camera trực tiếp** chụp ảnh đóng dấu địa điểm & Check-in.
- [ ] Thử tắt mạng ở chế độ **Hiện trường**, bấm Check-in -> xác nhận lưu tạm IndexedDB và bấm **Đồng bộ** khi có mạng lại.
- [ ] Đăng nhập `admin@vdcd.vn` tại `/admin/attendance` để đối soát ảnh watermark song song tọa độ GPS gốc.
- [ ] Duyệt kỳ lương tại `/admin/payroll` -> mở `/m/payroll` trên điện thoại để **tải phiếu lương PDF / XLSX / CSV**.
