import path from "node:path";
import { fileURLToPath } from "node:url";

const kitRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The app imports ../lamatic.config.ts, which lives one level above apps/.
  turbopack: { root: kitRoot },
  outputFileTracingRoot: kitRoot,
  experimental: {
    serverActions: {
      // ToRs and CVs pasted as text can be long.
      bodySizeLimit: "2mb",
    },
  },
};

export default nextConfig;
