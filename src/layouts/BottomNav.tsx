import { Link } from 'react-router-dom'

import { cn } from '@/lib/cn'
import { useMessages } from '@/lib/i18n/useMessages'

export type NavId = 'map' | 'moments' | 'me'

const ITEMS: readonly { id: NavId; to: string; icon: string }[] = [
  { id: 'map', to: '/home', icon: 'M10 18s6-5.6 6-10.2a6 6 0 1 0-12 0C4 12.4 10 18 10 18Zm0-8.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4Z' },
  { id: 'moments', to: '/moments', icon: 'M10 4.5C8 3 5 3 2.5 3.8v12C5 15 8 15 10 16.5c2-1.5 5-1.5 7.5-.7v-12C15 3 12 3 10 4.5Zm0 0v12' },
  { id: 'me', to: '/me', icon: 'M10 9.5a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8ZM3.5 17.5c.6-3.6 3.2-5 6.5-5s5.9 1.4 6.5 5' },
]

/**
 * Map, Moments, Me — three quiet marks and words resting on the world, with a
 * short rule under the one you are on.
 */
export default function BottomNav({ activeId = 'map' }: { activeId?: NavId | null }) {
  const copy = useMessages()

  return (
    <nav
      aria-label="Primary"
      className="absolute inset-x-0 bottom-0 z-10 bg-[linear-gradient(to_bottom,rgba(252,251,248,0)_0%,rgba(252,251,248,0.98)_24%)] pb-[max(0.35rem,env(safe-area-inset-bottom))] pt-3"
    >
      <ul className="mx-auto flex w-full max-w-sm items-start justify-around">
        {ITEMS.map((item) => {
          const isActive = item.id === activeId
          return (
            <li key={item.id}>
              <Link
                to={item.to}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'flex min-h-12 min-w-20 flex-col items-center gap-0.5 px-3 pt-1 outline-none focus-visible:ring-1 focus-visible:ring-graphite/30',
                  isActive ? 'text-graphite' : 'text-graphite-soft/80',
                )}
              >
                <svg aria-hidden viewBox="0 0 20 20" className="size-5">
                  <path d={item.icon} fill="none" stroke="currentColor" strokeWidth={isActive ? 1.6 : 1.2} strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="text-[0.66rem] tracking-[0.12em]">{copy.nav[item.id]}</span>
                <span aria-hidden className={cn('h-0.5 w-10 rounded-full', isActive ? 'bg-graphite' : 'bg-transparent')} />
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
