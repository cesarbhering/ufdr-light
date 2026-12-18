<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Button } from '@/components/ui/button'
import { useReport } from '@/composables/useReport'

const { t } = useI18n()
const { open, error } = useReport()
const input = ref<HTMLInputElement>()
const over = ref(false)
const localError = ref('')
const supported = typeof DecompressionStream !== 'undefined' && typeof Worker !== 'undefined'

function pick(f?: File | null) {
  if (!f) return
  if (!/\.ufdr$/i.test(f.name)) { localError.value = t('start.wrongType'); return }
  localError.value = ''
  open(f)
}
function onDrop(e: DragEvent) { over.value = false; pick(e.dataTransfer?.files?.[0]) }
function onChange(e: Event) { const el = e.target as HTMLInputElement; pick(el.files?.[0]); el.value = '' }
</script>

<template>
  <section class="flex flex-col gap-8">
    <div>
      <h1 class="max-w-[17ch] text-[clamp(32px,5vw,46px)] leading-[1.15]">{{ t('start.title') }}</h1>
      <p class="mt-2 max-w-[66ch] text-muted-foreground">{{ t('start.lede') }}</p>
    </div>

    <div v-if="error || localError" role="alert" class="rounded-sm border border-destructive/40 bg-destructive/5 p-4 text-sm">
      <b class="block text-destructive">{{ t('start.errorTitle') }}</b>
      <span>{{ localError || error }}</span>
    </div>

    <div
      class="flex flex-col items-start gap-3 rounded-sm border bg-card p-8 transition-colors"
      :class="over ? 'border-primary bg-muted' : 'border-border'"
      @dragenter.prevent="over = true" @dragover.prevent="over = true" @dragleave.prevent="over = false" @drop.prevent="onDrop"
    >
      <h2 class="text-[22px]">{{ t('start.dropTitle') }}</h2>
      <p class="text-sm text-muted-foreground">{{ t('start.dropSub') }}</p>
      <p v-if="!supported" class="text-sm text-destructive">{{ t('start.unsupported') }}</p>
      <Button size="lg" class="mt-2 h-10 px-6" :disabled="!supported" @click="input?.click()">{{ t('start.choose') }}</Button>
      <input ref="input" type="file" accept=".ufdr" class="hidden" @change="onChange">
    </div>

    <div class="grid gap-1 rounded-sm border border-border bg-card px-5 py-4">
      <span class="text-[11.5px] font-semibold uppercase tracking-[.09em] text-muted-foreground">{{ t('start.privacyLabel') }}</span>
      <p class="max-w-[72ch] text-muted-foreground"><strong class="text-foreground">{{ t('start.privacyTitle') }}</strong> {{ t('start.privacyBody') }}</p>
    </div>
  </section>
</template>
