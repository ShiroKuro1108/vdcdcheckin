import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Cổng Nhân viên",
};

export default function MobileRootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-dvh w-full bg-[#f8f9fb]">
      {children}
    </div>
  );
}
