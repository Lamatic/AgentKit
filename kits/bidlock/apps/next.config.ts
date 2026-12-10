import { resolve } from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The app reads ../lamatic.config.ts, so Turbopack's root is the kit folder.
  turbopack: { root: resolve(__dirname, "..") },
  experimental: {
    // RFPs and proposals are uploaded as PDF/DOCX; allow realistic file sizes.
    serverActions: { bodySizeLimit: "12mb" },
  },
  serverExternalPackages: ["unpdf", "mammoth"],
};

export default nextConfig;
