import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
