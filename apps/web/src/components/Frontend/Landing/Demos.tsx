'use client'
import { type ReactNode, useState } from 'react'

import { NOTE_FONTS } from '@ink/editor'
import { cn } from '@ink/ui/lib/utils'

import { Bullets, Check, Code, Highlight, Quote, SearchStep, Table } from './samples'
import { focusRing, heading, subheading } from './styles'

/* The landing page's examples the visitor can switch: the block menu, who Ink is for, and the fonts. */

const STEPS = [
  'Sort the list first',
  'Compare with the middle item',
  "Drop the half that can't match",
  'Repeat',
]

const BLOCKS: { content: ReactNode; mark: string; name: string }[] = [
  {
    content: <p className={subheading}>Compare with the middle item</p>,
    mark: 'H1',
    name: 'Heading',
  },
  { content: <Bullets items={STEPS} />, mark: '•', name: 'Bullet list' },
  {
    content: (
      <div>
        {STEPS.map((step, index) => (
          <Check checked={index < 2} key={step}>
            {step}
          </Check>
        ))}
      </div>
    ),
    mark: '[x]',
    name: 'Check list',
  },
  {
    content: <Quote>Compare with the middle item, then forget the half that cannot match.</Quote>,
    mark: '"',
    name: 'Quote',
  },
  { content: <SearchStep />, mark: '</>', name: 'Code block' },
  {
    content: (
      <Table
        label="Items and steps"
        rows={[
          ['Items', 'Steps'],
          ['1,000', '10'],
          ['1,000,000', '20'],
        ]}
      />
    ),
    mark: '#',
    name: 'Table',
  },
]

/** A note next to the block menu: picking a block shows the same text as that block. */
export const BlockDemo = () => {
  const [picked, setPicked] = useState('Check list')
  return (
    <div className="flex flex-wrap items-center justify-center gap-6 rounded-3xl bg-mist p-[clamp(16px,4vw,56px)]">
      <div className="flex max-w-[640px] min-w-0 flex-[1_1_min(420px,100%)] flex-col gap-2.5 rounded-[14px] bg-white p-[clamp(22px,3vw,40px)] text-neutral-950">
        <h3 className={subheading}>Binary search</h3>
        <p>Halve a sorted list until one item is left.</p>
        <div className="flex min-h-[190px] flex-col justify-center">
          {BLOCKS.find(({ name }) => name === picked)?.content}
        </div>
        <p aria-hidden="true" className="flex items-center gap-[3px]">
          /
          <span className="h-[22px] w-0.5 bg-green-700" />
        </p>
      </div>
      <div
        aria-label="Choose a block to see it in the note"
        className="flex min-w-0 flex-[0_1_280px] flex-col gap-0.5 rounded-[14px] bg-white p-2 shadow-[0_14px_36px_-14px_rgb(6_35_21/0.35)]"
        role="group"
      >
        {BLOCKS.map(({ mark, name }) => (
          <button
            aria-pressed={name === picked}
            className={cn(
              'flex min-h-12 cursor-pointer items-center gap-3.5 rounded-[9px] px-3 text-left font-medium hover:bg-mist aria-pressed:bg-mint',
              focusRing,
            )}
            key={name}
            onClick={() => setPicked(name)}
            type="button"
          >
            <span aria-hidden="true" className="w-8 font-mono text-green-800">
              {mark}
            </span>
            {name}
          </button>
        ))}
      </div>
    </div>
  )
}

const fontOf = (label: (typeof NOTE_FONTS)[number]['label']) =>
  NOTE_FONTS.find((font) => font.label === label)?.family

const Sheet = ({
  children,
  font,
  title,
}: {
  children: ReactNode
  font?: string
  title: string
}) => (
  <div
    className="flex min-h-[530px] flex-col gap-4 rounded-2xl bg-white p-[clamp(22px,3.4vw,44px)] text-neutral-950"
    style={{ fontFamily: font }}
  >
    <h3 className="text-2xl leading-[1.2] font-bold">{title}</h3>
    {children}
  </div>
)

const PEOPLE: { name: string; note: ReactNode; text: string }[] = [
  {
    name: 'Students',
    note: (
      <Sheet title="Physics: free fall">
        <p>
          Without air, a stone and a feather fall at the same rate.{' '}
          <Highlight>The mass cancels out.</Highlight>
        </p>
        <Table
          label="Speed and distance of a falling stone"
          rows={[
            ['Time', 'Speed', 'Distance'],
            ['1 s', '9.8 m/s', '4.9 m'],
            ['2 s', '19.6 m/s', '19.6 m'],
            ['3 s', '29.4 m/s', '44.1 m'],
          ]}
        />
        <p>Double the time and the distance grows four times.</p>
        <div>
          <Check checked>Problems 4 to 9</Check>
          <Check>Ask about air resistance</Check>
        </div>
      </Sheet>
    ),
    text: 'Write down the lecture, keep the worked example beside it and turn the homework into a checklist. Before the exam, everything on a topic is in one note.',
  },
  {
    name: 'Teachers',
    note: (
      <Sheet font={fontOf('Space Grotesk')} title="Lesson: fractions">
        <Table
          label="Lesson plan"
          rows={[
            ['Minutes', 'Activity', 'Bring'],
            ['10', 'Fold paper into halves and quarters', 'Paper strips'],
            ['20', 'Compare a third and a quarter', 'Number line'],
            ['10', 'Exit question', 'Cards'],
          ]}
        />
        <p className="font-bold">Questions to ask</p>
        <Bullets
          items={[
            'Which is larger, 1/3 or 1/4? How do you know?',
            'Where does 3/4 go on the line?',
          ]}
        />
      </Sheet>
    ),
    text: 'Plan the lesson as a table, add the questions you want to ask, and give the class the address of the note so they can read it.',
  },
  {
    name: 'Developers',
    note: (
      <Sheet title="Undo the last commit">
        <p>Keeps the changes in the working folder. Only for commits that are not pushed yet.</p>
        <Code>{'git reset --soft HEAD~1\ngit status'}</Code>
        <p>
          Already pushed? <Highlight>Use revert instead</Highlight>, so nobody else loses history.
        </p>
        <Code>git revert HEAD</Code>
      </Sheet>
    ),
    text: 'Keep a command next to the reason you ran it. Code blocks colour 19 languages, show line numbers, and have buttons to copy or download the code.',
  },
  {
    name: 'Writers',
    note: (
      <Sheet font={fontOf('Lora')} title="The last bus">
        <p>
          The driver had stopped counting the passengers years ago. That night there were two: a man
          with a cake box on his knees, and me.
        </p>
        <p>Nobody spoke until the bridge.</p>
        <Quote>Cut from page one: the rain. Everyone starts with rain.</Quote>
        <div>
          <Check>Decide what is in the box</Check>
          <Check checked>Read it aloud</Check>
        </div>
      </Sheet>
    ),
    text: 'Draft in a typeface you like to read, move paragraphs by dragging them, and keep the cut lines at the bottom of the same note.',
  },
  {
    name: 'Planners',
    note: (
      <Sheet font={fontOf('Merriweather')} title="Trip to Hunza">
        <div>
          <Check checked>Book the guest house</Check>
          <Check checked>Warm jacket and power bank</Check>
          <Check>Bus tickets</Check>
          <Check>Download the map</Check>
        </div>
        <Table
          label="Plan for each day"
          rows={[
            ['Day', 'Plan'],
            ['Friday', 'Bus to Gilgit'],
            ['Saturday', 'Karimabad and Baltit Fort'],
            ['Sunday', 'Attabad Lake'],
          ]}
        />
      </Sheet>
    ),
    text: 'Pack for a trip, split the costs or run the week from one list. Open Ink, write it down and tick things off as you go.',
  },
]

/** Who Ink is for: each kind of person with a note of theirs. */
export const AudienceDemo = () => {
  const [picked, setPicked] = useState(PEOPLE[0].name)
  const person = PEOPLE.find(({ name }) => name === picked)!
  return (
    <div className="flex flex-wrap items-start gap-x-[clamp(40px,6vw,88px)] gap-y-9">
      <div
        aria-label="Choose who you are"
        className="flex min-w-0 flex-[1_1_min(300px,100%)] flex-col"
        role="group"
      >
        {PEOPLE.map(({ name }) => (
          <button
            aria-pressed={name === picked}
            className={cn(
              heading,
              'cursor-pointer border-b border-[#3a5547] py-4 text-left text-[#a9c4b3] outline-none hover:text-white focus-visible:text-white focus-visible:underline aria-pressed:text-lemon',
            )}
            key={name}
            onClick={() => setPicked(name)}
            type="button"
          >
            {name}
          </button>
        ))}
      </div>
      <div className="flex min-w-0 flex-[1.7_1_min(520px,100%)] flex-col gap-6" key={person.name}>
        <p className="max-w-[62ch]">{person.text}</p>
        {person.note}
      </div>
    </div>
  )
}

/** The note fonts, tried on a line of text. */
export const FontDemo = () => {
  const [picked, setPicked] = useState<string>(fontOf('Lora')!)
  return (
    <div className="flex flex-col gap-3.5">
      <div aria-label="Font" className="flex flex-col" role="group">
        {NOTE_FONTS.map(({ family, label }) => (
          <button
            aria-pressed={family === picked}
            className={cn(
              'group/font flex min-h-12 cursor-pointer items-center justify-between border-t border-[#c9ad2c] py-2.5 text-left text-2xl leading-[1.2]',
              focusRing,
            )}
            key={family}
            onClick={() => setPicked(family)}
            style={{ fontFamily: family }}
            type="button"
          >
            {label}
            <span
              aria-hidden="true"
              className="size-3 rounded-full group-aria-pressed/font:bg-forest"
            />
          </button>
        ))}
      </div>
      <p className="rounded-xl bg-white px-5 py-[18px]" style={{ fontFamily: picked }}>
        A good example does more than a definition.
      </p>
    </div>
  )
}
