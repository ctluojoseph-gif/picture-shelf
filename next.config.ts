import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pdfjs-dist", "@napi-rs/canvas", "pdf-lib"],
  poweredByHeader: false,
  eslint: { ignoreDuringBuilds: true },
  devIndicators: false,
};

export default nextConfig;
