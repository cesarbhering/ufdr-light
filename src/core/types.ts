export type ChatKind = 'direct' | 'group'

export interface ChatSummary {
  id: string
  jid: string
  kind: ChatKind
  app: string
  /** Group subject, when the report has one. */
  name: string
  /** Saved contact name for one-to-one chats, when the report has one. */
  contactName: string
  total: number
  /** Deleted messages, including those deleted for everyone. */
  deleted: number
  /** Subset of `deleted`: deleted for everyone (no content kept). */
  revoked: number
  first: number | null
  last: number | null
}

export interface Attachment {
  /** Path of the file inside the UFDR (forward slashes). Empty when the file was not extracted. */
  path: string
  /** MIME type as recorded by the report (may be wrong for thumbnails). */
  type: string
  name: string
}

export interface Message {
  ts: number | null
  from: 'me' | 'them' | 'system'
  sender: string
  body: string
  deleted: boolean
  /** "Deleted for everyone": WhatsApp left only a placeholder line. The report marks these as intact. */
  revoked: boolean
  attachments: number
  files: Attachment[]
  lat: number | null
  lon: number | null
}

export interface LocationRecord {
  ts: number | null
  lat: number
  lon: number
  /** Raw source string from the report (may be empty). */
  source: string
  name: string
  category: string
  description: string
  /** Set when the point was shared inside a chat. */
  chatId: string | null
}

export interface WifiNetwork {
  ssid: string
  addedAt: number | null
  joinedByUserAt: number | null
  joinedBySystemAt: number | null
  updatedAt: number | null
  bssidCount: number
}

export interface DeviceInfo {
  model: string
  manufacturer: string
  owner: string
  osVersion: string
  phoneNumber: string
  extractionStart: number | null
  extractionEnd: number | null
  reportVersion: string
  extractionType: string
  /** IANA zone the device was set to, e.g. America/Sao_Paulo (empty when unknown). */
  timeZone: string
}

export interface ReportSummary {
  fileName: string
  fileSize: number
  device: DeviceInfo
  /** WhatsApp and WhatsApp Business, "Status" excluded. */
  chats: ChatSummary[]
  totalMessages: number
  totalDeleted: number
  totalRevoked: number
  firstMessage: number | null
  lastMessage: number | null
  locations: LocationRecord[]
  wifi: WifiNetwork[]
  /** Phone key (see phoneKey) to contact name. */
  names: Record<string, string>
  warnings: string[]
}
