-- Phase 1 - Migration 0004: Private Storage Buckets & Storage Object RLS
-- Hai bucket hoàn toàn riêng tư; truy cập từ client phải dùng Signed URL ngắn hạn do Backend cấp
-- hoặc thông qua kiểm tra ownership/scope theo quy ước đường dẫn: <employee_id>/<filename>

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'attendance-photos',
    'attendance-photos',
    false,
    5242880, -- 5 MiB (server/client nén ảnh mục tiêu < 300 KB)
    array['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'employee-documents',
    'employee-documents',
    false,
    10485760, -- 10 MiB
    array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
  )
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Policy đọc ảnh chấm công: chính chủ hoặc quản lý phạm vi/admin
drop policy if exists attendance_photos_select_scoped on storage.objects;
create policy attendance_photos_select_scoped
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'attendance-photos'
    and (select private.can_read_employee_asset((storage.foldername(name))[1]))
  );

-- Policy đọc tài liệu cá nhân: chính chủ hoặc admin
drop policy if exists employee_documents_select_owner_or_admin on storage.objects;
create policy employee_documents_select_owner_or_admin
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'employee-documents'
    and (
      (select private.is_active_admin())
      or (
        (storage.foldername(name))[1] = (select private.current_employee_id())::text
      )
    )
  );
