import type { NextConfig } from "next";

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self' mailto: https://www.facebook.com",
  "img-src 'self' data: blob: https://www.facebook.com https://connect.facebook.net https://www.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com https://analytics.google.com https://*.analytics.google.com",
  "font-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""} https://challenges.cloudflare.com https://connect.facebook.net https://www.googletagmanager.com`,
  "connect-src 'self' https://challenges.cloudflare.com https://*.supabase.co https://vitals.vercel-insights.com https://va.vercel-scripts.com https://www.facebook.com https://www.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com https://analytics.google.com https://*.analytics.google.com",
  "frame-src https://challenges.cloudflare.com https://www.facebook.com",
  "worker-src 'self' blob:",
  "upgrade-insecure-requests",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  logging: {serverFunctions: false},
  outputFileTracingIncludes: {"/*": ["./lib/billing/assets/**/*"]},
  images: {
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        ],
      },
      {
        source: "/api/factuur-pdf",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        source: "/beheer/facturen/:path*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        // kom.nesammim.nl: de root toont de Nes Ammim-wervingspagina.
        // Interne rewrite, geen redirect, zodat de adresbalk op deze host blijft.
        {
          source: "/",
          has: [{ type: "host", value: "kom\\.nesammim\\.nl" }],
          destination: "/nesammim/index.html",
        },
        { source: "/nesammim", destination: "/nesammim/index.html" },
        { source: "/nesammim/", destination: "/nesammim/index.html" },
        { source: "/nesammim/privacy", destination: "/nesammim/privacy/index.html" },
      ],
    };
  },
  async redirects() {
    return [
      { source: "/experience", destination: "/", permanent: true },
      { source: "/nankaro", destination: "/praktijkvoorbeelden#nankaro", permanent: true },
      { source: "/cases/mv-artemis", destination: "/praktijkvoorbeelden", permanent: true },
      { source: "/cases/set-in", destination: "/praktijkvoorbeelden#set-in", permanent: true },
      { source: "/cases/merkstrategie", destination: "/praktijkvoorbeelden", permanent: true },
      { source: "/cases/digitale-identiteit", destination: "/praktijkvoorbeelden", permanent: true },
      { source: "/cases/ai-strategie", destination: "/praktijkvoorbeelden", permanent: true },
      // kom.nesammim.nl/privacy hoort bij de wervingspagina, niet bij Setpiece.
      {
        source: "/privacy",
        has: [{ type: "host", value: "kom\\.nesammim\\.nl" }],
        destination: "/nesammim/privacy",
        permanent: true,
      },
      {
        source: "/privacy/",
        has: [{ type: "host", value: "kom\\.nesammim\\.nl" }],
        destination: "/nesammim/privacy",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
