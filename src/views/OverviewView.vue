<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import InfoTip from '@/components/InfoTip.vue'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { useReport } from '@/composables/useReport'
import { chatLabel } from '@/lib/chat'
import { fmtBytes, fmtDate, fmtNumber, monthsBetween } from '@/lib/format'

const { t, locale } = useI18n()
const { summary, showConversations, showChat, go } = useReport()
const s = computed(() => summary.value!)
const tz = computed(() => s.value.device.timeZone)
const top = computed(() => s.value.chats.filter((c) => c.kind === 'direct').sort((a, b) => b.total - a.total).slice(0, 5))
const months = computed(() => (s.value.firstMessage !== null && s.value.lastMessage !== null ? monthsBetween(s.value.firstMessage, s.value.lastMessage) : 0))
const label = 'text-[11.5px] font-semibold uppercase tracking-[.09em] text-muted-foreground'
</script>

<template>
  <section class="flex flex-col gap-8">
    <div class="flex flex-col gap-4 rounded-sm border border-border border-t-[3px] border-t-navy bg-card px-7 py-6">
      <div class="flex flex-wrap items-end justify-between gap-6">
        <div>
          <span :class="label">{{ t('overview.periodLabel') }}</span>
          <p v-if="s.firstMessage !== null && s.lastMessage !== null" class="mt-1.5 font-serif text-[clamp(26px,4.2vw,40px)] font-semibold leading-[1.15]">
            {{ fmtDate(s.firstMessage, locale, tz) }}<span class="px-[.3em] font-normal text-muted-foreground">{{ t('overview.periodTo') }}</span>{{ fmtDate(s.lastMessage, locale, tz) }}
          </p>
          <p v-else class="mt-1.5 text-muted-foreground">{{ t('overview.noMessages') }}</p>
        </div>
        <div class="text-sm text-muted-foreground sm:text-right">
          <b v-if="s.firstMessage !== null" class="font-semibold text-foreground">{{ t('overview.duration', months) }}</b><br v-if="s.firstMessage !== null">
          <template v-if="s.device.extractionEnd !== null">{{ t('overview.extractedOn') }} <b class="font-semibold text-foreground">{{ fmtDate(s.device.extractionEnd, locale, 'UTC') }}</b></template>
        </div>
      </div>
    </div>

    <dl class="m-0 grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] rounded-sm border border-border bg-card">
      <div v-for="f in [
        { k: 'overview.device', v: [s.device.manufacturer, s.device.model].filter(Boolean).join(' ') },
        { k: 'overview.owner', v: s.device.owner },
        { k: 'overview.os', v: s.device.osVersion },
        { k: 'overview.phone', v: s.device.phoneNumber },
        { k: 'overview.app', v: 'WhatsApp' },
      ].filter((x) => x.v)" :key="f.k" class="min-w-0 border-l border-rule-soft px-[18px] py-3 first:border-l-0">
        <dt :class="[label, 'mb-0.5']">{{ t(f.k) }}</dt>
        <dd class="m-0 break-words font-medium">{{ f.v }}</dd>
      </div>
    </dl>

    <Collapsible class="-mt-5">
      <CollapsibleTrigger class="text-sm text-primary underline underline-offset-4">{{ t('overview.techSummary') }}</CollapsibleTrigger>
      <CollapsibleContent>
        <dl class="mt-2 grid gap-x-8 gap-y-1 text-[13.5px] text-muted-foreground sm:grid-cols-2">
          <div class="flex gap-2"><dt class="font-semibold">{{ t('overview.tech.file') }}:</dt><dd class="break-all">{{ s.fileName }}</dd></div>
          <div class="flex gap-2"><dt class="font-semibold">{{ t('overview.tech.size') }}:</dt><dd>{{ fmtBytes(s.fileSize) }}</dd></div>
          <div class="flex gap-2"><dt class="font-semibold">{{ t('overview.tech.report') }}:</dt><dd>{{ s.device.reportVersion }}</dd></div>
          <div class="flex gap-2"><dt class="font-semibold">{{ t('overview.tech.type') }}:</dt><dd>{{ s.device.extractionType }}</dd></div>
          <div v-if="tz" class="flex gap-2"><dt class="font-semibold">{{ t('overview.tech.tz') }}:</dt><dd>{{ tz }}</dd></div>
        </dl>
      </CollapsibleContent>
    </Collapsible>

    <div>
      <div class="mb-3.5 flex items-baseline justify-between border-b border-foreground pb-1.5"><h2 class="text-xl">{{ t('overview.keyTitle') }}</h2></div>
      <div class="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] rounded-sm border border-border bg-card">
        <div class="flex min-w-0 flex-col gap-3 border-t border-border p-6 first:border-t-0 md:border-l md:border-t-0 md:first:border-l-0">
          <h3 class="text-[17px]">{{ t('overview.topTitle') }}</h3>
          <ol v-if="top.length" class="m-0 flex list-none flex-col p-0">
            <li v-for="c in top" :key="c.id" class="border-t border-rule-soft first:border-t-0">
              <button type="button" class="flex w-full justify-between gap-2.5 py-1.5 text-left text-[14.5px] hover:text-primary hover:underline" @click="showChat(c.id)">
                <span class="min-w-0 truncate">{{ chatLabel(c) }}</span>
                <span class="tabular-nums text-muted-foreground">{{ fmtNumber(c.total, locale) }}</span>
              </button>
            </li>
          </ol>
          <p v-else class="text-sm text-muted-foreground">{{ t('overview.topEmpty') }}</p>
          <Button variant="link" class="mt-auto h-auto self-start p-0 text-primary" @click="showConversations('all')">{{ t('overview.topAll') }} →</Button>
        </div>
        <div class="flex min-w-0 flex-col gap-3 border-t border-border p-6 md:border-l md:border-t-0">
          <h3 class="flex items-center gap-2 text-[17px]">{{ t('overview.deletedTitle') }}<InfoTip :text="t('overview.deletedTip')" :label="t('overview.deletedTitle')" /></h3>
          <div class="font-serif text-[42px] font-semibold leading-none tabular-nums text-amber">{{ fmtNumber(s.totalDeleted, locale) }}</div>
          <p class="text-sm text-muted-foreground">
            {{ t('overview.deletedSub') }}
            <template v-if="s.totalRevoked"><br>{{ t('overview.deletedSplit', { r: fmtNumber(s.totalRevoked, locale), o: fmtNumber(s.totalDeleted - s.totalRevoked, locale) }) }}</template>
          </p>
          <Button variant="link" class="mt-auto h-auto self-start p-0 text-primary" @click="showConversations('deleted')">{{ t('overview.deletedAll') }} →</Button>
        </div>
        <div class="flex min-w-0 flex-col gap-3 border-t border-border p-6 md:border-l md:border-t-0">
          <h3 class="text-[17px]">{{ t('overview.placesTitle') }}</h3>
          <div class="font-serif text-[42px] font-semibold leading-none tabular-nums">{{ fmtNumber(s.locations.length + s.wifi.length, locale) }}</div>
          <p class="text-sm text-muted-foreground">{{ t('overview.placesLocations', { n: fmtNumber(s.locations.length, locale) }) }}<br>{{ t('overview.placesWifi', { n: fmtNumber(s.wifi.length, locale) }) }}</p>
          <Button variant="link" class="mt-auto h-auto self-start p-0 text-primary" @click="go('places')">{{ t('overview.placesView') }} →</Button>
        </div>
      </div>
    </div>
    <p class="text-sm text-muted-foreground">{{ t('overview.recoveryLink') }} <Button variant="link" class="h-auto p-0 text-sm text-primary" @click="go('recovery')">{{ t('overview.recoveryOpen') }} →</Button></p>
  </section>
</template>
