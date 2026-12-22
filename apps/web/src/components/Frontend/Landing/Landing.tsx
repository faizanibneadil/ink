import type { ReactNode } from 'react'

import { DotsSixVerticalIcon, NotePencilIcon, PlusIcon } from '@phosphor-icons/react/ssr'
import Link from 'next/link'

// The note fonts (@ink/editor's NOTE_FONTS), for the example notes; the editor brings its own when it loads
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource-variable/lora'
import '@fontsource-variable/merriweather'
import '@fontsource-variable/space-grotesk'

import { cn } from '@ink/ui/lib/utils'

import type { SiteImage } from '@/utilities/getSiteSettings'

import { AudienceDemo, BlockDemo, FontDemo } from './Demos'
import {
  GoogleEnabled,
  LandingAccount,
  LandingNote,
  NotePlace,
  TakeNoteButton,
} from './LandingNote'
import { Check, Highlight, PythonBlock, SearchLoop, Table } from './samples'
import { column, display, focusRing, heading, sectionGap, sectionSpace, subheading } from './styles'

const SECTIONS = [
  { href: '#who', label: "Who it's for" },
  { href: '#features', label: 'Features' },
  { href: '#faqs', label: 'FAQs' },
]

const STEPS = [
  {
    text: 'Press the button on this page and an empty note opens right here. There is no form to fill in first.',
    title: 'Take a note',
  },
  {
    text: 'Add headings, lists, code and tables as you need them. The note belongs to this browser and nobody else can open it.',
    title: 'Build it up',
  },
  {
    text: 'Sign in with Google and the notes from this browser move into your account, so you can open them on your other devices.',
    title: 'Take it with you',
  },
]

const FAQS = [
  {
    answer:
      'Ink is a note editor that runs in the browser. A note is made of blocks: text, headings, lists, checklists, quotes, code and tables. You can move and change each one on its own.',
    question: 'What is Ink?',
  },
  {
    answer:
      'No. Press Take a note and write. An account is for opening your notes on more than one device or giving someone the address of a note.',
    question: 'Do I need an account?',
  },
  {
    answer:
      'They are tied to the browser you wrote them in, and only that browser can open them. If you clear its site data, you lose access to those notes, so sign in to keep anything important.',
    question: 'Where are my notes if I am not signed in?',
  },
  {
    answer:
      'The notes you made in this browser move into your account. You do not have to copy anything.',
    question: 'What happens to my notes when I sign in?',
  },
  {
    answer:
      'A note you write without an account opens only in your browser. A note in your account can be read by anyone who has its address, so do not keep passwords or private details in it.',
    question: 'Who can read my notes?',
  },
  {
    answer: 'No. People you give the address to can read the note but not change it.',
    question: 'Can other people edit my note?',
  },
  {
    answer:
      'Bash, C, C++, CSS, GraphQL, HTML, Java, JavaScript, JSON, JSX, Markdown, PHP, Python, SCSS, SQL, TSX, TypeScript, XML and YAML.',
    question: 'Which programming languages can I use?',
  },
  {
    answer: 'No. Ink is a website, so a recent browser on a computer, tablet or phone is enough.',
    question: 'Do I have to install anything?',
  },
]

const sideNote =
  'absolute top-[54px] h-[560px] w-[min(380px,70vw)] overflow-hidden rounded-[14px] pt-[30px] text-left leading-normal shadow-[0_16px_40px_-16px_rgb(6_35_21/0.4)]'
// Their text shows only where there is room next to the window
const sideNoteText = 'hidden flex-col gap-6 min-[1001px]:flex'

/** The app's window in the hero, until a note is opened there. A picture of the workspace, not the workspace. */
const SampleWindow = () => (
  <div className="flex h-[560px] overflow-hidden bg-white text-left text-neutral-950">
    <div
      aria-hidden="true"
      className="hidden w-[216px] shrink-0 flex-col gap-1 bg-[#f6f8f6] px-3 py-[18px] min-[821px]:flex"
    >
      <span className="px-2.5 pb-3.5 font-heading text-2xl leading-none font-bold">Ink</span>
      <span className="flex items-center gap-2.5 px-2.5 py-2">
        <NotePencilIcon className="size-[18px]" />
        New
      </span>
      <span className="px-2.5 pt-[18px] pb-1 text-neutral-600">Notes</span>
      {['Binary search', 'Lesson: fractions', 'Trip to Hunza', 'Essay draft'].map(
        (title, index) => (
          <span
            className={cn('truncate rounded-[9px] px-2.5 py-2', index === 0 && 'bg-[#e4e9e5]')}
            key={title}
          >
            {title}
          </span>
        ),
      )}
    </div>
    <div className="flex min-w-0 flex-1 flex-col gap-3.5 px-[clamp(20px,4vw,52px)] pt-[clamp(26px,3.4vw,44px)]">
      <p className={heading}>Binary search</p>
      <p>
        Halve a sorted list until one item is left.{' '}
        <Highlight>Twenty steps are enough for a million items.</Highlight>
      </p>
      <div>
        <Check checked>Sort the list first</Check>
        <Check>Drop the half that can&apos;t match</Check>
      </div>
      <SearchLoop />
    </div>
  </div>
)

const Hero = ({ logo }: { logo: SiteImage | null }) => (
  <header className="relative overflow-hidden bg-mint">
    <nav
      aria-label="Main"
      className={cn(column, 'flex flex-wrap items-center justify-between gap-x-7 gap-y-1 py-4')}
    >
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element -- an uploaded file of any size; next/image needs its size
        <img
          alt={logo.alt || 'Ink'}
          className="h-9 w-auto max-w-40 object-contain"
          src={logo.url}
        />
      ) : (
        <span className="font-heading text-[34px] leading-none font-bold tracking-[-0.02em]">
          Ink
        </span>
      )}
      <div className="order-3 flex basis-full items-center justify-between gap-[clamp(16px,2.4vw,32px)] min-[701px]:order-none min-[701px]:ml-auto min-[701px]:basis-auto">
        {SECTIONS.map(({ href, label }) => (
          <a
            className={cn('flex min-h-11 items-center font-medium hover:underline', focusRing)}
            href={href}
            key={href}
          >
            {label}
          </a>
        ))}
      </div>
      <LandingAccount />
    </nav>
    <div className="flex flex-col items-center gap-6 px-5 pt-[clamp(36px,4.6vw,68px)] text-center">
      <h1 className={cn(display, 'max-w-[10.5em]')}>Keep notes, code and tables on one page</h1>
      <p className="max-w-[52ch] text-balance">
        Ink is a note editor that runs in your browser. Use it for lectures, lesson plans, code
        notes and drafts, with no account needed.
      </p>
      <TakeNoteButton className="bg-green-700 text-white" place="hero" />
    </div>
    <div className="relative mx-auto mt-[clamp(44px,5vw,72px)] max-w-[1240px] px-3">
      <div
        aria-hidden="true"
        className={cn(sideNote, '-left-3 -rotate-6 bg-lemon pr-[185px] pl-7')}
        style={{ fontFamily: "'Lora Variable', serif" }}
      >
        <div className={sideNoteText}>
          <span className="text-2xl leading-[1.2] font-semibold">Trip to Hunza</span>
          <span>Warm jacket</span>
          <span>Power bank</span>
          <span>Bus tickets</span>
          <span>Call the guest house</span>
        </div>
      </div>
      <div
        aria-hidden="true"
        className={cn(sideNote, '-right-3 rotate-6 bg-green-700 pr-4 pl-[212px] text-white')}
        style={{ fontFamily: "'Space Grotesk Variable', sans-serif" }}
      >
        <div className={sideNoteText}>
          <span className="text-2xl leading-[1.2] font-semibold">Lesson: fractions</span>
          <span>Fold the paper in half</span>
          <span>Name each part</span>
          <span>Compare a third and a quarter</span>
        </div>
      </div>
      <div className="relative mx-auto max-w-[860px] overflow-hidden rounded-t-2xl shadow-[0_-6px_60px_-8px_rgb(6_35_21/0.38)]">
        <NotePlace place="hero">
          <SampleWindow />
        </NotePlace>
      </div>
    </div>
  </header>
)

const Tile = ({
  children,
  className,
  text,
  title,
}: {
  children: ReactNode
  className: string
  text: string
  title: string
}) => (
  <div
    className={cn(
      'flex min-w-0 flex-col justify-between gap-7 rounded-[20px] p-[clamp(22px,2.8vw,36px)] text-neutral-950',
      className,
    )}
  >
    <div className="flex flex-col gap-2.5">
      <h3 className={subheading}>{title}</h3>
      <p className="max-w-[58ch]">{text}</p>
    </div>
    {children}
  </div>
)

const wideTile = 'flex-[1.7_1_min(560px,100%)] bg-mist'
const narrowTile = 'flex-[1_1_min(340px,100%)]'
const thirdTile = 'flex-[1_1_min(300px,100%)]'
const tileRow = 'flex flex-wrap gap-5'

/** The formatting toolbar over a selection. A picture: its letters do nothing. */
const FormatSample = () => (
  <div className="flex flex-col gap-3">
    <p className={subheading}>Inside the cell</p>
    <div
      aria-hidden="true"
      className="flex self-start rounded-[10px] bg-white px-2 py-1 shadow-[0_10px_26px_-10px_rgb(6_35_21/0.4)] *:grid *:h-9 *:min-w-8 *:place-items-center"
    >
      <span className="font-semibold">B</span>
      <span className="italic">I</span>
      <span className="underline">U</span>
      <span className="line-through">S</span>
      <span>
        <span className="border-b-4 border-green-700 px-2">A</span>
      </span>
      <span>Link</span>
    </div>
    <p>
      The mitochondria <span className="bg-[#b4d5fe]">release energy from food</span>, and the cell
      spends it.
    </p>
  </div>
)

const DragSample = () => (
  <div className="flex flex-col gap-2">
    {['Introduction', 'Conclusion', 'Results'].map((title) => (
      <div
        className={cn(
          'flex items-center gap-3 rounded-[10px] bg-white px-3.5 py-3',
          title === 'Conclusion' &&
            'translate-x-3.5 -rotate-2 shadow-[0_14px_28px_-10px_rgb(6_35_21/0.45)]',
        )}
        key={title}
      >
        <DotsSixVerticalIcon aria-hidden="true" className="size-[18px] text-neutral-500" />
        {title}
      </div>
    ))}
  </div>
)

const Features = () => (
  <section className={cn(column, sectionSpace, sectionGap)} id="features">
    <h2 className={cn(heading, 'max-w-[15ch]')}>What you can do in a note</h2>
    <div className="flex flex-col gap-5">
      <div className={tileRow}>
        <Tile
          className={wideTile}
          text="Pick from 19 languages, including Python, JavaScript, SQL and C++. Each block has line numbers, and one click copies or downloads the code."
          title="Write code that stays readable"
        >
          <PythonBlock />
        </Tile>
        <Tile
          className={cn(narrowTile, 'bg-mint')}
          text="Select any words to make them bold, italic or underlined, change their colour, or turn them into a link."
          title="Format as you read back"
        >
          <FormatSample />
        </Tile>
      </div>
      <div className={tileRow}>
        <Tile
          className={cn(narrowTile, 'bg-lemon')}
          text="Five fonts for headings and paragraphs, and a wide page when a table or code needs the room. Try one here."
          title="Choose how it reads"
        >
          <FontDemo />
        </Tile>
        <Tile
          className={wideTile}
          text="Add rows and columns from the edge of the table and drag a column to the width you want. A wide table scrolls inside the note, so the text around it stays put."
          title="Lay facts out in a table"
        >
          <Table
            label="Sorting algorithms compared"
            rows={[
              ['Sort', 'Average time', 'Extra memory', 'Keeps ties in order'],
              ['Merge sort', 'n log n', 'n', 'Yes'],
              ['Quicksort', 'n log n', 'log n', 'No'],
              ['Heapsort', 'n log n', '1', 'No'],
              ['Insertion sort', 'n²', '1', 'Yes'],
              ['Selection sort', 'n²', '1', 'No'],
              ['Bubble sort', 'n²', '1', 'Yes'],
            ]}
          />
        </Tile>
      </div>
      <div className={tileRow}>
        <Tile
          className={cn(thirdTile, 'bg-mist')}
          text="Drag a block by its handle and drop it where it belongs."
          title="Reorder without cutting and pasting"
        >
          <DragSample />
        </Tile>
        <Tile
          className={cn(thirdTile, 'bg-green-700 text-white')}
          text="A note takes its address from its title. When it is in your account, anyone with the address can read it."
          title="Give people a link to read"
        >
          <div className="flex flex-col gap-3.5">
            <p className={subheading}>Week 6 reading</p>
            <p className="rounded-full bg-white px-[18px] py-[11px] wrap-anywhere text-neutral-950">
              ink.devslix.com/<b className="font-semibold">week-6-reading</b>
            </p>
          </div>
        </Tile>
        <Tile
          className={cn(thirdTile, 'bg-mint pb-0')}
          text="Ink opens in a phone browser too, and the text gets the full width of the screen."
          title="Write from your phone"
        >
          <div className="mx-auto flex h-[200px] w-[210px] flex-col gap-1 overflow-hidden rounded-t-[30px] border-8 border-b-0 border-forest bg-white px-4 pt-6">
            <p className={subheading}>Groceries</p>
            <Check checked>Lentils</Check>
            <Check>Green chillies</Check>
            <Check>Yoghurt</Check>
          </div>
        </Tile>
      </div>
    </div>
  </section>
)

const Faqs = () => (
  <section className="bg-mint" id="faqs">
    <div
      className={cn(
        column,
        sectionSpace,
        'flex flex-wrap items-start gap-x-[clamp(40px,6vw,88px)] gap-y-9',
      )}
    >
      <h2 className={cn(heading, 'max-w-[9ch] flex-[1_1_min(300px,100%)]')}>
        Frequently asked questions
      </h2>
      <div className="min-w-0 flex-[1.9_1_min(520px,100%)] border-t-2 border-forest">
        {FAQS.map(({ answer, question }, index) => (
          <details
            className="group/faq border-b border-[#8fb79b]"
            key={question}
            name="faq"
            open={index === 0}
          >
            <summary
              className={cn(
                subheading,
                focusRing,
                'flex min-h-11 cursor-pointer list-none items-center justify-between gap-5 py-4 [&::-webkit-details-marker]:hidden',
              )}
            >
              {question}
              <PlusIcon
                aria-hidden="true"
                className="size-5 shrink-0 transition-transform group-open/faq:rotate-45 motion-reduce:transition-none"
              />
            </summary>
            <p className="max-w-[64ch] pr-10 pb-6">{answer}</p>
          </details>
        ))}
      </div>
    </div>
  </section>
)

/**
 * The landing page, at `/`: what Ink is, who it is for, what a note can do, and questions. "Take a note" opens a real
 * note on the page itself (LandingNote). Its colours are its own, the same whatever the site's theme.
 */
export const Landing = ({
  googleEnabled,
  logo,
}: {
  googleEnabled: boolean
  logo: SiteImage | null
}) => (
  <GoogleEnabled value={googleEnabled}>
    <LandingNote>
      <div className="bg-white text-base leading-[1.6] text-forest">
        <Hero logo={logo} />

        <section className={cn(column, sectionSpace, sectionGap)}>
          <div className="flex flex-wrap items-end justify-between gap-x-14 gap-y-6">
            <h2 className={cn(heading, 'max-w-[13ch] flex-[1_1_min(520px,100%)]')}>
              Ink builds a note out of blocks
            </h2>
            <p className="min-w-0 flex-[0_1_460px]">
              A paragraph is a block. So is a heading, a checklist, a table or a piece of code. Type
              / on an empty line, pick a block and keep writing. Your explanation, your example and
              your to-do list stay in the same note.
            </p>
          </div>
          <BlockDemo />
        </section>

        <section className="bg-forest text-white" id="who">
          <div className={cn(column, sectionSpace, sectionGap)}>
            <h2 className={cn(heading, 'max-w-[16ch]')}>Who gets the most out of Ink</h2>
            <AudienceDemo />
          </div>
        </section>

        <Features />

        <section className={cn(column, sectionGap, 'pb-[clamp(72px,9vw,128px)]')}>
          <h2 className={cn(heading, 'max-w-[16ch]')}>Start now, sign in later</h2>
          <ol className="flex flex-wrap gap-x-10 gap-y-8">
            {STEPS.map(({ text, title }) => (
              <li
                className="flex min-w-0 flex-[1_1_min(280px,100%)] flex-col gap-2.5 border-t-[3px] border-green-700 pt-[18px]"
                key={title}
              >
                <h3 className={subheading}>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <Faqs />

        <section className="bg-green-700 text-white">
          <div className={cn(column, 'flex min-h-[700px] flex-col justify-center py-[70px]')}>
            <NotePlace
              className="mx-auto w-full max-w-[880px] rounded-2xl shadow-[0_24px_60px_-16px_rgb(6_35_21/0.6)]"
              place="cta"
            >
              <div className="flex flex-col items-center gap-8 text-center">
                <h2 className={cn(display, 'max-w-[9em]')}>
                  Write the first line of your next note
                </h2>
                <TakeNoteButton className="bg-lemon text-forest" place="cta" />
              </div>
            </NotePlace>
          </div>
        </section>

        <footer className="bg-forest text-white">
          <div
            className={cn(
              column,
              'flex flex-wrap items-center justify-between gap-x-8 gap-y-2 py-7',
            )}
          >
            <span>Ink, powered by DevSlix</span>
            <div className="flex flex-wrap gap-x-7 gap-y-1 [&>a]:flex [&>a]:min-h-11 [&>a]:items-center [&>a]:underline">
              {SECTIONS.map(({ href, label }) => (
                <a className={focusRing} href={href} key={href}>
                  {label}
                </a>
              ))}
              <Link className={focusRing} href="/login">
                Log in with a password
              </Link>
            </div>
          </div>
        </footer>
      </div>
    </LandingNote>
  </GoogleEnabled>
)
