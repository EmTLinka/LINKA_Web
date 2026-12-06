import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode, type WheelEvent } from 'react'
import { Link } from 'react-router-dom'

import CountryMap, { type AreaWash } from '@/features/world/components/CountryMap'
import DiscoveryCard from '@/features/world/components/DiscoveryCard'
import DiscoveryMark from '@/features/world/components/DiscoveryMark'
import FontPrimer from '@/features/world/components/FontPrimer'
import LocalMap, { type Pocket } from '@/features/world/components/LocalMap'
import MapLabel from '@/features/world/components/MapLabel'
import MemoryPin, { type MemoryPinData } from '@/features/world/components/MemoryPin'
import SuggestionPin, { type SuggestionPinData } from '@/features/world/components/SuggestionPin'
import PlaceCard from '@/features/world/components/PlaceCard'
import PhotoFragment from '@/features/world/components/PhotoFragment'
import PlaceLabel from '@/features/world/components/PlaceLabel'
import TouchMark from '@/features/world/components/TouchMark'
import WorldGlobe, { type Bloom } from '@/features/world/components/WorldGlobe'
import WorldHeader from '@/features/world/components/WorldHeader'
import {
  areaOf,
  COUNTRIES,
  countryOf,
  locate,
  type Country,
  type LocalArea,
  type LocalMapData,
  type WorldPath,
  warmLocalMap,
} from '@/features/world/geo/atlas'
import { boundsPoints, fitPoints, smoothstep, type View } from '@/features/world/geo/camera'
import { kmToPx, variantOf } from '@/features/world/geo/draw'
import { touchDepths } from '@/features/world/touchDepth'
import { frameHome, landPaths, project, unproject } from '@/features/world/geo/orthographic'
import { areaAt, countryAt } from '@/features/world/geo/regions'
import {
  NO_DISCOVERY,
  type DiscoveryPlace,
  type WorldSnapshot,
} from '@/features/world/model/types'
import { regionSecondName } from '@/features/world/regionName'
import { useArrival } from '@/features/world/useArrival'
import { useCamera } from '@/features/world/useCamera'
import { useFlightLayer } from '@/features/world/useFlightLayer'
import { useWorldSelection } from '@/features/world/useWorldSelection'
import { useElementSize } from '@/hooks/useElementSize'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { cn } from '@/lib/cn'
import { useLocale } from '@/lib/i18n/LocaleContext'
import { useMessages } from '@/lib/i18n/useMessages'
import { PastMemoryScreen } from '@/routes/lazyScreens'
import { formatCalendarDate } from '@/lib/i18n/locale'
import type { Messages } from '@/lib/i18n/messages'

type MyWorldProps = {
  snapshot: WorldSnapshot
  /**
   * The place a touch has just added, if the user arrived from one. Its mark,
   * ripple and wash play in; everything else is already there.
   */
  arrivalPlaceId?: string | null
  /** Where in the ladder to show: `[]` world, `['jp']` Japan, `['jp', 'sado']` Sado. */
  path?: WorldPath
  onEnter?: (path: WorldPath) => void
  onBack?: () => void
  /** The logo: leave an island or a country for the world map. */
  onHome?: () => void
  /**
   * Places that can be discovered before they are visited. Production has no
   * source for these yet and passes none; the dev preview passes samples.
   */
  discovery?: readonly DiscoveryPlace[]
  /** A place whose card is open on arrival (e.g. from another place's card). */
  openPlaceId?: string | null
  /**
   * The second layer: memories kept at a place, one standing pin each.
   * The pin itself does not colour the land. A journal entry that names a
   * LINKA place colours it through the snapshot, and it is not a place touched.
   */
  memoryPins?: readonly MemoryPinData[]
  /** The place whose memory sheet is open, so its pin stays selected. */
  openMemoryPlaceId?: string | null
  onOpenMemory?: (placeId: string) => void
  onCloseMemory?: () => void
  /**
   * A place whose profile should open, asked for from outside the map
   * (the memory sheet's introduction). `profileRequest` bumps on every ask,
   * so the same place can be opened again after its card was closed.
   */
  profilePlaceId?: string | null
  profileRequest?: number
  /** A quiet way elsewhere (Community), set in the corner while no card is open. */
  corner?: ReactNode
  /** A memory saved a moment ago coloured this place: its wash spreads and its photo is laid down. */
  freshPlaceId?: string | null
  /** Everyone's public suggestions, on the same map (Community). */
  suggestionPins?: readonly SuggestionPinData[]
  onOpenSuggestion?: (id: string) => void
}

const NO_PINS: readonly MemoryPinData[] = []
const NO_SUGGESTIONS: readonly SuggestionPinData[] = []

/** The local map's zoom: screen scale and shift applied to its fitted frame. */
type Zoom = { s: number; x: number; y: number }
const NO_ZOOM: Zoom = { s: 1, x: 0, y: 0 }
const MAX_ZOOM = 6

const NO_PATH: WorldPath = []
const NO_POCKETS: Pocket[] = []
const noop = () => {}

/**
 * My World — the world, a country in it, and a place in that.
 *
 * The world is the whole screen — larger than the phone, running past its
 * edges — so the user looks into it rather than at a globe placed on a page.
 * Going deeper never cuts to another map: one camera turns the globe, moves
 * in, lets the glass go to frost and the frost go to paper, so it is always
 * the same geography becoming closer.
 *
 * The world is already there; experiences give it colour. Every level shows
 * its whole geography in quiet pencil, and colour only where the user has
 * physically touched. Three states read at a glance, without a legend:
 *
 *   ○      discoverable — there, readable, open to explore, never counted
 *   :)))   touched      — a verified physical visit, and green around its Touch Point
 *   green, still ○      — a journal memory at a LINKA place: the land is coloured, it is not a Touch
 *   :))) + photograph   — remembered: a real moment laid on the drawn map
 *
 * On the world, a tap on a country's land — or on a checkpoint in it — goes
 * into that country. On a country, a tap on an island that has a map, or on
 * a checkpoint there, goes in. Close in, a checkpoint opens its profile.
 *
 * It does not know where its places come from. Both home and the dev preview
 * pass published places from the database, and visits only where someone has
 * actually touched. The coastlines are the drawings, not the database.
 */
export default function MyWorld({
  snapshot,
  arrivalPlaceId = null,
  path = NO_PATH,
  onEnter = noop,
  onBack = noop,
  onHome = noop,
  discovery = NO_DISCOVERY,
  openPlaceId = null,
  memoryPins = NO_PINS,
  openMemoryPlaceId = null,
  onOpenMemory = noop,
  onCloseMemory = noop,
  profilePlaceId = null,
  profileRequest = 0,
  corner = null,
  freshPlaceId = null,
  suggestionPins = NO_SUGGESTIONS,
  onOpenSuggestion = noop,
}: MyWorldProps) {
  // Both layers, always: the LINKA / 思い出 / All switch was removed (2026-12-06).
  const showVerified = true
  const showMemories = true
  // Everyone's pins can be put away (they sit over the places a newcomer is
  // trying to open). Remembered on this device.
  const [hideTogether, setHideTogether] = useState(() => readHideTogether())
  const stageRef = useRef<HTMLDivElement>(null)
  const { width, height } = useElementSize(stageRef)
  const copy = useMessages()
  const { locale } = useLocale()

  const location = useMemo(() => locate(path), [path])
  const levelKey = path.join('/')

  // An arrival belongs to the world scale; opening deeper skips it.
  const [arrivingId] = useState(() => (location.level === 0 ? arrivalPlaceId : null))
  const phase = useArrival(arrivingId)

  const { chosenId, discoveryId, sheetId, setSheetId, chooseTouched, chooseDiscovery, chooseNothing } =
    useWorldSelection(levelKey, openPlaceId)

  // The memory sheet asks for a profile. Visited places use their sheet;
  // a place not yet touched uses the same card as its circle on the map.
  const [seenProfileRequest, setSeenProfileRequest] = useState(0)
  if (profileRequest !== seenProfileRequest) {
    setSeenProfileRequest(profileRequest)
    if (profilePlaceId) {
      const known = discovery.some(({ id }) => id === profilePlaceId)
      const visited = snapshot.places.some(({ id }) => id === profilePlaceId)
      if (known && visited) {
        chooseTouched(null)
        setSheetId(profilePlaceId)
      } else if (known) {
        setSheetId(null)
        chooseDiscovery(profilePlaceId)
      } else {
        chooseTouched(profilePlaceId)
      }
    }
  }

  // The last local map entered stays drawn while the camera leaves it.
  const [shownArea, setShownArea] = useState<(LocalArea & { map: LocalMapData }) | null>(
    location.level === 2 ? location.area : null,
  )
  if (location.level === 2 && shownArea?.id !== location.area.id) setShownArea(location.area)

  const { places, recentPlaceId } = snapshot
  const isQuiet = places.length === 0 && snapshot.checkpoints.length === 0

  const belonging = useMemo(
    () =>
      places.map((place) => {
        const country = countryOf(place)
        return { place, country, area: country ? areaOf(country, place) : null }
      }),
    [places],
  )

  // ─── the camera ─────────────────────────────────────────────────────────────

  // The globe turns under a finger: which way it faces, once someone has turned it.
  const [turn, setTurn] = useState<{ lng0: number; lat0: number } | null>(null)
  const [turning, setTurning] = useState(false)
  const worldFrame = useMemo(() => ({ ...frameHome(width, height), ...(turn ?? {}) }), [width, height, turn])

  // ─── zooming the local map ──────────────────────────────────────────────────
  // Like a map, not a picture: a pinch (or the wheel) moves the map's own
  // frame, so the island is drawn again at the new scale — sharper lines,
  // names and photographs at their own size. While the fingers move, the
  // drawn layer follows them as a transform; on release it is redrawn.
  const [zoom, setZoom] = useState<Zoom>(NO_ZOOM)
  const [zoomFor, setZoomFor] = useState(levelKey)
  if (zoomFor !== levelKey) {
    setZoomFor(levelKey)
    setZoom(NO_ZOOM)
  }
  const localBase = useMemo(() => {
    if (width === 0 || location.level !== 2) return null
    const frame = fitPoints(location.area.map.coast, localBox(width, height))
    const coast = location.area.map.coast
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (let i = 0; i < coast.length; i += 2) {
      const at = project(frame, coast[i], coast[i + 1])
      minX = Math.min(minX, at.x)
      maxX = Math.max(maxX, at.x)
      minY = Math.min(minY, at.y)
      maxY = Math.max(maxY, at.y)
    }
    return { frame, box: { minX, minY, maxX, maxY } }
  }, [location, width, height])

  const target = useMemo<View | null>(() => {
    if (width === 0) return null
    if (location.level === 0) return { ...worldFrame, depth: 0 }
    if (location.level === 1) {
      return { ...fitPoints(boundsPoints(location.country.frame), countryBox(width, height)), depth: 1 }
    }
    const base = localBase?.frame ?? fitPoints(location.area.map.coast, localBox(width, height))
    return { ...base, cx: base.cx * zoom.s + zoom.x, cy: base.cy * zoom.s + zoom.y, r: base.r * zoom.s, depth: 2 }
  }, [location, worldFrame, width, height, localBase, zoom])

  const { view, moving, flight, startFlying } = useCamera(target, levelKey)
  const layerRef = useRef<HTMLDivElement>(null)
  const ghostRef = useRef<HTMLDivElement>(null)

  useFlightLayer({ flight, startFlying, width, height, stageRef, layerRef, ghostRef })

  // Looking at a country, draw its local maps' detail in idle time, so going
  // down into one never has to stop and generate an island mid-journey.
  useEffect(() => {
    if (location.level !== 1) return
    const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 400))
    const cancel = window.cancelIdleCallback ?? window.clearTimeout
    const handle = idle(() => {
      for (const area of location.country.areas) if (area.map) warmLocalMap(area.map)
    })
    return () => cancel(handle)
  }, [location])
  const depth = view?.depth ?? location.level

  const globeOpacity = 1 - smoothstep(0.45, 0.9, depth)
  const isGlobeDrawn = view !== null && globeOpacity > 0
  const land = useMemo(
    () => (isGlobeDrawn && view ? landPaths(view, { width, height }) : null),
    [isGlobeDrawn, view, width, height],
  )
  const atmosphere = 1 - smoothstep(0.08, 0.6, depth)
  const countryOpacity = smoothstep(0.35, 0.85, depth) * (1 - smoothstep(1.3, 1.85, depth))
  const paper = smoothstep(1.15, 1.75, depth)
  const ink = smoothstep(1.3, 1.9, depth)
  const isSettled = !moving && view !== null
  const isResolved = location.level === 2 && isSettled

  // ─── what is on screen ──────────────────────────────────────────────────────

  const marks = useMemo(
    () =>
      view === null
        ? []
        : belonging
            .map((entry) => ({ ...entry, at: project(view, entry.place.lng, entry.place.lat) }))
            .filter(({ at }) => at.visible && onScreen(at, width, height)),
    [belonging, view, width, height],
  )

  // One green neighbourhood per Touch Point. Shade is relative to the busiest
  // point and capped, and lighter ones are painted first so overlap cannot
  // add past that cap. The radius stays a spot: on the globe a real kilometre
  // is smaller than a pixel, so this is the smallest mark that still reads.
  const painted = useMemo(() => {
    const depths = touchDepths(snapshot.checkpoints.map((checkpoint) => checkpoint.touches))
    return snapshot.checkpoints
      .map((checkpoint, index) => ({ checkpoint, depth: depths[index] ?? 0 }))
      .sort((a, b) => a.depth - b.depth)
  }, [snapshot.checkpoints])

  // On the whole globe a place is a dot; its colour spreads only closer in.
  const globeReach = 3.2
  const blooms: Bloom[] =
    view === null
      ? []
      : painted.flatMap(({ checkpoint, depth }) => {
          const at = project(view, checkpoint.lng, checkpoint.lat)
          if (!at.visible || !onScreen(at, width, height)) return []
          return [
            {
              id: checkpoint.id,
              placeId: checkpoint.placeId,
              x: at.x,
              y: at.y,
              r: globeReach,
              variant: variantOf(checkpoint.id),
              open: checkpoint.placeId !== arrivingId || (phase !== 'rest' && phase !== 'mark'),
              depth,
            },
          ]
        })

  const touchedAreas = useMemo(() => {
    const seen = new Map<string, { country: Country; area: LocalArea }>()
    const keep = (country: Country | null, area: LocalArea | null) => {
      if (country && area) seen.set(`${country.id}/${area.id}`, { country, area })
    }
    for (const { country, area } of belonging) keep(country, area)
    // A journal place colours its country and island too, without a :))) mark.
    for (const checkpoint of snapshot.checkpoints) {
      const country = countryOf(checkpoint)
      keep(country, country ? areaOf(country, checkpoint) : null)
    }
    return [...seen.values()]
  }, [belonging, snapshot.checkpoints])

  // Areas shown at country scale: every one that has been lived in, and every
  // one with a drawn map, touched or not — those can be discovered.
  const countryAreas = useMemo(() => {
    const touched = new Set(touchedAreas.map(({ area }) => area.id))
    return COUNTRIES.flatMap((country) =>
      country.areas
        .filter((area) => touched.has(area.id) || area.map)
        .map((area) => ({ country, area, touched: touched.has(area.id) })),
    )
  }, [touchedAreas])

  const washes: (AreaWash & { country: Country; area: LocalArea })[] =
    view === null || countryOpacity === 0
      ? []
      : painted.flatMap(({ checkpoint, depth }) => {
          const country = countryOf(checkpoint)
          const area = country ? areaOf(country, checkpoint) : null
          if (!country || !area) return []
          const at = project(view, checkpoint.lng, checkpoint.lat)
          if (!at.visible) return []
          return [
            {
              id: checkpoint.id,
              country,
              area,
              x: at.x,
              y: at.y,
              // A neighbourhood on the country, not the whole island. Kilometres
              // at this distance are only a few pixels, so the radius is capped
              // in screen space as well.
              r: Math.min(28, Math.max(12, kmToPx(view, 14))),
              variant: variantOf(checkpoint.id),
              depth,
            },
          ]
        })

  const areaDiscovery = useMemo(() => {
    const country = shownArea ? COUNTRIES.find((c) => c.areas.some((a) => a.id === shownArea.id)) : null
    return country && shownArea
      ? discovery.filter((place) => areaOf(country, place)?.id === shownArea.id)
      : []
  }, [discovery, shownArea])
  // Published places from the database. Visited ones are the marks above.
  // The open circles are only readable on the island: at country scale they
  // pile onto the same shore and show through the map.
  const discoverable = useMemo(() => {
    if (view === null || location.level !== 2) return []
    const visited = new Set(places.map((place) => place.id))
    const inArea = new Set(areaDiscovery.map((place) => place.id))
    return discovery
      .filter(({ id }) => !visited.has(id) && inArea.has(id))
      .map((place) => ({ place, at: project(view, place.lng, place.lat) }))
      .filter(({ at }) => at.visible && onScreen(at, width, height))
  }, [areaDiscovery, discovery, location.level, places, view, width, height])

  // The journal's memories in this area, beside (never on) the land's colour.
  const areaMemories = useMemo(() => {
    const country = shownArea ? COUNTRIES.find((c) => c.areas.some((a) => a.id === shownArea.id)) : null
    return country && shownArea ? memoryPins.filter((pin) => areaOf(country, pin)?.id === shownArea.id) : []
  }, [memoryPins, shownArea])
  const placedMemories = useMemo(
    () =>
      view === null || location.level !== 2
        ? []
        : areaMemories
            .map((pin) => ({ pin, at: project(view, pin.lng, pin.lat) }))
            .filter(({ at }) => at.visible && onScreen(at, width, height)),
    [areaMemories, view, location.level, width, height],
  )

  const pockets = useMemo<Pocket[]>(() => {
    if (!shownArea) return []
    return painted.flatMap(({ checkpoint }) => {
      // The Memories layer keeps journal colour and hides Touch colour; LINKA does the reverse.
      if (checkpoint.source === 'memory' ? !showMemories : !showVerified) return []
      const country = countryOf(checkpoint)
      const area = country ? areaOf(country, checkpoint) : null
      if (area?.id !== shownArea.id) return []
      return [{ id: checkpoint.id, lng: checkpoint.lng, lat: checkpoint.lat, variant: variantOf(checkpoint.id) }]
    })
  }, [painted, shownArea, showMemories, showVerified])

  // The pocket a memory just coloured (its place may also have been touched).
  const freshPocketId = useMemo(() => {
    if (!freshPlaceId) return null
    const ids = new Set(pockets.map((pocket) => pocket.id))
    return painted.find(({ checkpoint }) => checkpoint.placeId === freshPlaceId && ids.has(checkpoint.id))?.checkpoint.id ?? null
  }, [freshPlaceId, painted, pockets])
  // Its name: a place coloured by a memory is a memory pin's, a touched one the snapshot's.
  const freshName = freshPlaceId
    ? (memoryPins.find((pin) => pin.placeId === freshPlaceId)?.name ?? places.find((place) => place.id === freshPlaceId)?.name ?? null)
    : null

  // Everyone's suggestions in this area, as the map is drawn together.
  const placedSuggestions = useMemo(() => {
    if (view === null || location.level !== 2 || !shownArea) return []
    const country = COUNTRIES.find((c) => c.areas.some((a) => a.id === shownArea.id))
    return suggestionPins
      .filter((pin) => country && areaOf(country, pin)?.id === shownArea.id)
      .map((pin) => ({ pin, at: project(view, pin.lng, pin.lat) }))
      .filter(({ at }) => at.visible && onScreen(at, width, height))
  }, [suggestionPins, view, location.level, shownArea, width, height])

  // ─── the card ───────────────────────────────────────────────────────────────

  // An arrival names its place, holds, then lets go; after that, the user chooses.
  const selectedId = chosenId ?? (phase === 'named' ? arrivingId : null)
  const selectedMark = (isSettled && marks.find(({ place }) => place.id === selectedId)) || null

  // The card keeps showing its last place while it fades, rather than emptying.
  const [cardMark, setCardMark] = useState(selectedMark)
  if (selectedMark && selectedMark !== cardMark) setCardMark(selectedMark)

  const openDiscovery = (isResolved && discoverable.find(({ place }) => place.id === discoveryId)?.place) || null
  const [discoveryCard, setDiscoveryCard] = useState(openDiscovery)
  if (openDiscovery && openDiscovery !== discoveryCard) setDiscoveryCard(openDiscovery)

  const visitedSheet = useMemo(() => {
    const place = sheetId ? places.find(({ id }) => id === sheetId) : undefined
    const details = sheetId ? discovery.find(({ id }) => id === sheetId) : undefined
    return place && details ? { place, details } : null
  }, [sheetId, places, discovery])

  // The newest place keeps a quiet name once its card has folded away.
  const arrivalMark = marks.find(({ place }) => place.id === arrivingId) ?? null
  const isLabelShown =
    phase === 'settled' && selectedId !== arrivingId && location.level === 0 && isSettled

  // ─── the ways in ────────────────────────────────────────────────────────────

  const countryLabels =
    location.level === 0 && view
      ? countriesOnScreen(
          [
            ...marks,
            ...painted.flatMap(({ checkpoint }) => {
              if (checkpoint.source !== 'memory') return []
              const at = project(view, checkpoint.lng, checkpoint.lat)
              if (!at.visible || !onScreen(at, width, height)) return []
              return [{ country: countryOf(checkpoint), at }]
            }),
          ],
          view,
          width,
          height,
        )
      : []
  const areCountryLabelsShown =
    isSettled &&
    selectedMark === null &&
    (arrivingId === null || phase === 'settled' || chosenId !== null)

  // Close in, every place carries its name: in ink where lived, in pencil where not.
  const localLabels =
    location.level === 2
      ? [
          ...marks
            .filter(({ area }) => area?.id === shownArea?.id)
            .map(({ place, at }) => ({
              id: place.id,
              name: place.name,
              nameLatin: place.nameLatin ?? null,
              at,
              side: sideFor(areaDiscovery.find((d) => d.id === place.id)?.labelSide, at.x, width),
              touched: true,
              // The name opens what the :))) mark opens.
              open: () => openProfile(place.id),
            })),
          ...discoverable.map(({ place, at }) => ({
            id: place.id,
            name: place.name,
            nameLatin: place.nameLatin,
            at,
            side: sideFor(place.labelSide, at.x, width),
            touched: false,
            // The name opens what the ○ opens.
            open: () => {
              onCloseMemory()
              chooseDiscovery(place.id)
            },
          })),
        ]
      : []
  const labelSides = new Map(localLabels.map(({ id, side }) => [id, side]))

  // ─── turning the globe ──────────────────────────────────────────────────────
  // A drag on the world map turns the globe; it keeps a little momentum when
  // let go. A tap (moved only a few px) is still a tap: it goes into a country.
  const drag = useRef<{ id: number; x: number; y: number; lng0: number; lat0: number; moved: boolean; vx: number; vy: number; t: number; lastLng: number; lastLat: number } | null>(null)
  const swallowClick = useRef(false)
  const glide = useRef(0)
  useEffect(() => () => cancelAnimationFrame(glide.current), [])

  const canTurn = location.level === 0 && !moving && width > 0

  // Left alone, the globe turns slowly on its own (west to east, as the earth
  // does); a hand on it stops that, and it starts again a few seconds after.
  // Not for people who ask for less motion.
  const reducedMotion = usePrefersReducedMotion()
  const restUntil = useRef(0)
  const [spinning, setSpinning] = useState(false)
  useEffect(() => {
    if (!canTurn || reducedMotion) return
    let frame = 0
    let last = performance.now()
    let shown = false
    const step = (now: number) => {
      const dt = Math.min(64, now - last)
      last = now
      const free = !drag.current && now >= restUntil.current
      if (free !== shown) {
        shown = free
        setSpinning(free)
      }
      if (free) {
        // About 2.5° a second: once round in about two and a half minutes.
        setTurn((current) => {
          const base = current ?? { lng0: worldFrame.lng0, lat0: worldFrame.lat0 }
          // The facing longitude falls, so the land moves left to right, as the earth turns.
          return { lng0: base.lng0 - dt * 0.0025, lat0: base.lat0 }
        })
      }
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(frame)
      setSpinning(false)
    }
    // worldFrame's start only seeds the first turn; it follows turn after that.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canTurn, reducedMotion])
  /** Degrees of the globe under one pixel of finger, near its centre. */
  const degreesPerPx = () => 180 / Math.PI / Math.max(1, worldFrame.r)
  const clampLat = (lat: number) => Math.max(-70, Math.min(80, lat))

  function startTurn(event: PointerEvent<HTMLDivElement>) {
    if (!canTurn || event.button !== 0) return
    cancelAnimationFrame(glide.current)
    restUntil.current = Number.POSITIVE_INFINITY
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, lng0: worldFrame.lng0, lat0: worldFrame.lat0, moved: false, vx: 0, vy: 0, t: performance.now(), lastLng: worldFrame.lng0, lastLat: worldFrame.lat0 }
  }

  function moveTurn(event: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== event.pointerId) return
    const dx = event.clientX - d.x
    const dy = event.clientY - d.y
    if (!d.moved && Math.hypot(dx, dy) < 6) return
    if (!d.moved) {
      d.moved = true
      setTurning(true)
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    const k = degreesPerPx()
    const next = { lng0: d.lng0 - dx * k, lat0: clampLat(d.lat0 + dy * k) }
    // Speed of the last move, for the momentum on release (deg per ms).
    const now = performance.now()
    const dt = Math.max(1, now - d.t)
    d.vx = (next.lng0 - d.lastLng) / dt
    d.vy = (next.lat0 - d.lastLat) / dt
    d.t = now
    d.lastLng = next.lng0
    d.lastLat = next.lat0
    setTurn(next)
  }

  function endTurn(event: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== event.pointerId) return
    drag.current = null
    // The slow turn comes back a little after the hand leaves.
    restUntil.current = performance.now() + 2600
    if (!d.moved) return
    swallowClick.current = true
    // Let go: the globe keeps turning a little and slows to rest.
    let { vx, vy } = d
    let last = performance.now()
    const step = (now: number) => {
      const dt = now - last
      last = now
      vx *= Math.pow(0.94, dt / 16)
      vy *= Math.pow(0.94, dt / 16)
      if (Math.abs(vx) < 0.0005 && Math.abs(vy) < 0.0005) {
        setTurning(false)
        return
      }
      setTurn((current) => (current ? { lng0: current.lng0 + vx * dt, lat0: clampLat(current.lat0 + vy * dt) } : current))
      glide.current = requestAnimationFrame(step)
    }
    glide.current = requestAnimationFrame(step)
  }

  const canZoom = location.level === 2 && !moving && localBase !== null
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{ from: { x: number; y: number; d: number }; live: Zoom; moved: boolean } | null>(null)
  const clearLive = useRef(false)

  /** Keep some of the island on screen, whatever the zoom. */
  const clampZoom = (next: Zoom): Zoom => {
    if (!localBase) return next
    const s = Math.min(MAX_ZOOM, Math.max(1, next.s))
    const { box } = localBase
    let { x, y } = next
    const left = box.minX * s + x
    const right = box.maxX * s + x
    const top = box.minY * s + y
    const bottom = box.maxY * s + y
    if (right < width * 0.3) x += width * 0.3 - right
    if (left > width * 0.7) x -= left - width * 0.7
    if (bottom < height * 0.3) y += height * 0.3 - bottom
    if (top > height * 0.7) y -= top - height * 0.7
    return { s, x, y }
  }
  /** A move of the screen (scale k about nothing, then shift by t) applied after the current zoom. */
  const compose = (current: Zoom, k: number, tx: number, ty: number): Zoom => ({ s: current.s * k, x: current.x * k + tx, y: current.y * k + ty })

  function fingersNow() {
    const list = [...fingers.current.values()]
    const x = list.reduce((sum, p) => sum + p.x, 0) / list.length
    const y = list.reduce((sum, p) => sum + p.y, 0) / list.length
    const d = list.length > 1 ? Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y) : 0
    return { x, y, d }
  }
  function local(event: { clientX: number; clientY: number }) {
    const box = layerRef.current?.getBoundingClientRect()
    return { x: event.clientX - (box?.left ?? 0), y: event.clientY - (box?.top ?? 0) }
  }
  /** Draw the live move as a transform of the whole layer (map, names, photographs). */
  function showLive(k: number, tx: number, ty: number) {
    const layer = layerRef.current
    if (!layer) return
    layer.style.transformOrigin = '0 0'
    layer.style.transform = `translate(${tx}px, ${ty}px) scale(${k})`
  }
  /** Commit the live move: the frame changes and the map is drawn again at that scale. */
  function settle() {
    const g = gesture.current
    gesture.current = null
    if (!g) return
    setZoom((current) => clampZoom(compose(current, g.live.s, g.live.x, g.live.y)))
    clearLive.current = true
  }
  function restart() {
    if (fingers.current.size === 0) return
    gesture.current = { from: fingersNow(), live: { s: 1, x: 0, y: 0 }, moved: gesture.current?.moved ?? false }
  }

  function startZoom(event: PointerEvent<HTMLDivElement>) {
    if (!canZoom) return
    fingers.current.set(event.pointerId, local(event))
    // A second finger: what one finger did so far is kept, and the pinch starts from here.
    if (gesture.current) settle()
    restart()
  }
  function moveZoom(event: PointerEvent<HTMLDivElement>) {
    const g = gesture.current
    if (!g || !fingers.current.has(event.pointerId)) return
    fingers.current.set(event.pointerId, local(event))
    const now = fingersNow()
    let k = g.from.d > 0 && now.d > 0 ? now.d / g.from.d : 1
    // Never past the zoom's own limits, even while the fingers move.
    k = Math.min(MAX_ZOOM / zoom.s, Math.max(1 / zoom.s, k))
    const tx = now.x - k * g.from.x
    const ty = now.y - k * g.from.y
    if (!g.moved && Math.hypot(tx, ty) < 6 && Math.abs(k - 1) < 0.02) return
    if (!g.moved) {
      g.moved = true
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    g.live = { s: k, x: tx, y: ty }
    showLive(k, tx, ty)
  }
  function endZoom(event: PointerEvent<HTMLDivElement>) {
    if (!fingers.current.has(event.pointerId)) return
    fingers.current.delete(event.pointerId)
    const moved = gesture.current?.moved ?? false
    settle()
    if (moved) swallowClick.current = true
    restart()
  }
  function wheelZoom(event: WheelEvent<HTMLDivElement>) {
    if (!canZoom) return
    const at = local(event)
    const k = Math.min(MAX_ZOOM / zoom.s, Math.max(1 / zoom.s, Math.exp(-event.deltaY * 0.0015)))
    setZoom((current) => clampZoom(compose(current, k, at.x - k * at.x, at.y - k * at.y)))
  }
  // The redrawn frame replaces the live transform in the same paint: no jump.
  useLayoutEffect(() => {
    if (!clearLive.current || !layerRef.current) return
    clearLive.current = false
    layerRef.current.style.transform = ''
  }, [zoom])

  function handleStageClick(event: MouseEvent<HTMLDivElement>) {
    if (swallowClick.current) {
      swallowClick.current = false
      return
    }
    const box = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - box.left
    const y = event.clientY - box.top

    if (view && location.level === 0) {
      // The country's own waters, so a tap on the islands goes in. The name is only one of the ways.
      const point = unproject(view, x, y)
      const country = point && countryAt(COUNTRIES, point)
      if (country) {
        onEnter([country.id])
        return
      }
    } else if (view && location.level === 1) {
      const point = unproject(view, x, y)
      const entered =
        (point && areaAt(location.country.areas, point)) ??
        location.country.areas.find((area) => area.map && aroundBounds(area.bounds, view, x, y, 48))
      if (entered?.map) {
        onEnter([location.country.id, entered.id])
        return
      }
    }

    const fromControl = event.target instanceof Element && Boolean(event.target.closest('button, a'))
    if (!fromControl && openMemoryPlaceId) onCloseMemory()

    if (selectedMark || openDiscovery || sheetId) {
      chooseTouched(null)
      setSheetId(null)
      return
    }
    chooseNothing()
  }

  /** The profile, straight from the circle. A place with no profile keeps its small card. */
  function openProfile(placeId: string) {
    onCloseMemory()
    if (!discovery.some(({ id }) => id === placeId)) {
      chooseTouched(selectedId === placeId ? null : placeId)
      return
    }
    chooseTouched(null)
    setSheetId(sheetId === placeId ? null : placeId)
  }

  /** Where a checkpoint leads, when it is a way further in rather than a card. */
  function wayIn(place: { lng: number; lat: number }): { path: WorldPath; name: string; nameLatin: string } | null {
    const country = countryOf(place)
    if (!country) return null
    if (location.level === 0) return { path: [country.id], name: country.name, nameLatin: country.nameLatin }
    if (location.level === 1) {
      const area = areaOf(country, place)
      if (area?.map) return { path: [country.id, area.id], name: area.name, nameLatin: area.nameLatin }
    }
    return null
  }

  return (
    <div className="relative h-full overflow-hidden bg-canvas">
      {/* Daylight: a pale sky at the top and the faintest warmth in one corner. */}
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(70%_32%_at_86%_4%,rgba(247,233,189,0.42)_0%,rgba(247,233,189,0)_100%),linear-gradient(to_bottom,rgba(232,241,245,0.9)_0%,rgba(232,241,245,0)_42%)]"
      />

      {/* Everything that is the map — it is what a flight zooms. */}
      <div
        ref={layerRef}
        className="absolute inset-0"
        style={canZoom ? { touchAction: 'none' } : undefined}
        onPointerDown={startZoom}
        onPointerMove={moveZoom}
        onPointerUp={endZoom}
        onPointerCancel={endZoom}
        onWheel={wheelZoom}
      >
        <div
          ref={stageRef}
          data-stage
          role="img"
          aria-label={stageLabel(location, isQuiet, copy)}
          className={cn('absolute inset-0', canTurn && (turning ? 'cursor-grabbing' : 'cursor-grab'))}
          style={canTurn ? { touchAction: 'none' } : undefined}
          onClick={handleStageClick}
          onPointerDown={startTurn}
          onPointerMove={moveTurn}
          onPointerUp={endTurn}
          onPointerCancel={endTurn}
        >
          {view && land && (
            <div className="absolute inset-0" style={{ opacity: globeOpacity }}>
              <WorldGlobe
                moving={moving || turning || spinning}
                width={width}
                height={height}
                frame={view}
                land={land}
                blooms={blooms}
                atmosphere={atmosphere}
              />
            </div>
          )}

          {view && countryOpacity > 0 && (
            <CountryMap
              width={width}
              height={height}
              frame={view}
              washes={washes}
              opacity={countryOpacity}
              moving={moving}
            />
          )}

          {view && shownArea && paper > 0 && (
            <LocalMap
              width={width}
              height={height}
              frame={view}
              map={shownArea.map}
              pockets={showVerified ? pockets : NO_POCKETS}
              paper={paper}
              ink={ink}
              resolved={isResolved}
              fresh={freshPocketId}
            />
          )}
        </div>

        {/* Close in, the Memories layer hides the :))) marks. Journal colour stays with the pockets. */}
        {(showVerified || location.level !== 2 ? marks : []).map(({ place, at }) => {
          const isArriving = place.id === arrivingId
          const isShown = !isArriving || phase !== 'rest'
          const isSelected = (place.id === selectedId && selectedMark !== null) || sheetId === place.id
          const into = wayIn(place)

          return (
            <button
              key={place.id}
              type="button"
              aria-pressed={isSelected}
              aria-label={
                into
                  ? copy.a11y.enter(into.name, into.nameLatin)
                  : copy.a11y.place(
                      place.name,
                      place.locality,
                      formatCalendarDate(place.firstTouchedOn ?? place.firstTouchedAt, locale),
                    )
              }
              onClick={() => (into ? onEnter(into.path) : openProfile(place.id))}
              style={{ left: at.x, top: at.y }}
              className={cn(
                'absolute flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full',
                'transition-[opacity,scale] duration-700 ease-calm outline-none focus-visible:ring-1 focus-visible:ring-graphite/30',
                isShown ? 'scale-100 opacity-100' : 'scale-75 opacity-0',
              )}
            >
              <TouchMark
                recent={place.id === recentPlaceId && (!isArriving || phase === 'settled')}
                selected={isSelected}
                arriving={isArriving && isShown}
                signed={location.level === 2 && depth > 1.9}
              />
            </button>
          )
        })}

        {discoverable.map(({ place, at }) => {
          const isOpen = place.id === discoveryId && openDiscovery !== null
          return (
            <button
              key={place.id}
              type="button"
              aria-pressed={isOpen}
              aria-label={copy.a11y.discoverable(place.name, place.nameLatin)}
              onClick={() => {
                onCloseMemory()
                const into = wayIn(place)
                if (into) onEnter(into.path)
                else chooseDiscovery(isOpen ? null : place.id)
              }}
              style={{ left: at.x, top: at.y }}
              className={cn(
                'absolute flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full',
                'transition-opacity duration-700 ease-calm outline-none focus-visible:ring-1 focus-visible:ring-graphite/30',
                isSettled ? 'opacity-100 delay-300' : 'pointer-events-none opacity-0',
              )}
            >
              <DiscoveryMark selected={isOpen} />
            </button>
          )
        })}

        {countryLabels.map(({ country, anchor, touched }) => (
          <MapLabel
            key={country.id}
            name={country.name}
            nameLatin={regionSecondName(country, copy)}
            anchor={anchor}
            side="below"
            gap={0}
            shown={areCountryLabelsShown}
            onEnter={() => onEnter([country.id])}
            enterLabel={copy.a11y.enter(country.name, country.nameLatin)}
            delayMs={300}
            tone={touched ? 'lived' : 'quiet'}
          />
        ))}

        {location.level === 1 &&
          view &&
          countryAreas.map(({ country, area, touched }) => {
            const anchor = project(view, area.reveal.centre.lng, area.reveal.centre.lat)
            const gap = area.labelSide === 'below' ? 14 : 18
            return (
              <MapLabel
                key={area.id}
                name={area.name}
                nameLatin={regionSecondName(area, copy)}
                anchor={anchor}
                side={area.labelSide}
                gap={gap}
                shown={isSettled}
                onEnter={area.map ? () => onEnter([country.id, area.id]) : undefined}
                enterLabel={copy.a11y.enter(area.name, area.nameLatin)}
                delayMs={200}
                tone={touched ? 'lived' : 'quiet'}
              />
            )
          })}

        {localLabels.map((label) => {
          const isOpen =
            (label.touched ? selectedMark?.place.id : openDiscovery?.id) === label.id
          return (
            <MapLabel
              key={label.id}
              name={label.name}
              nameLatin={label.nameLatin}
              anchor={label.at}
              side={label.side}
              // A touched mark wears its ))) to the right; the name stands clear of it.
              gap={label.side === 'below' ? 12 : label.touched && label.side === 'right' ? 30 : 15}
              shown={isResolved && !isOpen}
              delayMs={label.touched ? 1500 : 700}
              tone={label.touched ? 'lived' : 'quiet'}
              onEnter={label.open}
              enterLabel={label.name}
              chevron={false}
            />
          )
        })}

        {location.level === 2 &&
          marks
            .filter(({ place, area }) => place.photo && area?.id === shownArea?.id)
            .map(({ place, at }) => (
              <PhotoFragment
                key={place.id}
                photo={place.photo!}
                anchor={at}
                // Rests on the side away from the place's name.
                side={labelSides.get(place.id) === 'left' ? 'right' : 'left'}
                seed={place.id}
                shown={isResolved}
                label={copy.a11y.photo(place.name)}
                onOpen={() => openProfile(place.id)}
              />
            ))}

        {showMemories &&
          placedMemories.map(({ pin, at }) => (
            <MemoryPin
              key={pin.placeId}
              pin={pin}
              at={at}
              side={printSide(labelSides.get(pin.placeId), at.x, width)}
              shown={isResolved}
              fresh={pin.placeId === freshPlaceId}
              selected={openMemoryPlaceId === pin.placeId}
              label={`${copy.a11y.memoryPin(pin.name, pin.count)}, ${pin.visibility === 'public' ? copy.memoryMap.published : copy.memoryMap.onlyMe}`}
              onOpen={() => {
                chooseTouched(null)
                setSheetId(null)
                onOpenMemory(pin.placeId)
              }}
            />
          ))}

        {showMemories &&
          !hideTogether &&
          placedSuggestions.map(({ pin, at }, order) => (
            <SuggestionPin key={pin.id} pin={pin} at={at} order={order} shown={isResolved} label={copy.memoryMap.suggestionPin(pin.name)} onOpen={() => onOpenSuggestion(pin.id)} />
          ))}
      </div>

      {/* Said once, as a memory just saved colours its place. */}
      {freshName && isResolved && (
        <p
          role="status"
          className="pointer-events-none absolute left-5 right-16 top-[calc(max(2.25rem,env(safe-area-inset-top))+12.9rem)] z-20 w-fit max-w-[16rem] rounded-2xl bg-paper-lit/92 px-3.5 py-2.5 text-[0.74rem] leading-snug tracking-[0.02em] text-graphite shadow-[0_6px_18px_-10px_rgba(51,48,43,0.5)] ring-1 ring-graphite/10 backdrop-blur-sm"
          style={{ animation: 'linka-note 6200ms var(--ease-calm) 1200ms both' }}
        >
          {copy.memoryMap.freshColour(freshName)}
        </p>
      )}

      {/* The map as it was, copied at the start of a flight and zoomed away on the GPU. */}
      <div ref={ghostRef} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" />

      <WorldHeader location={location} onBack={onBack} onHome={onHome} />

      {corner && (
        <div
          className={cn(
            'absolute right-4 top-[calc(max(2.25rem,env(safe-area-inset-top))+2.4rem)] transition-opacity duration-500 ease-calm',
            selectedMark || openDiscovery || sheetId ? 'pointer-events-none opacity-0' : 'opacity-100',
          )}
        >
          {corner}
        </div>
      )}

      {location.level === 2 && location.area.id === 'sado' && (
        <Link
          to="/moments/new"
          aria-label={copy.home.addMemory}
          onPointerEnter={PastMemoryScreen.warm}
          onTouchStart={PastMemoryScreen.warm}
          onFocus={PastMemoryScreen.warm}
          className={cn(
            'absolute right-5 z-20 flex size-14 items-center justify-center rounded-full bg-graphite text-paper-lit shadow-[0_12px_24px_-12px_rgba(51,48,43,0.85)] outline-none transition-opacity duration-500 focus-visible:ring-2 focus-visible:ring-graphite/40',
            'bottom-[max(6.6rem,calc(env(safe-area-inset-bottom)+5.5rem))]',
            isResolved && !(selectedMark || openDiscovery || sheetId || openMemoryPlaceId) ? 'opacity-100' : 'pointer-events-none opacity-0',
          )}
        >
          <span aria-hidden className="-mt-0.5 text-[1.85rem] font-light leading-none">+</span>
        </Link>
      )}
      {location.level === 2 && placedSuggestions.length > 0 && (
        <div
          className={cn(
            'absolute left-5 z-20 flex min-h-10 items-center rounded-full bg-paper-lit/90 text-[0.7rem] tracking-[0.04em] text-graphite shadow-[0_4px_14px_-8px_rgba(51,48,43,0.5)] ring-1 ring-graphite/10 backdrop-blur-sm transition-opacity duration-500',
            // Under the area's name, in the sea beside the island's north.
            'top-[calc(max(2.25rem,env(safe-area-inset-top))+9.6rem)]',
            isResolved && !(selectedMark || openDiscovery || sheetId || openMemoryPlaceId) ? 'opacity-100' : 'pointer-events-none opacity-0',
          )}
        >
          <Link
            to="/community"
            className="flex min-h-10 items-center gap-2 rounded-l-full pl-3.5 pr-2 outline-none focus-visible:ring-2 focus-visible:ring-graphite/40"
          >
            <svg aria-hidden viewBox="0 0 14 14" className={cn('size-3.5', hideTogether && 'opacity-40')}>
              <path d="M2 7.4a5 4.9 0 1 0 1.6 -3.7" fill="none" stroke="#a4543a" strokeWidth="1.2" strokeLinecap="round" strokeDasharray="3 1.4" />
            </svg>
            {copy.memoryMap.together(placedSuggestions.length)}
            <span aria-hidden className="text-graphite-faint">›</span>
          </Link>
          <span aria-hidden className="h-4 w-px bg-graphite/15" />
          {/* Hide or show everyone's pins; the way into Community stays. */}
          <button
            type="button"
            aria-pressed={hideTogether}
            aria-label={hideTogether ? copy.memoryMap.showTogether : copy.memoryMap.hideTogether}
            onClick={() => {
              const next = !hideTogether
              setHideTogether(next)
              writeHideTogether(next)
            }}
            className="flex min-h-10 min-w-10 items-center justify-center rounded-r-full pl-2 pr-3 text-graphite-soft outline-none focus-visible:ring-2 focus-visible:ring-graphite/40"
          >
            <EyeIcon closed={hideTogether} />
          </button>
        </div>
      )}
      <FontPrimer />

      {arrivalMark && (
        <PlaceLabel
          place={arrivalMark.place}
          anchor={arrivalMark.at}
          stageWidth={width}
          shown={isLabelShown}
        />
      )}

      {discoveryCard && (
        <DiscoveryCard
          place={discoveryCard}
          shown={openDiscovery !== null}
          onClose={() => chooseDiscovery(null)}
          others={discovery}
          onOpenOther={(id) => chooseDiscovery(id)}
        />
      )}

      {cardMark && (
        <PlaceCard
          place={cardMark.place}
          anchor={cardMark.at}
          stage={{ width, height }}
          shown={selectedMark !== null && sheetId === null}
          onOpen={
            discovery.some(({ id }) => id === cardMark.place.id) ? () => setSheetId(cardMark.place.id) : undefined
          }
        />
      )}

      {visitedSheet && (
        <DiscoveryCard
          place={visitedSheet.details}
          visitedOn={visitedSheet.place.firstTouchedOn ?? visitedSheet.place.firstTouchedAt.slice(0, 10)}
          shown
          onClose={() => setSheetId(null)}
        />
      )}
    </div>
  )
}

/** Japan whole, clear of the header above and the navigation below. */
function countryBox(width: number, height: number) {
  return { x0: 22, y0: 150, x1: width - 22, y1: height - 118 }
}

/** The island, large: the zoom arrives close, with just enough sea for the names. */
function localBox(width: number, height: number) {
  return { x0: 28, y0: 116, x1: width - 28, y1: height - 108 }
}

/** A tap on the island, with a margin so the small shape is not the only target. */
function aroundBounds(
  bounds: readonly [number, number, number, number],
  frame: View,
  x: number,
  y: number,
  pad: number,
): boolean {
  const [west, south, east, north] = bounds
  const corners = [project(frame, west, south), project(frame, east, south), project(frame, east, north), project(frame, west, north)]
  if (corners.some((corner) => !corner.visible)) return false
  const xs = corners.map((corner) => corner.x)
  const ys = corners.map((corner) => corner.y)
  return x >= Math.min(...xs) - pad && x <= Math.max(...xs) + pad && y >= Math.min(...ys) - pad && y <= Math.max(...ys) + pad
}

function onScreen(at: { x: number; y: number }, width: number, height: number): boolean {
  return at.x > -40 && at.x < width + 40 && at.y > -40 && at.y < height + 40
}

/**
 * Each country's name on the globe. A touched country's name is set just below
 * its places, so it reads as the name of the washes around it; a country that
 * can only be discovered yet is named, in pencil, where it lies.
 */
function countriesOnScreen(
  marks: readonly { country: Country | null; at: { x: number; y: number } }[],
  view: View,
  width: number,
  height: number,
): { country: Country; anchor: { x: number; y: number }; touched: boolean }[] {
  const byCountry = new Map<Country, { x: number; y: number }[]>()
  for (const { country, at } of marks) {
    if (country) byCountry.set(country, [...(byCountry.get(country) ?? []), at])
  }

  const touched = [...byCountry].map(([country, points]) => ({
    country,
    touched: true,
    anchor: {
      x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
      y: Math.max(...points.map((p) => p.y)) + 24,
    },
  }))

  const discoverable = COUNTRIES.filter(
    (country) => !byCountry.has(country) && country.areas.some((area) => area.map),
  )
    .map((country) => ({
      country,
      touched: false,
      anchor: project(view, country.labelAt.lng, country.labelAt.lat),
    }))
    .filter(({ anchor }) => anchor.visible && onScreen(anchor, width - 80, height - 80))

  return [...touched, ...discoverable]
}

/** A place's chosen side, or whichever side has room. */
function sideFor(
  preferred: 'left' | 'right' | 'below' | undefined,
  x: number,
  width: number,
): 'left' | 'right' | 'below' {
  if (preferred === 'below') return 'below'
  if (preferred === 'right' && x < width - 120) return 'right'
  if (preferred === 'left' && x > 120) return 'left'
  return x > width * 0.62 ? 'left' : 'right'
}

function stageLabel(location: ReturnType<typeof locate>, isQuiet: boolean, copy: Messages): string {
  if (location.level === 1) {
    return copy.a11y.country(location.country.name, location.country.nameLatin)
  }
  if (location.level === 2) return copy.a11y.localMap(location.area.name, location.area.nameLatin)
  return isQuiet ? copy.a11y.quietWorld : copy.a11y.world
}

/** A memory's print rests away from the place's name, and never off the screen's edge. */
function printSide(labelSide: string | undefined, x: number, width: number): 'left' | 'right' {
  const room = 64
  if (x + room > width) return 'left'
  if (x - room < 0) return 'right'
  return labelSide === 'right' ? 'left' : 'right'
}

const HIDE_TOGETHER_KEY = 'linka.map.hideTogether'

function readHideTogether(): boolean {
  try {
    return window.localStorage.getItem(HIDE_TOGETHER_KEY) === '1'
  } catch {
    return false
  }
}

function writeHideTogether(hidden: boolean) {
  try {
    if (hidden) window.localStorage.setItem(HIDE_TOGETHER_KEY, '1')
    else window.localStorage.removeItem(HIDE_TOGETHER_KEY)
  } catch {
    // Private browsing: it simply resets next time.
  }
}

/** An open eye (pins shown), or one closed with a line through it (hidden). */
function EyeIcon({ closed }: { closed: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1.8 8c1.6-2.7 3.7-4 6.2-4s4.6 1.3 6.2 4c-1.6 2.7-3.7 4-6.2 4S3.4 10.7 1.8 8Z" />
      <circle cx="8" cy="8" r="1.9" />
      {closed && <path d="M2.5 13.5 13.5 2.5" />}
    </svg>
  )
}

