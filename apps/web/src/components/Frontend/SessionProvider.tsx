'use client'
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react'

import { listGuestNotes } from '@ink/editor'
import {
  claimGuestNotes,
  getMe,
  type SessionUser,
  syncUnsavedNotes,
  upgradeGuestNotes,
} from '@/utilities/notes-api'

export type Session = {
  /** True until the visitor is known, and while guest notes are being claimed into their account. */
  loading: boolean
  /** The logged-in user, or `null` for a guest. */
  user: SessionUser | null
}

const SessionContext = createContext<Session>({ loading: false, user: null })

export const useSession = () => useContext(SessionContext)

/**
 * Asks the server once per page load who the visitor is (`GET /api/users/me`). When they are logged in and this
 * browser still holds guest notes (made before logging in, or a claim that failed), it claims them first, so the note
 * page never asks for a claimed note with its old secret. It also saves the text kept here when their login had ended.
 */
export const SessionProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState<Session>({ loading: true, user: null })

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      // First: everything after it finds the notes under the ids they have now
      await upgradeGuestNotes().catch(() => {})
      const user = await getMe().catch(() => null)
      if (user && listGuestNotes().length) await claimGuestNotes(user.id).catch(() => {})
      if (user) await syncUnsavedNotes(user.id)
      if (!cancelled) setSession({ loading: false, user })
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])

  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>
}
