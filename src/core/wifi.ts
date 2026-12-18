import { isDate, parseBplist, type PlistValue } from './bplist.ts'
import type { WifiNetwork } from './types.ts'

const utf8 = new TextDecoder('utf-8')

/** Some SSIDs are stored with XML numeric entities (e.g. &#199;). Decode them for display. */
function decodeEntities(s: string): string {
  return s.replace(/&#(\d+);/g, (m, d) => { const c = Number(d); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : m })
}

function asDate(v: PlistValue | undefined): number | null {
  return v !== undefined && isDate(v) ? v.date : null
}

/** Reads com.apple.wifi.known-networks.plist (iOS). */
export function parseKnownNetworks(bytes: Uint8Array): WifiNetwork[] {
  const root = parseBplist(bytes)
  if (!root || typeof root !== 'object' || Array.isArray(root) || root instanceof Uint8Array || isDate(root)) return []
  const out: WifiNetwork[] = []
  for (const [key, raw] of Object.entries(root as { [k: string]: PlistValue })) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw instanceof Uint8Array || isDate(raw)) continue
    const v = raw as { [k: string]: PlistValue }
    let ssid = ''
    if (v.SSID instanceof Uint8Array) ssid = utf8.decode(v.SSID)
    else if (typeof v.SSID === 'string') ssid = v.SSID
    else ssid = key.replace(/^wifi\.network\.ssid\./, '')
    const os = v.__OSSpecific__
    let bssidCount = 0
    if (os && typeof os === 'object' && !Array.isArray(os) && !(os instanceof Uint8Array) && !isDate(os)) {
      const list = (os as { [k: string]: PlistValue }).networkKnownBSSListKey
      if (Array.isArray(list)) bssidCount = list.length
    }
    out.push({
      ssid: decodeEntities(ssid),
      addedAt: asDate(v.AddedAt),
      joinedByUserAt: asDate(v.JoinedByUserAt),
      joinedBySystemAt: asDate(v.JoinedBySystemAt),
      updatedAt: asDate(v.UpdatedAt),
      bssidCount,
    })
  }
  return out
}
