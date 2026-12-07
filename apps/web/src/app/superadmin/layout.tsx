import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminSessionProvider } from "@/components/providers/session-providers";
import { SuperadminShell } from "@/components/superadmin/superadmin-shell";
import { getServerSessionSnapshot } from "@/lib/auth/session-payload";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Superadmin · Quản trị Đa Chi nhánh",
};

export default async function SuperadminLayout({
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
      <SuperadminShell>{children}</SuperadminShell>
    </AdminSessionProvider>
  );
}
