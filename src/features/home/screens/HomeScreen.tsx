import { useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'

import MemoryPlaceCard from '@/features/home/MemoryPlaceCard'
import { useMapMemories } from '@/features/home/useMapMemories'
import DraftLink from '@/features/journey/DraftLink'
import MyWorld from '@/features/world/components/MyWorld'
import { useMyWorld } from '@/features/world/data/useMyWorld'
import { useWorldPath } from '@/features/world/useWorldPath'
import AppShell from '@/layouts/AppShell'
import { useMemoryMessages } from '@/lib/i18n/useMemoryMessages'
import { useMessages } from '@/lib/i18n/useMessages'
import { CommunityScreen, MemoryEditorScreen } from '@/routes/lazyScreens'

/** Set by the Touch screen when it hands a fresh check-in over to My World. */
export type HomeArrivalState = { arrivalPlaceId?: string } | null

/**
 * Home is My World.
 *
 * The globe, with the two things to do from it — explore Sado, add a memory —
 * and the way to everyone's discoveries. It reads only the user's own world
 * and LINKA's published places; preview scenarios never reach this screen.
 *
 * Memories are a second layer on the country and local maps — fetched only
 * once someone is on one, never while the globe is turning.
 */
export default function HomeScreen() {
  const { snapshot, discovery, ready } = useMyWorld()
  const { path, enter, back } = useWorldPath()
  const { state } = useLocation() as { state: HomeArrivalState }
  const navigate = useNavigate()
  const copy = useMessages()
  const t = useMemoryMessages()
  // Read once: Back and Forward must not replay an arrival.
  const [arrivalPlaceId] = useState(() => state?.arrivalPlaceId ?? null)
  // A place whose card opens on arrival — by slug (a Place page's "explore on
  // the map") or by id (older links, another card's nearby place).
  const [params] = useSearchParams()
  const [openPlace] = useState(() => params.get('place'))
  const openPlaceId = openPlace ? (discovery.find((p) => p.slug === openPlace)?.id ?? openPlace) : null

  // The memory card: opened from the map, or by a "View on map" link. Moving to
  // another level puts it away.
  const levelKey = path.join('/')
  const [card, setCard] = useState<{ key: string | null; level: string }>(() => ({ key: params.get('memory'), level: levelKey }))
  if (card.level !== levelKey) setCard({ key: null, level: levelKey })
  const selected = card.level === levelKey ? card.key : null
  const select = (key: string | null) => {
    setCard({ key, level: levelKey })
    // A link's `memory` is used once.
    if (params.has('memory')) {
      const search = new URLSearchParams(params)
      search.delete('memory')
      navigate({ search: search.toString().replace(/%2F/g, '/') }, { replace: true })
    }
  }

  const memoryPlaces = useMapMemories(path.length > 0)
  const selectedPlace = path.length > 0 ? (memoryPlaces.find((p) => p.key === selected) ?? null) : null

  const primary = 'pointer-events-auto flex min-h-13 w-full items-center justify-center gap-2 rounded-full text-[0.96rem] tracking-[0.1em] outline-none focus-visible:ring-2 focus-visible:ring-graphite/50'

  return (
    <AppShell>
      {ready ? (
        <MyWorld
          snapshot={snapshot}
          discovery={discovery}
          arrivalPlaceId={arrivalPlaceId}
          openPlaceId={openPlaceId}
          path={path}
          onEnter={enter}
          onBack={back}
          memoryPins={memoryPlaces}
          selectedMemory={selected}
          onSelectMemory={select}
          actions={
            <div className="mx-auto flex w-full max-w-[17rem] flex-col items-center gap-2.5">
              <DraftLink className="w-full" />
              <button type="button" onClick={() => enter(['jp', 'sado'])} className={`${primary} bg-graphite text-paper-lit shadow-[0_10px_22px_-14px_rgba(51,48,43,0.8)]`}>
                {t.home.explore} <span aria-hidden>→</span>
              </button>
              <Link
                to="/moments/new"
                onPointerEnter={MemoryEditorScreen.warm}
                onTouchStart={MemoryEditorScreen.warm}
                onFocus={MemoryEditorScreen.warm}
                className={`${primary} bg-paper-lit/90 text-graphite ring-1 ring-graphite/25 backdrop-blur-sm`}
              >
                <svg aria-hidden viewBox="0 0 22 18" className="h-[1.05rem] w-5">
                  <path d="M1.5 4.5h4L7.2 2h7.6l1.7 2.5h4v11.500h-19z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
                  <circle cx="11" cy="10" r="3.4" fill="none" stroke="currentColor" strokeWidth="1.3" />
                </svg>
                {t.home.add}
              </Link>
              <Link
                to="/community"
                onPointerEnter={CommunityScreen.warm}
                onTouchStart={CommunityScreen.warm}
                onFocus={CommunityScreen.warm}
                className="pointer-events-auto flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[0.8rem] tracking-[0.08em] text-graphite outline-none focus-visible:ring-2 focus-visible:ring-graphite/40"
              >
                {t.home.discoveries} <span aria-hidden>›</span>
              </Link>
            </div>
          }
          addButton={
            <Link
              to="/moments/new"
              aria-label={t.map.add}
              onFocus={MemoryEditorScreen.warm}
              onTouchStart={MemoryEditorScreen.warm}
              className="flex size-14 items-center justify-center rounded-full bg-graphite text-[1.7rem] font-extralight leading-none text-paper-lit shadow-[0_10px_22px_-10px_rgba(51,48,43,0.75)] outline-none focus-visible:ring-2 focus-visible:ring-graphite/50"
            >
              ＋
            </Link>
          }
          corner={
            <Link
              to="/community"
              onPointerEnter={CommunityScreen.warm}
              onTouchStart={CommunityScreen.warm}
              onFocus={CommunityScreen.warm}
              className="flex min-h-11 items-center gap-1.5 rounded-full bg-paper-lit/90 px-3.5 text-[0.68rem] tracking-[0.08em] text-graphite shadow-[0_1px_2px_rgba(51,48,43,0.12)] ring-1 ring-graphite/10 outline-none backdrop-blur-sm focus-visible:ring-2 focus-visible:ring-graphite/40"
            >
              {copy.communityEntry.title} <span aria-hidden>›</span>
            </Link>
          }
        />
      ) : (
        <div className="h-full bg-canvas" />
      )}
      {ready && selectedPlace && <MemoryPlaceCard key={selectedPlace.key} place={selectedPlace} onClose={() => select(null)} />}
    </AppShell>
  )
}
