import createNextIntlPlugin from 'next-intl/plugin';
import fs from 'fs';
import path from 'path';
import { buildSecurityHeaders } from './security-headers.js';

const withNextIntl = createNextIntlPlugin('./i18n.ts');

// Check if cloud submodule is available
const cloudPath = path.join(process.cwd(), '..', '..', 'cloud');
const isCloudAvailable = fs.existsSync(cloudPath) && fs.existsSync(path.join(cloudPath, 'web'));

// Auto-detect optional packages in packages/*
// If a package directory is missing or empty (no web/ or messages/),
// Turbopack aliases its imports to empty stubs so the build succeeds.
const packagesDir = path.join(process.cwd(), '..', '..', 'packages');
const packageStubs = {};
if (fs.existsSync(packagesDir)) {
  const tsconfig = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'tsconfig.json'), 'utf-8'));
  // Only aliases that actually resolve into packages/ belong to this loop.
  // Filtering by prefix alone also swept up aliases pointing elsewhere in the
  // repo: their directory was never found under packages/, so they were stubbed
  // to empty.ts even when present — and because packageStubs is spread last, the
  // stub quietly won over the correct alias. Every component behind such an
  // alias then rendered as null at runtime, with the build fully green.
  const aliasedPackages = Object.entries(tsconfig.compilerOptions?.paths || {})
    .filter(([alias, targets]) =>
      alias.startsWith('@') &&
      alias !== '@/*' &&
      (targets || []).some(t => t.includes('/packages/'))
    )
    .map(([alias]) => alias.replace('@', '').replace('/*', ''));

  for (const name of aliasedPackages) {
    const pkgPath = path.join(packagesDir, name);
    const hasWeb = fs.existsSync(path.join(pkgPath, 'web'));
    const hasMessages = fs.existsSync(path.join(pkgPath, 'messages'));
    if (!hasWeb && !hasMessages) {
      packageStubs[`@${name}/web/*`] = './empty.ts';
      packageStubs[`@${name}/messages/*`] = './empty.json';
    }
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Standalone output for minimal Docker images (Node.js runtime)
  output: 'standalone',
  // Disable in-memory fetch cache to prevent unbounded memory growth
  // (known issue: vercel/next.js#90433, #85914)
  cacheMaxMemorySize: 0,
  // geoip-lite opens its .dat files at runtime through a computed path, so the
  // bundler must leave it alone and the tracer needs the data listed explicitly.
  // Only the country DBs are shipped (~6 MB); geoip-lite falls back to them when
  // the much larger city DBs are absent, which is all /login needs.
  serverExternalPackages: ['geoip-lite'],
  turbopack: {
    resolveAlias: {
      ...(!isCloudAvailable && {
        '@cloud/web/*': './empty.ts',
        '@cloud/messages/*': './empty.json',
      }),
      ...packageStubs,
    },
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
      {
        protocol: 'http',
        hostname: '**',
      },
    ],
  },
  // Don't advertise the framework
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: buildSecurityHeaders() }];
  },
  async redirects() {
    return [
      {
        source: '/editor/databases',
        destination: '/settings/school?tab=databases',
        permanent: true,
      },
      {
        source: '/modules',
        destination: '/dashboard',
        permanent: true,
      },
    ];
  },
};

/** @type {import('next').NextConfig} */
let config = withNextIntl(nextConfig);

// Cloud Edition extension point for config modifications (e.g., Sentry)
try {
  const { wrapConfig } = await import('../../cloud/web/next-config.js');
  config = wrapConfig(config);
} catch {
  // Community edition
}

export default config;
