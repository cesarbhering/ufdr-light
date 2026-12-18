<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Progress } from '@/components/ui/progress'
import { useReport } from '@/composables/useReport'

const { t } = useI18n()
const { progress, startedAt } = useReport()
const now = ref(Date.now())
let timer = 0
onMounted(() => { timer = window.setInterval(() => (now.value = Date.now()), 1000) })
onBeforeUnmount(() => clearInterval(timer))

const percent = computed(() => {
  const p = progress.value
  if (p.phase === 'zip') return 1
  if (p.phase === 'report') return 1 + p.fraction * 96
  return 98
})
const phaseText = computed(() => t(progress.value.phase === 'zip' ? 'reading.opening' : progress.value.phase === 'report' ? 'reading.parsing' : 'reading.wifi'))
const eta = computed(() => {
  const f = percent.value / 100
  const elapsed = (now.value - startedAt.value) / 1000
  if (f < 0.08 || elapsed < 3) return ''
  const left = (elapsed * (1 - f)) / f
  return left < 60 ? t('reading.etaSoon') : t('reading.eta', { n: Math.ceil(left / 60) })
})
</script>

<template>
  <section class="flex max-w-[620px] flex-col gap-4 pt-16">
    <h1 class="text-[clamp(26px,3.6vw,34px)]">{{ t('reading.title') }}</h1>
    <Progress :model-value="percent" class="h-1.5 rounded-none" />
    <p class="font-medium tabular-nums">{{ Math.floor(percent) }}% · {{ phaseText }}<span v-if="eta"> · {{ eta }}</span></p>
    <p class="text-sm text-muted-foreground">{{ t('reading.note') }}</p>
  </section>
</template>
