import Link from 'next/link'

export const SiteFooter = () => (
  <footer className="mx-auto flex w-full max-w-[700px] flex-wrap items-center justify-between gap-x-8 px-6 pb-7 text-[#5f6b64] dark:text-muted-foreground">
    <span>Ink, powered by DevSlix</span>
    <Link className="flex min-h-11 items-center hover:underline" href="/login">
      Log in with a password
    </Link>
  </footer>
)
