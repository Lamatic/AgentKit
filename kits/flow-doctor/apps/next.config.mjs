/** @type {import('next').NextConfig} */
const nextConfig = {
  // The kit's lamatic.config.ts lives one level above this app directory; allow the orchestrate
  // action to import it without widening the project root (which breaks PostCSS plugin lookup).
  experimental: {
    externalDir: true,
  },
}

export default nextConfig
