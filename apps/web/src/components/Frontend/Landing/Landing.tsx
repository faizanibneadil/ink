import type { ReactNode } from 'react'

import { PlusIcon } from '@phosphor-icons/react/ssr'

import { SiteFooter } from '@/components/Frontend/SiteFooter'
import { SiteHeader } from '@/components/Frontend/SiteHeader'
import type { SiteImage } from '@/utilities/getSiteSettings'
import { cn } from '@ink/ui/lib/utils'

import { LandingNote, TakeNoteButton } from './LandingNote'

const AUDIENCES = [
  ['Students', 'Write down the lecture, keep the worked example beside it and turn the homework into a checklist.'],
  ['Teachers', 'Plan the lesson as a table, add the questions you want to ask and give the class the address to read it.'],
  ['Developers', 'Keep a command next to the reason you ran it, in a code block you can copy from later.'],
  ['Writers', 'Draft in a typeface you like to read and move paragraphs by dragging them.'],
  ['Planners', 'Pack for a trip, split the costs or run the week from one list.'],
] as const

const FEATURES = [
  ['Blocks', 'Type / on an empty line to add a heading, list, checklist, quote, code block or table.'],
  ['Code', '19 languages in colour, with line numbers and buttons to copy or download.'],
  ['Tables', 'Add rows and columns from the edge and drag a column to the width you want. A wide table scrolls inside the note.'],
  ['Formatting', 'Select words to make them bold, italic or underlined, change their colour or add a link.'],
  ['Fonts', 'Five fonts for headings and paragraphs, and a wide page for big tables and code.'],
  ['Reordering', 'Drag a block by its handle and drop it where it belongs.'],
  ['Sharing', 'In Share you choose who can read a note: only you, people with the link, or everyone.'],
  ['Phone', 'Ink opens in a phone browser too, and the text gets the full width of the screen.'],
] as const

const FAQS = [
  ['What is Ink?', 'Ink is a note editor that runs in the browser. A note is made of blocks: text, headings, lists, checklists, quotes, code and tables. You can move and change each one on its own.'],
  ['Do I need an account?', 'No. Click on the page and write. An account is for opening your notes on more than one device or giving someone the address of a note.'],
  ['Where are my notes if I am not signed in?', 'They are tied to the browser you wrote them in, and only that browser can open them. If you clear its site data, you lose access to those notes, so sign in to keep anything important.'],
  ['What happens to my notes when I sign in?', 'The notes you made in this browser move into your account. You do not have to copy anything.'],
  ['Who can read my notes?', 'A note you write without an account opens only in your browser. For a note in your account you choose in Share: only you, anyone with the link, or everyone.'],
  ['How do I show a note in search?', 'Sign in, open the note, press Share and choose Public. Give it a cover and an icon, because people see those with the title. Notes that are not public never appear in search.'],
  ['Can other people edit my note?', 'No. People you give the address to can read the note but not change it.'],
  ['Which programming languages can I use?', 'Bash, C, C++, CSS, GraphQL, HTML, Java, JavaScript, JSON, JSX, Markdown, PHP, Python, SCSS, SQL, TSX, TypeScript, XML and YAML.'],
  ['Do I have to install anything?', 'No. Ink is a website, so a recent browser on a computer, tablet or phone is enough.'],
] as const

/** An ad's place on the page. Empty until the site has an AdSense account; its label is the one Google asks for. */
const Ad = ({ className, height, width }: { className: string; height: number; width: number }) => (
  <aside
    aria-label="Advertisement"
    className={cn('text-[#5f6b64] dark:text-muted-foreground', className)}
  >
    <div className="flex max-w-full flex-col gap-1.5" style={{ width }}>
      <span className="text-xs leading-[1.3]">Advertisements</span>
      <div
        className="flex flex-col items-center justify-center bg-[#f3f5f3] text-sm dark:bg-muted"
        style={{ height }}
      >
        <span>Google ad</span>
        <span>
          {width} × {height}
        </span>
      </div>
    </div>
  </aside>
)

const Section = ({ children, id, title }: { children: ReactNode; id: string; title: string }) => (
  <section className="flex flex-col gap-[26px]" id={id}>
    <h2 className="font-heading text-[30px] leading-[1.15] font-bold tracking-[-0.015em] text-balance">
      {title}
    </h2>
    {children}
  </section>
)

const Pairs = ({ items }: { items: readonly (readonly [string, string])[] }) => (
  <dl className="flex flex-col gap-[22px]">
    {items.map(([term, text]) => (
      <div
        className="grid grid-cols-[168px_minmax(0,1fr)] gap-x-7 gap-y-1 max-[560px]:grid-cols-1"
        key={term}
      >
        <dt className="font-semibold">{term}</dt>
        <dd>{text}</dd>
      </div>
    ))}
  </dl>
)

/**
 * The landing page: an empty note in the middle, ready to write in (LandingNote.tsx), with ads on both sides, and what
 * Ink is below it. Narrower than 1041px there is no room at the sides: one ad follows the note instead.
 */
export const Landing = ({
  googleEnabled,
  logo,
}: {
  googleEnabled: boolean
  logo: SiteImage | null
}) => (
  <div className="overflow-x-clip bg-background leading-[1.6] text-forest dark:text-foreground">
    <SiteHeader googleEnabled={googleEnabled} logo={logo} next="/" />
    <div className="grid grid-cols-[minmax(0,700px)] justify-center gap-x-12 px-6 max-[760px]:px-5 min-[1041px]:grid-cols-[minmax(160px,1fr)_minmax(0,700px)_minmax(160px,1fr)]">
      <Ad className="mt-6 hidden justify-self-start min-[1041px]:block" height={600} width={160} />
      <div className="min-w-0">
        <LandingNote />
        <Ad className="flex justify-center pt-16 min-[1041px]:hidden" height={100} width={320} />
        <div className="flex flex-col gap-[72px] pt-[72px] pb-[104px]">
          <section className="flex flex-col gap-[18px]" id="about">
            <h1 className="font-heading text-[clamp(34px,3.4vw,46px)] leading-[1.1] font-bold tracking-[-0.02em] text-balance">
              Ink is a note editor that runs in your browser
            </h1>
            <p className="text-lg leading-[1.6]">
              Keep text, checklists, code and tables on one page. The blank page above is a real
              note: click it and write, no account needed. Sign in with Google and the notes from
              this browser move into your account, so you can open them on your other devices.
            </p>
          </section>
          <Section id="who" title="Who Ink is for">
            <Pairs items={AUDIENCES} />
          </Section>
          <Section id="features" title="What you can do in a note">
            <Pairs items={FEATURES} />
          </Section>
          <Section id="faqs" title="Frequently asked questions">
            <div>
              {FAQS.map(([question, answer], index) => (
                <details className="group" key={question} name="faq" open={index === 0}>
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-5 rounded-md py-1.5 font-semibold outline-none focus-visible:outline-2 focus-visible:outline-green-700 [&::-webkit-details-marker]:hidden">
                    {question}
                    <PlusIcon
                      aria-hidden="true"
                      className="size-[18px] shrink-0 transition-transform group-open:rotate-45 motion-reduce:transition-none"
                      weight="bold"
                    />
                  </summary>
                  <p className="pr-[38px] pb-[18px]">{answer}</p>
                </details>
              ))}
            </div>
          </Section>
          <TakeNoteButton />
        </div>
      </div>
      <Ad className="mt-6 hidden justify-self-end min-[1041px]:block" height={600} width={160} />
    </div>
    <SiteFooter />
  </div>
)
