import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.CONDUSE_NEXT_DIST_DIR || ".next",
  allowedDevOrigins: ["127.0.0.1", "10.2.1.3"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
