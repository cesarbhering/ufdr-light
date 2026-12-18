/** Friendly names for the raw "Source" strings Cellebrite stores on location records. */
const KNOWN: Record<string, string> = {
  'Apple Maps': 'Apple Maps',
  'group.com.apple.Maps': 'Apple Maps',
  'WhatsApp': 'WhatsApp',
  'group.net.whatsapp.WhatsApp.shared': 'WhatsApp',
  'WhatsApp Business': 'WhatsApp Business',
  'group.net.whatsapp.WhatsAppSMB.shared': 'WhatsApp Business',
  'group.com.burbn.instagram': 'Instagram',
}
const GAMES: Record<string, string> = { freefireth: 'Free Fire' }

export function sourceLabel(raw: string, t: (k: string, p?: Record<string, string>) => string): string {
  if (!raw) return t('sources.unspecified')
  if (KNOWN[raw]) return KNOWN[raw]
  if (GAMES[raw]) return t('sources.game', { name: GAMES[raw] })
  return raw
}
