const FEATURES = [
  [
    'Write more than text',
    'Headings, lists, checklists, tables, quotes and code all fit in one note. Type / on an empty line to pick a block.',
  ],
  [
    'Start without an account',
    'Open Ink and write. A note you make without signing in stays in the list of notes in this browser.',
  ],
  [
    'Share with a link',
    'Press Share to get a link to your note. You choose if other people can only read it, or write in it too.',
  ],
  [
    'Open your notes on any device',
    'Sign in with Google, and the notes you wrote in this browser move to your account.',
  ],
  [
    'Make a page of your note',
    'Signed in, you can add a cover picture and an icon to a note. Everyone who can open the note sees them.',
  ],
  [
    'Read what others made public',
    'Search the notes that people chose to make public, by the words in their titles.',
  ],
] as const

const QUESTIONS = [
  ['Is Ink free?', 'Yes. Ads on the page are there to pay for it.'],
  [
    'Do I need an account?',
    'No. You can write and share notes without one. Sign in if you want to open your notes on another device, or add a cover or an icon.',
  ],
  [
    'Who can see my note?',
    'A new note is private. In Share you can change it to Link, so anyone with the link can open it, or to Public, so it can also be found in Ink’s own search. Notes are kept out of Google and other search engines.',
  ],
  [
    'Where are my notes kept?',
    'The text is kept on Ink’s server. Without an account, the key to your note is only in the browser you wrote it in. If you clear that browser’s data you can no longer change or delete the note, so sign in first if you want to keep it.',
  ],
  [
    'Can two people write in the same note?',
    'Yes, if you share it as Read and write. You don’t see each other typing. If the note was changed somewhere else, Ink asks which version to keep.',
  ],
  [
    'How do I delete a note?',
    'Open the sidebar and press the delete icon next to the note. It is deleted right away and can’t be brought back.',
  ],
] as const

const heading = 'font-heading text-[28px] leading-tight font-bold tracking-[-0.02em] text-balance'

/** Under the landing page's note: what Ink does, and common questions. Google wants text on a page that has ads. */
export const LandingInfo = () => (
  <div className="flex flex-col gap-14 border-t border-border pt-12 pb-14">
    <section aria-labelledby="features" className="flex flex-col gap-6">
      <h2 className={heading} id="features">
        What you can do with Ink
      </h2>
      <div className="grid gap-x-10 gap-y-7 min-[621px]:grid-cols-2">
        {FEATURES.map(([title, text]) => (
          <div key={title}>
            <h3 className="font-semibold">{title}</h3>
            <p className="mt-1 text-[#5f6b64] dark:text-muted-foreground">{text}</p>
          </div>
        ))}
      </div>
    </section>
    <section aria-labelledby="questions" className="flex flex-col gap-6">
      <h2 className={heading} id="questions">
        Questions
      </h2>
      {QUESTIONS.map(([question, answer]) => (
        <div key={question}>
          <h3 className="font-semibold">{question}</h3>
          <p className="mt-1 text-[#5f6b64] dark:text-muted-foreground">{answer}</p>
        </div>
      ))}
    </section>
  </div>
)
