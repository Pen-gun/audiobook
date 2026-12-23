import type { NextConfig } from "next";

const coverHost = new URL(process.env.NEXT_PUBLIC_COVER_HOST ?? "http://localhost:8333");

const nextConfig: NextConfig = {
  transpilePackages: ["@audiobook/shared"],
  images: {
    remotePatterns: [
      {
        protocol: coverHost.protocol.replace(":", "") as "http" | "https",
        hostname: coverHost.hostname,
        ...(coverHost.port ? { port: coverHost.port } : {}),
      },
    ],
  },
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
