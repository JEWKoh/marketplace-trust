import path from "node:path";

/** @type {import("next").NextConfig} */
const nextConfig = {
  images: { unoptimized: true },
  poweredByHeader: false,
  reactStrictMode: true,
  // web imports the zod schemas of contracts/ at the repository root.
  turbopack: {
    root: path.join(import.meta.dirname, ".."),
    // The catalog contracts import "./listing-fields.js" because catalog is built with NodeNext. Turbopack does not map
    // that .js name to the .ts file, so the one shared module is named here (DECISIONS.md D-57).
    resolveAlias: { "./listing-fields.js": "../contracts/catalog/listing-fields.ts" },
  },
};

export default nextConfig;
