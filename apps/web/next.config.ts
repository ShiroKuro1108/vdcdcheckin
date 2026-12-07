import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@chamcong/shared"],
  experimental: {
    optimizePackageImports: ["lucide-react", "@chamcong/shared"],
  },
  serverExternalPackages: ["pdfkit", "exceljs", "web-push"],
  outputFileTracingIncludes: {
    "/api/v1/payroll/periods/[id]/export": ["./assets/fonts/**"],
  },
  async redirects() {
    return [
      { source: "/m", destination: "/employee", permanent: false },
      { source: "/m/login", destination: "/login", permanent: false },
      { source: "/m/change-password", destination: "/change-password", permanent: false },
      { source: "/m/checkin", destination: "/employee/checkin", permanent: false },
      { source: "/m/history", destination: "/employee/schedule", permanent: false },
      { source: "/m/payroll", destination: "/employee/payroll", permanent: false },
      { source: "/m/notifications", destination: "/employee/notifications", permanent: false },
      { source: "/m/profile", destination: "/employee/profile", permanent: false },
      {
        source: "/m/leaves",
        has: [{ type: "query", key: "tab", value: "leave" }],
        destination: "/employee/leave-requests",
        permanent: false,
      },
      {
        source: "/m/leaves",
        has: [{ type: "query", key: "tab", value: "wfh" }],
        destination: "/employee/online-requests",
        permanent: false,
      },
      {
        source: "/m/leaves",
        has: [{ type: "query", key: "tab", value: "overtime" }],
        destination: "/employee/overtimes",
        permanent: false,
      },
      {
        source: "/m/leaves",
        has: [{ type: "query", key: "tab", value: "explanation" }],
        destination: "/employee/explanations",
        permanent: false,
      },
      { source: "/m/leaves", destination: "/employee/requests", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(self), geolocation=(self), microphone=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
          {
            key: "Content-Security-Policy",
            value:
              "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self';",
          },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;

