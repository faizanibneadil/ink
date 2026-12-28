import {
  APIError,
  type DatabaseAdapter,
  type DatabaseAdapterObj,
  NotFound,
  type PayloadRequest,
  type Where,
} from 'payload'

type Doc = Record<string, unknown>

/** Two values are the same JSON (an empty one is `null` or missing). */
export const sameJson = (a: unknown, b: unknown) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

export const noteChangedError = () =>
  new APIError('This note was changed somewhere else.', 409, null, true)

const readNotes = (req: Partial<PayloadRequest>) =>
  ((req.context ??= {}).readNotes ??= {}) as Record<string, Doc>

/** Remembers the note a save starts from, for `withNoteSaves`. */
export const rememberNote = (req: PayloadRequest, note: Doc) => {
  readNotes(req)[String(note.id)] = note
}

/**
 * Payload reads a note, then writes every field of it back, and D1 has no transactions: two saves at once would both
 * pass a check made in between, and the later one would undo the other. So a note's save writes only the fields it
 * changes, and its text only while the stored `revision` is still the one that was read, in the same statement.
 */
export const withNoteSaves = <T extends Pick<DatabaseAdapter, 'updateOne'>>(
  database: DatabaseAdapterObj<T>,
): DatabaseAdapterObj<T> => ({
  ...database,
  init: (args) => {
    const adapter = database.init(args)
    const updateOne = adapter.updateOne
    adapter.updateOne = async function (update) {
      const read =
        update.collection === 'notes' && update.id && update.req
          ? readNotes(update.req)[String(update.id)]
          : undefined
      if (!read) return updateOne.call(this, update)

      const data = Object.fromEntries(
        Object.entries(update.data).filter(([field, value]) => !sameJson(value, read[field])),
      )
      const id: Where = { id: { equals: update.id } }
      const newText = 'content' in data
      const revision = Number(read.revision ?? 0)
      const unchanged: Where = revision
        ? { revision: { equals: revision } }
        : { or: [{ revision: { equals: 0 } }, { revision: { exists: false } }] }
      const { id: _id, ...rest } = update
      const saved = (await updateOne.call(this, {
        ...rest,
        data,
        where: newText ? { and: [id, unchanged] } : id,
      } as typeof update)) as Doc | null
      if (!saved) throw newText ? noteChangedError() : new NotFound(update.req?.t)
      // Read back after the write, so another save may already be in it: the answer must be about this one
      return newText ? { ...saved, content: data.content, revision: data.revision } : saved
    }
    return adapter
  },
})
