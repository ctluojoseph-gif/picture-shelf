import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  basePath: "/picture-shelf",
  assetPrefix: "/picture-shelf",
  trailingSlash: true,
  images: { unoptimized: true },
  poweredByHeader: false,
  eslint: { ignoreDuringBuilds: true },
  devIndicators: false,
};

export default nextConfig;
