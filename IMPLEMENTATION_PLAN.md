# KẾ HOẠCH TRIỂN KHAI HỆ THỐNG CHẤM CÔNG (WEB + MOBILE WEB TRƯỚC, MỞ RỘNG MOBILE APP SAU)

> **Cơ sở lập kế hoạch:** Xây dựng dựa trên đặc tả nghiệp vụ [ORIGINAL_PRODUCT_SPEC.md](file:///C:/Users/FPT%20SHOP/.gemini/antigravity/brain/2ab1425a-4385-44a5-8680-3c8151a992d5/ORIGINAL_PRODUCT_SPEC.md) và định hướng công nghệ – deploy miễn phí tại [TECH_STACK_AND_DEPLOYMENT.md](file:///C:/Users/FPT%20SHOP/.gemini/antigravity/brain/2ab1425a-4385-44a5-8680-3c8151a992d5/TECH_STACK_AND_DEPLOYMENT.md).
> **Nguyên tắc thực hiện:** Xây dựng trên một mã nguồn mới hoàn toàn độc lập (không chỉnh sửa hay sao chép code/UI từ repository tham chiếu). Giai đoạn đầu tập trung hoàn chỉnh **Web Quản trị + Mobile Web (PWA)** trên một hệ thống **1 doanh nghiệp duy nhất**, đồng thời chuẩn hóa lớp API và thư viện dùng chung để cắm thêm **Mobile App (Expo React Native)** ở giai đoạn mở rộng mà không phải viết lại backend.

---

## 1. PHẠM VI GIAI ĐOẠN 1 (WEB QUẢN TRỊ + MOBILE WEB) VÀ ĐỊNH HƯỚNG MỞ RỘNG

### 1.1. Những gì triển khai ngay trong Giai đoạn 1
- **Một doanh nghiệp duy nhất (Single-Tenant):** Bỏ toàn bộ tầng đa tổ chức, bỏ vai trò Quản trị viên Nền tảng; vận hành với 3 vai trò: `Admin / HR Admin`, `Quản lý Bộ phận / Chi nhánh`, `Nhân viên`.
- **Chấm công tinh gọn (Không QR, Không nghỉ giữa ca):** Chỉ gồm **Check-in** (3 chế độ: GPS tại chi nhánh, Check-in hiện trường, WFH được duyệt) và **Check-out** (chủ động + Auto Check-out cuối ngày).
- **Mobile Web / PWA cho Nhân viên & Quản lý duyệt nhanh (`/m/*`):**
  - Chạy trực tiếp trên trình duyệt điện thoại (Safari iOS, Chrome Android) qua **HTTPS**, hỗ trợ cài ra màn hình chính (Add to Home Screen).
  - Chụp ảnh trực tiếp từ camera trình duyệt (**WebRTC `getUserMedia`**, không dùng bộ chọn ảnh thư viện), tự động quy đổi **tên địa điểm từ GPS** và **đóng dấu thông tin (Photo Watermark: địa điểm, ngày giờ, tọa độ, tên/mã nhân viên)** trực tiếp lên ảnh qua HTML5 `<canvas>` trước khi nén `< 300 KB` và tải lên.
  - Gửi đơn nghỉ phép, giải trình công, xem lịch sử chấm công, xem thông báo, và **xem + xuất bảng lương cá nhân (`PDF`, `XLSX`, `CSV`) theo công ngay trên trình duyệt di động**.
- **Web Quản trị cho Hành chính – Nhân sự & Quản lý (`/admin/*`):**
  - Thiết lập doanh nghiệp, chi nhánh (thêm/sửa/bật-tắt tọa độ & bán kính), phòng ban (liên kết khóa ngoại chuẩn), ca làm việc (mẫu ca, ngày nghỉ tuần linh hoạt), ngày lễ.
  - Quản lý hồ sơ nhân sự, tài liệu riêng tư, tách quyền dữ liệu lương/ngân hàng, cấp tài khoản & đặt lại mật khẩu an toàn.
  - Theo dõi trạng thái thời gian thực (tại chi nhánh / **hiện trường** / WFH), màn hình Hành chính kiểm tra ảnh đóng dấu địa điểm song song dữ liệu GPS gốc & xử lý giải trình, duyệt đơn hiện trường và đơn nghỉ phép (hỗ trợ Sandwich Rule cấu hình bật/tắt).
  - Động cơ tính công – lương theo kỳ (`Draft -> Approved -> Paid/Locked`), xuất báo cáo & bảng lương tổng hợp an toàn (`exceljs`, `pdfkit`), nhật ký kiểm toán bất biến.

### 1.2. Thiết kế chờ sẵn cho Giai đoạn 2 (Mở rộng Mobile App sau này)
Để sau này phát triển Mobile App (Expo React Native) chỉ cần nối thẳng vào hệ thống sẵn có:
1. **API Versioning & Auth kép:** Toàn bộ nghiệp vụ chấm công, đơn từ, bảng lương đi qua `/api/v1/*`. Tầng xác thực hỗ trợ đồng thời **HTTP-only Cookie** (cho Web & Mobile Web cùng domain) và **`Authorization: Bearer <JWT>`** (cho Mobile App tương lai).
2. **Tách gói `packages/shared`:** Đóng gói riêng TypeScript types, Zod validation schemas, hàm tính khoảng cách Haversine, công thức tính công/ngày phép/lương để sau này Mobile App tái sử dụng trực tiếp.
3. **Chuẩn hóa dữ liệu kênh chấm công ngay trong DB:** Bảng chấm công ngay từ đầu lưu cột phân biệt nguồn kênh (`mobile_web` / `mobile_app`), cờ kiểm tra thiết bị (`device_integrity`), và `idempotency_key` chống trùng lặp.

---

## 2. LỘ TRÌNH TRIỂN KHAI CHI TIẾT (THEO PHASE)

### Phase 0: Khởi tạo dự án mới & Hạ tầng Free Demo (1–2 ngày)
- **Mục tiêu:** Thiết lập workspace monorepo mới và các dịch vụ nền tảng \$0.
- **Công việc:**
  1. Tạo thư mục dự án mới hoàn toàn độc lập với repo tham chiếu; cấu hình **pnpm Workspaces + Turborepo + TypeScript** gồm `apps/web` (Next.js App Router chứa cả Admin Web, Mobile Web PWA và Backend API `/api/v1/*`) và `packages/shared` (types, schemas, pure utils, unit tests với Vitest).
  2. Khởi tạo dự án **Supabase (Free Plan)** khu vực Singapore (`ap-southeast-1`), tắt tự đăng ký công khai (`enable_signup = false`), bật xoay vòng refresh token.
  3. Khởi tạo repo GitHub riêng và kết nối **Vercel (Hobby Plan - Free)** để có sẵn đường dẫn **HTTPS** ngay từ ngày đầu (điều kiện bắt buộc để trình duyệt điện thoại cấp quyền Camera và GPS).
  4. Cấu hình biến môi trường bí mật trên Vercel (tuyệt đối không lưu khóa bí mật vào mã nguồn Git).
- **Tiêu chí hoàn thành:** `pnpm dev`, `pnpm typecheck`, `pnpm test` chạy xanh; bản trống deploy thành công lên HTTPS Vercel và kết nối được Supabase.

### Phase 1: Cơ sở dữ liệu, Phân quyền & Lưu trữ Bảo mật (2–3 ngày)
- **Mục tiêu:** Xây dựng lược đồ PostgreSQL chặt chẽ, khóa toàn bộ đường ghi trực tiếp không an toàn từ client.
- **Công việc:**
  1. Thiết kế các bảng cốt lõi cho 1 doanh nghiệp duy nhất:
     - Cấu hình doanh nghiệp (`company_settings`: giờ làm chuẩn, múi giờ IANA, bật/tắt Sandwich Rule, bật/tắt kênh Mobile Web, công thức lương).
     - Cơ cấu tổ chức (`branches`, `departments`, `shifts`, `employee_shift_assignments`, `holidays`).
     - Nhân sự & Tài khoản (`user_profiles`, `employees` tách riêng bảng/cột tài chính `employee_compensation` để bảo mật lương/ngân hàng, `employee_documents`, `password_reset_requests`).
     - Chấm công (`attendance_records` với `UNIQUE(employee_id, work_date)`, trường kênh `mobile_web`/`mobile_app`, `check_in_mode` gồm `branch`/`field`/`wfh`, `approval_status`, `field_note`, `client_idempotency_key`).
     - Nghỉ phép (`leave_requests` với `is_system_generated`, loại nghỉ, nửa ngày, trạng thái), Bảng lương (`payroll_periods`, `payroll_items`), Thông báo (`notifications`), Nhật ký kiểm toán (`audit_logs` chỉ cho phép INSERT).
  2. Viết **PostgreSQL RLS Policies & Triggers**:
     - Chặn hoàn toàn việc client gọi REST trực tiếp `INSERT`/`UPDATE` vào `attendance_records`, `payroll_items`, `audit_logs`, hoặc sửa trường ngày/trạng thái trên `leave_requests` sau khi đã duyệt.
     - Khóa dữ liệu chấm công/nghỉ phép thuộc kỳ lương đã chuyển trạng thái `Paid/Locked`.
     - Cách ly bảng lương & tài liệu cá nhân theo đúng chủ sở hữu và quản lý được phân phạm vi chi nhánh/phòng ban.
  3. Tạo 2 Storage Buckets **Private** (`attendance-photos`, `employee-documents`) kèm policy chỉ đọc qua Signed URL ngắn hạn do Backend cấp.
- **Tiêu chí hoàn thành:** Toàn bộ migration chạy sạch từ đầu; kiểm thử xác nhận nhân viên không thể tự chèn công, sửa đơn phép đã duyệt, hay xem lương/ảnh của đồng nghiệp.

### Phase 2: Backend API (`/api/v1/*`), Động cơ Tính công – Lương & Kết xuất Tệp (4–5 ngày)
- **Mục tiêu:** Tập trung 100% logic nghiệp vụ vào một biên giới API thống nhất.
- **Công việc:**
  1. **Tầng Middleware xác thực & RBAC/Scope:** Hỗ trợ đọc session từ Cookie (Web/Mobile Web) và Bearer JWT (chuẩn bị sẵn cho Mobile App); kiểm tra trạng thái nhân sự đang hoạt động và phạm vi chi nhánh/phòng ban.
  2. **API Chấm công & Reverse Geocoding:**
     - `POST /api/v1/attendance/check-in`: Kiểm tra `idempotency_key` & phiên mở trong ngày; kiểm tra quyền kênh Mobile Web; xử lý 3 chế độ (`branch` tính Haversine tới chi nhánh được phép; `field` kiểm tra quyền hiện trường + kiểm tra vận tốc di chuyển bất thường + gắn trạng thái chờ duyệt/hậu kiểm; `wfh` kiểm tra quyền/đơn duyệt); xác nhận ảnh tải lên private storage và lưu song song địa chỉ/tọa độ/giờ chuẩn máy chủ; tính đi muộn theo ca của nhân viên.
     - `POST /api/v1/attendance/check-out`: Cập nhật giờ ra, tọa độ/ảnh (nếu bật), tính tổng giờ làm = `Giờ ra - Giờ vào`, về sớm, OT, bù trừ cùng ngày (nếu bật) và phân loại đủ công / nửa công.
     - `POST /api/v1/geo/reverse-geocode`: API proxy phía server gọi OSM Nominatim / Goong / LocationIQ (Free Tier) có cache nhẹ theo tọa độ làm tròn để giảm quota và đảm bảo ra tên địa điểm tiếng Việt đẹp.
     - `POST /api/v1/cron/auto-checkout`: Endpoint bảo vệ bằng `CRON_SECRET` đóng các ca mở cuối ngày theo múi giờ doanh nghiệp.
  3. **API Nghỉ phép & Giải trình:**
     - Tạo đơn (kiểm tra trùng ngày, trừ ngày nghỉ tuần/lễ, số dư phép), duyệt/từ chối (bắt buộc lý do, tự động chạy/thu hồi Sandwich Rule nếu cấu hình bật), rút đơn chờ duyệt, gửi & duyệt giải trình công kèm ghi `audit_logs`.
  4. **Động cơ Tính công – Lương & Xuất tệp Server-side:**
     - Tổng hợp công ngày/hiện trường/WFH/phép/lễ -> sinh bảng lương nháp -> duyệt -> khóa sổ (`Paid/Locked`).
     - Xây dựng dịch vụ kết xuất **`PDF` (`pdfkit` nhúng font Unicode tiếng Việt)** cho phiếu lương cá nhân và **`XLSX`/`CSV` (`exceljs` + làm sạch chống Formula Injection)** cho cả bảng lương nhân viên trên Mobile Web lẫn báo cáo tổng hợp trên Web Admin.
- **Tiêu chí hoàn thành:** Bộ test unit & integration (Vitest) bao phủ toàn bộ công thức ca làm, bù trừ OT, Sandwich Rule, khóa kỳ lương và kiểm tra xuất file PDF/XLSX/CSV không lỗi font tiếng Việt và an toàn công thức.

### Phase 3: Mobile Web / PWA cho Nhân viên (`/m/*`) (4–5 ngày)
- **Mục tiêu:** Trải nghiệm chấm công, hiện trường và xuất bảng lương mượt mà trên trình duyệt Safari iOS & Chrome Android.
- **Công việc:**
  1. **Shell Mobile Web & PWA:** Thiết kế layout mobile-first (thanh điều hướng dưới màn hình), cấu hình `manifest.json` + icon/splash riêng mới, Service Worker tối giản hỗ trợ "Add to Home Screen".
  2. **Đăng nhập & Đổi mật khẩu:** Đăng nhập HTTPS lưu HTTP-only Cookie; ép đổi mật khẩu nếu tài khoản mới tạo ở trạng thái bắt buộc đổi; luồng quên mật khẩu an toàn.
  3. **Màn hình Check-in Đa chế độ + WebRTC Camera + Canvas Watermark:**
     - Xin quyền GPS (`enableHighAccuracy: true`, hiển thị độ chính xác mét), tự nhận diện đang nằm trong chi nhánh nào hoặc đề xuất chế độ **Check-in hiện trường** / **WFH** (chỉ hiện các chế độ nhân viên được cấp quyền).
     - Mở camera trực tiếp bằng **`navigator.mediaDevices.getUserMedia`** (hỗ trợ chuyển camera trước/sau — đặc biệt hữu ích khi chụp bối cảnh hiện trường; tuyệt đối không dùng `<input type="file">`).
     - Sau khi bấm chụp: gọi API lấy tên địa điểm từ GPS (fallback tọa độ nếu mạng chậm), vẽ trực tiếp ảnh + khung thông tin (**tên địa điểm GPS, ngày giờ, tọa độ, tên/mã nhân viên**) lên **HTML5 `<canvas>`**, nén JPEG `< 300 KB`, xin Signed Upload URL và đẩy lên Private Storage rồi gọi API Check-in.
     - **Hỗ trợ mạng yếu tại hiện trường:** Lưu tạm bản nháp vào IndexedDB nếu mất mạng lúc bấm gửi, hỗ trợ bấm thử lại an toàn bằng `idempotency_key` mà không tạo trùng công.
  4. **Màn hình Check-out, Lịch sử & Giải trình:** Hiển thị bộ đếm thời gian ca hiện tại, nút Check-out (thu thập GPS + ảnh watermark nếu cấu hình yêu cầu), lịch sử chấm công có thể xem lại ảnh đã đóng dấu và gửi đơn giải trình.
  5. **Màn hình Nghỉ phép & Bảng lương (Xem + Xuất trên App Web):**
     - Nộp đơn nghỉ phép (Cả ngày / Nửa ngày / Khẩn cấp), theo dõi trạng thái duyệt, rút đơn khi đang chờ.
     - **Màn hình Bảng lương cá nhân:** Chọn tháng/kỳ, xem đối chiếu chi tiết từng ngày công – tăng ca – khấu trừ – thực lĩnh, và bấm **Xuất bảng lương (`PDF`, `XLSX`, `CSV`)** tải trực tiếp về điện thoại.
- **Tiêu chí hoàn thành:** Chạy thử thực tế trên cả iPhone Safari và Android Chrome qua HTTPS Vercel: chụp ảnh đóng dấu tên địa điểm GPS chuẩn xác, Check-in chi nhánh/hiện trường/WFH mượt dưới 3s (4G), xuất tải được phiếu lương PDF/XLSX trên điện thoại.

### Phase 4: Web Quản trị & Hành chính – Nhân sự (`/admin/*`) (4–5 ngày)
- **Mục tiêu:** Hoàn thiện bộ công cụ quản trị tập trung cho Admin/HR và Quản lý Bộ phận/Chi nhánh.
- **Công việc:**
  1. **Bảng điều khiển thời gian thực:** Thẻ KPI (Đúng giờ, Đi muộn, Đang làm tại chi nhánh, **Đang ở hiện trường**, WFH, Nghỉ phép, Vắng), biểu đồ xu hướng và cập nhật realtime khi có Check-in/đơn mới.
  2. **Trung tâm Kiểm tra Chấm công, Ảnh Đóng dấu & Duyệt Hiện trường:**
     - Bảng danh sách phân trang server-side lọc theo ngày, chi nhánh, phòng ban, kênh (`Mobile Web` / `Mobile App`), chế độ (`Tại chi nhánh` / `Hiện trường` / `WFH`).
     - Hộp thoại kiểm tra trực quan cho Hành chính: hiển thị **ảnh có watermark địa điểm – thời gian** đặt cạnh **bản đồ/tọa độ GPS gốc, địa chỉ máy chủ quy đổi, khoảng cách tới chi nhánh, dấu thời gian máy chủ và lịch sử giải trình**, giúp duyệt/từ chối giải trình hoặc Check-in hiện trường nhanh chóng kèm bắt buộc ghi chú khi chỉnh sửa công.
  3. **Quản lý Nghỉ phép, Ca làm, Chi nhánh, Phòng ban, Ngày lễ:** Đầy đủ CRUD (bao gồm sửa/bật-tắt chi nhánh, phân ca nhân viên, cấu hình Sandwich Rule & bật/tắt Mobile Web).
  4. **Quản lý Nhân sự, Tài liệu & Yêu cầu Mật khẩu:** Form tạo/sửa nhân sự (chỉ hiển thị thông tin lương/ngân hàng cho đúng vai trò được phép), upload/xem tài liệu riêng tư, xử lý cấp lại mật khẩu an toàn.
  5. **Quản lý Bảng lương & Báo cáo & Nhật ký Kiểm toán:**
     - Khởi tạo kỳ lương, xem trước bảng tính, chỉnh sửa phụ cấp/khấu trừ có ghi chú, duyệt công bố cho nhân viên xem/xuất trên Mobile Web, chốt thanh toán & khóa sổ kỳ lương.
     - Xuất báo cáo công/hiện trường/nghỉ phép/lương (`XLSX`, `CSV`, `PDF`) và trang tra cứu `audit_logs` (chỉ đọc).
- **Tiêu chí hoàn thành:** Đóng vai trò `Admin` và `Quản lý chi nhánh` thực hiện trọn vẹn vòng đời từ tạo nhân viên -> nhân viên chấm công Mobile Web -> duyệt hiện trường/nghỉ phép -> tính & khóa sổ bảng lương -> kiểm tra Audit Log.

### Phase 5: Tự động hóa, Kiểm thử tổng hợp & Hoàn thiện bản Free Demo (2 ngày)
- **Công việc:**
  1. Cấu hình **cron-job.org (Free)** hoặc **GitHub Actions** gọi endpoint `/api/v1/cron/auto-checkout` cuối ngày.
  2. (Tùy chọn trong Phase 5 hoặc đầu Phase 6) Bật **Web Push Notification (VAPID miễn phí)** cho PWA khi duyệt phép / có bảng lương mới.
  3. Kiểm thử E2E / kiểm thử bảo mật checklist:
     - Thử sửa tọa độ/giả lập request gọi thẳng API không hợp lệ.
     - Thử tải ảnh của nhân viên khác bằng Signed URL hoặc tài khoản khác.
     - Thử gửi hai request Check-in đồng thời (race condition).
     - Kiểm tra hiển thị responsive trên màn hình dọc điện thoại (360px–430px) và desktop.
  4. Chuẩn bị dữ liệu mẫu sạch (seed data gồm 1 doanh nghiệp, 2–3 chi nhánh mẫu, ca làm, vài tài khoản mẫu cho Admin/Manager/Employee) phục vụ buổi demo.

### Phase 6 (Giai đoạn mở rộng sau): Phát triển Mobile App (Expo React Native)
- **Mục tiêu:** Khi doanh nghiệp có nhu cầu cài ứng dụng chính thức (đặc biệt để chống giả lập GPS ở tầng hệ điều hành và nhận Push Notification FCM/APNs ổn định hơn), triển khai `apps/mobile` (Expo + Expo Router) kết nối vào chính các endpoint `/api/v1/*` và `packages/shared` đã hoàn thành ở Phase 0–5:
  - Bổ sung kiểm tra `mocked` location, Root/Jailbreak, Play Integrity / App Attest.
  - Bổ sung `react-native-view-shot` / Skia watermark ảnh & SQLite hàng đợi offline hiện trường hoàn chỉnh.
  - Đóng gói APK (Android) qua EAS Build và `.ipa` (iOS) khi có tài khoản Developer.

---

## 3. TỔNG HỢP TIẾN ĐỘ DỰ KIẾN CHO GIAI ĐOẠN 1 (WEB + MOBILE WEB)

| Giai đoạn | Trọng tâm | Thời lượng ước tính |
| :--- | :--- | :---: |
| **Phase 0** | Monorepo mới, Vercel HTTPS, Supabase Free | 1–2 ngày |
| **Phase 1** | Database PostgreSQL, RLS, Triggers, Private Storage, Auth | 2–3 ngày |
| **Phase 2** | Backend API `/api/v1/*`, Engine công – lương, Xuất PDF/XLSX/CSV, Geocoding | 4–5 ngày |
| **Phase 3** | Mobile Web / PWA (`/m/*`), WebRTC Camera + Canvas Watermark, Xuất lương | 4–5 ngày |
| **Phase 4** | Web Quản trị (`/admin/*`), Kiểm tra ảnh hiện trường, Duyệt phép, Chốt lương | 4–5 ngày |
| **Phase 5** | Cron Auto Check-out, Kiểm thử bảo mật/đa thiết bị, Dữ liệu mẫu Demo | 2 ngày |
| **Tổng cộng** | **Hệ thống Web + Mobile Web hoàn chỉnh sẵn sàng Demo Free** | **~17–22 ngày làm việc** |

---

## 4. CÁC ĐIỂM CẦN CHỐT TRƯỚC KHI BẮT ĐẦU CODE

1. **Vị trí thư mục mã nguồn mới:** Xác nhận tạo một thư mục dự án mới tách biệt (ví dụ `d:\anti\Chamcong\attendance-new`) để tuyệt đối không làm ảnh hưởng tới repository tham chiếu `d:\anti\Chamcong\attendance-app`.
2. **Ngôn ngữ giao diện & múi giờ mặc định:** Mặc định dùng hoàn toàn **tiếng Việt** và múi giờ `Asia/Ho_Chi_Minh`, đơn vị tiền tệ `VND` (lịch ngày lễ Việt Nam) hay cần hỗ trợ chuyển đổi song ngữ Anh – Việt?
3. **Thông báo đẩy trên Mobile Web (Web Push):** Có cần đưa **Web Push (VAPID)** vào ngay Giai đoạn 1 (Phase 5) không, hay ở Giai đoạn 1 chỉ cần thông báo thời gian thực trong ứng dụng (In-app + Realtime) và để Push Notification nền sang Giai đoạn 2 (Mobile App)?
4. **Dịch vụ lấy tên địa điểm GPS:** Giai đoạn Demo dùng **OSM Nominatim miễn phí** (giới hạn 1 req/giây) hay bạn có sẵn key miễn phí của dịch vụ bản đồ tại Việt Nam (như Goong.io / LocationIQ) để tên đường/phường tiếng Việt chuẩn hơn?
