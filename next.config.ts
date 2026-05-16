import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { withSentryConfig } from "@sentry/nextjs";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  /** Не бандлить нативные зависимости dockerode → ssh2 (verify-python-project). */
  serverExternalPackages: ["dockerode", "docker-modem", "ssh2", "cpu-features"],
  /** Явно задаём корень, если выше по дереву есть чужой package-lock (например C:\\Users\\<user>\\). */
  outputFileTracingRoot: projectRoot,
  turbopack: {
    root: projectRoot,
  },
  /** Клиенты и старые ссылки часто дергают `/icon.png`; иконка задана как `src/app/icon.tsx` → `/icon`. */
  async redirects() {
    return [{ source: "/icon.png", destination: "/icon", permanent: false }];
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "4mb",
    },
  },
  webpack: (config, { isServer }) => {
    config.context = projectRoot;
    if (isServer && Array.isArray(config.externals)) {
      config.externals.push("dockerode", "ssh2", "docker-modem");
    }
    return config;
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "avatars.githubusercontent.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
    ],
  },
  async headers() {
    const securityHeaders: { key: string; value: string }[] = [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=()",
      },
      {
        key: "Content-Security-Policy",
        value: [
          "default-src 'self'",
          "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://challenges.cloudflare.com",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: https: blob:",
          "font-src 'self' data:",
          "connect-src 'self' https://challenges.cloudflare.com https://*.sentry.io https://*.ingest.sentry.io https://*.ingest.de.sentry.io",
          "frame-src https://challenges.cloudflare.com",
          "base-uri 'none'",
          "form-action 'self'",
          "frame-ancestors 'none'",
        ].join("; "),
      },
    ];

    if (process.env.NODE_ENV === "production" && process.env.APP_CANONICAL_HOST?.trim()) {
      securityHeaders.push({
        key: "Strict-Transport-Security",
        value: "max-age=31536000; includeSubDomains; preload",
      });
    }

    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  silent: true,
});
