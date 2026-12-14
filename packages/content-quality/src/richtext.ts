import { richTextPlainText } from './values.js'

type RichTextNode = { type?: string; content?: RichTextNode[] }

/** Number of heading nodes in a rich text document that contain no visible text. */
export function countEmptyHeadings(doc: unknown): number {
  if (!doc || typeof doc !== 'object') return 0
  const node = doc as RichTextNode
  const self = node.type === 'heading' && richTextPlainText(node).trim() === '' ? 1 : 0
  const children = Array.isArray(node.content)
    ? node.content.reduce((sum, child) => sum + countEmptyHeadings(child), 0)
    : 0
  return self + children
}
