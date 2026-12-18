<script setup lang="ts">
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

defineProps<{ text: string; label: string }>()
</script>

<template>
  <Popover>
    <PopoverTrigger as-child>
      <button
        type="button"
        :aria-label="label"
        class="inline-grid size-5 shrink-0 place-items-center rounded-full border border-border bg-card font-serif text-[13px] font-semibold italic leading-none text-muted-foreground hover:border-primary hover:text-primary data-[state=open]:border-primary data-[state=open]:text-primary"
        @click.stop
      >i</button>
    </PopoverTrigger>
    <PopoverContent align="start" class="w-[min(320px,80vw)] rounded-sm border-0 bg-popover p-3 text-sm font-normal leading-snug text-popover-foreground">
      {{ text }}
    </PopoverContent>
  </Popover>
</template>
