import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets the dev server's JS/HMR assets load when opened via the LAN IP
  // (e.g. from a phone on the same WiFi), not just localhost. Update this
  // if your machine's LAN IP changes.
  allowedDevOrigins: ["10.0.0.249"],
};

export default nextConfig;
