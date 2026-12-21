/** Turns a file the person picked into plain text, inside the browser. Nothing is uploaded anywhere. */

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decode = (s: string) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, code: string) =>
  code[0] === '#' ? String.fromCodePoint(code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1))) : ENTITIES[code] ?? all)

async function pdf(file: File): Promise<string> {
  // loaded only when a PDF is added: the reader is large
  const [lib, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ])
  lib.GlobalWorkerOptions.workerSrc = worker.default
  const loading = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  const doc = await loading.promise
  const pages: string[] = []
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const content = await (await doc.getPage(n)).getTextContent()
      pages.push(content.items.map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '')).join('').replace(/[ \t]+/g, ' ').trim())
    }
  } finally { void loading.destroy() }
  const text = pages.filter(Boolean).join('\n\n')
  if (text.length < pages.length * 20) throw new Error('this PDF has no readable text. It is probably scanned pages, which cannot be read yet.')
  return text
}

async function word(file: File): Promise<string> {
  const { unzipSync, strFromU8 } = await import('fflate')
  // a .docx file is a zip; the writing is in one file inside it
  const inside = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (f) => f.name === 'word/document.xml' })['word/document.xml']
  if (!inside) throw new Error('this is not a Word .docx document.')
  return decode(strFromU8(inside)
    .replace(/<\/w:p>/g, '\n').replace(/<w:(br|cr)\b[^>]*\/>/g, '\n').replace(/<w:tab\b[^>]*\/>/g, '\t').replace(/<\/w:tc>/g, '\t')
    .replace(/<[^>]+>/g, '')).replace(/\n{3,}/g, '\n\n').trim()
}

export const DOCUMENT_TYPES = '.pdf,.docx,.txt,.md,.csv,.json,.log,.html,.xml,.yml,.yaml,.js,.ts,.tsx,.py,.java,.c,.cpp,.sql'

export async function readDocument(file: File): Promise<string> {
  const name = file.name.toLowerCase()
  if (file.size > 25_000_000) throw new Error('the file is larger than 25 MB.')
  if (name.endsWith('.pdf')) return pdf(file)
  if (name.endsWith('.docx')) return word(file)
  if (name.endsWith('.doc')) throw new Error('old .doc files cannot be read. Save it as .docx or PDF in Word first.')
  return file.text()
}
