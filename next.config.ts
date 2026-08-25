import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets the dev server's JS/HMR assets load when opened from another device
  // on the same WiFi (e.g. a phone), not just localhost. Uses the machine's
  // mDNS/Bonjour hostname (`scutil --get LocalHostName`) rather than a LAN
  // IP, since the IP changes every time you join a different WiFi network
  // but this hostname doesn't — update this only if you rename the machine.
  allowedDevOrigins: ["Loves-MacBook-Pro.local"],
};

export default nextConfig;
