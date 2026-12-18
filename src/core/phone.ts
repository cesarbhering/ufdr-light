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

/**
 * Comparable key for a phone number or JID. Brazilian mobile numbers appear with and without the extra 9
 * (55 31 9xxxx-xxxx vs 55 31 xxxx-xxxx), so the 9 is dropped. Returns '' when it is not a phone number.
 */
export function phoneKey(s: string): string {
  const user = s.split('@')[0]
  if (!/^[+\d][\d\s().-]*$/.test(user.trim())) return ''
  let d = user.replace(/\D/g, '')
  if (d.length < 8 || d.length > 15) return ''
  if (d.startsWith('55') && d.length === 13 && d[4] === '9') d = d.slice(0, 4) + d.slice(5)
  return d
}
