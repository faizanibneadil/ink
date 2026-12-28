import next from '@ink/eslint-config/next'

const eslintConfig = [
  ...next,
  {
    ignores: [
      'cloudflare-env.d.ts',
      'src/app/(payload)/payload/importMap.js',
      'src/payload-types.ts',
      'src/payload-generated-schema.ts',
    ],
  },
]

export default eslintConfig
