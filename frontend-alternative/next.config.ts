import type { NextConfig } from "next";
import path from "path";

const dir = path.resolve(__dirname);

const nextConfig: NextConfig = {
  turbopack: {
    root: dir,
    resolveAlias: {
      tailwindcss: path.join(dir, "node_modules/tailwindcss"),
      "tw-animate-css": path.join(dir, "node_modules/tw-animate-css"),
    },
  },
};

export default nextConfig;
