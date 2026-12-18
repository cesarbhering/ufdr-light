import { ZipReader } from './zip.ts'
import { ReportParser, validCoord } from './report.ts'
import { parseKnownNetworks } from './wifi.ts'
import { phoneKey } from './phone.ts'
import type { ChatSummary, DeviceInfo, LocationRecord, Message, ReportSummary } from './types.ts'

export interface Progress {
  phase: 'zip' | 'report' | 'wifi'
  fraction: number
}

export interface AnalyzeResult {
  summary: ReportSummary
  messages: Map<string, Message[]>
}

const WIFI_FILE = 'files/Configuration/com.apple.wifi.known-networks.plist'

/** "08/08/2022 16:53:31" -> wall-clock time encoded as UTC epoch ms (format it with timeZone "UTC"). Day-first unless the report language is English. */
export function parseUfdrDate(s: string | undefined, lang: string): number | null {
  if (!s) return null
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?/)
  if (!m) { const t = Date.parse(s); return Number.isNaN(t) ? null : t }
  const a = +m[1], b = +m[2]
  const dayFirst = a > 12 ? true : b > 12 ? false : !lang.toLowerCase().startsWith('en')
  const day = dayFirst ? a : b
  const mon = dayFirst ? b : a
  return Date.UTC(+m[3], mon - 1, day, +m[4], +m[5], +(m[6] ?? 0))
}

function deviceInfo(meta: Record<string, string>, attrs: Record<string, string>): DeviceInfo {
  const lang = meta.UfdrLanguage ?? ''
  const model = meta.DeviceInfoDetectedPhoneModel || meta.DeviceInfoSelectedDeviceName || meta.DeviceInfoDetectedPhoneModelIdentifier || meta.DeviceInfoModelNumber || attrs.fullName || ''
  return {
    model,
    manufacturer: meta.DeviceInfoSelectedManufacturer ?? '',
    owner: meta.DeviceInfoOwnerName ?? '',
    osVersion: meta.DeviceInfoOSVersion ?? '',
    phoneNumber: meta.MSISDN ?? '',
    extractionStart: parseUfdrDate(meta.DeviceInfoExtractionStartDateTime, lang),
    extractionEnd: parseUfdrDate(meta.DeviceInfoExtractionEndDateTime, lang),
    reportVersion: attrs.reportVersion ?? '',
    extractionType: attrs.extractionType ?? '',
    timeZone: (meta['Time zone settings (ID)'] ?? '').replace(/^_/, ''),
  }
}

function isStatus(jid: string): boolean {
  const j = jid.toLowerCase()
  return j === 'status' || j.startsWith('status@') || j === ''
}

export async function analyze(file: Blob & { name?: string }, onProgress: (p: Progress) => void): Promise<AnalyzeResult> {
  const warnings: string[] = []
  onProgress({ phase: 'zip', fraction: 0 })
  const zip = new ZipReader(file)
  await zip.open()
  const entry = zip.byName.get('report.xml')
  if (!entry) throw new Error('report.xml not found: this does not look like a UFDR report')

  const parser = new ReportParser()
  const dec = new TextDecoder('utf-8')
  const reader = (await zip.stream(entry)).getReader()
  let read = 0
  let lastReport = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    read += value.length
    parser.write(dec.decode(value, { stream: true }))
    if (read - lastReport > 4_000_000) { lastReport = read; onProgress({ phase: 'report', fraction: Math.min(1, read / entry.size) }) }
  }
  parser.write(dec.decode())
  parser.end()
  onProgress({ phase: 'report', fraction: 1 })

  // Contact names: saved contacts first, then names seen on incoming messages as a fallback.
  const names: Record<string, string> = {}
  for (const k of parser.contacts) {
    const nm = k.name.trim()
    if (!nm) continue
    for (const n of k.numbers) { const key = phoneKey(n); if (key && !(key in names)) names[key] = nm }
  }

  // Chats: WhatsApp + WhatsApp Business, "Status" excluded.
  const messages = new Map<string, Message[]>()
  const chats: ChatSummary[] = []
  const shared: LocationRecord[] = []
  for (const c of parser.chats) {
    if (!c.source.startsWith('WhatsApp') || isStatus(c.jid)) continue
    const id = String(chats.length)
    let deleted = 0
    let revoked = 0
    let first: number | null = null
    let last: number | null = null
    for (const m of c.messages) {
      if (m.deleted || m.revoked) deleted++
      if (m.revoked) revoked++
      if (m.ts !== null) {
        if (first === null || m.ts < first) first = m.ts
        if (last === null || m.ts > last) last = m.ts
      }
      if (m.lat !== null && m.lon !== null && validCoord(m.lat, m.lon)) {
        shared.push({ ts: m.ts, lat: m.lat, lon: m.lon, source: 'WhatsApp', name: '', category: '', description: '', chatId: id })
      }
    }
    messages.set(id, c.messages)
    const direct = !(c.jid.endsWith('@g.us') || c.jid.endsWith('@broadcast'))
    const jkey = direct ? phoneKey(c.jid) : ''
    if (jkey && !(jkey in names)) {
      const seenName = c.messages.find((m) => m.from === 'them' && m.sender && !phoneKey(m.sender))?.sender
      if (seenName) names[jkey] = seenName
    }
    chats.push({
      id, jid: c.jid, kind: c.jid.endsWith('@g.us') || c.jid.endsWith('@broadcast') ? 'group' : 'direct',
      app: c.source, name: c.name, contactName: jkey ? names[jkey] ?? '' : '', total: c.messages.length, deleted, revoked, first, last,
    })
  }

  // Locations: report records + points shared in chats (de-duplicated).
  const key = (l: LocationRecord) => `${l.ts}|${l.lat.toFixed(5)}|${l.lon.toFixed(5)}`
  const seen = new Set(parser.locations.map(key))
  const locations = [...parser.locations]
  for (const l of shared) if (!seen.has(key(l))) { seen.add(key(l)); locations.push(l) }
  // Keep chat context on report records that match a shared point.
  const sharedByKey = new Map(shared.map((l) => [key(l), l.chatId]))
  for (const l of locations) if (l.chatId === null && sharedByKey.has(key(l))) l.chatId = sharedByKey.get(key(l)) ?? null

  // Wi-Fi networks (raw plist, not part of report.xml).
  onProgress({ phase: 'wifi', fraction: 0 })
  let wifi: ReportSummary['wifi'] = []
  const wifiEntry = zip.find(WIFI_FILE)
  if (wifiEntry) {
    try { wifi = parseKnownNetworks(await zip.bytes(wifiEntry)) } catch (e) { warnings.push('wifi: ' + (e as Error).message) }
  }

  let totalMessages = 0, totalDeleted = 0, totalRevoked = 0
  let firstMessage: number | null = null, lastMessage: number | null = null
  for (const c of chats) {
    totalMessages += c.total; totalDeleted += c.deleted; totalRevoked += c.revoked
    if (c.first !== null && (firstMessage === null || c.first < firstMessage)) firstMessage = c.first
    if (c.last !== null && (lastMessage === null || c.last > lastMessage)) lastMessage = c.last
  }

  return {
    messages,
    summary: {
      fileName: file.name ?? '', fileSize: file.size,
      device: deviceInfo(parser.meta, parser.projectAttrs),
      chats, totalMessages, totalDeleted, totalRevoked, firstMessage, lastMessage, locations, wifi, names, warnings,
    },
  }
}
