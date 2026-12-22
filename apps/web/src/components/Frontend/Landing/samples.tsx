import type { ReactNode } from 'react'

import { cn } from '@ink/ui/lib/utils'

/* Pieces of the example notes drawn on the landing page. Always light, like the paper they stand for. */

const Keyword = ({ children }: { children: string }) => (
  <span className="text-[#b31d28]">{children}</span>
)
const NumberToken = ({ children }: { children: string }) => (
  <span className="text-[#005cc5]">{children}</span>
)

export const Highlight = ({ children }: { children: string }) => (
  <span className="bg-lemon">{children}</span>
)

export const Code = ({ children }: { children: ReactNode }) => (
  <pre
    aria-label="Code example"
    className="shrink-0 overflow-x-auto rounded-xl border border-neutral-300 bg-white px-5 py-[18px] font-mono text-base leading-[1.65]"
    tabIndex={0}
  >
    {children}
  </pre>
)

export const Check = ({ checked = false, children }: { checked?: boolean; children: string }) => (
  <label className="flex min-h-11 cursor-pointer items-center gap-3">
    <input
      className="size-[18px] shrink-0 accent-green-700"
      defaultChecked={checked}
      type="checkbox"
    />
    {children}
  </label>
)

export const Bullets = ({ items }: { items: string[] }) => (
  <ul className="flex list-disc flex-col gap-2 pl-[22px]">
    {items.map((item) => (
      <li key={item}>{item}</li>
    ))}
  </ul>
)

export const Quote = ({ children }: { children: string }) => (
  <blockquote className="border-l-2 border-neutral-500 py-1 pl-[18px] text-neutral-700">
    {children}
  </blockquote>
)

/** A table whose first row is its header. It scrolls sideways in its own box. */
export const Table = ({ label, rows }: { label: string; rows: string[][] }) => {
  const [head, ...body] = rows
  const cell = 'border border-neutral-300 px-3.5 py-2.5 align-top'
  return (
    <div aria-label={label} className="overflow-x-auto" role="region" tabIndex={0}>
      <table className="w-full border-collapse bg-white text-left">
        <thead>
          <tr>
            {head.map((text) => (
              <th className={cn(cell, 'bg-neutral-100 font-semibold')} key={text} scope="col">
                {text}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((row, index) => (
            <tr key={index}>
              {row.map((text, column) => (
                <td className={cell} key={head[column]}>
                  {text}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** The binary search loop, in the hero's note. */
export const SearchLoop = () => (
  <Code>
    <Keyword>while</Keyword>
    {' (low <= high) {\n  '}
    <Keyword>const</Keyword>
    {' mid = (low + high) >> '}
    <NumberToken>1</NumberToken>
    {'\n  '}
    <Keyword>if</Keyword>
    {' (list[mid] === x) '}
    <Keyword>return</Keyword>
    {' mid\n}'}
  </Code>
)

/** Its middle step, in the block menu's example. */
export const SearchStep = () => (
  <Code>
    <Keyword>const</Keyword>
    {' mid = (low + high) >> '}
    <NumberToken>1</NumberToken>
    {'\n'}
    <Keyword>if</Keyword>
    {' (list[mid] === target) '}
    <Keyword>return</Keyword>
    {' mid'}
  </Code>
)

/** A code block as the editor shows it: language, line numbers, and the copy and download buttons' names. */
export const PythonBlock = () => (
  <div className="overflow-hidden rounded-[14px] bg-white">
    <div className="flex justify-between gap-4 px-5 pt-3.5">
      <span className="font-medium">Python</span>
      <span aria-hidden="true" className="flex gap-3 text-neutral-600">
        <span>Download</span>
        <span>Copy</span>
      </span>
    </div>
    <div className="flex font-mono text-base leading-[1.65]">
      <pre aria-hidden="true" className="shrink-0 pt-3 pb-5 pl-5 font-mono text-neutral-500">
        {'1\n2\n3\n4\n5\n6'}
      </pre>
      <pre
        aria-label="Code example"
        className="min-w-0 flex-1 overflow-x-auto pt-3 pr-5 pb-5 pl-[18px] font-mono"
        tabIndex={0}
      >
        <Keyword>def</Keyword> <span className="text-[#6f42c1]">average</span>
        {'(marks):\n    '}
        <Keyword>if not</Keyword>
        {' marks:\n        '}
        <Keyword>return</Keyword> <NumberToken>0</NumberToken>
        {'\n    '}
        <Keyword>return</Keyword>
        {' sum(marks) / len(marks)\n\naverage(['}
        <NumberToken>72</NumberToken>
        {', '}
        <NumberToken>88</NumberToken>
        {', '}
        <NumberToken>95</NumberToken>
        {'])'}
      </pre>
    </div>
  </div>
)
