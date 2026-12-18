/** Minimal random-access ZIP / ZIP64 reader over a Blob. Never loads the whole archive. */

export interface ZipEntry {
  name: string
  method: number
  compressedSize: number
  size: number
  localOffset: number
}

const dec = new TextDecoder('utf-8')

export class ZipReader {
  blob: Blob
  entries: ZipEntry[] = []
  byName = new Map<string, ZipEntry>()

  constructor(blob: Blob) {
    this.blob = blob
  }

  async open(): Promise<void> {
    const size = this.blob.size
    const tailLen = Math.min(size, 65557 + 64)
    const tail = new DataView(await this.blob.slice(size - tailLen, size).arrayBuffer())
    let eocd = -1
    for (let i = tailLen - 22; i >= 0; i--) {
      if (tail.getUint32(i, true) === 0x06054b50) {
        eocd = i
        break
      }
    }
    if (eocd < 0) throw new Error('Not a ZIP file (end of central directory not found)')

    let entryCount = tail.getUint16(eocd + 10, true)
    let cdSize = tail.getUint32(eocd + 12, true)
    let cdOffset = tail.getUint32(eocd + 16, true)

    if (entryCount === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
      // ZIP64: locator sits right before the EOCD record.
      const loc = eocd - 20
      if (loc < 0 || tail.getUint32(loc, true) !== 0x07064b50) throw new Error('ZIP64 locator not found')
      const z64Off = Number(tail.getBigUint64(loc + 8, true))
      const z64 = new DataView(await this.blob.slice(z64Off, z64Off + 56).arrayBuffer())
      if (z64.getUint32(0, true) !== 0x06064b50) throw new Error('ZIP64 end record not found')
      entryCount = Number(z64.getBigUint64(32, true))
      cdSize = Number(z64.getBigUint64(40, true))
      cdOffset = Number(z64.getBigUint64(48, true))
    }

    const buf = await this.blob.slice(cdOffset, cdOffset + cdSize).arrayBuffer()
    const dv = new DataView(buf)
    const u8 = new Uint8Array(buf)
    let p = 0
    for (let n = 0; n < entryCount && p + 46 <= buf.byteLength; n++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Corrupt central directory')
      const method = dv.getUint16(p + 10, true)
      let compressedSize = dv.getUint32(p + 20, true)
      let usize = dv.getUint32(p + 24, true)
      const nameLen = dv.getUint16(p + 28, true)
      const extraLen = dv.getUint16(p + 30, true)
      const commentLen = dv.getUint16(p + 32, true)
      let localOffset = dv.getUint32(p + 42, true)
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nameLen))
      if (usize === 0xffffffff || compressedSize === 0xffffffff || localOffset === 0xffffffff) {
        let q = p + 46 + nameLen
        const end = q + extraLen
        while (q + 4 <= end) {
          const id = dv.getUint16(q, true)
          const len = dv.getUint16(q + 2, true)
          if (id === 0x0001) {
            let r = q + 4
            if (usize === 0xffffffff) { usize = Number(dv.getBigUint64(r, true)); r += 8 }
            if (compressedSize === 0xffffffff) { compressedSize = Number(dv.getBigUint64(r, true)); r += 8 }
            if (localOffset === 0xffffffff) { localOffset = Number(dv.getBigUint64(r, true)); r += 8 }
            break
          }
          q += 4 + len
        }
      }
      const e: ZipEntry = { name, method, compressedSize, size: usize, localOffset }
      this.entries.push(e)
      this.byName.set(name, e)
      p += 46 + nameLen + extraLen + commentLen
    }
  }

  find(suffix: string): ZipEntry | undefined {
    const direct = this.byName.get(suffix)
    if (direct) return direct
    const low = suffix.toLowerCase()
    return this.entries.find((e) => e.name.toLowerCase().endsWith(low))
  }

  private async dataStart(e: ZipEntry): Promise<number> {
    const h = new DataView(await this.blob.slice(e.localOffset, e.localOffset + 30).arrayBuffer())
    if (h.getUint32(0, true) !== 0x04034b50) throw new Error('Corrupt local header for ' + e.name)
    return e.localOffset + 30 + h.getUint16(26, true) + h.getUint16(28, true)
  }

  async stream(e: ZipEntry): Promise<ReadableStream<Uint8Array>> {
    const start = await this.dataStart(e)
    const raw = this.blob.slice(start, start + e.compressedSize).stream() as ReadableStream<Uint8Array>
    if (e.method === 0) return raw
    if (e.method === 8) return raw.pipeThrough(new DecompressionStream('deflate-raw') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>)
    throw new Error('Unsupported ZIP compression method ' + e.method)
  }

  /** A Blob for the entry. Stored entries stay lazy (a slice of the original file, nothing is copied). */
  async blobOf(e: ZipEntry, type = ''): Promise<Blob> {
    if (e.method === 0) {
      const start = await this.dataStart(e)
      return this.blob.slice(start, start + e.size, type)
    }
    return new Blob([(await this.bytes(e)) as BlobPart], { type })
  }

  async bytes(e: ZipEntry): Promise<Uint8Array> {
    if (e.method === 0) {
      const start = await this.dataStart(e)
      return new Uint8Array(await this.blob.slice(start, start + e.size).arrayBuffer())
    }
    const chunks: Uint8Array[] = []
    let total = 0
    const reader = (await this.stream(e)).getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
      total += value.length
    }
    const out = new Uint8Array(total)
    let o = 0
    for (const c of chunks) { out.set(c, o); o += c.length }
    return out
  }
}
