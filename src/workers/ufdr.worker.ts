import { analyze } from '../core/analyze.ts'
import type { Message } from '../core/types.ts'

let store = new Map<string, Message[]>()

self.onmessage = async (e: MessageEvent) => {
  const m = e.data
  if (m.type === 'open') {
    try {
      const { summary, messages } = await analyze(m.file as File, (p) => self.postMessage({ type: 'progress', ...p }))
      store = messages
      self.postMessage({ type: 'done', summary })
    } catch (err) {
      self.postMessage({ type: 'error', message: (err as Error).message })
    }
  } else if (m.type === 'messages') {
    const all = store.get(m.chatId) ?? []
    self.postMessage({ type: 'messages', reqId: m.reqId, total: all.length, items: all.slice(m.offset, m.offset + m.limit) })
  }
}
