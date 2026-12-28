// Turns a production note (Payload Lexical JSON) into BlockNote blocks for Ink v2's `notes.content`.
// `drawings` maps "<noteId>:<root index>" to { svg, w } (Excalidraw drawings rendered with exportToSvg).
const LANG = { plaintext: 'text', js: 'javascript', ts: 'typescript', shell: 'shellscript', less: 'scss', mysql: 'sql', pgsql: 'sql' }
const KNOWN = new Set(['text', 'shellscript', 'c', 'cpp', 'css', 'graphql', 'html', 'java', 'javascript', 'json', 'jsx', 'markdown', 'php', 'python', 'scss', 'sql', 'tsx', 'typescript', 'xml', 'yaml'])
const STYLES = [[1, 'bold'], [2, 'italic'], [4, 'strike'], [8, 'underline'], [16, 'code']]

const fail = (what) => { throw new Error(`Not handled: ${what}`) }

const text = (node) => {
  if (node.format & ~31) fail(`text format ${node.format}`)
  // BlockNote's inline code cannot be combined with other styles: code wins
  const styles = node.format & 16 ? { code: true } : Object.fromEntries(STYLES.filter(([bit]) => node.format & bit).map(([, name]) => [name, true]))
  return { type: 'text', text: node.text, styles }
}

/** Inline content; line breaks become "\n" and neighbours with the same style become one text. */
const inline = (nodes) => {
  const out = []
  const push = (item) => {
    const last = out.at(-1)
    if (item.type === 'text' && last?.type === 'text' && JSON.stringify(last.styles) === JSON.stringify(item.styles)) last.text += item.text
    else if (item.type !== 'text' || item.text) out.push(item)
  }
  for (const node of nodes ?? []) {
    if (node.type === 'text') push(text(node))
    else if (node.type === 'linebreak') push({ type: 'text', text: '\n', styles: {} })
    else if (node.type === 'link' || node.type === 'autolink') {
      // Nor can inline code be a link: the link wins
      const content = inline(node.children).map((part) => ({ ...part, styles: part.styles.code ? {} : part.styles }))
      push({ type: 'link', href: node.fields.url, content })
    }
    else fail(`inline ${node.type}`)
  }
  return out
}

/** Paragraphs inside a quote or a table cell: one per line. */
const lines = (nodes) =>
  nodes.some((node) => node.type === 'paragraph')
    ? inline(nodes.flatMap((node, i) => [...(i ? [{ type: 'linebreak' }] : []), ...(node.type === 'paragraph' ? node.children : fail(`mixed ${node.type}`))]))
    : inline(nodes)

const list = (node) => {
  const items = []
  for (const item of node.children) {
    const nested = item.children.filter((child) => child.type === 'list').flatMap(list)
    const own = item.children.filter((child) => child.type !== 'list')
    // Lexical keeps a nested list in an item of its own, after the item it belongs to
    // (with no item before it, the nested items move up a level instead of hanging under an empty one)
    if (nested.length && !own.length) { (items.at(-1)?.children ?? items).push(...nested); continue }
    const type = { bullet: 'bulletListItem', number: 'numberedListItem', check: 'checkListItem' }[node.listType]
    const props = node.listType === 'check' ? { checked: Boolean(item.checked) } : node.listType === 'number' && !items.length && node.start > 1 ? { start: node.start } : {}
    items.push({ type, props, content: inline(own), children: nested })
  }
  return items
}

const table = (node) => {
  const rows = node.children.map((row) => row.children)
  if (rows.flat().some((cell) => cell.colSpan > 1 || cell.rowSpan > 1)) fail('merged table cells')
  return {
    type: 'table',
    content: {
      type: 'tableContent',
      columnWidths: rows[0].map((_, i) => node.colWidths?.[i]),
      headerRows: rows[0].every((cell) => cell.headerState) ? 1 : 0,
      headerCols: rows.length > 1 && rows.every((row) => row[0].headerState) ? 1 : 0,
      rows: rows.map((cells) => ({ cells: cells.map((cell) => ({ type: 'tableCell', props: {}, content: lines(cell.children) })) })),
    },
  }
}

export const convertNote = (note, drawings) =>
  note.note.root.children.flatMap((node, i) => {
    switch (node.type) {
      case 'paragraph': return [{ type: 'paragraph', content: inline(node.children) }]
      case 'heading': return [{ type: 'heading', props: { level: Number(node.tag[1]) }, content: inline(node.children) }]
      case 'quote': return [{ type: 'quote', content: lines(node.children) }]
      case 'list': return list(node)
      case 'table': return [table(node)]
      case 'horizontalrule': return [{ type: 'divider' }]
      case 'code-block': {
        const language = LANG[node.language] ?? node.language
        return [
          // BlockNote's code block has no file name: it goes on a line of its own above the code
          ...(node.filename ? [{ type: 'paragraph', content: [{ type: 'text', text: node.filename, styles: { code: true } }] }] : []),
          { type: 'codeBlock', props: { language: KNOWN.has(language) ? language : 'text' }, content: node.code },
        ]
      }
      case 'excalidraw': {
        const drawing = drawings[`${note.id}:${i}`] ?? fail(`drawing ${note.id}:${i}`)
        return [{ type: 'image', props: { name: 'drawing.svg', previewWidth: Math.min(Math.round(drawing.w), 720), url: `data:image/svg+xml;base64,${Buffer.from(drawing.svg).toString('base64')}` } }]
      }
      default: return fail(node.type)
    }
  })
