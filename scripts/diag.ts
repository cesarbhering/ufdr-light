import { open, stat } from 'node:fs/promises'
import { ZipReader } from '../src/core/zip.ts'
import { ReportParser } from '../src/core/report.ts'
class FB { path: string; size: number; start: number; end: number
  constructor(p: string, s: number, a = 0, b = s) { this.path = p; this.size = s; this.start = a; this.end = b }
  slice(a = 0, b = this.end - this.start) { return new FB(this.path, this.size, this.start + a, Math.min(this.end, this.start + b)) }
  async arrayBuffer() { const fh = await open(this.path, 'r'); try { const buf = Buffer.alloc(this.end - this.start); await fh.read(buf, 0, buf.length, this.start); return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length) } finally { await fh.close() } }
  stream() { let pos = this.start; const end = this.end, p = this.path; let fh: Awaited<ReturnType<typeof open>>
    return new ReadableStream<Uint8Array>({ async start() { fh = await open(p, 'r') }, async pull(c) { if (pos >= end) { await fh.close(); c.close(); return } const n = Math.min(1 << 20, end - pos); const b = Buffer.alloc(n); const { bytesRead } = await fh.read(b, 0, n, pos); pos += bytesRead; c.enqueue(new Uint8Array(b.buffer, b.byteOffset, bytesRead)) } }) } }
const path = process.argv[2]
const zip = new ZipReader(new FB(path, (await stat(path)).size) as unknown as Blob); await zip.open()
const p = new ReportParser(); const dec = new TextDecoder(); const r = (await zip.stream(zip.byName.get('report.xml')!)).getReader()
for (;;) { const { done, value } = await r.read(); if (done) break; p.write(dec.decode(value, { stream: true })) } p.end()
const wa = p.chats.filter((c) => c.source.startsWith('WhatsApp'))
console.log('WA chats', wa.length, 'with empty/Status jid:', wa.filter((c) => !c.jid || c.jid.toLowerCase().startsWith('status')).map((c) => [c.jid, c.name, c.messages.length]))
const all = wa.flatMap((c) => c.messages)
console.log('messages', all.length, 'null ts', all.filter((m) => m.ts === null).length, 'me', all.filter((m) => m.from === 'me').length, 'them', all.filter((m) => m.from === 'them').length, 'system', all.filter((m) => m.from === 'system').length)
const nts = all.filter((m) => m.ts === null)
console.log('null-ts by from:', { me: nts.filter((m) => m.from === 'me').length, them: nts.filter((m) => m.from === 'them').length, deleted: nts.filter((m) => m.deleted).length })
const withTs = all.filter((m) => m.ts !== null).map((m) => m.ts as number); console.log('ts range', new Date(Math.min(...withTs)).toISOString(), new Date(Math.max(...withTs)).toISOString())
