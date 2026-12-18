<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { AlertTriangle } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useReport } from '@/composables/useReport'
import { fmtBytes, fmtNumber } from '@/lib/format'

const { t, locale } = useI18n()
const { go, carve, startCarve, stopCarve } = useReport()

const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => { timer = setInterval(() => { now.value = Date.now() }, 1000) })
onBeforeUnmount(() => clearInterval(timer))

const elapsed = computed(() => {
  const s = Math.max(0, Math.floor((now.value - carve.value.startedAt) / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
})
const SHOWN = 200
const shown = ref(SHOWN)
const list = computed(() => carve.value.results.slice(0, shown.value))
const shortName = (n: string) => n.split('/').pop() ?? n
</script>

<template>
  <section class="flex flex-col gap-6">
    <Button variant="link" class="h-auto self-start p-0 text-sm" @click="go('overview')">{{ t('app.backSummary') }}</Button>
    <div>
      <h1 class="text-[clamp(26px,3.6vw,34px)]">{{ t('recovery.title') }}</h1>
      <p class="mt-2 max-w-[68ch] text-muted-foreground">{{ t('recovery.lede') }}</p>
    </div>

    <div class="flex gap-3 rounded-sm border border-amber-bar bg-amber-tint p-4 text-[14.5px]" role="note">
      <AlertTriangle class="mt-0.5 size-5 shrink-0 text-amber" />
      <div class="flex flex-col gap-1.5">
        <b>{{ t('recovery.warnTitle') }}</b>
        <ul class="m-0 list-disc pl-5">
          <li>{{ t('recovery.warnTime') }}</li>
          <li>{{ t('recovery.warnLocal') }}</li>
          <li>{{ t('recovery.warnRaw') }}</li>
        </ul>
      </div>
    </div>

    <div v-if="carve.status === 'idle'" class="flex flex-wrap items-center gap-4">
      <Button class="rounded-sm" @click="startCarve">{{ t('recovery.start') }}</Button>
      <span class="text-sm text-muted-foreground">{{ t('recovery.startNote') }}</span>
    </div>

    <div v-else-if="carve.status === 'running'" class="flex flex-col gap-3 rounded-sm border border-border bg-card p-5">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <b>{{ t('recovery.running') }}</b>
        <span class="tabular-nums text-sm text-muted-foreground">{{ t('recovery.elapsed') }} {{ elapsed }}</span>
      </div>
      <Progress :model-value="Math.round(carve.fraction * 100)" />
      <p class="text-sm text-muted-foreground">
        <span v-if="carve.file">{{ shortName(carve.file) }} · </span>{{ Math.round(carve.fraction * 100) }}% · {{ t('recovery.foundSoFar', { n: fmtNumber(carve.found, locale) }) }}
      </p>
      <Button variant="outline" class="w-fit rounded-sm" @click="stopCarve">{{ t('recovery.stop') }}</Button>
    </div>

    <template v-else-if="carve.status === 'error'">
      <p class="text-destructive">{{ t('recovery.error') }} {{ carve.error }}</p>
      <Button class="w-fit rounded-sm" @click="startCarve">{{ t('recovery.again') }}</Button>
    </template>

    <template v-else>
      <div class="flex flex-col gap-2 rounded-sm border border-border border-t-[3px] border-t-navy bg-card p-5">
        <b v-if="carve.status === 'cancelled'" class="text-amber">{{ t('recovery.stopped') }}</b>
        <p class="m-0 font-serif text-[22px] font-semibold">{{ t('recovery.resultCount', { n: fmtNumber(carve.results.length, locale) }, carve.results.length) }}</p>
        <p v-if="!carve.files.length" class="m-0 text-sm text-muted-foreground">{{ t('recovery.noDatabases') }}</p>
        <p v-else-if="!carve.results.length" class="m-0 text-sm text-muted-foreground">{{ t('recovery.nothing') }}</p>
      </div>

      <div v-if="carve.files.length" class="overflow-x-auto rounded-sm border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{{ t('recovery.colFile') }}</TableHead>
              <TableHead class="text-right">{{ t('recovery.colSize') }}</TableHead>
              <TableHead class="text-right">{{ t('recovery.colFree') }}</TableHead>
              <TableHead class="text-right">{{ t('recovery.colWal') }}</TableHead>
              <TableHead class="text-right">{{ t('recovery.colFound') }}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow v-for="f in carve.files" :key="f.name">
              <TableCell class="max-w-[300px] break-all">{{ shortName(f.name) }}</TableCell>
              <TableCell class="text-right tabular-nums">{{ fmtBytes(f.size) }}</TableCell>
              <TableCell class="text-right tabular-nums">{{ fmtNumber(f.freePages, locale) }}</TableCell>
              <TableCell class="text-right tabular-nums">{{ f.walFrames ? fmtNumber(f.walFrames, locale) : t('recovery.none') }}</TableCell>
              <TableCell class="text-right tabular-nums">{{ fmtNumber(f.found, locale) }}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>

      <div v-if="carve.results.length" class="flex flex-col gap-2">
        <p class="text-sm text-muted-foreground">{{ t('recovery.resultNote') }}</p>
        <div v-for="(r, i) in list" :key="i" class="flex flex-col gap-1 rounded-sm border border-dashed border-amber-bar bg-amber-tint px-3 py-2">
          <span class="text-[11.5px] font-semibold uppercase tracking-[.06em] text-amber">{{ t('recovery.rawLabel') }} · {{ t('recovery.source.' + r.source) }}</span>
          <span class="whitespace-pre-wrap break-words">{{ r.text }}</span>
          <span class="text-xs text-muted-foreground">{{ shortName(r.file) }} · {{ t('recovery.page', { n: r.page }) }}<template v-if="r.count > 1"> · {{ t('recovery.seen', { n: r.count }) }}</template></span>
        </div>
        <Button v-if="carve.results.length > shown" variant="outline" class="w-fit rounded-sm" @click="shown += SHOWN">{{ t('recovery.more') }}</Button>
      </div>
      <Button variant="outline" class="w-fit rounded-sm" @click="startCarve">{{ t('recovery.again') }}</Button>
    </template>
  </section>
</template>
