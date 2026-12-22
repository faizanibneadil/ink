import type { Metadata } from 'next'

import { LoginForm } from '@/components/Frontend/LoginForm'
import { getGoogleConfig } from '@/utilities/google-oauth'
import { safeNext } from '@/utilities/safe-next'

export const metadata: Metadata = { title: 'Log in - Ink' }

/**
 * The website's login page: username and password (`POST /api/users/login`), and "Continue with Google" when the
 * Google OAuth client is set up (src/collections/users/google-auth.ts). `error` is set by the Google endpoints.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const { error, next } = await searchParams
  return (
    <LoginForm
      googleEnabled={Boolean(getGoogleConfig())}
      googleError={typeof error === 'string' ? error : undefined}
      next={safeNext(next)}
    />
  )
}
