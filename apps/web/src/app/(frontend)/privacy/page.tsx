import Link from 'next/link'

import { InfoPage } from '@/components/Frontend/InfoPage'
import { pageMetadata } from '@/utilities/page-metadata'

// The logo and the Google secrets are read per request, like on the landing page
export const dynamic = 'force-dynamic'

export const metadata = pageMetadata({
  description: 'What Ink stores, who can see it, and how cookies and ads work on Ink.',
  path: '/privacy',
  title: 'Privacy | Ink',
})

/**
 * Keep this true: change it with what the site stores (collections, cookies, browser storage) and who gets it. What it must say
 * about ads: support.google.com/adsense/answer/1348695
 */
export default function PrivacyPage() {
  return (
    <InfoPage path="/privacy" title="Privacy">
      <p>Last updated: 28 December 2026</p>
      <p>
        This page says what Ink stores, why, and who can see it. Ink is run by{' '}
        <a href="https://devslix.com">DevSlix</a>.
      </p>

      <h2>Your notes</h2>
      <ul>
        <li>
          The text of your notes is stored on Ink’s servers.
        </li>
        <li>
          A new note is private. A Link note can be opened by anyone who has its link. Ink
          tells search engines such as Google not to show any note.
        </li>
        <li>
          Notes are not end-to-end encrypted. The people who run Ink are able to open them, for
          example to fix a problem or to remove a note that breaks the{' '}
          <Link href="/terms">Terms</Link>.
        </li>
        <li>
          An uploaded picture can be opened by anyone who has the picture’s own address, also when
          its note is private.
        </li>
      </ul>

      <h2>Your account</h2>
      <p>
        You can use Ink without an account. If you sign in with Google, we get your name, your email
        address and your Google account ID from Google, and store them to sign you in and to keep
        your notes in your account. We don’t get your Google password.
      </p>

      <h2>Cookies and browser storage</h2>
      <ul>
        <li>
          A cookie keeps you signed in for up to 30 days. While you sign in with Google, a few more
          exist for up to ten minutes.
        </li>
        <li>
          Without an account, your browser stores the list of your notes and the key to each one.
          Your browser also remembers the theme you picked and the note open on the home page.
        </li>
        <li>
          If you are signed out while writing, your browser keeps the text that couldn’t be saved
          until you sign in again.
        </li>
      </ul>

      <h2>Ads</h2>
      <p>Ink has places on its pages for ads from Google AdSense. When ads are shown there:</p>
      <ul>
        <li>
          Third-party vendors, including Google, use cookies to serve ads based on your earlier
          visits to Ink or to other websites.
        </li>
        <li>
          Google’s advertising cookies let Google and its partners serve ads to you based on your
          visits to Ink and other sites on the internet.
        </li>
        <li>
          You can turn off personalized ads in{' '}
          <a href="https://www.google.com/settings/ads">Google’s Ads Settings</a>. You can also opt
          out of other vendors’ cookies for personalized ads at{' '}
          <a href="https://www.aboutads.info/choices/">aboutads.info</a>.
        </li>
        <li>
          Read{' '}
          <a href="https://policies.google.com/technologies/partner-sites">
            how Google uses information from sites that use its services
          </a>
          .
        </li>
      </ul>

      <h2>Companies that handle data for Ink</h2>
      <ul>
        <li>
          Cloudflare hosts Ink and its database. It also keeps logs of requests to the site, with
          technical details such as the address opened, the browser and the IP address.
        </li>
        <li>Google handles signing in, and the ads described above.</li>
      </ul>
      <p>We don’t sell your notes.</p>

      <h2>Deleting your data</h2>
      <p>
        You can delete a note in the sidebar. It is removed from Ink’s server right away and can’t
        be brought back. Pictures you uploaded are not deleted with the note. To have a picture or
        your account deleted, contact us.
      </p>
      <p>
        A note made without an account can only be deleted from the browser it was written in. If
        you cleared that browser’s data, contact us with the note’s link.
      </p>

      <h2>Changes and contact</h2>
      <p>
        If this page changes, the date at the top changes too. For questions about your data, write
        to <a href="mailto:support@devslix.com">support@devslix.com</a>.
      </p>
    </InfoPage>
  )
}
