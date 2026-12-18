import { createI18n } from 'vue-i18n'
import en from './en.ts'
import pt from './pt.ts'

export type Locale = 'en' | 'pt-BR'

function initial(): Locale {
  try {
    const saved = localStorage.getItem('locale')
    if (saved === 'en' || saved === 'pt-BR') return saved
  } catch { /* storage may be unavailable */ }
  return navigator.language.toLowerCase().startsWith('pt') ? 'pt-BR' : 'en'
}

export const i18n = createI18n({
  legacy: false,
  locale: initial(),
  fallbackLocale: 'en',
  messages: { en, 'pt-BR': pt },
})

export function setLocale(l: Locale) {
  i18n.global.locale.value = l
  document.documentElement.lang = l
  try { localStorage.setItem('locale', l) } catch { /* ignore */ }
}
