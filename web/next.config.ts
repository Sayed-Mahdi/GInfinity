import type { NextConfig } from "next";

const isProduction = process.env.NODE_ENV === "production";

// SEC-02. Enforced everywhere: headers that cannot break the UI.
//   frame-ancestors/X-Frame-Options stop other sites from framing StalkMoney (clickjacking).
const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=(), usb=()" },
];

// Production only: HTTPS enforcement, and the full content policy in REPORT-ONLY mode. Browsers
// log violations without blocking; once the production Clerk domain is confirmed clean, rename
// the header to Content-Security-Policy to enforce it (docs/operations/DEPLOYMENT.md).
// GINFINITY_CLERK_FRONTEND_API = your Clerk Frontend API URL, e.g. https://clerk.example.com
const clerk = (process.env.GINFINITY_CLERK_FRONTEND_API || "").replace(/\/$/, "");
const reportOnlyPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${clerk} https://*.clerk.accounts.dev https://challenges.cloudflare.com https://cdn.plaid.com`,
  `connect-src 'self' ${clerk} https://*.clerk.accounts.dev https://api.clerk.com https://*.plaid.com`,
  "img-src 'self' data: blob: https://img.clerk.com",  // brand logos are served by this app
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "frame-src 'self' blob: https://challenges.cloudflare.com https://cdn.plaid.com https://widget.scribeup.io https://staging.widget.scribeup.io",
  "worker-src 'self' blob:",
  "media-src 'self' blob:",
  "frame-ancestors 'none'", "base-uri 'self'", "object-src 'none'", "form-action 'self'",
].join("; ").replace(/\s+/g, " ");

const productionHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "Content-Security-Policy-Report-Only", value: reportOnlyPolicy },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  devIndicators: false, // hide the floating Next.js "N" badge in development
  async headers() {
    return [{ source: "/:path*", headers: [...securityHeaders, ...(isProduction ? productionHeaders : [])] }];
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        // GINFINITY_API_ORIGIN = the backend's address (e.g. https://api.example.com); local default below.
        destination: `${(process.env.GINFINITY_API_ORIGIN || "http://127.0.0.1:8003").replace(/\/$/, "")}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
