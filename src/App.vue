<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AppHeader from '@/components/AppHeader.vue'
import { useReport } from '@/composables/useReport'
import ChatView from '@/views/ChatView.vue'
import ConversationsView from '@/views/ConversationsView.vue'
import OverviewView from '@/views/OverviewView.vue'
import PlacesView from '@/views/PlacesView.vue'
import RecoveryView from '@/views/RecoveryView.vue'
import ReadingView from '@/views/ReadingView.vue'
import StartView from '@/views/StartView.vue'

const { t } = useI18n()
const { view } = useReport()
const screens = { start: StartView, reading: ReadingView, overview: OverviewView, conversations: ConversationsView, chat: ChatView, places: PlacesView, recovery: RecoveryView }
const current = computed(() => screens[view.value])
</script>

<template>
  <AppHeader />
  <main class="mx-auto min-h-[60vh] max-w-[960px] px-4 pb-16 pt-9">
    <component :is="current" />
  </main>
  <footer class="mx-auto max-w-[960px] border-t border-border px-4 pb-9 pt-5 text-[13px] text-muted-foreground">{{ t('app.footer') }}</footer>
</template>
