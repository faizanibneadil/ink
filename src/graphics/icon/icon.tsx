import { getSiteSettings } from '@/utilities/getSiteSettings'

/** The admin's icon (top of the nav): the site icon from the Settings global, if one is set. */
export const Icon = async () => {
  const { icon } = await getSiteSettings()
  if (!icon) return null
  // eslint-disable-next-line @next/next/no-img-element -- an uploaded file of any size; next/image needs its size
  return <img alt={icon.alt || 'Site Icon'} src={icon.url} style={{ height: 20, width: 20 }} />
}
