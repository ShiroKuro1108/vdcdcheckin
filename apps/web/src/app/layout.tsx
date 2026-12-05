import type { Metadata, Viewport } from "next";
import { PwaRegistrar } from "@/components/pwa-registrar";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Chấm Công Doanh Nghiệp · Đa Chi Nhánh",
    template: "%s | Chấm Công Doanh Nghiệp",
  },
  description:
    "Hệ thống chấm công GPS, hiện trường, nghỉ phép và bảng lương đa chi nhánh",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Chấm Công",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#e11d2e",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body className="min-h-dvh antialiased">
        <PwaRegistrar />
        {children}
      </body>
    </html>
  );
}

