-- Dữ liệu khởi tạo mặc định cho 1 Doanh nghiệp duy nhất (Idempotent)
-- Múi giờ: Asia/Ho_Chi_Minh | Tiền tệ: VND | Ngôn ngữ: vi-VN

-- 1. Cấu hình Doanh nghiệp mặc định
insert into public.company_settings (
  singleton_key,
  company_name,
  tax_code,
  timezone,
  currency,
  locale,
  default_work_hours_per_day,
  default_late_grace_minutes,
  default_half_day_hours_threshold,
  require_photo_on_check_in,
  require_photo_on_check_out,
  allow_mobile_web,
  mobile_web_policy,
  enable_sandwich_rule,
  allow_same_day_ot_offset,
  auto_checkout_time,
  standard_workdays_mode,
  fixed_standard_workdays,
  weekly_off_days,
  photo_retention_months,
  require_admin_2fa
)
values (
  true,
  'VDCD GROUP - Trung tâm Đổi mới Sáng tạo Gia Lai',
  '0101234567',
  'Asia/Ho_Chi_Minh',
  'VND',
  'vi-VN',
  8.00,
  10,
  4.00,
  true,
  false,
  true,
  'field_requires_review',
  false,
  false,
  '23:55:00',
  'calendar_weekdays',
  22.00,
  '{0}',
  12,
  false
)
on conflict (singleton_key) do nothing;

-- 2. Chi nhánh trụ sở mẫu (TP.HCM)
insert into public.branches (code, name, address, latitude, longitude, geofence_radius_meters, is_active)
values
  ('HCM-HQ', 'Trụ sở chính TP.HCM', 'Quận 1, Thành phố Hồ Chí Minh', 10.776889, 106.700806, 200, true),
  ('HN-CN1', 'Chi nhánh Hà Nội', 'Quận Hoàn Kiếm, Hà Nội', 21.028511, 105.804817, 200, true)
on conflict (code) do nothing;

-- 3. Phòng ban mẫu
insert into public.departments (code, name, is_active)
values
  ('HCNS', 'Hành chính - Nhân sự', true),
  ('KT', 'Kỹ thuật & Hiện trường', true),
  ('KD', 'Kinh doanh', true)
on conflict (code) do nothing;

-- 4. Ca làm việc mẫu
insert into public.shifts (
  code,
  name,
  start_time,
  end_time,
  is_overnight,
  late_grace_minutes,
  early_leave_grace_minutes,
  half_day_hours_threshold,
  full_day_hours_threshold,
  weekly_off_days,
  is_active
)
values
  ('CA_HC', 'Ca Hành chính (08:00 - 17:30)', '08:00:00', '17:30:00', false, 10, 5, 4.00, 7.50, '{0}', true),
  ('CA_SANG', 'Ca Sáng (06:00 - 14:00)', '06:00:00', '14:00:00', false, 10, 5, 4.00, 7.50, '{0}', true),
  ('CA_CHIEU', 'Ca Chiều (14:00 - 22:00)', '14:00:00', '22:00:00', false, 10, 5, 4.00, 7.50, '{0}', true)
on conflict (code) do nothing;

-- 5. Lịch ngày lễ Việt Nam (2026 - 2027)
insert into public.holidays (holiday_date, name, is_national, is_paid)
values
  ('2026-01-01', 'Tết Dương lịch 2026', true, true),
  ('2026-02-16', 'Nghỉ Tết Nguyên đán Bính Ngọ (29 Tết)', true, true),
  ('2026-02-17', 'Mùng 1 Tết Nguyên đán Bính Ngọ', true, true),
  ('2026-02-18', 'Mùng 2 Tết Nguyên đán Bính Ngọ', true, true),
  ('2026-02-19', 'Mùng 3 Tết Nguyên đán Bính Ngọ', true, true),
  ('2026-02-20', 'Mùng 4 Tết Nguyên đán Bính Ngọ', true, true),
  ('2026-04-26', 'Giỗ Tổ Hùng Vương (10/3 Âm lịch)', true, true),
  ('2026-04-30', 'Ngày Giải phóng miền Nam 30/4', true, true),
  ('2026-05-01', 'Ngày Quốc tế Lao động 1/5', true, true),
  ('2026-09-02', 'Ngày Quốc khánh 2/9', true, true),
  ('2027-01-01', 'Tết Dương lịch 2027', true, true),
  ('2027-04-30', 'Ngày Giải phóng miền Nam 30/4', true, true),
  ('2027-05-01', 'Ngày Quốc tế Lao động 1/5', true, true),
  ('2027-09-02', 'Ngày Quốc khánh 2/9', true, true)
on conflict (holiday_date) do nothing;
