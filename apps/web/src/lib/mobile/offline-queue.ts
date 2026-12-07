import type { CheckInRequest } from "@chamcong/shared";

export interface OfflineCheckInItem {
  id: string;
  employeeId?: string;
  payload: Omit<CheckInRequest, "photoPath">;
  photoBlob: Blob;
  createdAt: string;
}

const DB_NAME = "chamcong_vdcd_offline_v1";
const STORE_NAME = "pending_checkins";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function enqueueOfflineCheckIn(
  item: OfflineCheckInItem,
): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listOfflineCheckIns(
  employeeId?: string,
): Promise<OfflineCheckInItem[]> {
  if (typeof indexedDB === "undefined") return [];
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const all = (req.result as OfflineCheckInItem[]) ?? [];
      resolve(
        employeeId ? all.filter((item) => item.employeeId === employeeId) : all,
      );
    };
    req.onerror = () => reject(req.error);
  });
}

export async function removeOfflineCheckIn(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function uploadAttendancePhoto(photoBlob: Blob): Promise<string> {
  const urlRes = await fetch("/api/v1/attendance/upload-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind: "check_in", contentType: "image/jpeg" }),
  });
  const urlData = (await urlRes.json()) as {
    ok?: boolean;
    path?: string;
    signedUrl?: string;
    error?: string;
  };
  if (!urlRes.ok || !urlData.ok || !urlData.signedUrl || !urlData.path) {
    throw new Error(urlData.error || "Không thể xin liên kết tải ảnh.");
  }

  const uploadRes = await fetch(urlData.signedUrl, {
    method: "PUT",
    headers: { "Content-Type": "image/jpeg" },
    body: photoBlob,
  });
  if (!uploadRes.ok) {
    throw new Error("Tải ảnh lên vùng lưu trữ thất bại.");
  }
  return urlData.path;
}

export async function syncOfflineCheckIns(
  employeeId?: string,
): Promise<{
  synced: number;
  failed: number;
}> {
  const items = await listOfflineCheckIns(employeeId);
  let synced = 0;
  let failed = 0;

  for (const item of items) {
    try {
      const photoPath = await uploadAttendancePhoto(item.photoBlob);
      const res = await fetch("/api/v1/attendance/check-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...item.payload,
          photoPath,
          isLateSync: true,
        }),
      });
      if (res.ok || res.status === 409) {
        await removeOfflineCheckIn(item.id);
        synced += 1;
      } else {
        failed += 1;
      }
    } catch {
      failed += 1;
    }
  }

  return { synced, failed };
}
