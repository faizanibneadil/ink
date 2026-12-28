'use client'
import { type FormEvent, useEffect, useState } from 'react'

import Link from 'next/link'

import { GoogleSignIn } from '@/components/Frontend/GoogleSignIn'
import { useSession } from '@/components/Frontend/SessionProvider'
import { GOOGLE_LOGIN_ERRORS } from '@/constants'
import { Button, buttonVariants } from '@ink/ui/components/button'
import { Input } from '@ink/ui/components/input'
import { Label } from '@ink/ui/components/label'
import { claimGuestNotes, login } from '@/utilities/notes-api'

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
    let userId: number
    try {
      userId = await login(String(form.get('username') ?? ''), String(form.get('password') ?? ''))
    } catch (cause) {
      setError(
        cause instanceof Error && cause.message !== 'Network error'
          ? cause.message
          : "Couldn't log in. Try again.",
      )
      setSubmitting(false)
      return
    }
    await claimGuestNotes(userId).catch(() => {})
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
            <GoogleSignIn className={buttonVariants({ variant: 'outline' })} next={next}>
              Continue with Google
            </GoogleSignIn>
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
