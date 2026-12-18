<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import InfoTip from '@/components/InfoTip.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useReport } from '@/composables/useReport'
import { chatLabel, chatNumber } from '@/lib/chat'
import { fmtNumber } from '@/lib/format'

const { t, locale } = useI18n()
const { summary, convMode, go, showChat } = useReport()
const PAGE = 50
const tab = ref<'direct' | 'group'>('direct')
const q = ref('')
const shown = ref(PAGE)
const del = computed(() => convMode.value === 'deleted')
const base = computed(() => summary.value!.chats.filter((c) => !del.value || c.deleted > 0))
const counts = computed(() => ({ direct: base.value.filter((c) => c.kind === 'direct').length, group: base.value.filter((c) => c.kind === 'group').length }))
const list = computed(() => {
  const ql = q.value.trim().toLowerCase()
  const qd = ql.replace(/\D/g, '')
  return base.value
    .filter((c) => c.kind === tab.value)
    .filter((c) => !ql || chatLabel(c).toLowerCase().includes(ql) || (qd.length >= 3 && c.jid.includes(qd)))
    .sort((a, b) => (del.value ? b.deleted - a.deleted || b.total - a.total : b.total - a.total))
})
const max = computed(() => Math.max(1, ...list.value.map((c) => (del.value ? c.deleted : c.total))))
watch([tab, q, convMode], () => { shown.value = PAGE })
</script>

<template>
  <section class="flex flex-col gap-6">
    <Button variant="link" class="h-auto self-start p-0 text-sm" @click="go('overview')">{{ t('app.backSummary') }}</Button>
    <div>
      <div class="flex flex-wrap items-center gap-2.5">
        <h1 class="text-[clamp(26px,3.6vw,34px)]">{{ del ? t('conv.deletedTitle') : t('conv.title') }}</h1>
        <InfoTip v-if="del" :text="t('overview.deletedTip')" :label="t('conv.tip')" />
      </div>
      <p class="mt-2 max-w-[66ch] text-muted-foreground">{{ del ? t('conv.deletedLede') : t('conv.lede') }}</p>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-4">
      <Tabs v-model="tab">
        <TabsList class="h-auto rounded-sm p-0.5">
          <TabsTrigger value="direct" class="rounded-sm px-3 py-1.5">{{ t('conv.tabDirect', { n: fmtNumber(counts.direct, locale) }) }}</TabsTrigger>
          <TabsTrigger value="group" class="rounded-sm px-3 py-1.5">{{ t('conv.tabGroup', { n: fmtNumber(counts.group, locale) }) }}</TabsTrigger>
        </TabsList>
      </Tabs>
      <Input v-model="q" type="search" :placeholder="t('conv.search')" :aria-label="t('conv.search')" class="h-9 w-full max-w-[340px] rounded-sm bg-card" />
    </div>
    <div class="-mt-3 flex flex-wrap gap-x-5 text-[13px] text-muted-foreground">
      <span class="flex items-center gap-2"><i class="inline-block size-2.5 bg-bar" />{{ t('conv.legendTotal') }}</span>
      <span class="flex items-center gap-2"><i class="inline-block size-2.5 bg-amber-bar" />{{ t('conv.legendDeleted') }}</span>
    </div>

    <div v-if="list.length" class="rounded-sm border border-border bg-card">
      <button
        v-for="(c, i) in list.slice(0, shown)" :key="c.id" type="button"
        class="grid w-full grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-2.5 border-t border-rule-soft px-3 py-3 text-left first:border-t-0 hover:bg-muted sm:grid-cols-[34px_minmax(0,1fr)_auto] sm:gap-3.5 sm:px-[18px]"
        @click="showChat(c.id)"
      >
        <span class="text-right font-serif tabular-nums text-muted-foreground">{{ i + 1 }}</span>
        <span class="flex min-w-0 flex-col gap-[7px]">
          <b class="truncate font-semibold">{{ chatLabel(c) }}<small v-if="chatNumber(c)" class="ml-2.5 text-[13px] font-normal tabular-nums text-muted-foreground">{{ chatNumber(c) }}</small><small v-if="c.app === 'WhatsApp Business'" class="ml-2.5 text-[13px] font-normal text-muted-foreground">{{ t('conv.business') }}</small></b>
          <span class="flex h-1.5" :style="{ width: ((del ? c.deleted : c.total) / max) * 100 + '%', minWidth: '4px' }">
            <i class="block h-full bg-bar" :style="{ width: del ? '0%' : ((c.total - c.deleted) / c.total) * 100 + '%' }" />
            <i class="block h-full bg-amber-bar" :style="{ width: del ? '100%' : (c.deleted / c.total) * 100 + '%' }" />
          </span>
        </span>
        <span class="whitespace-nowrap text-right text-[14.5px] tabular-nums">
          {{ t('conv.messages', { n: fmtNumber(c.total, locale) }, c.total) }}
          <em v-if="c.deleted" class="block text-[13px] font-medium not-italic text-amber">{{ t('conv.deleted', { n: fmtNumber(c.deleted, locale) }, c.deleted) }}</em>
        </span>
      </button>
    </div>
    <p v-else class="text-muted-foreground">{{ t('conv.empty') }}</p>
    <Button v-if="list.length > shown" variant="outline" class="h-9 self-start rounded-sm px-5" @click="shown += PAGE">{{ t('conv.more') }}</Button>
  </section>
</template>
