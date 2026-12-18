import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";
const rpc = (() => {
  try { return new URL(process.env.NEXT_PUBLIC_RPC_URL || "https://soroban-testnet.stellar.org").origin; } catch { return "https://soroban-testnet.stellar.org"; }
})();

// What the browser may load and call. Everything here is public: our own origin, the testnet RPC, the landing-page video host.
// 'unsafe-inline' is needed for Next's inline bootstrap scripts and Tailwind styles; 'unsafe-eval' and websockets only in dev (hot reload).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob: https://d8j0ntlcm91z4.cloudfront.net",
  "font-src 'self' data:",
  `connect-src 'self' ${rpc} https://soroban-testnet.stellar.org${dev ? " ws: http://localhost:*" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(dev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false, // never ship source maps to the browser
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
        ],
      },
    ];
  },
};

export default config;
