<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { setLocale, type Locale } from '@/i18n'
import { useReport } from '@/composables/useReport'

const { t, locale } = useI18n()
const { summary, view, go, reset } = useReport()
const langs: { id: Locale; label: string }[] = [{ id: 'en', label: 'EN' }, { id: 'pt-BR', label: 'PT' }]
function home() { if (summary.value && view.value !== 'reading') go('overview'); else if (view.value !== 'reading') reset() }
</script>

<template>
  <header class="bg-navy text-white">
    <div class="mx-auto flex max-w-[960px] flex-wrap items-center justify-between gap-4 px-4 py-3.5">
      <button type="button" class="flex items-baseline gap-3.5 text-left" @click="home">
        <b class="font-serif text-[19px] font-semibold tracking-[.01em]">{{ t('app.name') }}</b>
        <span class="text-xs uppercase tracking-[.09em] opacity-65">{{ t('app.tagline') }}</span>
      </button>
      <div class="flex items-center gap-4">
        <button v-if="summary && view !== 'reading'" type="button" class="text-sm underline underline-offset-4 opacity-80 hover:opacity-100" @click="reset">
          {{ t('start.choose') }}
        </button>
        <div class="inline-flex rounded-sm border border-white/35" role="group" aria-label="Language">
          <button
            v-for="l in langs" :key="l.id" type="button" :aria-pressed="locale === l.id"
            class="px-2.5 py-0.5 text-[13px] tracking-wide opacity-70 aria-pressed:bg-white aria-pressed:font-semibold aria-pressed:text-navy aria-pressed:opacity-100"
            @click="setLocale(l.id)"
          >{{ l.label }}</button>
        </div>
      </div>
    </div>
  </header>
</template>
