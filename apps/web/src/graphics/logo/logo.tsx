import { getSiteSettings } from '@/utilities/getSiteSettings'

/** The admin's logo (login page): the site logo from the Settings global, if one is set, and the site name. */
export const Logo = async () => {
  const { logo } = await getSiteSettings()
  return (
    <div
      style={{
        alignItems: 'center',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        justifyContent: 'center',
      }}
    >
      {logo && (
        // eslint-disable-next-line @next/next/no-img-element -- an uploaded file of any size; next/image needs its size
        <img alt={logo.alt || 'Site Logo'} src={logo.url} style={{ height: 100, width: 100 }} />
      )}
      <h1 style={{ fontSize: 28 }}>Ink</h1>
      <p style={{ fontSize: 10 }}>Powered by DevSlix</p>
    </div>
  )
}
