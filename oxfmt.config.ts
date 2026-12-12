import type { OxfmtConfig } from 'oxfmt'

export default {
  ignorePatterns: [
    'apps/web/src/app/(payload)/payload/importMap.js',
    'apps/web/src/payload-types.ts',
    'apps/web/cloudflare-env.d.ts',
    '**/tsconfig.json',
    'pnpm-lock.yaml',
  ],
  printWidth: 100,
  semi: false,
  singleQuote: true,
  sortPackageJson: false,
  trailingComma: 'all',
} satisfies OxfmtConfig
