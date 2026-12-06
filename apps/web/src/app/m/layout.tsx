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
    <div className="mx-auto min-h-dvh w-full max-w-md border-x border-slate-200/80 bg-[#f8fafc]">
      {children}
    </div>
  );
}
