import type { Metadata } from 'next'

import { LoginForm } from '@/components/Frontend/LoginForm'

export const metadata: Metadata = { title: 'Log in - Ink' }

/**
 * Where to go after logging in: `next` from the query string when it is a path on this site (starts with one `/`, no
 * scheme, no backslash), otherwise the home page. So the login page never sends anyone to another site.
 */
const safeNext = (next: string | string[] | undefined) =>
  typeof next === 'string' && /^\/(?![/\\])/.test(next) && !next.includes('\\') ? next : '/'

/** The website's login page: username and password (`POST /api/users/login`). */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const { next } = await searchParams
  return <LoginForm next={safeNext(next)} />
}
