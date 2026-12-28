import { copyFile } from 'node:fs/promises'

import { defineConfig, type Options } from 'tsup'

/*
 * The published build (dist/), for sites outside this workspace. Inside it, the app uses src/ directly (Next.js
 * transpiles it). @ink/ui (private) is bundled in; every other dependency stays an import.
 */
const shared: Options = {
  // TypeScript 6 flags the baseUrl tsup's declaration build sets
  dts: { compilerOptions: { ignoreDeprecations: '6.0' } },
  format: 'esm',
  noExternal: ['@ink/ui'],
  outDir: 'dist',
  sourcemap: true,
  target: 'es2022',
}

export default defineConfig([
  {
    ...shared,
    // React components and hooks: every chunk is client code (React Server Components need the directive)
    banner: { js: "'use client'" },
    entry: { editor: 'src/Editor.tsx', index: 'src/index.ts' },
    esbuildOptions: (options) => {
      // tsup's banner already marks each file; esbuild warns about the directives it drops
      options.logOverride = { 'module level directives cause errors when bundled': 'silent' }
    },
    onSuccess: () => copyFile('src/styles.css', 'dist/styles.css'),
    splitting: true,
  },
  {
    ...shared,
    // Server-safe: no directive, so a server can import them
    entry: {
      constants: 'src/constants.ts',
      'note-title': 'src/note-title.ts',
      'text-hash': 'src/text-hash.ts',
    },
  },
])
