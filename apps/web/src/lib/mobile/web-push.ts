function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function enableBrowserWebPush(): Promise<{
  ok: boolean;
  message: string;
}> {
  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window)
  ) {
    return {
      ok: false,
      message:
        "Trình duyệt chưa hỗ trợ Web Push (trên iPhone cần bấm 'Thêm vào MH chính' trước).",
    };
  }

  const keyRes = await fetch("/api/v1/push/subscribe");
  const keyData = (await keyRes.json()) as {
    ok?: boolean;
    webPushConfigured?: boolean;
    vapidPublicKey?: string;
  };

  if (!keyRes.ok || !keyData.webPushConfigured || !keyData.vapidPublicKey) {
    return {
      ok: false,
      message: "Máy chủ chưa cấu hình khóa VAPID cho Web Push.",
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return {
      ok: false,
      message: "Bạn chưa cấp quyền hiển thị thông báo trên trình duyệt.",
    };
  }

  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    const applicationServerKey = urlBase64ToUint8Array(keyData.vapidPublicKey);
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
    });
  }

  const jsonSub = subscription.toJSON();
  const saveRes = await fetch("/api/v1/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      endpoint: jsonSub.endpoint,
      keys: jsonSub.keys,
      userAgent: navigator.userAgent,
    }),
  });

  if (!saveRes.ok) {
    return { ok: false, message: "Không thể lưu đăng ký Web Push." };
  }

  return { ok: true, message: "Đã bật thông báo đẩy Web Push thành công." };
}
