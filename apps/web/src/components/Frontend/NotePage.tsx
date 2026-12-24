'use client'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'

import { useNoteAutosave } from '@ink/editor'

import { NoteCanvas, noteColumn } from '@/components/Frontend/NoteCanvas'
import { NoteHeader } from '@/components/Frontend/NoteHeader'
import { useSession } from '@/components/Frontend/SessionProvider'
import { SharePopover } from '@/components/Frontend/SharePopover'
import { announceSavedNote } from '@/components/Frontend/Sidebar'
import { SiteHeader } from '@/components/Frontend/SiteHeader'
import { WithAds } from '@/components/Frontend/WithAds'
import type { NoteVisibility } from '@/constants'
import type { SiteImage } from '@/utilities/getSiteSettings'
import { getNoteBySlug, ink, type LoadedNote, noteAccess, updateNote } from '@/utilities/notes-api'
import { Button } from '@ink/ui/components/button'

/** What the header shows on every page (src/app/(frontend)). */
type Site = { googleEnabled: boolean; logo: SiteImage | null }

type State =
  | { kind: 'error' }
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { editable: boolean; guest: boolean; kind: 'ready'; note: LoadedNote }

/**
 * The note at `/<slug>`, loaded in the browser: with its secret when it is one of this browser's guest notes
 * (src/utilities/notes-api.ts adds the header), with the login cookie otherwise. Editable for the holder of a guest note's secret, the note's owner and admins; read-only for
 * everyone else.
 */
export const NotePage = ({ slug, ...site }: Site & { slug: string }) => {
  const { loading, user } = useSession()
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    // Wait for the session: it tells who may edit, and claims this browser's guest notes after a login first
    if (loading) return
    let cancelled = false
    const load = async () => {
      try {
        const note = await getNoteBySlug(slug)
        if (cancelled) return
        if (!note) {
          setState({ kind: 'missing' })
          return
        }
        setState({ ...noteAccess(note, user), kind: 'ready', note })
      } catch {
        if (!cancelled) setState({ kind: 'error' })
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [attempt, loading, slug, user])

  if (state.kind === 'ready') {
    return (
      <NoteDocument
        {...site}
        editable={state.editable}
        guest={state.guest}
        key={state.note.id}
        note={state.note}
      />
    )
  }
  // No ads here: Google allows none on a page without content (support.google.com/adsense/answer/48182)
  return (
    <Page {...site} slug={slug}>
      <div
        className={`${noteColumn} flex flex-col items-start gap-3 pt-[72px] text-[#5f6b64] max-[760px]:pt-9 dark:text-muted-foreground`}
        role="status"
      >
        {state.kind === 'missing' && <p>This note doesn&apos;t exist or is private.</p>}
        {state.kind === 'error' && (
          <>
            <p>Couldn&apos;t load this note.</p>
            <Button
              onClick={() => {
                setState({ kind: 'loading' })
                setAttempt((n) => n + 1)
              }}
              size="sm"
              variant="outline"
            >
              Try again
            </Button>
          </>
        )}
        {state.kind === 'loading' && <span className="sr-only">Loading the note</span>}
      </div>
    </Page>
  )
}

/** The page around a note: the site's header, with the note's Share button. */
const Page = ({
  children,
  share,
  slug,
  ...site
}: Site & { children: ReactNode; share?: ReactNode; slug: string }) => (
  <div className="min-h-full overflow-x-clip bg-background leading-[1.6] text-forest dark:text-foreground">
    <SiteHeader {...site} next={`/${slug}`}>
      {share}
    </SiteHeader>
    {children}
  </div>
)

/**
 * Shows `slug` as the address, `/<slug>`, in place (history.replaceState keeps the page and the editor as they are), so
 * a refresh or a copied link opens the note. Only while the address is still this note's: a save that ends after the
 * visitor moved to another page leaves that page's address alone.
 */
const showSlugIn = (slugRef: { current: string }, slug: string) => {
  if (slugRef.current !== slug && window.location.pathname === `/${slugRef.current}`) {
    window.history.replaceState(null, '', `/${slug}`)
  }
  slugRef.current = slug
}

/**
 * A note in the editor, saved automatically: about a second after the last change (useNoteAutosave), one request at a time (a change
 * made while a save runs is sent when it ends), and once more when the tab is closed or hidden. A failed save keeps the
 * text and says so, with Retry; the next change tries again too.
 *
 * The URL is the note's slug, `/<slug>`, which the server makes from the title: it changes in place (without reloading
 * the editor, so typing goes on) whenever a save gives the note a new slug.
 */
const NoteDocument = ({
  editable,
  guest: guestAtStart,
  note,
  ...site
}: Site & {
  editable: boolean
  guest: boolean
  note: LoadedNote
}) => {
  // The slug in the address bar
  const slugRef = useRef(note.slug)
  const [slug, setSlug] = useState(note.slug)

  const autosave = useNoteAutosave({
    client: ink,
    guest: guestAtStart,
    note: { id: note.id, slug: note.slug },
    onSaved: (saved) => {
      if (saved.slug) {
        showSlugIn(slugRef, saved.slug)
        setSlug(saved.slug)
      }
      announceSavedNote(saved)
    },
  })
  const { flush, guest } = autosave

  // Its cover and icon: only an account's note has them to change (uploading needs a login). Sharing needs none
  const canChangeImages = editable && !guest
  const [visibility, setVisibility] = useState<NoteVisibility>(note.visibility ?? 'private')
  const [images, setImages] = useState({ cover: note.cover ?? null, icon: note.icon ?? null })
  const change = useCallback(
    async (data: Parameters<typeof updateNote>[1]) => {
      // One request at a time: the server writes the whole note back, so two at once could undo each other
      await flush()
      await updateNote(note.id, data)
    },
    [flush, note.id],
  )
  const hasHeader = canChangeImages || images.cover !== null || images.icon !== null

  return (
    <Page
      {...site}
      share={
        <SharePopover
          access={guest ? 'guest' : editable ? 'owner' : 'reader'}
          cover={images.cover}
          onChange={async (next) => {
            await change({ visibility: next })
            setVisibility(next)
          }}
          visibility={visibility}
        />
      }
      slug={slug}
    >
      {hasHeader && (
        <NoteHeader
          {...images}
          coverPosition={note.coverPosition}
          onChange={
            canChangeImages
              ? async (field, { id, url }) => {
                  await change({ [field]: id })
                  setImages((current) => ({ ...current, [field]: url }))
                }
              : undefined
          }
        />
      )}
      <WithAds width={700}>
        <NoteCanvas
          className={hasHeader ? 'pt-6' : 'pt-[72px] max-[760px]:pt-9'}
          content={note.content}
          editable={editable}
          label="Note"
          onChange={autosave.onChange}
          save={autosave}
        />
      </WithAds>
    </Page>
  )
}
