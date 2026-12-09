'use client'
import { type FormEvent, useEffect, useState } from 'react'

import Link from 'next/link'

import { useSession } from '@/components/Frontend/SessionProvider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { claimGuestNotes, login } from '@/utilities/notes-api'

/**
 * The login form. After a login it claims this browser's guest notes into the account (any that fail are tried again
 * on the next page load), then goes to `next` with a full page load, so every part of the page knows the user.
 * `next` is already checked to be a path on this site (src/app/(frontend)/login/page.tsx).
 */
export const LoginForm = ({ next }: { next: string }) => {
  const { loading, user } = useSession()
  const [error, setError] = useState<string | null>(null)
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
          <p className="text-sm text-muted-foreground">Enter your username and password.</p>
        </div>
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
