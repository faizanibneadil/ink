import nextCoreWebVitals from 'eslint-config-next/core-web-vitals'
import nextTypescript from 'eslint-config-next/typescript'

import { sharedIgnores, sharedRules } from './base.js'

/** For a Next.js app: Next's Core Web Vitals + TypeScript configs and the shared rules. */
export default [...nextCoreWebVitals, ...nextTypescript, { rules: sharedRules }, sharedIgnores]
