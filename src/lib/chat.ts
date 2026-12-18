import type { ChatSummary } from '@/core/types'
import { formatJid, phoneKey } from '@/core/phone'

/** Contact name when the report has one, otherwise the phone number. */
export function chatLabel(c: ChatSummary): string {
  if (c.kind === 'direct') return c.contactName || formatJid(c.jid)
  return c.name || formatJid(c.jid)
}

/** The phone number, shown next to a contact name (empty when the label already is the number). */
export function chatNumber(c: ChatSummary): string {
  return c.kind === 'direct' && c.contactName ? formatJid(c.jid) : ''
}

/** Sender strings from the report are either a JID/number or a saved name. */
export function senderLabel(s: string, names: Record<string, string> = {}): string {
  if (!/^\d{8,15}(@|$)/.test(s)) return s
  const k = phoneKey(s)
  return (k && names[k]) || formatJid(s)
}
