import { analyze } from '../core/analyze.ts'
import { ZipReader } from '../core/zip.ts'
import { carveDatabase, findDatabases, KnownTexts, type CarvedText, type CarveFileInfo } from '../core/carve.ts'
import type { Message } from '../core/types.ts'

let store = new Map<string, Message[]>()
let source: File | null = null
let zip: ZipReader | null = null
let cancelCarve = false
let carving = false

const norm = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function filterMessages(all: Message[], q: string, from: string, to: string, tz: string): Message[] {
  const needle = norm(q.trim())
  if (!needle && !from && !to) return all
  let fmt: Intl.DateTimeFormat | null = null
  if (from || to) {
    try { fmt = new Intl.DateTimeFormat('en-CA', { timeZone: tz }) } catch { fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC' }) }
  }
  return all.filter((m) => {
    if (fmt) {
      if (m.ts === null) return false // undated (deleted) messages cannot match a date range
      const d = fmt.format(m.ts)
      if (from && d < from) return false
      if (to && d > to) return false
    }
    return !needle || norm(m.body ?? '').includes(needle)
  })
}

self.onmessage = async (e: MessageEvent) => {
  const m = e.data
  if (m.type === 'open') {
    try {
      const { summary, messages } = await analyze(m.file as File, (p) => self.postMessage({ type: 'progress', ...p }))
      store = messages
      source = m.file as File
      zip = null
      self.postMessage({ type: 'done', summary })
    } catch (err) {
      self.postMessage({ type: 'error', message: (err as Error).message })
    }
  } else if (m.type === 'carveCancel') {
    cancelCarve = true
  } else if (m.type === 'carve') {
    if (carving) return
    carving = true
    cancelCarve = false
    try {
      if (!zip && source) { zip = new ZipReader(source); await zip.open() }
      const dbs = zip ? await findDatabases(zip) : []
      const known = new KnownTexts()
      for (const arr of store.values()) for (const msg of arr) if (msg.body) known.add(msg.body)
      for (const s of (m.extraKnown as string[]) ?? []) known.add(s)
      const out = new Map<string, CarvedText>()
      const files: CarveFileInfo[] = []
      for (let i = 0; i < dbs.length && !cancelCarve; i++) {
        const d = dbs[i]
        files.push(await carveDatabase(d.name, d.db, d.wal, known, out, () => cancelCarve, (fraction, found) =>
          self.postMessage({ type: 'carveProgress', file: d.name, fraction: (i + fraction) / dbs.length, found })))
      }
      self.postMessage({ type: 'carveDone', cancelled: cancelCarve, files, results: [...out.values()] })
    } catch (err) {
      self.postMessage({ type: 'carveError', message: (err as Error).message })
    } finally {
      carving = false
    }
  } else if (m.type === 'file') {
    try {
      if (!zip && source) { zip = new ZipReader(source); await zip.open() }
      const entry = m.path ? zip?.byName.get(m.path) : undefined
      const blob = entry ? await zip!.blobOf(entry) : null
      self.postMessage({ type: 'file', reqId: m.reqId, blob })
    } catch (err) {
      self.postMessage({ type: 'file', reqId: m.reqId, blob: null, error: (err as Error).message })
    }
  } else if (m.type === 'messages') {
    const all = filterMessages(store.get(m.chatId) ?? [], m.q ?? '', m.from ?? '', m.to ?? '', m.tz ?? 'UTC')
    self.postMessage({ type: 'messages', reqId: m.reqId, total: all.length, items: all.slice(m.offset, m.offset + m.limit) })
  }
}
