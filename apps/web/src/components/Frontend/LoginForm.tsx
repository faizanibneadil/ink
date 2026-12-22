'use client'
import { type FormEvent, useEffect, useState } from 'react'

import Link from 'next/link'

import { useSession } from '@/components/Frontend/SessionProvider'
import { GOOGLE_LOGIN_ERRORS, GOOGLE_START_PATH } from '@/constants'
import { Button, buttonVariants } from '@ink/ui/components/button'
import { Input } from '@ink/ui/components/input'
import { Label } from '@ink/ui/components/label'
import { claimGuestNotes, login } from '@/utilities/notes-api'

/** Google's "G" logo, in its own colors (Google's sign-in branding guidelines). */
const GoogleIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 48 48">
    <path
      d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      fill="#FFC107"
    />
    <path
      d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      fill="#FF3D00"
    />
    <path
      d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      fill="#4CAF50"
    />
    <path
      d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      fill="#1976D2"
    />
  </svg>
)

/** The message for an `?error=` the Google sign-in sent back, if it is one of ours. */
const googleErrorMessage = (error: string | undefined) =>
  error && Object.hasOwn(GOOGLE_LOGIN_ERRORS, error)
    ? GOOGLE_LOGIN_ERRORS[error as keyof typeof GOOGLE_LOGIN_ERRORS]
    : null

/**
 * The login form, with "Continue with Google" above it when Google sign-in is set up (`googleEnabled`). Google
 * sign-in is a full-page redirect (src/collections/users/google-auth.ts) that comes back to `next`, where
 * SessionProvider claims the guest notes.
 *
 * The login form. After a login it claims this browser's guest notes into the account (any that fail are tried again
 * on the next page load), then goes to `next` with a full page load, so every part of the page knows the user.
 * `next` is already checked to be a path on this site (src/app/(frontend)/login/page.tsx).
 */
export const LoginForm = ({
  googleEnabled = false,
  googleError,
  next,
}: {
  googleEnabled?: boolean
  googleError?: string
  next: string
}) => {
  const { loading, user } = useSession()
  const [error, setError] = useState<string | null>(() => googleErrorMessage(googleError))
  const [submitting, setSubmitting] = useState(false)

  // Already logged in: nothing to do here
  useEffect(() => {
    if (!loading && user) window.location.replace(next)
  }, [loading, next, user])

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setSubmitting(true)
    setError(null)
    try {
      await login(String(form.get('username') ?? ''), String(form.get('password') ?? ''))
    } catch (cause) {
      setError(
        cause instanceof Error && cause.message !== 'Network error'
          ? cause.message
          : "Couldn't log in. Try again.",
      )
      setSubmitting(false)
      return
    }
    await claimGuestNotes().catch(() => {})
    window.location.assign(next)
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-12 text-foreground">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex flex-col gap-1 text-center">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Log in to Ink</h1>
          <p className="text-sm text-muted-foreground">
            {googleEnabled
              ? 'Continue with Google, or use your username and password.'
              : 'Enter your username and password.'}
          </p>
        </div>
        {googleEnabled && (
          <>
            <a
              className={buttonVariants({ variant: 'outline' })}
              href={`${GOOGLE_START_PATH}?${new URLSearchParams({ next })}`}
            >
              <GoogleIcon />
              Continue with Google
            </a>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              or
              <span className="h-px flex-1 bg-border" />
            </div>
          </>
        )}
        <form className="flex flex-col gap-4" onSubmit={onSubmit}>
          <div className="flex flex-col gap-2">
            <Label htmlFor="login-username">Username</Label>
            <Input autoComplete="username" autoFocus id="login-username" name="username" required />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="login-password">Password</Label>
            <Input
              autoComplete="current-password"
              id="login-password"
              name="password"
              required
              type="password"
            />
          </div>
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          <Button disabled={submitting} type="submit">
            {submitting ? 'Logging in…' : 'Log in'}
          </Button>
        </form>
        <Link
          className="text-center text-sm text-muted-foreground underline-offset-4 hover:underline"
          href={next}
        >
          Back to Ink
        </Link>
      </div>
    </div>
  )
}
