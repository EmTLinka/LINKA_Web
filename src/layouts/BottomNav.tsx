import { Link } from 'react-router-dom'

import { meta, nav_label } from '@/content/shima-no-tayori.json'
import { pick, tayoriPath, useTayoriUnseen } from '@/features/tayori/text'
import { cn } from '@/lib/cn'
import { useLocale } from '@/lib/i18n/LocaleContext'
import { useMessages } from '@/lib/i18n/useMessages'

export type NavId = 'map' | 'moments' | 'tayori' | 'me'

const ITEMS: readonly { id: NavId; to: string }[] = [
  { id: 'map', to: '/home' },
  { id: 'moments', to: '/moments' },
  // しまのたより: its link carries the reader's language (/ja/tayori, …).
  { id: 'tayori', to: '' },
  { id: 'me', to: '/me' },
]

/**
 * Map, Moments, しまのたより, Me — an icon and a word, resting on the world.
 *
 * The fade above the bar lets touches through, so a scroll that starts on
 * it still scrolls the page; only the three items themselves take a tap.
 */
export default function BottomNav({ activeId = 'map' }: { activeId?: NavId | null }) {
  const copy = useMessages()
  const { locale } = useLocale()
  const unseen = useTayoriUnseen(meta.updated)
  const label = (id: NavId) => (id === 'tayori' ? pick(nav_label, locale) : copy.nav[id])

  return (
    <nav
      aria-label="Primary"
      className="pointer-events-none absolute inset-x-0 bottom-0 bg-[linear-gradient(to_bottom,rgba(252,251,248,0)_0%,rgba(252,251,248,0.9)_45%)] pb-[max(0.4rem,env(safe-area-inset-bottom))] pt-4"
    >
      <ul className="pointer-events-auto mx-auto flex w-full max-w-sm items-start justify-around">
        {ITEMS.map((item) => {
          const isActive = item.id === activeId

          return (
            <li key={item.id}>
              <Link
                to={item.id === 'tayori' ? tayoriPath(locale) : item.to}
                aria-current={isActive ? 'page' : undefined}
                className="relative flex min-h-11 flex-col items-center gap-1 px-3 py-1 outline-none focus-visible:ring-1 focus-visible:ring-graphite/30"
              >
                <NavIcon id={item.id} active={isActive} />
                {item.id === 'tayori' && unseen && !isActive && (
                  <span aria-hidden className="absolute right-[calc(50%-0.85rem)] top-1 size-1.5 rounded-full bg-[#7A1631]" />
                )}
                <span
                  className={cn(
                    'text-[0.68rem] tracking-[0.14em]',
                    isActive ? 'text-graphite' : 'text-graphite-faint/80',
                  )}
                >
                  {label(item.id)}
                </span>
                <span
                  aria-hidden
                  className={cn('mt-0.5 h-px w-4', isActive ? 'bg-graphite' : 'bg-transparent')}
                />
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

function NavIcon({ id, active }: { id: NavId; active: boolean }) {
  const stroke = 'currentColor'
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={cn('size-5', active ? 'text-graphite' : 'text-graphite-faint')}>
      {id === 'map' && (
        <path
          d="M12 21s6.5-5.2 6.5-10.2A6.5 6.5 0 0 0 5.5 10.8C5.5 15.8 12 21 12 21z"
          fill="none"
          stroke={stroke}
          strokeWidth="1.4"
        />
      )}
      {id === 'map' && <circle cx="12" cy="10.6" r="1.7" fill="none" stroke={stroke} strokeWidth="1.4" />}
      {id === 'moments' && (
        <path d="M7 4.5h7.2L18.5 8.8V19.5H7z" fill="none" stroke={stroke} strokeWidth="1.4" strokeLinejoin="round" />
      )}
      {id === 'moments' && <path d="M14 4.6V9h4.3" fill="none" stroke={stroke} strokeWidth="1.4" strokeLinejoin="round" />}
      {id === 'tayori' && (
        <>
          <circle cx="12" cy="14" r="1.6" fill="none" stroke={stroke} strokeWidth="1.4" />
          <path d="M8 14a4 4 0 0 1 8 0" fill="none" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" />
          <path d="M4.5 14a7.5 7.5 0 0 1 15 0" fill="none" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" />
        </>
      )}
      {id === 'me' && (
        <>
          <circle cx="12" cy="8.2" r="2.7" fill="none" stroke={stroke} strokeWidth="1.4" />
          <path d="M6.8 18.6c.8-2.6 2.7-3.8 5.2-3.8s4.4 1.2 5.2 3.8" fill="none" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" />
        </>
      )}
    </svg>
  )
}
