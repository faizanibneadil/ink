import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

import { sharedIgnores, sharedRules } from './base.js'

/** For a React package (packages/*): TypeScript, the Rules of Hooks and the shared rules. */
export default [
  ...tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  { rules: sharedRules },
  sharedIgnores,
]
