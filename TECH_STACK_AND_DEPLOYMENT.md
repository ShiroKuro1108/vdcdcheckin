# ĐẶC TẢ CÔNG NGHỆ VÀ HƯỚNG TRIỂN KHAI FREE DEMO

> **Mục tiêu:** Đề xuất bộ công nghệ hiện đại, ít chi phí vận hành, đáp ứng đầy đủ các yêu cầu trong [ORIGINAL_PRODUCT_SPEC.md](file:///C:/Users/FPT%20SHOP/.gemini/antigravity/brain/2ab1425a-4385-44a5-8680-3c8151a992d5/ORIGINAL_PRODUCT_SPEC.md) (1 doanh nghiệp duy nhất, Check-in/Check-out trên cả **Mobile App và Mobile Web** với GPS chi nhánh + hiện trường + WFH, đóng dấu tên địa điểm GPS lên ảnh, xuất bảng lương trên App/Web, Push Notification nền) và có thể **deploy miễn phí 100% để demo**.

---

## 1. KIẾN TRÚC TỔNG THỂ CHO BẢN DEMO & MỞ RỘNG

```mermaid
flowchart LR
    subgraph Clients["Ứng dụng người dùng"]
        Web["Web Quản trị (Next.js trên Vercel Free)"]
        MobileWeb["Mobile Web / PWA Nhân viên (Next.js trên Vercel Free - iOS/Android Browser)"]
        Mobile["Mobile App (Expo React Native - Android APK)"]
    end

    subgraph Backend["Tầng Backend Thống nhất (Single Backend Boundary)"]
        API["REST / BFF API (Next.js Route Handlers hoặc Hono/NestJS)"]
        Export["Dịch vụ kết xuất PDF & XLSX (ExcelJS + PDFKit)"]
    end

    subgraph Data["Hạ tầng Dữ liệu & Lưu trữ (Supabase Free Tier)"]
        Auth["Xác thực JWT + RBAC"]
        PG["PostgreSQL (Dữ liệu chấm công, đơn từ, bảng lương, audit log)"]
        Storage["Private Storage (Ảnh đóng dấu GPS & tài liệu qua Signed URL)"]
        RT["Realtime (Cập nhật dashboard tức thời)"]
    end

    subgraph Services["Dịch vụ ngoài miễn phí"]
        Geo["OS Geocoder + Nominatim / Goong Free (Lấy tên địa điểm GPS)"]
        Push["Expo Push + Firebase FCM v1 / Web Push"]
        Cron["cron-job.org / GitHub Actions (Cron Auto Check-out cuối ngày)"]
    end

    Web --> API
    MobileWeb --> API
    Mobile --> API
    Mobile --> Geo
    API --> Geo
    API --> Export
    API --> Auth
    API --> PG
    API --> Storage
    Web -.-> RT
    API --> Push
    Cron --> API
```

> **Nguyên tắc thiết kế quan trọng:** Mọi thao tác ghi dữ liệu nhạy cảm (Check-in chi nhánh/hiện trường/WFH, Check-out, duyệt đơn nghỉ phép/hiện trường, tính công/chốt lương, xuất bảng lương) **bắt buộc đi qua tầng Backend API thống nhất**. Ứng dụng Mobile và Web không gọi ghi trực tiếp vào cơ sở dữ liệu để tránh tái diễn lỗ hổng vượt kiểm tra GPS/quyền hạn.

---

## 2. CÔNG NGHỆ ĐỀ XUẤT CHI TIẾT

### 2.1. Monorepo & Quản lý mã dùng chung
- **Ngôn ngữ:** **TypeScript** đồng nhất trên cả Web, Mobile và Backend.
- **Công cụ quản lý:** **pnpm Workspaces + Turborepo**.
- **Gói dùng chung nội bộ:** Chia sẻ định nghĩa kiểu dữ liệu, quy tắc kiểm tra dữ liệu (**Zod**) và bộ hàm tính công/tính lương thuần túy (kèm unit test bằng **Vitest**).

### 2.2. Web Quản trị & Mobile Web (PWA) cho Nhân viên (Next.js)
- **Framework chung:** **Next.js (App Router, React 19, TypeScript)** — chạy chung một ứng dụng hoặc tách route group riêng:
  - **Cổng Quản trị (Desktop/Tablet):** Tải trang nhanh `< 1.5s`, **Tailwind CSS** + **shadcn/ui (Radix UI)**, **Lucide Icons**, **TanStack Table** (phân trang, lọc server-side), **Recharts** (biểu đồ chấm công/hiện trường theo chi nhánh).
  - **Cổng Nhân viên trên Mobile Web / PWA (`/m/*`):** Thiết kế tối ưu màn hình dọc điện thoại, hỗ trợ **Web App Manifest (PWA)** để nhân viên ghim ra màn hình chính (Add to Home Screen) trên cả iPhone Safari và Android Chrome:
    - **Camera trực tiếp trên trình duyệt:** Dùng **WebRTC MediaDevices API (`navigator.mediaDevices.getUserMedia`)** mở luồng video trực tiếp từ camera trước/sau và chụp khung hình — **tuyệt đối không dùng `<input type="file">`** để ngăn chọn ảnh có sẵn từ thư viện máy.
    - **Định vị GPS & Lấy tên địa điểm:** Dùng **Browser Geolocation API (`navigator.geolocation.getCurrentPosition`, `enableHighAccuracy: true`)** lấy tọa độ + `accuracy`, gửi qua Backend/BFF gọi **OSM Nominatim / Goong / LocationIQ (Free Tier)** để quy đổi tên địa điểm tiếng Việt.
    - **Đóng dấu thông tin lên ảnh (Watermark) trên trình duyệt:** Vẽ ảnh chụp từ `<video>` lên **HTML5 `<canvas>`**, phủ trực tiếp lớp watermark (tên địa điểm GPS, ngày giờ, tọa độ, tên/mã nhân viên), nén sang `image/jpeg` (`< 300 KB`) rồi tải lên Backend API.
    - **Xem & xuất bảng lương trên Mobile Web:** Hiển thị bảng đối chiếu công – lương và tải thẳng tệp `PDF / XLSX / CSV` từ API về trình duyệt điện thoại.
- **Biểu mẫu & Trạng thái:** **React Hook Form + Zod**, **Zustand** (chỉ giữ UI state nhẹ).
- **Bảo mật Web & Mobile Web:** Lưu phiên bằng **HTTP-only Secure Cookie**, bật header bảo mật chuẩn (`Content-Security-Policy` chặn nhúng iframe chéo trang, `HSTS`, `Permissions-Policy` cho phép `camera=(self)` và `geolocation=(self)` chỉ trên chính domain HTTPS).
- **Lưu ý hạn chế trình duyệt (so với Mobile App):** Trình duyệt web không đọc được cờ `is_mocked` hay trạng thái Root/Jailbreak của thiết bị; vì vậy Backend cần gắn trường phân biệt nguồn (`source = 'mobile_web'`) để áp dụng chính sách doanh nghiệp (ví dụ: đánh dấu rà soát với Check-in hiện trường từ Mobile Web).

### 2.3. Ứng dụng Mobile (Nhân viên & Quản lý duyệt nhanh)
- **Framework:** **React Native + Expo SDK mới nhất + Expo Router** (1 codebase chạy Android & iOS).
- **Định vị & Chống giả mạo GPS:**
  - `expo-location`: lấy tọa độ `BestForNavigation`, kiểm tra độ chính xác (`accuracy`), đọc cờ vị trí giả lập (`mocked` trên Android), và phát hiện tốc độ di chuyển bất thường phía server.
  - `expo-device` + kiểm tra môi trường giả lập/can thiệp hệ thống (Root/Jailbreak/Emulator detection trên bản build phát hành).
- **Camera, Lấy tên địa điểm GPS & Đóng dấu ảnh (Photo Watermark):**
  - `expo-camera`: chụp ảnh **trực tiếp từ camera**, không cấp tính năng chọn ảnh có sẵn từ thư viện khi Check-in/Check-out.
  - **Lấy tên địa điểm:** Gọi Reverse Geocoding của hệ điều hành (`expo-location`) làm lớp chính (miễn phí, không cần API key), kết hợp fallback từ server qua **OpenStreetMap Nominatim** hoặc **LocationIQ / Goong Free Tier** (cho địa chỉ tiếng Việt chi tiết theo số nhà/tên đường).
  - **Đóng dấu thông tin lên ảnh (giống ảnh chấm công hiện trường):** Sử dụng **`react-native-view-shot`** (hoặc **`@shopify/react-native-skia`**) kết hợp **`expo-image-manipulator`** để ghép trực tiếp **tên địa điểm GPS, ngày giờ thực tế, vĩ độ/kinh độ, tên/mã nhân viên** lên ảnh và nén JPEG tối ưu (`< 300 KB`, rộng tối đa `800px–1024px`) trước khi tải lên.
- **Xuất bảng lương trên App:**
  - `expo-file-system` + `expo-sharing`: tải tệp bảng lương (`PDF`, `XLSX`, `CSV`) do Backend kết xuất thông qua phiên đăng nhập đã xác thực và mở hộp thoại lưu/chia sẻ chuẩn của iOS/Android.
- **Thông báo đẩy & Lưu trữ an toàn:**
  - `expo-notifications`: nhận Push Notification nền qua **FCM v1 (Android)** và **APNs (iOS)**.
  - `expo-secure-store`: mã hóa lưu token phiên đăng nhập trên thiết bị; **bắt buộc HTTPS**, tuyệt đối không bật `usesCleartextTraffic`.
  - **Hàng đợi ngoại tuyến hiện trường:** Lưu tạm gói dữ liệu Check-in/ảnh khi mất sóng bằng `expo-sqlite` (hoặc storage cục bộ bảo vệ) kèm `idempotency_key` để tự động đồng bộ khi có mạng.

### 2.4. Backend API, Tính công – Lương & Kết xuất tệp
- **Tầng API (lựa chọn tối ưu cho Free Demo):**
  - **Phương án khuyến nghị khi Demo miễn phí:** Dùng **Next.js Route Handlers (BFF)** chạy trên **Vercel Free**, giao tiếp với Supabase bằng Service Role phía server và xác thực JWT người dùng trong từng endpoint. *(Ưu điểm: không cần thuê thêm server backend riêng hay gặp hiện tượng server ngủ đông 30–50 giây như các nền tảng PaaS free).*
  - **Phương án khi lên Production / cần tách biệt hoàn toàn:** Tách thành dịch vụ **NestJS** hoặc **Hono (Node.js/TypeScript)** chạy trên Docker/VPS hoặc Cloud Run.
- **Kết xuất Bảng lương & Báo cáo phía Server:**
  - **Xuất PDF phiếu lương trên App/Web:** **`pdfkit`** hoặc **`@react-pdf/renderer`** (nhúng font Unicode như Roboto/Noto Sans để hiển thị chuẩn tiếng Việt, không lỗi dấu).
  - **Xuất Excel & CSV:** **`exceljs`** (thay thế hoàn toàn các bản `xlsx` cũ có rủi ro bảo mật) kèm hàm làm sạch ký tự đầu công thức (`=`, `+`, `-`, `@`) chống Formula Injection.

### 2.5. Cơ sở dữ liệu, Lưu trữ, Xác thực & Tác vụ nền
- **Cơ sở dữ liệu:** **PostgreSQL** (trên **Supabase** hoặc **Neon**).
  - Dùng transaction + `UNIQUE(employee_id, date)` chống chấm công trùng, IANA Timezone (`Asia/Ho_Chi_Minh`), trigger khóa dữ liệu đơn nghỉ phép sau duyệt / bảng lương sau khóa sổ, và bảng `audit_logs` chỉ cho phép ghi thêm (append-only).
- **Xác thực:** **Supabase Auth** (tắt tự đăng ký công khai, bật xoay vòng refresh token, hỗ trợ MFA/2FA cho quản trị viên).
- **Lưu trữ ảnh & tài liệu:** **Supabase Storage** (hoặc **Cloudflare R2** khi dữ liệu ảnh lớn) với bucket **Private hoàn toàn**, chỉ cấp **Signed URL ngắn hạn** (60–300 giây) sau khi kiểm tra đúng chủ sở hữu hoặc quản lý có thẩm quyền.
- **Tác vụ tự động đóng ca cuối ngày (Auto Check-out):** Endpoint bảo vệ bằng secret token, kích hoạt định kỳ bởi dịch vụ cron miễn phí.

---

## 3. HƯỚNG TRIỂN KHAI FREE 100% ĐỂ DEMO

Bảng dưới đây tổng hợp kiến trúc triển khai **0 đồng** toàn bộ hệ thống phục vụ chạy thử, kiểm thử thực địa và trình diễn với khách hàng/ban giám đốc:

| Thành phần | Nền tảng Free đề xuất | Giới hạn Free Tier cần lưu ý | Cách cấu hình Demo |
| :--- | :--- | :--- | :--- |
| **Web Admin + Mobile Web (PWA) + Backend API** | **Vercel (Hobby Plan)** | Không dùng cho mục đích thương mại; timeout serverless mặc định 10s (tối đa 60s nếu cấu hình); Cron của Vercel Hobby chỉ chạy 1 lần/ngày. | Kết nối GitHub deploy tự động kèm **HTTPS bắt buộc** (điều kiện tiên quyết để Mobile Safari/Chrome cấp quyền Camera & GPS); chứa cả trang Admin lẫn cổng Check-in Mobile Web cho nhân viên. |
| **Database + Auth + Storage + Realtime** | **Supabase (Free Plan)** | Giới hạn 500 MB DB, 1 GB Storage, 5 GB egress/tháng; **tự tạm dừng (pause) sau 7 ngày không có truy cập**. | Bật RLS chặn client ghi trực tiếp các bảng nhạy cảm; dùng bucket private cho ảnh selfie; nhấn Resume hoặc tạo cron ping nhẹ trước ngày demo. |
| **Mobile App (Android Demo)** | **Expo EAS Build (Free Tier)** | Giới hạn ~30 lượt build/tháng (Android) và xếp hàng đợi chung. | Dùng `eas build -p android --profile preview` để xuất file **`.apk` cài trực tiếp lên điện thoại Android thật** (không cần tài khoản Google Play \$25) để test full GPS, Camera, Watermark và Push FCM. |
| **Mobile (iPhone / Demo không cần cài App)** | **Mobile Web (PWA trên Safari/Chrome) + Expo Go** | Mobile Web không đọc được cờ giả lập GPS tầng hệ điều hành; Safari iOS yêu cầu người dùng bấm "Add to Home Screen" nếu muốn nhận Web Push. | Nhân viên dùng iPhone hoặc Android **mở trực tiếp link HTTPS trên trình duyệt** để test ngay Check-in (GPS + Camera trực tiếp + Watermark địa điểm), Check-out và tải bảng lương mà **hoàn toàn không mất phí Apple Developer (\$99/năm)**. |
| **Push Notification nền** | **Firebase (Spark Plan) + Expo Push** | Miễn phí không giới hạn gửi FCM thông báo đẩy cơ bản. | Tạo project Firebase miễn phí, tải Service Account Key upload lên EAS/Backend để gửi Push Notification khi duyệt phép, nhắc chấm công và phát hành bảng lương. |
| **Reverse Geocoding (Tên địa điểm GPS)** | **OS Geocoder (`expo-location`) + OSM Nominatim** | Nominatim miễn phí giới hạn 1 request/giây (có yêu cầu `User-Agent` hợp lệ). | Ưu tiên gọi geocoder tích hợp sẵn trên điện thoại; chỉ gọi Nominatim (hoặc **Goong.io / LocationIQ Free Tier**) khi thiết bị không trả ra tên đường/phường chi tiết. |
| **Cron Auto Check-out cuối ngày** | **cron-job.org (Free)** hoặc **GitHub Actions** | `cron-job.org` cho phép chạy định kỳ miễn phí mỗi phút/giờ; GitHub Actions có 2,000 phút/tháng cho repo private (không giới hạn repo public). | Cấu hình gọi `POST https://<domain>.vercel.app/api/cron/auto-checkout` lúc 23:55 hằng ngày theo `Asia/Ho_Chi_Minh` kèm header `x-cron-secret`. |

---

## 4. LỘ TRÌNH DEPLOY DEMO NHANH (CHECKLIST THỰC HÀNH)

1. **Bước 1 – Khởi tạo hạ tầng dữ liệu (Supabase Free):** Tạo project tại khu vực gần Việt Nam (`ap-southeast-1` Singapore), chạy script khởi tạo bảng, index, trigger khóa sổ/audit log; tạo 2 private bucket lưu ảnh chấm công và tài liệu nhân sự; tắt tính năng tự đăng ký công khai.
2. **Bước 2 – Cấu hình Push & Geocoding (Firebase + Geo Free):** Tạo dự án Firebase miễn phí để lấy khóa FCM v1; kiểm tra cấu hình fallback lấy tên địa điểm GPS bằng Nominatim/LocationIQ.
3. **Bước 3 – Deploy Web Admin, Mobile Web & Backend API (Vercel Free):** Đẩy mã nguồn Web + Mobile Web (PWA) + API lên GitHub, liên kết Vercel, nạp biến môi trường (`DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `FCM_CREDENTIALS`), xác nhận đường dẫn HTTPS hoạt động (thử mở link Mobile Web trên Safari iPhone và Chrome Android để cấp quyền Camera/GPS).
4. **Bước 4 – Thiết lập Cron Auto Check-out (cron-job.org Free):** Tạo lịch chạy tự động cuối ngày trỏ vào endpoint trên Vercel kèm secret header.
5. **Bước 5 – Đóng gói & Cài đặt Mobile App Demo (EAS Build Free) và kiểm thử đa kênh:**
   - Cấu hình địa chỉ API HTTPS của Vercel vào profile build `preview` trên EAS (tuyệt đối không để địa chỉ LAN nội bộ hay HTTP thường).
   - Chạy build APK Android miễn phí trên đám mây Expo, tải về máy điện thoại thật và kiểm thử song song trên **Mobile App (Android APK)** và **Mobile Web (Safari iOS / Chrome Android)** với đủ 5 kịch bản demo: Check-in chi nhánh (ảnh có watermark địa điểm GPS), Check-in hiện trường, Check-out, duyệt nghỉ phép nhận thông báo, và **xuất bảng lương PDF/XLSX trực tiếp trên điện thoại**.

---

## 5. GIỚI HẠN KHI CHUYỂN TỪ FREE DEMO SANG VẬN HÀNH THẬT (PRODUCTION)

Khi doanh nghiệp chốt đưa vào sử dụng chính thức lâu dài cho toàn bộ nhân sự, cần nâng cấp tối thiểu các điểm sau (ước tính chi phí rất thấp):
- **Supabase Pro (hoặc VPS PostgreSQL riêng):** Tránh tự tạm dừng sau 7 ngày, có sao lưu tự động hằng ngày (PITR) và dung lượng lưu trữ ảnh/egress lớn hơn (hoặc chuyển lưu ảnh sang **Cloudflare R2** để miễn phí băng thông tải ảnh).
- **Tài khoản Developer chính thức:** Google Play Console (\$25 một lần) và Apple Developer Program (\$99/năm) để phân phối ứng dụng qua kho ứng dụng hoặc kênh nội bộ ổn định cho iPhone/Android.
- **Tích hợp kiểm chứng toàn vẹn thiết bị:** Bật Play Integrity API (Android) và App Attest (iOS) trên bản dựng phát hành chính thức để chống giả lập vị trí ở mức phần cứng.
