/* Classes the landing page's sections share. Lengths follow the window's width between a smallest and a largest size. */

/** A section's column. */
export const column = 'mx-auto w-full max-w-[1240px] px-[max(20px,4vw)]'
export const sectionSpace = 'py-[clamp(72px,9vw,128px)]'
/** Between a section's heading and what it shows. */
export const sectionGap = 'flex flex-col gap-[clamp(32px,4vw,56px)]'

/** The hero's and the closing section's heading. */
export const display =
  'font-heading text-[clamp(50px,8vw,116px)] leading-[0.93] font-bold tracking-[-0.04em] text-balance'
export const heading =
  'font-heading text-[clamp(38px,4.8vw,64px)] leading-none font-bold tracking-[-0.03em] text-balance'
export const subheading = 'font-heading text-2xl leading-[1.2] font-bold tracking-[-0.01em]'

export const focusRing =
  'outline-none focus-visible:ring-3 focus-visible:ring-green-700/60 focus-visible:ring-offset-2'

/** A small button on the landing page (sign in, log out, close). */
export const quietButton = `inline-flex min-h-11 cursor-pointer items-center rounded-[10px] px-3 font-medium whitespace-nowrap ${focusRing}`

export const signInButton = `inline-flex min-h-11 items-center gap-2.5 rounded-[10px] border border-[#747775] bg-white px-3.5 font-medium whitespace-nowrap text-[#1f1f1f] hover:bg-neutral-50 [&_svg]:size-[18px] ${focusRing}`
