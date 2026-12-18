<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { MapPin } from '@lucide/vue'
import AttachmentItem from '@/components/AttachmentItem.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { Message } from '@/core/types'
import { useReport } from '@/composables/useReport'
import { chatLabel, chatNumber, senderLabel } from '@/lib/chat'
import { dayKey, fmtDate, fmtNumber, fmtTime, mapUrl } from '@/lib/format'

const { t, locale } = useI18n()
const { currentChat: chat, summary, getMessages, showConversations, convMode } = useReport()
const PAGE = 200
const page = ref(0)
const items = ref<Message[]>([])
const total = ref(0)
const loading = ref(false)
const tz = computed(() => summary.value!.device.timeZone)
const pages = computed(() => Math.max(1, Math.ceil(total.value / PAGE)))

async function load() {
  if (!chat.value) return
  loading.value = true
  const seq = ++loadSeq
  const r = await getMessages(chat.value.id, page.value * PAGE, PAGE, { q: q.value, from: from.value, to: to.value, tz: tz.value })
  if (seq !== loadSeq) return // a newer request superseded this one
  items.value = r.items
  total.value = r.total
  loading.value = false
  window.scrollTo(0, 0)
}
let loadSeq = 0
const q = ref('')
const from = ref('')
const to = ref('')
const filtered = computed(() => !!(q.value.trim() || from.value || to.value))
let timer: ReturnType<typeof setTimeout> | undefined
function refilter() { page.value = 0; load() }
watch(chat, () => { q.value = ''; from.value = ''; to.value = ''; page.value = 0; load() }, { immediate: true })
watch(page, load)
watch(q, () => { clearTimeout(timer); timer = setTimeout(refilter, 250) })
watch([from, to], refilter)
function clearFilters() { q.value = ''; from.value = ''; to.value = '' }

type Row = { kind: 'day'; label: string } | { kind: 'msg'; m: Message; key: number }
const rows = computed<Row[]>(() => {
  const out: Row[] = []
  let last = ''
  items.value.forEach((m, i) => {
    if (m.ts !== null) {
      const k = dayKey(m.ts, tz.value)
      if (k !== last) { last = k; out.push({ kind: 'day', label: fmtDate(m.ts, locale.value, tz.value) }) }
    }
    out.push({ kind: 'msg', m, key: i })
  })
  return out
})
const isGroup = computed(() => chat.value?.kind === 'group')
const meta = computed(() => {
  const c = chat.value!
  const n = fmtNumber(c.total, locale.value), d = fmtNumber(c.deleted, locale.value)
  if (c.first === null || c.last === null) return t('chat.metaNoDates', { n, d })
  return t('chat.meta', { n, d, from: fmtDate(c.first, locale.value, tz.value, 'medium'), to: fmtDate(c.last, locale.value, tz.value, 'medium') })
})
</script>

<template>
  <section v-if="chat" class="flex flex-col gap-6">
    <Button variant="link" class="h-auto self-start p-0 text-sm" @click="showConversations(convMode)">← {{ t('app.back') }}</Button>
    <div>
      <h1 class="text-[clamp(26px,3.6vw,34px)]">{{ chatLabel(chat) }}</h1>
      <p v-if="chatNumber(chat)" class="mt-1 tabular-nums text-muted-foreground">{{ chatNumber(chat) }}</p>
      <p class="mt-2 text-muted-foreground">{{ meta }}</p>
    </div>

    <div class="flex flex-wrap items-end gap-3 rounded-sm border border-border bg-card p-3 sm:p-4">
      <label class="flex min-w-[220px] flex-1 flex-col gap-1 text-sm font-medium">
        {{ t('chat.searchLabel') }}
        <Input v-model="q" type="search" class="rounded-sm" :placeholder="t('chat.searchPlaceholder')" />
      </label>
      <label class="flex flex-col gap-1 text-sm font-medium">
        {{ t('chat.dateFrom') }}
        <Input v-model="from" type="date" class="rounded-sm" :max="to || undefined" />
      </label>
      <label class="flex flex-col gap-1 text-sm font-medium">
        {{ t('chat.dateTo') }}
        <Input v-model="to" type="date" class="rounded-sm" :min="from || undefined" />
      </label>
      <Button v-if="filtered" variant="outline" class="rounded-sm" @click="clearFilters">{{ t('chat.clear') }}</Button>
      <p v-if="filtered && !loading" class="basis-full text-sm text-muted-foreground">{{ total ? t('chat.matches', { n: fmtNumber(total, locale) }, total) : t('chat.noMatches') }}</p>
    </div>

    <nav v-if="pages > 1" class="flex flex-wrap items-center gap-2 text-sm" aria-label="Pages">
      <Button variant="outline" size="sm" class="rounded-sm" :disabled="page === 0" @click="page = 0">{{ t('chat.first') }}</Button>
      <Button variant="outline" size="sm" class="rounded-sm" :disabled="page === 0" @click="page--">{{ t('chat.prev') }}</Button>
      <Button variant="outline" size="sm" class="rounded-sm" :disabled="page >= pages - 1" @click="page++">{{ t('chat.next') }}</Button>
      <Button variant="outline" size="sm" class="rounded-sm" :disabled="page >= pages - 1" @click="page = pages - 1">{{ t('chat.last') }}</Button>
      <span class="ml-2 tabular-nums text-muted-foreground">{{ t('chat.page', { from: fmtNumber(page * PAGE + 1, locale), to: fmtNumber(Math.min(total, (page + 1) * PAGE), locale), total: fmtNumber(total, locale) }) }}</span>
    </nav>

    <div class="flex flex-col gap-2 rounded-sm border border-border bg-card p-3 sm:p-5" :class="{ 'opacity-60': loading }">
      <template v-for="(r, i) in rows" :key="i">
        <div v-if="r.kind === 'day'" class="my-2 self-center border-y border-rule-soft px-3.5 py-0.5 text-[12.5px] tracking-wide text-muted-foreground">{{ r.label }}</div>
        <div v-else-if="r.m.from === 'system'" class="self-center px-3 text-center text-[13px] text-muted-foreground">{{ r.m.body || t('chat.system') }}</div>
        <div
          v-else
          class="flex max-w-[92%] flex-col gap-0.5 rounded-sm border px-3 py-2 break-words sm:max-w-[min(78%,520px)]"
          :class="[
            r.m.from === 'me' ? 'self-end border-border bg-secondary' : 'self-start border-rule-soft bg-background',
            (r.m.deleted || r.m.revoked) && '!border-dashed !border-amber-bar !bg-amber-tint',
          ]"
        >
          <span v-if="r.m.revoked" class="text-[11.5px] font-semibold uppercase tracking-[.06em] text-amber">
            {{ t('chat.revokedLabel') }}
          </span>
          <span v-else-if="r.m.deleted" class="text-[11.5px] font-semibold uppercase tracking-[.06em] text-amber">
            {{ t('chat.deletedLabel') }} · {{ r.m.body ? t('chat.recovered') : t('chat.notRecovered') }}
          </span>
          <span v-if="isGroup && r.m.from === 'them' && r.m.sender" class="text-[12.5px] font-semibold text-primary">{{ senderLabel(r.m.sender, summary!.names) }}</span>
          <span v-if="r.m.body" class="whitespace-pre-wrap" :class="{ italic: r.m.deleted || r.m.revoked }">{{ r.m.body }}</span>
          <span v-else-if="!r.m.deleted && !r.m.attachments && r.m.lat === null" class="text-muted-foreground">{{ t('chat.empty') }}</span>
          <AttachmentItem v-for="(f, fi) in r.m.files" :key="fi" :file="f" />
          <a v-if="r.m.lat !== null && r.m.lon !== null" :href="mapUrl(r.m.lat, r.m.lon)" target="_blank" rel="noopener noreferrer" class="flex items-center gap-1.5 text-[13.5px] text-primary underline underline-offset-2">
            <MapPin class="size-3.5" />{{ t('chat.sharedLocation') }} · {{ t('chat.openMap') }} ↗
          </a>
          <time class="text-xs tabular-nums text-muted-foreground">{{ r.m.ts !== null ? fmtTime(r.m.ts, locale, tz) : t('chat.noDate') }}</time>
        </div>
      </template>
    </div>
    <p class="text-sm text-muted-foreground">{{ t('chat.note') }}</p>
  </section>
</template>
