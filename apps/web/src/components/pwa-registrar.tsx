"use client";

import { useEffect } from "react";

export function PwaRegistrar() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    const isSecure =
      window.isSecureContext || window.location.hostname === "localhost";
    if (!isSecure) {
      return;
    }

    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Bỏ qua nếu trình duyệt chặn Service Worker trong chế độ ẩn danh
    });
  }, []);

  return null;
}
