import type { ChatSummary } from '@/core/types'
import { formatJid } from '@/core/phone'

export function chatLabel(c: ChatSummary): string {
  if (c.kind === 'direct') return formatJid(c.jid)
  return c.name || formatJid(c.jid)
}

/** Sender strings from the report are either a JID/number or a saved name. */
export function senderLabel(s: string): string {
  return /^\d{8,15}(@|$)/.test(s) ? formatJid(s) : s
}
