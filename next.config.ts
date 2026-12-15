import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Cloudflare Pages serves the files in `out`. There is no Next server.
  output: 'export',
  images: { unoptimized: true },
  reactStrictMode: true,
  poweredByHeader: false,
};

export default nextConfig;
