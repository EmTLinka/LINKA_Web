import { useLocale } from '@/lib/i18n/LocaleContext'
import { MEMORY_MESSAGES, type MemoryMessages } from '@/lib/i18n/memoryMessages'

/** Its own module, like the community copy: the Door never downloads it. */
export function useMemoryMessages(): MemoryMessages {
  return MEMORY_MESSAGES[useLocale().locale]
}
