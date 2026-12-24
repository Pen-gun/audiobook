import type { NextConfig } from "next";

const coverHost = new URL(process.env.NEXT_PUBLIC_COVER_HOST || "http://localhost:8333");

const nextConfig: NextConfig = {
  // Hosts besides localhost that may open the dev server, such as this computer's address on the network.
  allowedDevOrigins: process.env.DEV_ORIGINS?.split(",").map((host) => host.trim()),
  transpilePackages: ["@audiobook/shared"],
  images: {
    // Next 16 blocks optimization of private/localhost IPs; the dev cover host is http://localhost:8333.
    dangerouslyAllowLocalIP: process.env.NODE_ENV === "development",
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
