import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Mobile Web Nhân viên",
};

export default function MobileRootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="vdcd-tech-surface mx-auto min-h-dvh max-w-md shadow-sm ring-1 ring-slate-200/80">
      {children}
    </div>
  );
}
