/** The id of a relationship value, whether it was populated (an object with `id`) or not (the id itself). */
export const idOf = (value: unknown): number | null =>
  value && typeof value === 'object' ? (value as { id: number }).id : ((value as number | null) ?? null)
