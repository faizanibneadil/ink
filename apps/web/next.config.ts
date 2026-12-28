import { withPayload } from '@payloadcms/next/withPayload'

/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    localPatterns: [
      {
        pathname: '/api/media/file/**',
      },
    ],
  },
  poweredByHeader: false,
  // Every page's title, `noindex` and the like in its <head>, for all visitors: never streamed in after it
  htmlLimitedBots: /.*/,
  // Workspace packages ship TypeScript source (packages/*): Next compiles them with the app
  transpilePackages: ['@ink/editor', '@ink/ui'],
  // Packages with Cloudflare Workers (workerd) specific code
  // Read more: https://opennext.js.org/cloudflare/howtos/workerd
  serverExternalPackages: ['jose', 'pg-cloudflare'],
  // Your Next.js config here
  webpack: (webpackConfig: any) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
}

const config = withPayload(nextConfig, { devBundleServerPackages: false })
const payloadHeaders = config.headers

const noindex = [{ key: 'X-Robots-Tag', value: 'noindex' }]

/** @type {import('next').NextConfig} */
export default {
  ...config,
  headers: async () => [
    // Search engines get the site at ink.devslix.com only, not its copies (Previews, `ink.*.workers.dev`)
    { has: [{ type: 'host', value: '.*\\.workers\\.dev' }], headers: noindex, source: '/:path*' },
    // A note's data, which its page loads: the page says whether it may be in search engines
    { headers: noindex, source: '/api/notes/:path*' },
    // Payload asks the browser for its color scheme on every page, which costs a first visit one more request: only its
    // admin uses the answer
    ...((await payloadHeaders?.()) ?? []).map((rule) => ({ ...rule, source: '/payload/:path*' })),
  ],
}
