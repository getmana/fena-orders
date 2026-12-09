import type { NextConfig } from 'next';

import { readApiUrl } from './src/lib/api/env';

// API_URL is read once, when this config loads, and startup fails without it.
// In `next dev` a change needs a restart; for `next build` + `next start` the
// rewrite is written into the build's routes manifest, so a change needs a rebuild.
const apiUrl = readApiUrl();

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  // Only /api/* is forwarded. /webhooks/* and /health are called on Nest
  // directly by the payment provider and by probes.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
