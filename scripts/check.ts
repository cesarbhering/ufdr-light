// Runs the real analyzer against a UFDR on disk (read-only, lazy Blob). Usage: node scripts/check.ts <file.ufdr>
import { open, stat } from 'node:fs/promises'
import { analyze } from '../src/core/analyze.ts'

const path = process.argv[2]
// Node's openAsBlob truncates sizes above 4 GB, so use a minimal lazy Blob stand-in (size/slice/arrayBuffer/stream).
class FileBlob {
  name: string
  path: string
  size: number
  start: number
  end: number
  constructor(path: string, size: number, start = 0, end = size) {
    this.path = path; this.size = size; this.start = start; this.end = end
    this.name = path.split('/').pop() ?? ''
  }
  slice(a = 0, b = this.end - this.start) { return new FileBlob(this.path, this.size, this.start + a, Math.min(this.end, this.start + b)) }
  async arrayBuffer() {
    const fh = await open(this.path, 'r')
    try {
      const buf = Buffer.alloc(this.end - this.start)
      await fh.read(buf, 0, buf.length, this.start)
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length)
    } finally { await fh.close() }
  }
  stream() {
    let pos = this.start
    const end = this.end, p = this.path
    let fh: Awaited<ReturnType<typeof open>>
    return new ReadableStream<Uint8Array>({
      async start() { fh = await open(p, 'r') },
      async pull(ctl) {
        if (pos >= end) { await fh.close(); ctl.close(); return }
        const n = Math.min(1 << 20, end - pos)
        const buf = Buffer.alloc(n)
        const { bytesRead } = await fh.read(buf, 0, n, pos)
        pos += bytesRead
        ctl.enqueue(new Uint8Array(buf.buffer, buf.byteOffset, bytesRead))
      },
      async cancel() { await fh.close() },
    })
  }
}
const blob = new FileBlob(path, (await stat(path)).size) as unknown as Blob
const t0 = performance.now()
let last = -1
const { summary, messages } = await analyze(blob as Blob & { name: string }, (p) => {
  const k = Math.floor(p.fraction * 10)
  if (p.phase === 'report' && k !== last) { last = k; console.log(`  reading… ${k * 10}%`) }
})
console.log(`done in ${((performance.now() - t0) / 1000).toFixed(1)}s`)
const s = summary
console.log('device:', s.device)
console.log('chats:', s.chats.length, 'direct:', s.chats.filter((c) => c.kind === 'direct').length, 'groups:', s.chats.filter((c) => c.kind === 'group').length)
console.log('messages:', s.totalMessages, 'deleted:', s.totalDeleted)
console.log('window:', s.firstMessage && new Date(s.firstMessage).toISOString(), '->', s.lastMessage && new Date(s.lastMessage).toISOString())
console.log('locations:', s.locations.length, 'dated:', s.locations.filter((l) => l.ts !== null).length, 'shared-in-chat:', s.locations.filter((l) => l.chatId !== null).length)
console.log('wifi:', s.wifi.length, s.wifi.slice(0, 3).map((w) => [w.ssid, w.joinedByUserAt && new Date(w.joinedByUserAt).toISOString()]))
console.log('warnings:', s.warnings)
const top = [...s.chats].filter((c) => c.kind === 'direct').sort((a, b) => b.total - a.total).slice(0, 5)
console.log('top direct:', top.map((c) => [c.jid.replace(/\d(?=\d{3})/g, 'x'), c.total, c.deleted]))
console.log('sample msgs in top chat:', messages.get(top[0].id)!.slice(0, 3).map((m) => [m.from, m.ts, m.body.slice(0, 20)]))
console.log('mem MB:', Math.round(process.memoryUsage().rss / 1e6))
