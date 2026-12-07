import Link from 'next/link'

import { Workspace } from '@/components/Frontend/Workspace'

export default function HomePage() {
  return (
    <Workspace>
      <div className="home">
        <h1>Ink</h1>
        <Link href="/payload">Go to admin panel</Link>
      </div>
    </Workspace>
  )
}
