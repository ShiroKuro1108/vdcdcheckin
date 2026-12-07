import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminSessionProvider } from "@/components/providers/session-providers";
import { getServerSessionSnapshot } from "@/lib/auth/session-payload";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Quản trị Chi nhánh",
};

export default async function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await getServerSessionSnapshot();

  if (session.status === "unauthenticated") {
    redirect("/login");
  }
  if (session.status === "must_change_password") {
    redirect("/change-password");
  }

  return (
    <AdminSessionProvider
      initialAuth={session.status === "ok" ? session.payload : null}
      initialError={session.status === "error" ? session.message : null}
    >
      <AdminShell>{children}</AdminShell>
    </AdminSessionProvider>
  );
}
