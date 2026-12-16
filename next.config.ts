import type { NextConfig } from "next";

// Fixed security headers for every response. HSTS comes from Vercel; the Content-Security-Policy
// needs a fresh nonce per page, so the middleware sets it.
const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  // No "X-Powered-By: Next.js": it only tells a scanner which framework to probe.
  poweredByHeader: false,
  // Page changes animate through React's <ViewTransition> (themed in globals.css).
  experimental: { viewTransition: true },
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
};

export default nextConfig;
