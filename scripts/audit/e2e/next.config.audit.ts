import type { NextConfig } from "next";
import path from "path";
// TEST-ONLY config: same API proxy as the real app, with Clerk swapped for a local stub.
const nextConfig: NextConfig = {
  async rewrites() { return [{ source: "/api/:path*", destination: "http://127.0.0.1:8003/api/:path*" }]; },
  webpack(config) { config.resolve.alias["@clerk/nextjs$"] = path.resolve(__dirname, "clerk-stub.tsx"); return config; },
  typescript: { ignoreBuildErrors: true },
};
export default nextConfig;
