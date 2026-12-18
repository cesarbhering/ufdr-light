import { SaxesParser } from 'saxes'
import type { LocationRecord, Message } from './types.ts'

export interface ParsedContact {
  source: string
  name: string
  numbers: string[]
}

export interface ParsedChat {
  source: string
  jid: string
  name: string
  chatDeleted: boolean
  messages: Message[]
}

const BODY_LIMIT = 4000
const CHAT = '/project/decodedData/modelType:Chat/model:Chat'
const CONTACT = '/project/decodedData/modelType:Contact/model:Contact'
const LOC = '/project/decodedData/modelType:Location/model:Location'
const MSG = '/multiModelField:Messages/model:InstantMessage'
const FROM = MSG + '/modelField:From/model:Party'
const ATT = MSG + '/multiModelField:Attachments/model:Attachment'
const POS = MSG + '/modelField:Position/model:Coordinate'

/** WhatsApp's placeholder for "delete for everyone" (the report keeps it as ordinary, intact text). */
const REVOKED = /^(this message was deleted|you deleted this message|esta mensagem foi (apagada|exclu[ií]da)|voc[eê] (apagou|excluiu) esta mensagem|se elimin[oó] este mensaje|eliminaste este mensaje)\.?$/i
export function isRevoked(body: string): boolean {
  const b = body.replace(/^[^\p{L}]+/u, '').trim()
  if (REVOKED.test(b)) return true
  return body.startsWith('\u{1F6AB}') && body.length <= 60 && /exclu[ií]d|exclu[ií]u|apagad|apagou|deleted|elimin/i.test(body)
}

function ts(s: string): number | null {
  const t = Date.parse(s)
  return Number.isNaN(t) ? null : t
}

/**
 * Streaming reader for Cellebrite report.xml. Only the parts needed for the summary are kept:
 * metadata items, WhatsApp chats with their messages, and Location records.
 */
export class ReportParser {
  meta: Record<string, string> = {}
  projectAttrs: Record<string, string> = {}
  chats: ParsedChat[] = []
  locations: LocationRecord[] = []
  contacts: ParsedContact[] = []

  private sax = new SaxesParser({ xmlns: false })
  private cur = ''
  private stack: string[] = []
  private skip = 0
  private capture: string | null = null
  private buf = ''
  private metaName = ''

  private chat: ParsedChat | null = null
  private chatBase = ''
  private msg: Message | null = null
  private fromOwner = false
  private fromId = ''
  private fromName = ''
  private contact: ParsedContact | null = null
  private contactBase = ''
  private loc: Partial<LocationRecord> | null = null
  private locBase = ''
  private lat = NaN
  private lon = NaN

  constructor() {
    const s = this.sax
    s.on('opentag', (t) => this.open(t.name, t.attributes as Record<string, string>))
    s.on('closetag', (t) => this.close(t.name))
    s.on('text', (x) => { if (this.capture !== null) this.buf += x })
    s.on('cdata', (x) => { if (this.capture !== null) this.buf += x })
    s.on('error', (e) => { throw e })
  }

  write(chunk: string) { this.sax.write(chunk) }
  end() { this.sax.close() }

  private open(tag: string, a: Record<string, string>) {
    if (this.skip > 0) { this.skip++; return }
    const cur = this.cur
    if (cur === '' && tag === 'project') this.projectAttrs = { ...a }
    if (cur === '/project' && tag !== 'metadata' && tag !== 'decodedData') { this.skip = 1; return }
    if (cur === '/project/decodedData' && tag === 'modelType' && a.type !== 'Chat' && a.type !== 'Location' && a.type !== 'Contact') { this.skip = 1; return }

    let seg: string
    switch (tag) {
      case 'model': seg = 'model:' + a.type; break
      case 'modelType': seg = 'modelType:' + a.type; break
      case 'field': case 'modelField': case 'multiModelField': seg = tag + ':' + a.name; break
      default: seg = tag
    }
    this.stack.push(cur)
    const path = cur + '/' + seg
    this.cur = path

    if (path === '/project/metadata/item') { this.metaName = a.name ?? ''; this.capture = 'meta'; this.buf = ''; return }

    if (this.chat) {
      if (!path.startsWith(this.chatBase)) return
      const rel = path.substring(this.chatBase.length)
      if (tag === 'value') {
        switch (rel) {
          case '/field:Source/value': this.begin('c.source'); break
          case '/field:Id/value': this.begin('c.id'); break
          case '/field:Name/value': this.begin('c.name'); break
          case MSG + '/field:Body/value': this.begin('m.body'); break
          case MSG + '/field:TimeStamp/value': this.begin('m.ts'); break
          case FROM + '/field:IsPhoneOwner/value': this.begin('m.owner'); break
          case FROM + '/field:Identifier/value': this.begin('m.fromId'); break
          case FROM + '/field:Name/value': this.begin('m.fromName'); break
          case ATT + '/field:ContentType/value': this.begin('a.type'); break
          case ATT + '/field:Filename/value': this.begin('a.name'); break
          case ATT + '/field:attachment_extracted_path/value': this.begin('a.path'); break
          case POS + '/field:Latitude/value': this.begin('m.lat'); break
          case POS + '/field:Longitude/value': this.begin('m.lon'); break
        }
      } else if (tag === 'model') {
        if (rel === MSG) {
          this.msg = { ts: null, from: 'them', sender: '', body: '', deleted: a.deleted_state === 'Deleted', revoked: false, attachments: 0, files: [], lat: null, lon: null }
          this.fromOwner = false; this.fromId = ''; this.fromName = ''
          this.lat = NaN; this.lon = NaN
        } else if (rel === MSG + '/multiModelField:Attachments/model:Attachment' && this.msg) {
          this.msg.attachments++
          this.msg.files.push({ path: '', type: '', name: '' })
        }
      }
      return
    }
    if (this.contact) {
      if (!path.startsWith(this.contactBase)) return
      if (tag === 'value') {
        switch (path.substring(this.contactBase.length)) {
          case '/field:Source/value': this.begin('k.source'); break
          case '/field:Name/value': this.begin('k.name'); break
          case '/multiModelField:Entries/model:PhoneNumber/field:Value/value': this.begin('k.num'); break
        }
      }
      return
    }
    if (this.loc) {
      if (!path.startsWith(this.locBase)) return
      if (tag === 'value') {
        switch (path.substring(this.locBase.length)) {
          case '/field:Source/value': this.begin('l.source'); break
          case '/field:TimeStamp/value': this.begin('l.ts'); break
          case '/field:Name/value': this.begin('l.name'); break
          case '/field:Category/value': this.begin('l.category'); break
          case '/field:Description/value': this.begin('l.description'); break
          case '/modelField:Position/model:Coordinate/field:Latitude/value': this.begin('l.lat'); break
          case '/modelField:Position/model:Coordinate/field:Longitude/value': this.begin('l.lon'); break
        }
      }
      return
    }
    if (tag === 'model') {
      if (path === CHAT) {
        this.chat = { source: '', jid: '', name: '', chatDeleted: a.deleted_state === 'Deleted', messages: [] }
        this.chatBase = path
      } else if (path === CONTACT) {
        this.contact = { source: '', name: '', numbers: [] }
        this.contactBase = path
      } else if (path === LOC) {
        this.loc = { source: '', name: '', category: '', description: '', ts: null, chatId: null }
        this.locBase = path
        this.lat = NaN; this.lon = NaN
      }
    }
  }

  private begin(key: string) { this.capture = key; this.buf = '' }

  private close(tag: string) {
    if (this.skip > 0) { this.skip--; return }
    const path = this.cur
    if (this.capture !== null && (tag === 'value' || tag === 'item')) {
      this.apply(this.capture, this.buf.trim())
      this.capture = null
    }
    if (tag === 'model') {
      if (this.chat) {
        if (path === this.chatBase + MSG && this.msg) this.endMessage()
        else if (path === this.chatBase) {
          this.chats.push(this.chat)
          this.chat = null
          this.msg = null
        }
      } else if (this.contact && path === this.contactBase) {
        this.contacts.push(this.contact)
        this.contact = null
      } else if (this.loc && path === this.locBase) {
        this.endLocation()
      }
    }
    this.cur = this.stack.pop() ?? ''
  }

  private apply(key: string, v: string) {
    switch (key) {
      case 'meta': if (this.metaName && !(this.metaName in this.meta)) this.meta[this.metaName] = v; break
      case 'c.source': if (this.chat) this.chat.source = v; break
      case 'c.id': if (this.chat) this.chat.jid = v; break
      case 'c.name': if (this.chat) this.chat.name = v; break
      case 'm.body': if (this.msg) this.msg.body = v.length > BODY_LIMIT ? v.slice(0, BODY_LIMIT) : v; break
      case 'm.ts': if (this.msg) this.msg.ts = ts(v); break
      case 'm.owner': this.fromOwner = v === 'True' || v === 'true'; break
      case 'm.fromId': this.fromId = v; break
      case 'm.fromName': this.fromName = v; break
      case 'a.type': case 'a.name': case 'a.path': {
        const f = this.msg?.files[this.msg.files.length - 1]
        if (f) { if (key === 'a.type') f.type = v; else if (key === 'a.name') f.name = v; else f.path = v.replace(/\\/g, '/') }
        break
      }
      case 'm.lat': this.lat = parseFloat(v); break
      case 'm.lon': this.lon = parseFloat(v); break
      case 'k.source': if (this.contact) this.contact.source = v; break
      case 'k.name': if (this.contact) this.contact.name = v; break
      case 'k.num': if (this.contact && v) this.contact.numbers.push(v); break
      case 'l.source': if (this.loc) this.loc.source = v; break
      case 'l.ts': if (this.loc) this.loc.ts = ts(v); break
      case 'l.name': if (this.loc) this.loc.name = v; break
      case 'l.category': if (this.loc) this.loc.category = v; break
      case 'l.description': if (this.loc) this.loc.description = v; break
      case 'l.lat': this.lat = parseFloat(v); break
      case 'l.lon': this.lon = parseFloat(v); break
    }
  }

  private endMessage() {
    const m = this.msg!
    if (this.fromId === 'System Message') m.from = 'system'
    else m.from = this.fromOwner ? 'me' : 'them'
    m.sender = this.fromName || this.fromId
    m.revoked = !m.deleted && m.from !== 'system' && isRevoked(m.body)
    if (Number.isFinite(this.lat) && Number.isFinite(this.lon)) { m.lat = this.lat; m.lon = this.lon }
    this.chat!.messages.push(m)
    this.msg = null
  }

  private endLocation() {
    const l = this.loc!
    this.loc = null
    if (validCoord(this.lat, this.lon)) {
      this.locations.push({
        ts: l.ts ?? null, lat: this.lat, lon: this.lon, source: l.source ?? '', name: l.name ?? '',
        category: l.category ?? '', description: l.description ?? '', chatId: null,
      })
    }
  }
}

export function validCoord(lat: number, lon: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0)
}
