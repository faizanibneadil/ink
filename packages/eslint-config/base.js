import tseslint from 'typescript-eslint'

/**
 * Rules every Ink package shares (on top of the TypeScript rules each config brings). Unused variables are a warning,
 * and a leading `_` marks one as unused on purpose.
 */
export const sharedRules = {
  '@typescript-eslint/ban-ts-comment': 'warn',
  '@typescript-eslint/no-empty-object-type': 'warn',
  '@typescript-eslint/no-explicit-any': 'warn',
  '@typescript-eslint/no-unused-vars': [
    'warn',
    {
      vars: 'all',
      args: 'after-used',
      ignoreRestSiblings: false,
      argsIgnorePattern: '^_',
      varsIgnorePattern: '^_',
      destructuredArrayIgnorePattern: '^_',
      caughtErrorsIgnorePattern: '^(_|ignore)',
    },
  ],
}

/** Build output no package lints. */
export const sharedIgnores = { ignores: ['dist/', '.next/', '.open-next/', 'node_modules/'] }

/** For a plain TypeScript package: typescript-eslint's recommended rules and the shared rules. */
export default [...tseslint.configs.recommended, { rules: sharedRules }, sharedIgnores]
