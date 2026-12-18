/** Binary property list (bplist00) reader. Returns plain JS values; Data becomes Uint8Array, Date becomes epoch ms. */

export type PlistValue = null | boolean | number | string | Uint8Array | PlistValue[] | { [k: string]: PlistValue } | { date: number }

const APPLE_EPOCH_MS = 978307200000

export function isDate(v: unknown): v is { date: number } {
  return typeof v === 'object' && v !== null && 'date' in v && Object.keys(v).length === 1
}

export function parseBplist(buf: Uint8Array): PlistValue {
  const magic = String.fromCharCode(...buf.subarray(0, 8))
  if (magic !== 'bplist00') throw new Error('Not a binary plist')
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  const t = buf.length - 32
  const offSize = buf[t + 6]
  const refSize = buf[t + 7]
  const numObjs = Number(dv.getBigUint64(t + 8))
  const top = Number(dv.getBigUint64(t + 16))
  const tableOff = Number(dv.getBigUint64(t + 24))

  const readUInt = (pos: number, size: number): number => {
    let v = 0
    for (let i = 0; i < size; i++) v = v * 256 + buf[pos + i]
    return v
  }
  const objOffset = (i: number) => readUInt(tableOff + i * offSize, offSize)
  const utf8 = new TextDecoder('utf-8')

  const lengthAt = (pos: number, low: number): [number, number] => {
    if (low !== 0xf) return [low, pos + 1]
    const m = buf[pos + 1]
    const size = 1 << (m & 0xf)
    return [readUInt(pos + 2, size), pos + 2 + size]
  }

  const cache = new Map<number, PlistValue>()
  const read = (idx: number, depth = 0): PlistValue => {
    if (depth > 64) throw new Error('Plist nesting too deep')
    if (idx >= numObjs) throw new Error('Bad object reference')
    const hit = cache.get(idx)
    if (hit !== undefined) return hit
    const pos = objOffset(idx)
    const marker = buf[pos]
    const kind = marker >> 4
    const low = marker & 0xf
    let out: PlistValue
    switch (kind) {
      case 0x0:
        out = low === 0x8 ? false : low === 0x9 ? true : null
        break
      case 0x1:
        out = readUInt(pos + 1, 1 << low)
        break
      case 0x2:
        out = low === 2 ? dv.getFloat32(pos + 1) : dv.getFloat64(pos + 1)
        break
      case 0x3:
        out = { date: Math.round(dv.getFloat64(pos + 1) * 1000) + APPLE_EPOCH_MS }
        break
      case 0x4: {
        const [len, start] = lengthAt(pos, low)
        out = buf.slice(start, start + len)
        break
      }
      case 0x5: {
        const [len, start] = lengthAt(pos, low)
        out = utf8.decode(buf.subarray(start, start + len))
        break
      }
      case 0x6: {
        const [len, start] = lengthAt(pos, low)
        let s = ''
        for (let i = 0; i < len; i++) s += String.fromCharCode((buf[start + i * 2] << 8) | buf[start + i * 2 + 1])
        out = s
        break
      }
      case 0x8:
        out = readUInt(pos + 1, low + 1)
        break
      case 0xa: {
        const [len, start] = lengthAt(pos, low)
        const arr: PlistValue[] = []
        for (let i = 0; i < len; i++) arr.push(read(readUInt(start + i * refSize, refSize), depth + 1))
        out = arr
        break
      }
      case 0xd: {
        const [len, start] = lengthAt(pos, low)
        const obj: { [k: string]: PlistValue } = {}
        for (let i = 0; i < len; i++) {
          const k = read(readUInt(start + i * refSize, refSize), depth + 1)
          const v = read(readUInt(start + (len + i) * refSize, refSize), depth + 1)
          obj[String(k)] = v
        }
        out = obj
        break
      }
      default:
        out = null
    }
    cache.set(idx, out)
    return out
  }
  return read(top)
}
