import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // set by the Dockerfile; other builds are unchanged
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "i.scdn.co" },
    ],
  },
};

export default nextConfig;
