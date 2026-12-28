import Link from 'next/link'

import { InfoPage } from '@/components/Frontend/InfoPage'
import { pageMetadata } from '@/utilities/page-metadata'

// The logo and the Google secrets are read per request, like on the landing page
export const dynamic = 'force-dynamic'

export const metadata = pageMetadata({
  description: 'The rules for using Ink.',
  path: '/terms',
  title: 'Terms | Ink',
})

export default function TermsPage() {
  return (
    <InfoPage path="/terms" title="Terms">
      <p>Last updated: 28 December 2026</p>
      <p>
        These are the rules for using Ink, which is run by <a href="https://devslix.com">DevSlix</a>
        . By using Ink you agree to them.
      </p>

      <h2>Your notes are yours</h2>
      <p>
        You keep all rights to what you write and upload. You allow us to store it and to show it to
        the people you share it with, because Ink can’t work without that. If you make a note
        public, everyone can read it and it appears in Ink’s search.
      </p>

      <h2>What is not allowed</h2>
      <ul>
        <li>
          Anything illegal, or that breaks someone else’s rights, such as their copyright or
          privacy.
        </li>
        <li>Spam, scams, malware, or pages made to steal passwords or payment details.</li>
        <li>Threats, harassment, or sexual content involving minors.</li>
        <li>Trying to break Ink, overload it, or open notes that were not shared with you.</li>
      </ul>
      <p>We can remove a note or close an account that breaks these rules.</p>

      <h2>Sharing</h2>
      <p>
        You decide who can open your note. If you share it as Read and write, anyone who can open it
        can change or erase its text. Share a link only with people you trust with it.
      </p>

      <h2>Keep a copy of what matters</h2>
      <p>
        Ink is free and comes as it is, without a guarantee that it always works or that notes are
        never lost. Keep your own copy of anything important. As far as the law allows, we are not
        responsible for losses from using Ink.
      </p>

      <h2>Changes and contact</h2>
      <p>
        Ink and these terms can change. If the terms change, the date at the top changes too. How we
        handle your data is on the <Link href="/privacy">Privacy</Link> page. For questions, or to
        report a note, write to <a href="mailto:support@devslix.com">support@devslix.com</a>.
      </p>
    </InfoPage>
  )
}
