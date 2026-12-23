/**
 * A picture made small enough for the web: at most `maxSide` pixels on its longer side, re-encoded as `type` (which
 * also drops the photo's metadata, such as where it was taken). Rejects for a file the browser cannot read as a picture.
 */
export const shrinkImage = async (
  file: File,
  { maxSide, type }: { maxSide: number; type: 'image/jpeg' | 'image/png' },
): Promise<Blob> => {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')!
  if (type === 'image/jpeg') {
    // JPEG has no transparency: without this, a transparent picture turns black
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No image'))), type, 0.85),
  )
}
