# Hệ thống Chấm công & Tính lương Doanh nghiệp (Single-Tenant)

Monorepo xây dựng mới theo đặc tả tại `ORIGINAL_PRODUCT_SPEC.md`, `TECH_STACK_AND_DEPLOYMENT.md` và `IMPLEMENTATION_PLAN.md`.

## Cấu trúc thư mục

- `apps/web`: Next.js (App Router) gồm Cổng Quản trị (`/admin`), Mobile Web / PWA (`/m`) và Backend API (`/api/v1/*`).
- `packages/shared`: TypeScript types, Zod schemas, hàm Haversine GPS, chuẩn hóa thời gian `Asia/Ho_Chi_Minh`, chống CSV/XLSX formula injection.
- `supabase/`: Cấu hình Supabase Local (`config.toml`), thư mục `migrations/` và `seed.sql`.

## Lệnh phát triển cục bộ

> Trên Windows PowerShell nếu bị chặn script `.ps1`, dùng `pnpm.cmd`.

```powershell
pnpm install
pnpm typecheck
pnpm test
pnpm lint
pnpm build
pnpm dev
```

## Hướng dẫn triển khai Free Demo

Xem chi tiết từng bước khởi tạo Supabase Free, Web Push VAPID, tài khoản demo (`pnpm seed:demo`), Vercel HTTPS và GitHub Actions Cron tại [DEPLOYMENT_DEMO_GUIDE.md](./DEPLOYMENT_DEMO_GUIDE.md).

## Biến môi trường

Sao chép `.env.example` sang `apps/web/.env.local` và điền thông tin khi sẵn sàng kết nối:
- Supabase (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`)
- Web Push VAPID (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`)
- Reverse Geocoding mặc định dùng **OSM Nominatim** miễn phí (`GEOCODING_PROVIDER=nominatim`).

