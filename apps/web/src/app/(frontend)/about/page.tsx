import Link from 'next/link'

import { InfoPage } from '@/components/Frontend/InfoPage'
import { pageMetadata } from '@/utilities/page-metadata'

// The logo and the Google secrets are read per request, like on the landing page
export const dynamic = 'force-dynamic'

export const metadata = pageMetadata({
  description: 'What Ink is, who makes it and how it is paid for.',
  path: '/about',
  title: 'About | Ink',
})

export default function AboutPage() {
  return (
    <InfoPage path="/about" title="About Ink">
      <p>
        Ink is a note editor that runs in your browser. Open <Link href="/">the home page</Link> and
        there is an empty note, ready to write in. You don’t have to sign up or install anything.
      </p>
      <h2>What people use it for</h2>
      <p>
        Class notes, to-do lists, meeting points, code snippets, and drafts to show someone. One
        note can hold text, checklists, tables and code together.
      </p>
      <h2>Sharing</h2>
      <p>
        Every note starts private. You can share it with a link, or make it public so that others
        find it in <Link href="/search">the search</Link>. You also choose if other people may only
        read it, or write in it too.
      </p>
      <h2>Who makes Ink</h2>
      <p>
        Ink is made by <a href="https://devslix.com">DevSlix</a>. It is free to use, and ads are
        there to pay for it. How Ink handles your data is on the{' '}
        <Link href="/privacy">Privacy</Link> page, and the rules for using it are in the{' '}
        <Link href="/terms">Terms</Link>.
      </p>
      <h2>Contact</h2>
      <p>
        For questions, or to report a public note, write to{' '}
        <a href="mailto:support@devslix.com">support@devslix.com</a>.
      </p>
    </InfoPage>
  )
}
