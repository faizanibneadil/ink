import { InkWordmark } from '@/graphics/InkWordmark'

/** The admin's logo (login page). */
export const Logo = () => (
  <div
    style={{
      alignItems: 'center',
      display: 'flex',
      flexDirection: 'column',
      gap: 16,
      justifyContent: 'center',
    }}
  >
    <InkWordmark width={120} />
    <p style={{ fontSize: 10 }}>Powered by DevSlix</p>
  </div>
)
