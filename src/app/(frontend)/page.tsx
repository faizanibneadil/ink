import Link from 'next/link'

export default function HomePage() {
  return (
    <div className="home">
      <h1>Ink</h1>
      <Link href="/payload">Go to admin panel</Link>
    </div>
  )
}
