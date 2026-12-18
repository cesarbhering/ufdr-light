import { computed, ref, shallowRef } from 'vue'
import type { ChatSummary, Message, ReportSummary } from '@/core/types'
import type { CarvedText, CarveFileInfo } from '@/core/carve'

export type View = 'start' | 'reading' | 'overview' | 'conversations' | 'chat' | 'places' | 'recovery'
export type ConvMode = 'all' | 'deleted'

const view = ref<View>('start')
const summary = shallowRef<ReportSummary | null>(null)
const progress = ref({ phase: 'zip' as 'zip' | 'report' | 'wifi', fraction: 0 })
const startedAt = ref(0)
const error = ref('')
const convMode = ref<ConvMode>('all')
const currentChatId = ref<string | null>(null)

export type CarveStatus = 'idle' | 'running' | 'done' | 'cancelled' | 'error'
const carve = ref({ status: 'idle' as CarveStatus, file: '', fraction: 0, found: 0, startedAt: 0, results: [] as CarvedText[], files: [] as CarveFileInfo[], error: '' })
const pendingFiles = new Map<number, (b: Blob | null) => void>()
let worker: Worker | null = null
let reqId = 0
const pending = new Map<number, (r: { items: Message[]; total: number }) => void>()

function resetWorker() {
  worker?.terminate()
  worker = new Worker(new URL('../workers/ufdr.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (e: MessageEvent) => {
    const m = e.data
    if (m.type === 'progress') progress.value = { phase: m.phase, fraction: m.fraction }
    else if (m.type === 'done') { summary.value = m.summary; view.value = 'overview' }
    else if (m.type === 'error') { error.value = m.message; view.value = 'start' }
    else if (m.type === 'carveProgress') carve.value = { ...carve.value, file: m.file, fraction: m.fraction, found: m.found }
    else if (m.type === 'carveDone') carve.value = { ...carve.value, status: m.cancelled ? 'cancelled' : 'done', fraction: m.cancelled ? carve.value.fraction : 1, results: m.results, files: m.files, found: m.results.length }
    else if (m.type === 'carveError') carve.value = { ...carve.value, status: 'error', error: m.message }
    else if (m.type === 'file') { pendingFiles.get(m.reqId)?.(m.blob ?? null); pendingFiles.delete(m.reqId) }
    else if (m.type === 'messages') { pending.get(m.reqId)?.(m); pending.delete(m.reqId) }
  }
  worker.onerror = (e) => { error.value = e.message || 'Worker error'; view.value = 'start' }
}

export function useReport() {
  function open(file: File) {
    error.value = ''
    summary.value = null
    progress.value = { phase: 'zip', fraction: 0 }
    startedAt.value = Date.now()
    view.value = 'reading'
    resetWorker()
    carve.value = { status: 'idle', file: '', fraction: 0, found: 0, startedAt: 0, results: [], files: [], error: '' }
    worker!.postMessage({ type: 'open', file })
  }

  function getMessages(chatId: string, offset: number, limit: number, f: { q?: string; from?: string; to?: string; tz?: string } = {}) {
    return new Promise<{ items: Message[]; total: number }>((resolve) => {
      const id = ++reqId
      pending.set(id, resolve)
      worker?.postMessage({ type: 'messages', reqId: id, chatId, offset, limit, ...f })
    })
  }

  function startCarve() {
    const s = summary.value
    if (!s || carve.value.status === 'running') return
    const extraKnown = [...Object.values(s.names), ...s.chats.map((c) => c.name).filter(Boolean)]
    carve.value = { status: 'running', file: '', fraction: 0, found: 0, startedAt: Date.now(), results: [], files: [], error: '' }
    worker?.postMessage({ type: 'carve', extraKnown })
  }
  function stopCarve() { worker?.postMessage({ type: 'carveCancel' }) }

  function getFile(path: string) {
    return new Promise<Blob | null>((resolve) => {
      const id = ++reqId
      pendingFiles.set(id, resolve)
      worker?.postMessage({ type: 'file', reqId: id, path })
    })
  }

  function go(v: View) { view.value = v; window.scrollTo(0, 0) }
  function showConversations(mode: ConvMode) { convMode.value = mode; go('conversations') }
  function showChat(id: string) { currentChatId.value = id; go('chat') }
  function reset() { summary.value = null; error.value = ''; view.value = 'start' }

  const currentChat = computed<ChatSummary | null>(() => summary.value?.chats.find((c) => c.id === currentChatId.value) ?? null)

  return { view, summary, progress, startedAt, error, convMode, currentChat, open, getMessages, getFile, carve, startCarve, stopCarve, go, showConversations, showChat, reset }
}
