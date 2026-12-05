import type { Metadata } from "next";
import { SuperadminShell } from "@/components/superadmin/superadmin-shell";

export const metadata: Metadata = {
  title: "Superadmin · Quản trị Đa Chi nhánh",
};

export default function SuperadminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <SuperadminShell>{children}</SuperadminShell>;
}
