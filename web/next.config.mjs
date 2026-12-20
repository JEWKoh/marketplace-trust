import path from "node:path";

/** @type {import("next").NextConfig} */
const nextConfig = {
  images: { unoptimized: true },
  poweredByHeader: false,
  reactStrictMode: true,
  // web imports the zod schemas of contracts/ at the repository root.
  turbopack: { root: path.join(import.meta.dirname, "..") },
};

export default nextConfig;
