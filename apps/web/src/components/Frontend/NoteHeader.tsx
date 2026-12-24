'use client'
import { type ChangeEvent, useRef, useState } from 'react'

import { Button } from '@ink/ui/components/button'
import { cn } from '@ink/ui/lib/utils'

import { noteColumn } from '@/components/Frontend/NoteCanvas'
import { ACCEPTED_IMAGE_TYPES } from '@/constants'
import { normalizeCoverPosition } from '@/utilities/note-header'
import { uploadImage } from '@/utilities/notes-api'
import { shrinkImage } from '@/utilities/shrink-image'

type Field = 'cover' | 'icon'

/** How each picture is stored: a cover may be wide, an icon is small and may be transparent. */
const FORMAT = {
  cover: { extension: 'jpg', maxSide: 1600, type: 'image/jpeg' },
  icon: { extension: 'png', maxSide: 256, type: 'image/png' },
} as const

/** The top of a note: its cover across the page with the icon over its edge, and the buttons that change them. */
export const NoteHeader = ({
  cover,
  coverPosition,
  icon,
  onChange,
}: {
  cover: string | null
  coverPosition?: number | null
  icon: string | null
  /** Puts an uploaded picture on the note; without it, the header has no buttons. */
  onChange?: (field: Field, media: { id: number; url: string }) => Promise<void>
}) => {
  const [busy, setBusy] = useState<Field | null>(null)
  const [error, setError] = useState<string | null>(null)
  const inputs = { cover: useRef<HTMLInputElement>(null), icon: useRef<HTMLInputElement>(null) }

  const pick = async (field: Field, event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    // The same file can be picked again after a failure
    event.target.value = ''
    if (!file || !onChange) return
    setBusy(field)
    setError(null)
    const { extension, ...format } = FORMAT[field]
    const image = await shrinkImage(file, format).catch(() => null)
    if (image) {
      try {
        const media = await uploadImage(image, {
          alt: `Note ${field}`,
          // Anyone with a file's address can open it, so the address of a Private note's picture must not be guessable
          name: `${crypto.randomUUID()}.${extension}`,
        })
        await onChange(field, media)
      } catch {
        setError(`Couldn't save the ${field}. Try again.`)
      }
    } else {
      setError("This file can't be used. Pick a PNG, JPEG, GIF, WebP or AVIF picture.")
    }
    setBusy(null)
  }

  return (
    <div>
      {cover && (
        // eslint-disable-next-line @next/next/no-img-element -- an uploaded file, already made small
        <img
          alt=""
          className="h-[clamp(170px,20vw,280px)] w-full bg-muted object-cover"
          src={cover}
          style={{ objectPosition: `center ${normalizeCoverPosition(coverPosition)}%` }}
        />
      )}
      {/* From 1041px the note stands between two ads (WithAds.tsx): 416px is their columns and gaps, less this padding */}
      <div className={cn(noteColumn, 'min-[1041px]:max-w-[min(748px,calc(100%-416px))]')}>
        <div className={cn('flex flex-wrap items-end gap-x-4 gap-y-3', !cover && 'pt-8')}>
          {icon && (
            // eslint-disable-next-line @next/next/no-img-element -- as above
            <img
              alt=""
              className={cn(
                'relative size-24 rounded-3xl border-4 border-background bg-background object-cover',
                cover && '-mt-12',
              )}
              src={icon}
            />
          )}
          {onChange && (
            <div className={cn('flex gap-2', cover && 'pt-3')}>
              {(['icon', 'cover'] as const).map((field) => (
                <div key={field}>
                  <Button
                    className="h-11 rounded-[10px] px-4 font-medium"
                    disabled={busy !== null}
                    onClick={() => inputs[field].current?.click()}
                    variant="outline"
                  >
                    {busy === field
                      ? 'Uploading…'
                      : `${(field === 'icon' ? icon : cover) ? 'Change' : 'Add'} ${field}`}
                  </Button>
                  <input
                    accept={ACCEPTED_IMAGE_TYPES.join(',')}
                    aria-label={`Note ${field}`}
                    hidden
                    onChange={(event) => void pick(field, event)}
                    ref={inputs[field]}
                    type="file"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
        {error && (
          <p className="pt-2 text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}
