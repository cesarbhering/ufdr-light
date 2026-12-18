/**
 * Deep recovery: look for message text that is no longer in the live database but may still sit in the raw file.
 *
 * Three places are scanned, all read-only and in streaming chunks:
 *  - free-list pages (whole pages SQLite has released after deletes),
 *  - unused space inside live b-tree pages (gaps and free blocks left by deleted rows),
 *  - write-ahead log frames (older versions of pages that were rewritten).
 *
 * Text runs found there are compared with what the report already shows; only text that is new is kept.
 * This is raw data: it may be a fragment, belong to another table, or be wrong. It is never mixed with report data.
 */
import type { ZipReader } from './zip.ts'

export type CarveSource = 'freelist' | 'slack' | 'wal'

export interface CarvedText {
  text: string
  file: string
  source: CarveSource
  /** SQLite page number the text was found on. */
  page: number
  /** How many times the same text was found. */
  count: number
}

export interface CarveFileInfo {
  name: string
  size: number
  pageSize: number
  pages: number
  freePages: number
  walFrames: number
  found: number
  note: string
}

const WIN = 8
const BITS = 1 << 27
const MAX_RESULTS = 20000
const MAX_RUN = 4000
const CHUNK_BYTES = 8 * 1024 * 1024

const norm = (s: string) => s.replace(/\s+/g, ' ').trim()

/** What the report already shows. Exact matches plus a compact index of 8-character windows (partial matches). */
export class KnownTexts {
  private bits = new Uint8Array(BITS >> 3)
  private exact = new Set<string>()

  private hash(s: string, i: number): number {
    let h = 0x811c9dc5
    for (let k = 0; k < WIN; k++) { h ^= s.charCodeAt(i + k); h = Math.imul(h, 16777619) }
    return (h >>> 0) & (BITS - 1)
  }

  add(text: string) {
    const n = norm(text).slice(0, MAX_RUN)
    if (!n) return
    this.exact.add(n)
    for (let i = 0; i + WIN <= n.length; i++) { const h = this.hash(n, i); this.bits[h >> 3] |= 1 << (h & 7) }
  }

  has(text: string): boolean {
    const n = norm(text)
    if (this.exact.has(n)) return true
    if (n.length < WIN) return false
    const total = n.length - WIN + 1
    let hit = 0
    for (let i = 0; i < total; i++) { const h = this.hash(n, i); if (this.bits[h >> 3] & (1 << (h & 7))) hit++ }
    return hit / total >= 0.85
  }
}

const dec = new TextDecoder('utf-8')
const RUN = /[^\u0000-\u0008\u000b-\u001f\u007f-\u009f�]{6,}/gu

function plausible(t: string): boolean {
  if (t.length < 6) return false
  const letters = (t.match(/\p{L}/gu) ?? []).length
  if (letters < 4 || letters / t.length < 0.5) return false
  if (!/\s/.test(t) && t.length > 24 && !/^https?:/i.test(t)) return false // keys, hashes, identifiers
  if (/^[\w.+-]+@(s\.whatsapp\.net|g\.us|broadcast|lid)\b/.test(t)) return false // JIDs
  if (/^(SQLite format 3|CREATE (TABLE|INDEX|VIEW|TRIGGER)|table[a-z_]+|index[a-z_]+)/i.test(t)) return false // schema text
  return true
}

function textRuns(seg: Uint8Array): string[] {
  if (seg.length < 6) return []
  const out: string[] = []
  for (const m of dec.decode(seg).matchAll(RUN)) {
    let t = m[0].trim()
    if (t.length > MAX_RUN) t = t.slice(0, MAX_RUN)
    if (plausible(t)) out.push(t)
  }
  return out
}

interface Ctx {
  name: string
  known: KnownTexts
  out: Map<string, CarvedText>
  cancelled: () => boolean
  progress: (fraction: number, found: number) => void
}

function offer(ctx: Ctx, seg: Uint8Array, source: CarveSource, page: number) {
  for (const t of textRuns(seg)) {
    const have = ctx.out.get(t)
    if (have) { have.count++; continue }
    if (ctx.out.size >= MAX_RESULTS || ctx.known.has(t)) continue
    ctx.out.set(t, { text: t, file: ctx.name, source, page, count: 1 })
  }
}

const LEAF_OR_INTERIOR = new Set([0x02, 0x05, 0x0a, 0x0d])

/** Unused regions inside one b-tree page: the gap between the cell pointers and the cell content, and the free-block chain. */
function slackRegions(page: Uint8Array, p: number, ps: number): Uint8Array[] {
  const base = p === 1 ? 100 : 0
  const type = page[base]
  if (!LEAF_OR_INTERIOR.has(type)) return []
  const dv = new DataView(page.buffer, page.byteOffset, page.byteLength)
  const hdr = type === 0x0a || type === 0x0d ? 8 : 12
  let first = dv.getUint16(base + 1)
  const cells = dv.getUint16(base + 3)
  let content = dv.getUint16(base + 5)
  if (content === 0) content = 65536
  const ptrEnd = base + hdr + 2 * cells
  const regions: Uint8Array[] = []
  if (content <= ps && ptrEnd < content) regions.push(page.subarray(ptrEnd, content))
  for (let n = 0; first >= 4 && first + 4 <= ps && n < 4000; n++) {
    const next = dv.getUint16(first)
    const size = dv.getUint16(first + 2)
    if (size >= 4 && first + size <= ps) regions.push(page.subarray(first, first + size))
    if (next !== 0 && next <= first) break
    first = next
  }
  return regions
}

async function freeListPages(db: Blob, ps: number, pages: number): Promise<Set<number>> {
  const free = new Set<number>()
  const head = new DataView(await db.slice(32, 40).arrayBuffer())
  let trunk = head.getUint32(0)
  for (let guard = 0; trunk >= 2 && trunk <= pages && !free.has(trunk) && guard < 1_000_000; guard++) {
    free.add(trunk)
    const dv = new DataView(await db.slice((trunk - 1) * ps, (trunk - 1) * ps + ps).arrayBuffer())
    const next = dv.getUint32(0)
    const n = Math.min(dv.getUint32(4), Math.floor((ps - 8) / 4))
    for (let i = 0; i < n; i++) { const leaf = dv.getUint32(8 + i * 4); if (leaf >= 2 && leaf <= pages) free.add(leaf) }
    trunk = next
  }
  return free
}

export async function carveDatabase(name: string, db: Blob, wal: Blob | undefined, known: KnownTexts, out: Map<string, CarvedText>, cancelled: () => boolean, progress: (fraction: number, found: number) => void): Promise<CarveFileInfo> {
  const info: CarveFileInfo = { name, size: db.size, pageSize: 0, pages: 0, freePages: 0, walFrames: 0, found: 0, note: '' }
  const before = out.size
  const ctx: Ctx = { name, known, out, cancelled, progress }
  const head = new Uint8Array(await db.slice(0, 100).arrayBuffer())
  if (head.length < 100 || dec.decode(head.subarray(0, 15)) !== 'SQLite format 3') { info.note = 'not-sqlite'; return info }
  const hdv = new DataView(head.buffer)
  let ps = hdv.getUint16(16)
  if (ps === 1) ps = 65536
  if (ps < 512 || (ps & (ps - 1)) !== 0) { info.note = 'bad-page-size'; return info }
  const pages = Math.floor(db.size / ps)
  info.pageSize = ps
  info.pages = pages

  const free = await freeListPages(db, ps, pages)
  info.freePages = free.size

  const perChunk = Math.max(1, Math.floor(CHUNK_BYTES / ps))
  const walSize = wal && wal.size > 32 ? wal.size : 0
  const dbShare = walSize ? 0.8 : 1
  for (let start = 0; start < pages; start += perChunk) {
    if (cancelled()) { info.note = 'cancelled'; break }
    const n = Math.min(perChunk, pages - start)
    const buf = new Uint8Array(await db.slice(start * ps, (start + n) * ps).arrayBuffer())
    for (let j = 0; j < n; j++) {
      const p = start + j + 1
      const page = buf.subarray(j * ps, (j + 1) * ps)
      if (free.has(p)) offer(ctx, page, 'freelist', p)
      else for (const r of slackRegions(page, p, ps)) offer(ctx, r, 'slack', p)
    }
    progress(((start + n) / pages) * dbShare, out.size)
  }

  if (walSize && !info.note) {
    const wh = new DataView(await wal!.slice(0, 32).arrayBuffer())
    const magic = wh.getUint32(0)
    const wps = wh.getUint32(8)
    if ((magic === 0x377f0682 || magic === 0x377f0683) && wps >= 512) {
      const frame = 24 + wps
      const frames = Math.floor((walSize - 32) / frame)
      info.walFrames = frames
      const perWal = Math.max(1, Math.floor(CHUNK_BYTES / frame))
      for (let f = 0; f < frames; f += perWal) {
        if (cancelled()) { info.note = 'cancelled'; break }
        const n = Math.min(perWal, frames - f)
        const buf = new Uint8Array(await wal!.slice(32 + f * frame, 32 + (f + n) * frame).arrayBuffer())
        for (let j = 0; j < n; j++) {
          const fr = buf.subarray(j * frame, (j + 1) * frame)
          const pgno = new DataView(fr.buffer, fr.byteOffset, 4).getUint32(0)
          const page = fr.subarray(24)
          const base = pgno === 1 ? 100 : 0
          if (page[base] === 0x0d) offer(ctx, page, 'wal', pgno) // table leaf: older versions of row pages
        }
        progress(dbShare + (1 - dbShare) * ((f + n) / frames), out.size)
      }
    } else info.note = info.note || 'bad-wal'
  }
  info.found = out.size - before
  progress(1, out.size)
  return info
}

const DB_NAME = /(^|\/)(ChatStorage[^/]*\.(sqlite|sqlitedb)|msgstore[^/]*\.db(\.crypt\d+)?|wa\.db)$/i

export interface DbFile { name: string; db: Blob; wal?: Blob }

/** WhatsApp databases (iOS ChatStorage, Android msgstore) inside the UFDR, with their -wal files when extracted. */
export async function findDatabases(zip: ZipReader): Promise<DbFile[]> {
  const found: DbFile[] = []
  for (const e of zip.entries) {
    if (!DB_NAME.test(e.name) || e.size === 0) continue
    const walEntry = zip.byName.get(e.name + '-wal')
    found.push({ name: e.name, db: await zip.blobOf(e), wal: walEntry && walEntry.size > 32 ? await zip.blobOf(walEntry) : undefined })
  }
  return found
}
