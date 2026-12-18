/** "553199246011@s.whatsapp.net" -> "+55 31 99924-6011". Falls back to "+digits". */
export function formatJid(jid: string): string {
  const user = jid.split('@')[0]
  if (!/^\d{8,15}$/.test(user)) return user
  if (user.startsWith('55') && (user.length === 13 || user.length === 12)) {
    const ddd = user.slice(2, 4)
    const rest = user.slice(4)
    const cut = rest.length - 4
    return `+55 ${ddd} ${rest.slice(0, cut)}-${rest.slice(cut)}`
  }
  return '+' + user
}
