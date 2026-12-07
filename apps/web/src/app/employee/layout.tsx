import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EmployeeSessionProvider } from "@/components/providers/session-providers";
import { getServerSessionSnapshot } from "@/lib/auth/session-payload";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Cổng Nhân viên",
};

export default async function MobileRootLayout({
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
    <EmployeeSessionProvider
      initialAuth={session.status === "ok" ? session.payload : null}
      initialError={session.status === "error" ? session.message : null}
    >
      <div className="min-h-dvh w-full bg-[#f8f9fb]">{children}</div>
    </EmployeeSessionProvider>
  );
}
