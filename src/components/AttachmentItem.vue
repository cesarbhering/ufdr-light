<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Paperclip, Image as ImageIcon, Film, Music, FileText } from '@lucide/vue'
import type { Attachment } from '@/core/types'
import { useReport } from '@/composables/useReport'

const props = defineProps<{ file: Attachment }>()
const { t } = useI18n()
const { getFile } = useReport()

const open = ref(false)
const busy = ref(false)
const url = ref('')
const shownKind = ref<'image' | 'video' | 'audio' | 'file'>('file')
const mime = ref('')
const failed = ref(false)

const declared = computed(() => props.file.type.split('/')[0])
const kindLabel = computed(() => {
  const k = declared.value
  return k === 'image' ? t('chat.kindImage') : k === 'video' ? t('chat.kindVideo') : k === 'audio' ? t('chat.kindAudio') : t('chat.kindFile')
})
const icon = computed(() => (declared.value === 'image' ? ImageIcon : declared.value === 'video' ? Film : declared.value === 'audio' ? Music : props.file.type ? FileText : Paperclip))
const label = computed(() => props.file.name || kindLabel.value)

/** The report's content type is not always the real one (thumbnails of videos are JPEGs), so look at the first bytes. */
async function sniff(b: Blob, fallback: string): Promise<string> {
  const h = new Uint8Array(await b.slice(0, 16).arrayBuffer())
  const at = (s: string, o = 0) => [...s].every((c, i) => h[o + i] === c.charCodeAt(0))
  if (h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff) return 'image/jpeg'
  if (h[0] === 0x89 && at('PNG', 1)) return 'image/png'
  if (at('GIF8')) return 'image/gif'
  if (at('RIFF') && at('WEBP', 8)) return 'image/webp'
  if (at('ftyp', 4)) return fallback.startsWith('audio/') ? fallback : fallback.startsWith('video/') ? fallback : 'video/mp4'
  if (at('OggS')) return 'audio/ogg'
  if (at('ID3') || (h[0] === 0xff && (h[1] & 0xe0) === 0xe0)) return 'audio/mpeg'
  if (at('%PDF')) return 'application/pdf'
  return fallback || 'application/octet-stream'
}

async function toggle() {
  if (open.value) { close(); return }
  open.value = true
  if (url.value) return
  busy.value = true
  failed.value = false
  try {
    const raw = await getFile(props.file.path)
    if (!raw) { failed.value = true; return }
    mime.value = await sniff(raw, props.file.type)
    const k = mime.value.split('/')[0]
    shownKind.value = k === 'image' ? 'image' : k === 'video' ? 'video' : k === 'audio' ? 'audio' : 'file'
    url.value = URL.createObjectURL(raw.slice(0, raw.size, mime.value))
  } finally {
    busy.value = false
  }
}
function close() { open.value = false }
function release() { if (url.value) { URL.revokeObjectURL(url.value); url.value = '' } }
onBeforeUnmount(release)
</script>

<template>
  <div class="flex flex-col gap-2">
    <span v-if="!file.path" class="flex items-center gap-1.5 text-[13px] text-muted-foreground">
      <component :is="icon" class="size-3.5" />{{ label }} · {{ t('chat.notInExtraction') }}
    </span>
    <button v-else type="button" class="flex w-fit items-center gap-1.5 text-left text-[13.5px] text-primary underline underline-offset-2" :aria-expanded="open" @click="toggle">
      <component :is="icon" class="size-3.5 shrink-0" />{{ label }} · {{ open ? t('chat.hide') : t('chat.show') }}
    </button>
    <template v-if="open">
      <p v-if="busy" class="text-[13px] text-muted-foreground">…</p>
      <p v-else-if="failed" class="text-[13px] text-muted-foreground">{{ t('chat.notInExtraction') }}</p>
      <template v-else-if="url">
        <img v-if="shownKind === 'image'" :src="url" :alt="label" class="max-h-96 max-w-full rounded-sm border border-border object-contain" />
        <video v-else-if="shownKind === 'video'" :src="url" controls preload="metadata" class="max-h-96 max-w-full rounded-sm border border-border" />
        <audio v-else-if="shownKind === 'audio'" :src="url" controls class="w-full" />
        <p v-else class="text-[13px] text-muted-foreground">{{ t('chat.cannotShow') }}</p>
        <a :href="url" :download="file.name || file.path.split('/').pop()" class="w-fit text-[13px] text-primary underline underline-offset-2">{{ t('chat.download') }}</a>
      </template>
    </template>
  </div>
</template>
