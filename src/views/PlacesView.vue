<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { LocationRecord } from '@/core/types'
import { useReport } from '@/composables/useReport'
import { chatLabel } from '@/lib/chat'
import { fmtDateTime, fmtNumber, mapUrl } from '@/lib/format'
import { sourceLabel } from '@/lib/sources'

const { t, locale } = useI18n()
const { summary, go, showChat } = useReport()
const s = computed(() => summary.value!)
const tz = computed(() => s.value.device.timeZone)
const tab = ref('locations')

// "In period" = from the first WhatsApp message to the day after extraction. Anything else dated is flagged, not hidden.
const startMs = computed(() => s.value.firstMessage ?? Date.UTC(2010, 0, 1))
const endMs = computed(() => (s.value.device.extractionEnd ?? Date.now()) + 86_400_000)
const byDateDesc = (a: LocationRecord, b: LocationRecord) => (b.ts ?? 0) - (a.ts ?? 0)
const inPeriod = computed(() => s.value.locations.filter((l) => l.ts !== null && l.ts >= startMs.value && l.ts <= endMs.value).sort(byDateDesc))
const outside = computed(() => s.value.locations.filter((l) => l.ts !== null && (l.ts < startMs.value || l.ts > endMs.value)).sort(byDateDesc))
const undated = computed(() => s.value.locations.filter((l) => l.ts === null))

const wifi = computed(() => [...s.value.wifi].sort((a, b) => (b.joinedByUserAt ?? 0) - (a.joinedByUserAt ?? 0)))
const dt = (ts: number | null) => (ts === null ? t('places.never') : fmtDateTime(ts, locale.value, tz.value))
const src = (raw: string) => sourceLabel(raw, (k, p) => t(k, p ?? {}))
const detail = (l: LocationRecord) => [l.name, l.description, l.category].filter(Boolean).join(' · ')
const chatFor = (id: string | null) => s.value.chats.find((c) => c.id === id)
const openOutside = ref(false)
const openUndated = ref(false)
const th = 'text-[11.5px] font-semibold uppercase tracking-[.09em] text-muted-foreground'
</script>

<template>
  <section class="flex flex-col gap-6">
    <Button variant="link" class="h-auto self-start p-0 text-sm" @click="go('overview')">{{ t('app.backSummary') }}</Button>
    <div>
      <h1 class="text-[clamp(26px,3.6vw,34px)]">{{ t('places.title') }}</h1>
      <p class="mt-2 max-w-[66ch] text-muted-foreground">{{ t('places.lede') }}</p>
    </div>

    <Tabs v-model="tab" class="gap-6">
      <TabsList class="h-auto self-start rounded-sm p-0.5">
        <TabsTrigger value="locations" class="rounded-sm px-3 py-1.5">{{ t('places.tabLocations', { n: fmtNumber(s.locations.length, locale) }) }}</TabsTrigger>
        <TabsTrigger value="wifi" class="rounded-sm px-3 py-1.5">{{ t('places.tabWifi', { n: fmtNumber(s.wifi.length, locale) }) }}</TabsTrigger>
      </TabsList>

      <TabsContent value="locations" class="flex flex-col gap-6">
        <!-- one table renderer for all three sections -->
        <template v-for="sec in [
          { id: 'in', title: t('places.inPeriod', { n: fmtNumber(inPeriod.length, locale) }), rows: inPeriod, note: '', empty: t('places.inPeriodEmpty') },
        ]" :key="sec.id">
          <div>
            <div class="mb-3 border-b border-foreground pb-1.5"><h2 class="text-xl">{{ sec.title }}</h2></div>
            <p v-if="!sec.rows.length" class="text-muted-foreground">{{ sec.empty }}</p>
            <div v-else class="overflow-x-auto rounded-sm border border-border bg-card">
              <Table class="min-w-[720px]">
                <TableHeader><TableRow>
                  <TableHead :class="th">{{ t('places.th.when') }}</TableHead><TableHead :class="th">{{ t('places.th.where') }}</TableHead>
                  <TableHead :class="th">{{ t('places.th.source') }}</TableHead><TableHead :class="th">{{ t('places.th.map') }}</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  <TableRow v-for="(l, i) in sec.rows" :key="i" class="align-top">
                    <TableCell class="whitespace-nowrap tabular-nums">{{ dt(l.ts) }}</TableCell>
                    <TableCell class="whitespace-nowrap tabular-nums">{{ l.lat.toFixed(5) }}, {{ l.lon.toFixed(5) }}</TableCell>
                    <TableCell class="max-w-[380px] whitespace-normal [overflow-wrap:anywhere]">
                      <span class="font-medium">{{ src(l.source) }}</span>
                      <div v-if="detail(l)" class="text-sm text-muted-foreground">{{ detail(l) }}</div>
                      <button v-if="chatFor(l.chatId)" type="button" class="mt-0.5 block text-left text-sm text-primary underline underline-offset-2" @click="showChat(l.chatId!)">{{ t('places.sharedIn', { name: chatLabel(chatFor(l.chatId)!) }) }}</button>
                    </TableCell>
                    <TableCell class="whitespace-nowrap"><a :href="mapUrl(l.lat, l.lon)" target="_blank" rel="noopener noreferrer" class="text-primary underline underline-offset-2">{{ t('places.openMap') }} ↗</a></TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </div>
        </template>

        <Collapsible v-if="outside.length" v-model:open="openOutside" class="rounded-sm border border-border bg-card">
          <CollapsibleTrigger class="flex w-full items-center justify-between px-5 py-3 text-left font-serif text-lg font-semibold">
            {{ t('places.outside', { n: fmtNumber(outside.length, locale) }) }}<span class="text-sm font-sans font-normal text-muted-foreground">{{ openOutside ? '−' : '+' }}</span>
          </CollapsibleTrigger>
          <CollapsibleContent class="border-t border-rule-soft">
            <p class="px-5 py-3 text-sm text-muted-foreground">{{ t('places.outsideNote') }}</p>
            <div class="overflow-x-auto">
              <Table v-if="openOutside" class="min-w-[720px]">
                <TableBody>
                  <TableRow v-for="(l, i) in outside" :key="i" class="align-top">
                    <TableCell class="whitespace-nowrap tabular-nums">{{ dt(l.ts) }}</TableCell>
                    <TableCell class="whitespace-nowrap tabular-nums">{{ l.lat.toFixed(5) }}, {{ l.lon.toFixed(5) }}</TableCell>
                    <TableCell class="max-w-[380px] whitespace-normal [overflow-wrap:anywhere]"><span class="font-medium">{{ src(l.source) }}</span><div v-if="detail(l)" class="text-sm text-muted-foreground">{{ detail(l) }}</div></TableCell>
                    <TableCell class="whitespace-nowrap"><a :href="mapUrl(l.lat, l.lon)" target="_blank" rel="noopener noreferrer" class="text-primary underline underline-offset-2">{{ t('places.openMap') }} ↗</a></TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </CollapsibleContent>
        </Collapsible>

        <Collapsible v-if="undated.length" v-model:open="openUndated" class="rounded-sm border border-border bg-card">
          <CollapsibleTrigger class="flex w-full items-center justify-between px-5 py-3 text-left font-serif text-lg font-semibold">
            {{ t('places.undated', { n: fmtNumber(undated.length, locale) }) }}<span class="text-sm font-sans font-normal text-muted-foreground">{{ openUndated ? '−' : '+' }}</span>
          </CollapsibleTrigger>
          <CollapsibleContent class="border-t border-rule-soft">
            <p class="px-5 py-3 text-sm text-muted-foreground">{{ t('places.undatedNote') }}</p>
            <div class="overflow-x-auto">
              <Table v-if="openUndated" class="min-w-[720px]">
                <TableBody>
                  <TableRow v-for="(l, i) in undated" :key="i" class="align-top">
                    <TableCell class="whitespace-nowrap tabular-nums">{{ t('places.noDate') }}</TableCell>
                    <TableCell class="whitespace-nowrap tabular-nums">{{ l.lat.toFixed(5) }}, {{ l.lon.toFixed(5) }}</TableCell>
                    <TableCell class="max-w-[380px] whitespace-normal [overflow-wrap:anywhere]"><span class="font-medium">{{ src(l.source) }}</span><div v-if="detail(l)" class="text-sm text-muted-foreground">{{ detail(l) }}</div></TableCell>
                    <TableCell class="whitespace-nowrap"><a :href="mapUrl(l.lat, l.lon)" target="_blank" rel="noopener noreferrer" class="text-primary underline underline-offset-2">{{ t('places.openMap') }} ↗</a></TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </CollapsibleContent>
        </Collapsible>
        <p class="text-sm text-muted-foreground">{{ t('places.mapNote') }}</p>
      </TabsContent>

      <TabsContent value="wifi" class="flex flex-col gap-4">
        <p class="max-w-[66ch] text-muted-foreground">{{ t('places.wifiLede') }}</p>
        <p v-if="!wifi.length" class="text-muted-foreground">{{ t('places.wifiEmpty') }}</p>
        <div v-else class="overflow-x-auto rounded-sm border border-border bg-card">
          <Table class="min-w-[820px]">
            <TableHeader><TableRow>
              <TableHead :class="th">{{ t('places.wifiTh.name') }}</TableHead><TableHead :class="th">{{ t('places.wifiTh.joined') }}</TableHead>
              <TableHead :class="th">{{ t('places.wifiTh.auto') }}</TableHead><TableHead :class="th">{{ t('places.wifiTh.added') }}</TableHead>
              <TableHead :class="th">{{ t('places.wifiTh.updated') }}</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              <TableRow v-for="(w, i) in wifi" :key="i">
                <TableCell class="min-w-[170px] whitespace-normal font-medium [overflow-wrap:anywhere]">{{ w.ssid }}</TableCell>
                <TableCell class="whitespace-nowrap tabular-nums">{{ dt(w.joinedByUserAt) }}</TableCell>
                <TableCell class="whitespace-nowrap tabular-nums">{{ dt(w.joinedBySystemAt) }}</TableCell>
                <TableCell class="whitespace-nowrap tabular-nums">{{ dt(w.addedAt) }}</TableCell>
                <TableCell class="whitespace-nowrap tabular-nums">{{ dt(w.updatedAt) }}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
        <p class="text-sm text-muted-foreground">{{ t('places.wifiNote') }}</p>
      </TabsContent>
    </Tabs>
  </section>
</template>
