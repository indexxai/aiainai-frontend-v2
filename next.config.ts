import type { NextConfig } from 'next';

/** Where the NestJS API runs. The browser only ever talks to this app; /api is forwarded server-side. */
const backend = process.env.BACKEND_URL ?? 'http://localhost:4000';

const config: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  async rewrites() {
    return {
      afterFiles: [{ source: '/api/:path*', destination: `${backend}/api/:path*` }],
      // Sites people put online live at /<handle>/<project>. Real pages and routes win; anything
      // else with that shape is looked up as a published site.
      fallback: [
        { source: '/:handle/:slug/:rest*', destination: `${backend}/api/sites/:handle/:slug/:rest*` },
      ],
    };
  },
};

export default config;
